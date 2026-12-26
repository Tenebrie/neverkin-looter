import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between, CHEST } from '../stage.ts';

/** Sparks that fly on in the direction of the blow. */
export const createImpact =
    (stage: Stage): Effect =>
    (effect, { share }) => {
        const { theme } = effect;
        stage.burst('sparks', Math.ceil(13 * share), effect, {
            speed: [4, 14],
            up: [1, 6],
            color: () => rgb(Math.random() < 0.5 ? theme.hot : theme.main, between(1.8, 4.5)),
            life: [0.15, 0.45],
            size: [0.03, 0.065],
            spread: 1.5,
            height: CHEST,
            drag: 3.5,
            gravity: 14,
            stretch: 0.04,
        });
        stage.shake(effect, 0.035 * share);

        return ({ position, progress }) => {
            const glow = rgb(theme.main, share * (1 - progress) ** 2, 1.5);
            stage.glows.add([position.x, CHEST, position.y, 0.9 + progress], glow);
        };
    };

/** The same with a flash on whoever is hit, bright and short, as it may come several times a second. */
export const createBlow = (stage: Stage): Effect => {
    const impact = createImpact(stage);
    return (effect, start) => {
        const { theme, position, facing } = effect;
        const { share, seed } = start;
        const draw = impact(effect, start);
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        stage.flash(effect, 26 * share, 0.12, 5);
        stage.burst('shards', Math.ceil(5 * share), effect, {
            speed: [3, 8],
            up: [1, 5],
            color: () => rgb(theme.main, between(0.6, 1.2)),
            life: [0.25, 0.5],
            size: [0.05, 0.11],
            spread: 2,
            height: CHEST,
            drag: 3,
            gravity: 12,
        });
        // On the side that the blow came from, so that the body doesn't hide it.
        const at = {
            x: position.x - Math.cos(facing) * 0.35,
            y: position.y - Math.sin(facing) * 0.35,
        };
        return (view, seconds) => {
            draw?.(view, seconds);
            const { progress } = view;
            const left = Math.max(0, 1 - progress * 1.6) ** 2;
            stage.glows.add(
                [at.x, CHEST + 0.2, at.y, 0.7 + progress * 0.8],
                rgb(theme.hot, 1.5 * left * share),
            );
            stage.rings.add([at.x, at.y, 1, 0], [progress, seed, 1.2 * share, 0], hot, main);
        };
    };
};
