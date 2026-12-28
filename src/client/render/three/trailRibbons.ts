import * as THREE from 'three/webgpu';
import { cos, mix, mx_noise_float, sin, uv, vec3 } from 'three/tsl';
import { createBentAir, getPush } from './bentAir.ts';
import { ramp } from './colorRamp.ts';
import type { Four } from './instances.ts';
import { createFour, createLayer, createSheerMaterial, four, setFour } from './instances.ts';
import { createRibbon } from './ribbon.ts';
import type { Stage } from './stage.ts';
import { createTrailPath } from './trailPath.ts';

type Value = THREE.Node<'float'>;

/**
 * A spot of a trail. There is no way to tell how far what laid it has flown on since, and none should be added. A small
 * trail is the same one seen from further away, so all of this is as if it had its usual size.
 */
export interface TrailSpot {
    /** How far along the way it is from where it begins, in metres. */
    place: Value;
    /** Seconds since it was laid. */
    age: Value;
    /** The age as a part of its own life, which differs from spot to spot. From 0 to 1. */
    aged: Value;
    /** How strong it was laid, from 0 to 1. */
    strength: Value;
    /** 1 where it was charged, see `EffectView.edge`. */
    charged: Value;
    seed: Value;
}

interface TrailLook {
    /** The longest that a spot lives, in seconds. */
    life: number;
    /** How much of that the shortest-lived ones are short of, from 0 to 1, and how often that changes in a metre. */
    uneven: number;
    patches: number;
    /** Seconds until a spot breaks out after it was laid. At once if left out. */
    late?: number;
    /** How many corners a piece has. */
    corners: number;
    /** Whether it turns with its own bends, as a thin ribbon does. Broad ones would fold over. */
    turns: boolean;
    /** Half its width in metres. */
    half: (spot: TrailSpot) => Value;
    /** How far a spot has moved by now. */
    drift: (spot: TrailSpot) => THREE.Node<'vec3'>;
    /** `side` is from -1 to 1 across it, and `across` the same in metres. */
    paint: (spot: TrailSpot & { side: Value; across: Value }) => {
        color: THREE.Node<'vec3'>;
        opacity: Value;
    };
    /** For what bends the air: how far it moves the picture behind it to that side, in metres. */
    push?: (spot: TrailSpot & { side: Value; across: Value }) => Value;
}

/** What one trail is laid by. */
export interface TrailStart {
    hot: Four;
    main: Four;
    seed: number;
    /** Where on its way it is charged, and where it is spent and gone, in metres. */
    edge: number;
    range: number;
    /** Where on its way it begins to come in, in metres. If left out, that is wherever it is first laid. */
    begins?: number;
    /** How large it is, see `PartStart.size`. */
    size?: number;
}

/** Metres in which a trail comes to its end at that of its range. Short, or it would seem to end long before what laid it. */
const THINNING = 0.8;
/** The range of what never goes out on its way. No more than a shader can count with. */
export const ENDLESS = 1e4;
/** Metres in which a trail comes in at the beginning. */
const COMES_IN = 1.5;
/** How much faster a trail of this size ages than one of the usual size, as there is less of it to go. */
const getPace = (size: number) => 1 / Math.sqrt(size);

/**
 * The curve between two points that heads where it is told at both ends, so that the next one goes on from there
 * without a corner or a seam. It is a straight line if both are along it. `headings` are two of `Heading`.
 */
function curveBetween(
    from: THREE.Node<'vec3'>,
    to: THREE.Node<'vec3'>,
    headings: THREE.Node<'vec4'>,
) {
    const span = to.sub(from);
    const point = (yaw: Value, pitch: Value) =>
        vec3(cos(yaw).mul(cos(pitch)), sin(pitch), sin(yaw).mul(cos(pitch))).mul(span.length());
    const [leaving, arriving] = [point(headings.x, headings.y), point(headings.z, headings.w)];
    // A cubic Hermite spline.
    const bend = leaving.add(arriving).sub(span.mul(2));
    const lean = span.mul(3).sub(leaving.mul(2)).sub(arriving);
    return (part: Value) => ({
        at: from.add(leaving.add(lean.add(bend.mul(part)).mul(part)).mul(part)),
        heading: leaving.add(lean.mul(2).add(bend.mul(part).mul(3)).mul(part)),
    });
}

