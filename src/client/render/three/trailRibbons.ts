import * as THREE from 'three/webgpu';
import { COASTING } from '../renderer.ts';
import { mix, mx_noise_float, uv, vec3 } from 'three/tsl';
import { createBentAir, getPush } from './bentAir.ts';
import { ramp } from './colorRamp.ts';
import type { Four } from './instances.ts';
import { createLayer, createSheerMaterial, four } from './instances.ts';
import { createRibbon } from './ribbon.ts';
import type { Stage } from './stage.ts';
import { createTrailPath } from './trailPath.ts';

type Value = THREE.Node<'float'>;

/** A spot of a trail. There is no way to tell how far what laid it has flown on since, and none should be added. */
export interface TrailSpot {
    /** How far along the way it is, in metres. */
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
    /** Where on its way it is charged, and where it is spent, in metres. */
    edge: number;
    range: number;
}

/** Metres in which a trail comes in at the beginning, and in which it dies out past its range. */
const FADES = { in: 1.5, out: COASTING + 0.4 };

/**
 * Trails that are left behind. Everything about a spot follows from where it is and how old it is, so it is born, lives
 * and dies where it was laid, whatever becomes of what laid it.
 */
export function createTrailRibbons(stage: Stage, look: TrailLook) {
    const [from, to, state] = [four('from'), four('to'), four('state')];
    const material = createSheerMaterial();
    const spotAt = (part: Value): TrailSpot => {
        const place = mix(state.x, state.y, part);
        const age = mix(from.w, to.w, part).max(0);
        const patch = mx_noise_float(vec3(place.mul(look.patches), state.z, 41))
            .mul(0.7)
            .add(0.5)
            .clamp(0, 1);
        const life = patch.mul(-look.uneven).add(1).mul(look.life);
        const spent = four('hot').w;
        return {
            ...{ place, age, seed: state.z },
            aged: age.div(life).clamp(0, 1),
            strength: ramp(0, FADES.in, place).mul(
                ramp(spent.add(FADES.out), spent.sub(0.1), place),
            ),
            charged: ramp(state.w.sub(0.2), state.w.add(0.5), place),
        };
    };
    const vertex = createRibbon(
        (part) => mix(from.xyz, to.xyz, part).add(look.drift(spotAt(part))),
        (part) => look.half(spotAt(part)),
        look.turns ? undefined : to.xyz.sub(from.xyz),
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
    const names = ['from', 'to', 'state', 'hot', 'main'];
    const layer = stage.layer(createLayer(stage.scene, strip, material, names, 1536));
    layer.mesh.renderOrder = 4;
    if (look.push) {
        const metres = look.push(painted).mul(shown);
        const push = getPush(to.xyz.sub(from.xyz), to.xyz, metres);
        stage.bend(layer, createBentAir(vertex, push));
    }

    /** Begins one. Call what it returns every frame, with where it has got to for as long as it is laid. */
    return ({ hot, main, seed, edge, range }: TrailStart) => {
        const path = createTrailPath(look.life);
        const colors = [[hot[0], hot[1], hot[2], range], main] as const;
        return (now?: { at: readonly [number, number, number]; place: number }): void => {
            if (now) path.lay({ ...now, born: stage.clock });
            for (const { from: start, to: end } of path.getPieces(stage.clock))
                layer.add(
                    [...start.at, stage.clock - start.born],
                    [...end.at, stage.clock - end.born],
                    [start.place, end.place, seed, Math.min(edge, 1e4)],
                    ...colors,
                );
        };
    };
}
