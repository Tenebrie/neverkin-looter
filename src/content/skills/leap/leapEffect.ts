import { rgb } from '../../../client/render/three/instances.ts';
import { between } from '../../../client/render/three/stage.ts';
import type { SkillEffect } from '../../../client/render/three/skillEffects.ts';
import type { Shade } from '../../shadeTheme.ts';
import { shadeTheme } from '../../shadeTheme.ts';

const DUST = 0x9c8a70;
/** Between two handfuls of leaves, in world units. */
const SPACING = 0.45;
/** The part of the leap after which she is back on the ground. */
const LANDED = 0.7;

/** Fresh ones, by how they differ from the colour of whoever leaps. */
const FRESH: readonly Shade[] = [
    { hue: -4, light: -0.06 },
    { hue: -14, light: -0.05 },
    { light: -0.2 },
];
/** Some that have been lying for a while are the gold of autumn, whatever they were. */
const OLD = [0xd9b23c, 0xc97b2e] as const;
/** Leaves that were lying there: they lift a little, float, and come down again. More of a wobble would make them race. */
const FLOAT = { life: [0.8, 1.5], drag: 2.6, gravity: 1.5, swirl: 0.25 } as const;

/** Out of one pile of leaves and into another: they puff up around her at both ends, and a few drop from her hooves. */
export const leapEffect: SkillEffect = {
    /** Its first part follows whoever leaps, and the rest is their landing. */
    seconds: 0.72,
    kind: 'motion',
    create:
        ({ stage }) =>
        (effect, { seed }) => {
            const { theme } = effect;
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const leaves = [...FRESH.map((shade) => shadeTheme(theme, shade).main), ...OLD];
            const leaf = () =>
                rgb(leaves[Math.floor(Math.random() * leaves.length)]!, between(0.6, 1.1));
            const pushOff = { position: { ...effect.position }, facing: effect.facing + Math.PI };
            stage.burst('smoke', 12, pushOff, {
                speed: [1, 5],
                up: [0.2, 1.2],
                color: () => rgb(DUST, between(0.25, 0.45)),
                life: [0.35, 0.7],
                size: [0.3, 0.65],
                spread: 1.8,
                height: 0.15,
                drag: 4,
            });
            const puff = (position: { x: number; y: number }, count: number) =>
                stage.burst(
                    'leaves',
                    count,
                    { position, facing: 0 },
                    {
                        ...{ ...FLOAT, color: leaf, size: [0.09, 0.17] },
                        ...{ speed: [0.3, 2.2], up: [0.5, 2], from: 0.8, height: 0.1 },
                    },
                );
            puff(pushOff.position, 44);
            stage.flash(effect, 40, 0.25, 7);

            let last = pushOff.position;
            let landing: { x: number; y: number; progress: number } | undefined;
            return ({ position, facing, progress }) => {
                const { x, y } = position;
                if (!landing && Math.hypot(x - last.x, y - last.y) >= SPACING) {
                    const behind = { position, facing: Math.atan2(last.y - y, last.x - x) };
                    last = { x, y };
                    stage.burst('leaves', 2, behind, {
                        ...{ ...FLOAT, color: leaf, size: [0.08, 0.14] },
                        ...{ speed: [0.1, 0.6], up: [-0.2, 0.4], from: 0.3 },
                        height: between(0.4, 1),
                    });
                }
                if (!landing && progress >= LANDED) {
                    landing = { x, y, progress };
                    stage.shake({ position }, 0.12);
                    stage.burst(
                        'smoke',
                        10,
                        { position, facing },
                        {
                            speed: [2, 5],
                            up: [0.2, 0.8],
                            color: () => rgb(DUST, between(0.2, 0.4)),
                            life: [0.3, 0.6],
                            size: [0.3, 0.6],
                            height: 0.15,
                            drag: 4,
                        },
                    );
                    puff(position, 48);
                }
                if (landing) {
                    const spread = (progress - landing.progress) / (1 - landing.progress);
                    stage.rings.add(
                        [landing.x, landing.y, 1.7, 0],
                        [spread, seed, 1.2, 0],
                        hot,
                        main,
                    );
                }
            };
        },
};
