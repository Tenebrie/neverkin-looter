import * as THREE from 'three/webgpu';
import {
    abs,
    Fn,
    If,
    materialColor,
    mix,
    modelScale,
    mx_fractal_noise_float,
    mx_noise_float,
    normalView,
    normalWorld,
    positionGeometry,
    positionViewDirection,
    positionWorld,
    sin,
    struct,
    uniform,
    vec3,
} from 'three/tsl';
import type { BodyCoat, CoatView } from '../renderer.ts';
import { ramp } from './colorRamp.ts';

type Value = THREE.Node<'float'>;

/** The number of each in what a material keeps. */
const PLACES = { embers: 0, frost: 1, veins: 2, blood: 3 } as const satisfies Record<
    BodyCoat,
    number
>;
const COATS = Object.keys(PLACES) as BodyCoat[];

/** Seconds for most of a coat to come, and to go. */
const EASE = { in: 0.12, out: 0.3 };

/** What a material keeps in its `userData`: how much there is of each coat, and where the body stands and how tall it is. */
interface Coated {
    coats: THREE.Vector4;
    stand: THREE.Vector4;
}
const NOTHING: Coated = { coats: new THREE.Vector4(), stand: new THREE.Vector4(0, 1, 0, 0) };

const readCoated = (material: THREE.Material | null | undefined): Coated =>
    (material?.userData['coated'] as Coated | undefined) ?? NOTHING;

// One node for all of them, which reads the material that is being drawn. With nodes of its own for each, three.js
// would prepare the shader anew for every monster.
const coats = uniform(new THREE.Vector4()).onObjectUpdate(
    ({ material }) => readCoated(material).coats,
);
const stand = uniform(new THREE.Vector4()).onObjectUpdate(
    ({ material }) => readCoated(material).stand,
);
const time = uniform(0);
/** The colours of each, which are those of what gives it. */
const themes = Object.fromEntries(
    COATS.map((name) => [
        name,
        { hot: uniform(new THREE.Color()), main: uniform(new THREE.Color()) },
    ]),
) as Record<BodyCoat, Record<'hot' | 'main', THREE.UniformNode<'color', THREE.Color>>>;

const CoatResult = struct({ paint: 'vec3', cover: 'float', light: 'vec3' });

/**
 * What lies on a body: `paint` covers it as far as `cover` says, and `light` comes from within. Its patterns stick to
 * the body as it moves.
 */
const coat = Fn(() => {
    const paint = vec3(0).toVar();
    const cover = vec3(0).x.toVar();
    const light = vec3(0).toVar();
    If(coats.x.add(coats.y).add(coats.z).add(coats.w).greaterThan(0.004), () => {
        const at = positionGeometry.mul(modelScale).toVar();
        // 0 at the feet, 1 at the top.
        const up = positionWorld.y.sub(stand.x).div(stand.y).clamp(0, 1).toVar();
        const rim = normalView.dot(positionViewDirection).abs().oneMinus().toVar();
        /**
         * Draws one coat, if there is any of it. The first and the last of it are faint, whatever `draw` does with them, so
         * that none can begin or end all of a sudden.
         */
        const wear = (
            amount: Value,
            draw: (
                lay: (much: Value, color: THREE.Node<'vec3'>) => void,
                shine: (color: THREE.Node<'vec3'>) => void,
            ) => void,
        ) =>
            If(amount.greaterThan(0.004), () => {
                const there = ramp(0.004, 0.22, amount).toVar();
                draw(
                    (much, color) => {
                        const covers = much.mul(there);
                        paint.assign(mix(paint, color, covers));
                        cover.assign(cover.oneMinus().mul(covers.oneMinus()).oneMinus());
                    },
                    (color) => light.addAssign(color.mul(there)),
                );
            });

        wear(coats.x, (lay, shine) => {
            const { hot, main } = themes.embers;
            const heat = coats.x;
            // Coals that glow up and dim again, slowly, in skin that has darkened around them.
            const rising = at.mul(2.7).sub(vec3(0, time.mul(0.16), 0));
            const coal = mx_fractal_noise_float(rising, 3).toVar();
            const reach = ramp(
                -0.3,
                0.6,
                heat.mul(1.15).sub(up.mul(0.6)).add(coal.mul(0.5)),
            ).toVar();
            const breath = sin(time.mul(1.3).add(coal.mul(5)).add(up.mul(4)))
                .mul(0.18)
                .add(0.82);
            const glow = ramp(-0.12, 0.62, coal).mul(reach).mul(breath).toVar();
            lay(reach.mul(glow.oneMinus()).mul(0.42), vec3(0.04, 0.022, 0.016));
            shine(mix(main, hot, glow.mul(glow).mul(0.5)).mul(glow.mul(glow)).mul(1.25));
            // The light of the flames, from below and around.
            shine(
                main
                    .mul(
                        up
                            .oneMinus()
                            .max(0)
                            .pow(1.6)
                            .mul(0.2)
                            .add(rim.mul(rim).mul(0.3))
                            .mul(heat.mul(0.6).add(0.4)),
                    )
                    .mul(ramp(0, 0.1, heat)),
            );
        });

        wear(coats.w, (lay, shine) => {
            const { main } = themes.blood;
            // Runs down in a few thin streaks, slowly.
            const flat = vec3(at.x.mul(8), at.y.mul(0.9).add(time.mul(0.12)), at.z.mul(8));
            const streak = mx_noise_float(flat).add(
                mx_noise_float(at.mul(9).add(vec3(0, time.mul(0.12), 0))).mul(0.12),
            );
            const run = ramp(
                0.26,
                0.52,
                streak.add(coats.w.mul(0.17)).sub(ramp(0.6, 0.95, up).mul(0.5)),
            ).toVar();
            lay(run.mul(0.88), main.mul(0.42));
            shine(main.mul(run).mul(rim.mul(0.35).add(0.07)));
        });

        wear(coats.z, (lay, shine) => {
            const { hot, main } = themes.veins;
            const bent = at.mul(2.3).add(mx_noise_float(at.mul(4)).mul(0.4));
            // Only in places, and thicker in some than in others, as they grow out from there.
            const patch = mx_noise_float(at.mul(1.9).add(4)).mul(0.6).add(0.5);
            const spread = ramp(-0.05, 0.55, coats.z.mul(0.9).add(0.2).sub(patch)).toVar();
            const line = (noise: Value, thin: number) =>
                abs(noise).mul(spread.mul(-0.5).add(1).mul(thin)).negate().exp();
            const lines = line(mx_noise_float(bent), 26)
                .add(line(mx_noise_float(bent.mul(2.3).add(9)), 30).mul(0.45))
                .mul(spread)
                .toVar();
            // Something moves along them.
            const flow = sin(time.mul(1.3).sub(at.y.mul(5)).add(at.x.mul(3)))
                .mul(0.3)
                .add(0.7);
            lay(spread.mul(0.38), main.mul(0.16));
            shine(
                mix(main, hot, lines.mul(lines).mul(0.2)).mul(
                    lines.mul(flow).mul(0.55).add(rim.mul(rim).mul(spread).mul(0.2)),
                ),
            );
        });

        wear(coats.y, (lay, shine) => {
            const { hot, main } = themes.frost;
            const grain = mx_fractal_noise_float(at.mul(5), 3).toVar();
            const fine = mx_noise_float(at.mul(26)).toVar();
            // From the feet, the edges and whatever faces up, until all of it is white.
            const grown = coats.y
                .mul(1.7)
                .sub(up.mul(0.6))
                .add(rim.mul(0.4))
                .add(normalWorld.y.max(0).mul(0.22))
                .add(grain.mul(0.6))
                .add(fine.mul(0.12))
                .sub(0.5);
            const frost = ramp(0, 0.8, grown).toVar();
            const thick = ramp(0.35, 1.1, grown.add(fine.mul(0.25)));
            lay(frost.mul(0.78), mix(main, hot, thick.mul(0.6).add(0.3)).mul(0.6));
            shine(
                mix(main, hot, thick.mul(0.6))
                    .mul(frost)
                    .mul(rim.mul(rim).mul(0.5).add(thick.mul(0.1)).add(0.05)),
            );
        });
    });
    return CoatResult(paint, cover, light);
})();

