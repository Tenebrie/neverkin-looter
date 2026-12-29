import * as THREE from 'three/webgpu';
import { Fn, If, float, length, max, mix, uniform, uniformArray, vec3 } from 'three/tsl';
import { tunable } from '../../tuning.ts';
import type { AuraView } from '../renderer.ts';
import { ramp } from './colorRamp.ts';

// Light as a painter glazes it: around someone, the picture itself takes on a colour and is brighter, whatever lamps there are.
// It lies on the ground of the world, not on the screen, and is part of the finished picture, so it costs no light.

const strength = tunable('aura.strength', 1, {
    least: 0,
    most: 4,
    help: 'How much brighter it is around whoever carries a bright lantern',
});
const warmth = tunable('aura.warmth', 1, {
    least: 0,
    most: 3,
    help: 'How much the colours there lean towards that of the lantern. White light with 0',
});
const reach = tunable('aura.reach', 1, {
    least: 0.2,
    most: 4,
    help: 'How far that goes, where 1 is as far as what the lantern does',
});

/** At most so many show at once, the closest first. */
const MOST = 4;
/** What it does in its middle: how much brighter it is, and how far it leans towards its colour. */
export const MIDDLE = { brighter: 0.5, leans: 0.4 };
/** Seconds that it takes to come and to go, and for most of the way to catch up with whoever has it. */
const [FADES, FOLLOWS] = [1, 0.09];
/** Further than this at once, in metres, is another place. */
const JUMP = 4;

interface Shown {
    x: number;
    y: number;
    radius: number;
    color: number;
    /** From 0 to 1, evenly over time. */
    part: number;
}

/** Slow at both ends. */
const ease = (part: number) => part * part * (3 - 2 * part);

/** Keeps track of who has one, so that each comes, follows and goes softly. */
export function createAuraKeeper() {
    const all = new Map<number, Shown>();
    return (wanted: readonly AuraView[], step: number): readonly Shown[] => {
        const ids = new Set(wanted.map(({ id }) => id));
        for (const { id, position, radius, color } of wanted) {
            const had = all.get(id);
            const away = had ? Math.hypot(position.x - had.x, position.y - had.y) : 0;
            const left = had && away < JUMP ? Math.exp(-step / FOLLOWS) : 0;
            all.set(id, {
                x: position.x + ((had?.x ?? 0) - position.x) * left,
                y: position.y + ((had?.y ?? 0) - position.y) * left,
                ...{ radius, color },
                part: Math.min(1, (had?.part ?? 0) + step / FADES),
            });
        }
        for (const [id, one] of all) {
            if (ids.has(id)) continue;
            one.part -= step / FADES;
            if (one.part <= 0) all.delete(id);
        }
        return [...all.values()].map((one) => ({ ...one, part: ease(one.part) }));
    };
}

const picked = new THREE.Color();

/** What a colour multiplies the picture by in the middle: as bright as white in all, so that only its hue leans it. */
export function getGlaze(hex: number, brighter: number, leans: number): THREE.Vector3 {
    const { r, g, b } = picked.set(hex);
    const bright = Math.max(0.001, 0.2126 * r + 0.7152 * g + 0.0722 * b);
    const lean = (part: number) => Math.max(0, 1 + (part / bright - 1) * leans) * (1 + brighter);
    return new THREE.Vector3(lean(r), lean(g), lean(b));
}

/** The part of the picture that has it, see above. `toGround` tells where on the ground a pixel is. */
export function createAuras(toGround: () => THREE.Node<'vec2'>) {
    const keep = createAuraKeeper();
    const count = uniform(0);
    const places = Array.from({ length: MOST }, () => new THREE.Vector4());
    const spots = uniformArray<'vec4'>(places, 'vec4');
    const glaze = uniform(new THREE.Vector3(1, 1, 1));

    return {
        /** Glazes a colour of the scene, apart from what shines in a strong colour of its own, such as a warning or a rare find. */
        paint(color: THREE.Node<'vec3'>): THREE.Node<'vec3'> {
            return Fn(() => {
                const painted = vec3(color).toVar();
                // Without any, no pixel works anything out.
                If(count.greaterThan(0), () => {
                    const at = toGround().toVar();
                    const most = float(0).toVar();
                    for (let index = 0; index < MOST; index++) {
                        const spot = spots.element(index) as unknown as THREE.Node<'vec4'>;
                        const near = ramp(
                            1.35,
                            0.1,
                            length(at.sub(spot.xy)).div(max(spot.z, 0.001)),
                        );
                        // The stronger of two, as they would add up to a glare.
                        most.assign(max(most, near.mul(near).mul(near.mul(-2).add(3)).mul(spot.w)));
                    }
                    const strongest = max(painted.r, max(painted.g, painted.b));
                    const purity = strongest
                        .sub(painted.r.min(painted.g).min(painted.b))
                        .div(max(strongest, 0.0001));
                    const isOwn = ramp(0.42, 0.7, purity).mul(ramp(0.2, 0.5, strongest));
                    painted.assign(painted.mul(mix(vec3(1), glaze, most.mul(isOwn.oneMinus()))));
                });
                return painted;
            })();
        },
        /** Call before each picture. */
        update(wanted: readonly AuraView[], focus: { x: number; y: number }, step: number): void {
            const shown = keep(wanted, step);
            const away = ({ x, y }: Shown) => Math.hypot(x - focus.x, y - focus.y);
            const closest = shown.toSorted((a, b) => away(a) - away(b)).slice(0, MOST);
            count.value = strength.value > 0 ? closest.length : 0;
            for (const [index, place] of places.entries()) {
                const one = closest[index];
                if (one) place.set(one.x, one.y, one.radius * reach.value, one.part);
                else place.set(0, 0, 1, 0);
            }
            const [first] = closest;
            if (first)
                glaze.value.copy(
                    getGlaze(
                        first.color,
                        MIDDLE.brighter * strength.value,
                        MIDDLE.leans * warmth.value,
                    ),
                );
        },
    };
}
