import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';

const DUST = 0x9c8a70;
/** Between two handfuls of leaves, in world units. */
const SPACING = 0.45;
/** The part of the leap after which she is back on the ground. */
const LANDED = 0.82;

/** Leaves swirl up where she pushes off, stream behind her, and scatter in a ring where she lands. */
export const createLeap =
    (stage: Stage): Effect =>
    (effect, { seed }) => {
        const { theme } = effect;
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const leaf = () => rgb(Math.random() < 0.3 ? theme.hot : theme.main, between(0.55, 1));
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
        stage.burst('leaves', 40, pushOff, {
            speed: [2, 8],
            up: [2, 7],
            color: leaf,
            life: [0.5, 1.1],
            size: [0.05, 0.12],
            spread: 2.4,
            height: 0.3,
            drag: 2.8,
            gravity: 2.5,
            swirl: 2,
        });
        stage.flash(effect, 40, 0.25, 7);

        let last = pushOff.position;
        let landing: { x: number; y: number; progress: number } | undefined;
        return ({ position, facing, progress }) => {
            const { x, y } = position;
            if (!landing && Math.hypot(x - last.x, y - last.y) >= SPACING) {
                const behind = { position, facing: Math.atan2(last.y - y, last.x - x) };
                last = { x, y };
                stage.burst('leaves', 7, behind, {
                    speed: [0.5, 3],
                    up: [-0.5, 1.5],
                    color: leaf,
                    life: [0.5, 1],
                    size: [0.05, 0.11],
                    from: 0.4,
                    height: between(0.5, 1.6),
                    drag: 2,
                    gravity: 1.2,
                    swirl: 3,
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
                stage.burst(
                    'leaves',
                    26,
                    { position, facing },
                    {
                        speed: [2, 6],
                        up: [1.5, 4],
                        color: leaf,
                        life: [0.4, 0.8],
                        size: [0.06, 0.13],
                        height: 0.2,
                        drag: 2,
                        gravity: 2.5,
                    },
                );
            }
            if (landing) {
                const spread = (progress - landing.progress) / (1 - landing.progress);
                stage.rings.add([landing.x, landing.y, 1.7, 0], [spread, seed, 1.2, 0], hot, main);
            }
        };
    };