/**
 * Trails that are left behind. Everything about a spot follows from where it is and how old it is, so it is born, lives
 * and dies where it was laid, whatever becomes of what laid it.
 */
export function createTrailRibbons(stage: Stage, look: TrailLook) {
    const [from, to, state, headings] = [four('from'), four('to'), four('state'), four('headings')];
    const wayAt = curveBetween(from.xyz, to.xyz, headings);
    const material = createSheerMaterial();
    const size = four('main').w;
    const spotAt = (part: Value): TrailSpot => {
        const place = mix(state.x, state.y, part);
        const laid = mix(from.w, to.w, part);
        const age = (look.late === undefined ? laid : laid.sub(look.late)).max(0);
        const patch = mx_noise_float(vec3(place.mul(look.patches), state.z, 41))
            .mul(0.7)
            .add(0.5)
            .clamp(0, 1);
        const life = patch.mul(-look.uneven).add(1).mul(look.life);
        const spent = four('hot').w;
        return {
            ...{ place, age, seed: state.z },
            aged: age.div(life).clamp(0, 1),
            strength: ramp(0, COMES_IN, place).mul(ramp(spent, spent.sub(THINNING), place)),
            charged: ramp(state.w.sub(0.2), state.w.add(0.5), place),
        };
    };
    const vertex = createRibbon(
        (part) => wayAt(part).at.add(look.drift(spotAt(part)).mul(size)),
        (part) => look.half(spotAt(part)).mul(size),
        look.turns ? undefined : (part) => wayAt(part).heading,
    );
    material.vertexNode = vertex;
    const spot = spotAt(uv().x);
    const side = uv().y.mul(2).sub(1);
    const painted = { ...spot, side, across: side.mul(look.half(spot)) };
    const { color, opacity } = look.paint(painted);
    // The newest comes out of the light of what lays it. Whatever is left in the end goes softly.
    const shown = ramp(0, 0.022, spot.age)
        .mul(ramp(1, 0.8, spot.aged))
        .mul(spot.strength);
    material.colorNode = color.mul(shown);
    material.opacityNode = opacity.mul(shown).clamp(0, 1);
    const strip = new THREE.PlaneGeometry(1, 1, look.corners, 1);
    const names = ['from', 'to', 'state', 'headings', 'hot', 'main'];
    const layer = stage.layer(createLayer(stage.scene, strip, material, names, 1536));
    layer.mesh.renderOrder = 4;
    if (look.push) {
        const metres = look.push(painted).mul(shown).mul(size);
        const push = getPush(wayAt(uv().x).heading, to.xyz, metres);
        stage.bend(layer, createBentAir(vertex, push));
    }

    const written = {
        ...{ from: createFour(), to: createFour(), state: createFour(), headings: createFour() },
        ...{ hot: createFour(), main: createFour() },
    };

    /** Begins one. Call what it returns every frame, with where it has got to for as long as it is laid. */
    return ({ hot, main, seed, edge, range, begins, size = 1 }: TrailStart) => {
        const pace = getPace(size);
        const path = createTrailPath((look.life + (look.late ?? 0)) / pace);
        let start = begins;
        return (now?: { at: readonly [number, number, number]; place: number }): void => {
            if (now) {
                start ??= now.place;
                path.lay({ ...now, born: stage.clock });
            }
            const { clock } = stage;
            const first = start ?? 0;
            const measure = (place: number) => (place - first) / size;
            const far = Math.min(measure(edge), ENDLESS);
            for (const { from, to, leaves, arrives } of path.getPieces(clock))
                layer.add(
                    setFour(
                        written.from,
                        from.at[0],
                        from.at[1],
                        from.at[2],
                        (clock - from.born) * pace,
                    ),
                    setFour(written.to, to.at[0], to.at[1], to.at[2], (clock - to.born) * pace),
                    setFour(written.state, measure(from.place), measure(to.place), seed, far),
                    setFour(written.headings, leaves[0], leaves[1], arrives[0], arrives[1]),
                    setFour(written.hot, hot[0], hot[1], hot[2], Math.min(measure(range), ENDLESS)),
                    setFour(written.main, main[0], main[1], main[2], size),
                );
        };
    };
}
