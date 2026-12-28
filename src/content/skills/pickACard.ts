import { flyOn } from '../straightFlight.ts';
import { shadeTheme } from '../shadeTheme.ts';
import { CARD_THEME, applyCard, CARD_THEMES, CARD_VARIANTS, takeCard } from '../tarotCards.ts';
import type { Card } from '../tarotCards.ts';
import { CAST_PACE, definePlayerSkill, toRadians } from '../defineSkill.ts';
import { toVector } from '../direction.ts';

/** From left to right, always the same, so that one learns to aim for the one that one wants. */
const FAN: readonly Card[] = ['tower', 'death', 'moon'];
/** Between two cards. */
const APART = toRadians(11);
/** Seconds that a card flies to the end of its range, as the `thrownCard` effect draws it. */
const FLIGHT = 0.35;
/** Between two looks at what they touch, in seconds. */
const STEP = 1 / 60;

/** Three cards in a fan, of which she gets to keep the one that somebody picks with their face. */
export const pickACard = definePlayerSkill({
    name: 'Pick a Card',
    description: ({ damage, tower }) =>
        `Throw The Tower, [[Death]] and The Moon in a fan, always from left to right, for ${damage} damage each. You draw the first one that hits.\nThe Tower explodes for ${tower} damage. Death leaves enemies Withered. The Moon leaves them Slowed.`,
    icon: 'M1.5 9.5 L6.5 7 L10 17.5 L5 20 Z M9 3 L15 3 L15 14 L9 14 Z M17.5 7 L22.5 9.5 L19 20 L14 17.5 Z M12 15.5 L14 20 L12 23 L10 20 Z',
    theme: shadeTheme(CARD_THEME, { hue: -7, light: 0.03 }),
    vfx: {
        ...{ cast: 'thrownCard', castLands: true, pose: 'deal' },
        castFan: FAN.map((card) => CARD_THEMES[card]),
        variants: CARD_VARIANTS,
    },
    category: 'basic',

    scales: { damage: 'spell', tower: 'spell' },
    adds: { damage: { attack: 0.3 } },
    windup: 0.3,
    recovery: 0.36,
    moveFactor: CAST_PACE,
    area: { range: 9.5, arc: APART * 2 },
    values: { damage: 0.25, tower: 0.1, radius: 1.5, width: 0.35 },
    outlivesUser: true,
    async execute(ctx) {
        const { damage, tower, radius, width } = ctx.values;
        const { facing } = ctx.user;
        const start = { ...ctx.user.position };
        const hits = { by: 'projectile', damage, pierces: false } as const;
        const flying = FAN.map((card, index) => ({ card, angle: facing + (index - 1) * APART }));
        const met = new Set<number>();
        let isDrawn = false;
        for (
            let flown = width, before = width;
            flown <= ctx.range;
            flown = flyOn(flown, (ctx.range / FLIGHT) * STEP, ctx.range)
        ) {
            // Close to her they touch the same ones, and then the card that goes straightest at someone hits.
            const touched = flying.flatMap(({ card, angle }) => {
                const [from, at] = [before, flown].map((far) => {
                    const way = toVector(angle, far);
                    return { x: start.x + way.x, y: start.y + way.y };
                });
                if (!from || !at) return [];
                const target = ctx
                    .opponents(at, width, { from, hits })
                    .find(({ id }) => !met.has(id));
                if (!target) return [];
                const [x, y] = [target.position.x - start.x, target.position.y - start.y];
                const aside = Math.abs(x * Math.sin(angle) - y * Math.cos(angle));
                return [{ card, target, aside }];
            });
            before = flown;
            for (const { card, target } of touched.toSorted((a, b) => a.aside - b.aside)) {
                if (met.has(target.id) || !flying.some((one) => one.card === card)) continue;
                met.add(target.id);
                flying.splice(
                    flying.findIndex((one) => one.card === card),
                    1,
                );
                if (!isDrawn) takeCard(ctx, card);
                isDrawn = true;
                void ctx.damage(target, damage, { direct: true });
                applyCard(ctx, card, target);
                if (card === 'tower')
                    void ctx.explode(target.position, radius, tower, { variant: card });
                else ctx.show(target.position, 0.8, { variant: card });
            }
            if (flying.length === 0 || ctx.hasReachedAlly()) return;
            await ctx.wait(STEP);
        }
    },
});
