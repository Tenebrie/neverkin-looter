import { rgb } from '../../../client/render/three/instances.ts';
import { easeOut } from '../../../client/render/three/stage.ts';
import type { SkillEffect } from '../../../client/render/three/skillEffects.ts';

const COUNT = 7;
/** Seconds that the cards are there. Their stars stay for longer. */
const CARD_SECONDS = 0.45;

/** A fan of cards that opens along a wide sweep, the way that the hand goes, with stars behind the first and the last. */
export const stackTheDeckEffect: SkillEffect = {
    /** The cards are gone long before that, and their stars after a while. */
    seconds: 1.3,
    kind: 'strike',
    create:
        ({ stage, layStars }) =>
        (effect, { seed }) => {
            const { position, facing, arc, radius, theme } = effect;
            const { x, y } = position;
            const turn = stage.getSweep(effect);
            stage.flash(effect, 22, 0.25, 8);

            const [hot, main] = [rgb(theme.hot, 1.2), rgb(theme.main)];
            const trails = [COUNT - 1, 2].map((card) => ({
                card,
                draw: layStars({ theme, seed: seed + card }),
            }));
            let age = 0;
            return (_, seconds) => {
                age += seconds;
                const part = age / CARD_SECONDS;
                const opened = easeOut(Math.min(1, part * 1.8));
                const closing = Math.min(1, Math.max(0, part * 2.2 - 1.2));
                const place = (card: number) => {
                    // They start together at one side, and spread out behind the first.
                    const along = (opened * (card + 0.5)) / COUNT;
                    const angle = facing + (along - 0.5) * arc * turn;
                    const out = radius * (0.45 + 0.35 * opened) * (1 - closing * 0.4);
                    const at = [
                        x + Math.cos(angle) * out,
                        1.15 + Math.sin(along * Math.PI) * 0.35,
                        y + Math.sin(angle) * out,
                    ] as const;
                    return { at, angle };
                };
                for (const { card, draw } of trails)
                    draw(part < 0.6 ? place(card).at : undefined, seconds);
                if (closing >= 1) return;
                for (let card = 0; card < COUNT; card++) {
                    const { at, angle } = place(card);
                    stage.cards.add(
                        [...at, 0.75 * (1 - closing)],
                        [-0.9, -angle - Math.PI / 2, 0, 1.3],
                        hot,
                        main,
                    );
                    stage.glows.add([...at, 0.55], rgb(theme.main, 0.35 * (1 - closing)));
                }
            };
        },
};