const paint = coat.get('paint') as THREE.Node<'vec3'>;
const cover = coat.get('cover') as THREE.Node<'float'>;

/** What is lit instead of the body itself where something lies on it, given what the body is. */
export const coverSurface = (body: THREE.Node<'vec3'>): THREE.Node<'vec3'> =>
    mix(body, paint, cover);

/** What lies on a body and shines by itself. */
export const coatLight = coat.get('light') as THREE.Node<'vec3'>;

const covered = materialColor.mul(cover.oneMinus());

/** Lets a material of a body show what lies on it, see `createBodyCoats`. `glow` has to use `coverSurface`. */
export function allowCoats(material: THREE.MeshStandardNodeMaterial): void {
    material.userData['coated'] = {
        coats: new THREE.Vector4(),
        stand: new THREE.Vector4(0, 1, 0, 0),
    } satisfies Coated;
    material.colorNode = covered;
}

export type CoatAmounts = [number, number, number, number];
export const createCoatAmounts = (): CoatAmounts => [0, 0, 0, 0];

/** To be called once a frame, before any `coatBody`. */
export function advanceCoats(clock: number): void {
    time.value = clock;
}

/**
 * Puts on a body what its statuses leave there. It comes and goes smoothly, for which `amounts` belongs to that body
 * and is changed. `foot` is how high it stands.
 */
export function coatBody(
    materials: readonly THREE.Material[],
    amounts: CoatAmounts,
    wanted: Partial<Record<BodyCoat, CoatView>>,
    { foot, height }: { foot: number; height: number },
    seconds: number,
): void {
    for (const name of COATS) {
        const place = PLACES[name];
        const view = wanted[name];
        const to = view?.strength ?? 0;
        amounts[place] = approach(amounts[place], to, seconds);
        if (!view) continue;
        themes[name].hot.value.setHex(view.theme.hot);
        themes[name].main.value.setHex(view.theme.main);
    }
    for (const material of materials) {
        const { coats: worn, stand: stands } = readCoated(material);
        if (worn === NOTHING.coats) continue;
        worn.fromArray(amounts);
        stands.set(foot, height, 0, 0);
    }
}

/** One step closer, and there in the end. */
export function approach(from: number, to: number, seconds: number): number {
    const next = to + (from - to) * Math.exp(-seconds / (to > from ? EASE.in : EASE.out));
    return Math.abs(next - to) < 0.004 ? to : next;
}
