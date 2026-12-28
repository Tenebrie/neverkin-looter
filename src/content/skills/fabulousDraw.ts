import type { BuffDef } from '../../sim/api.ts';
import { defineWeaponSkill } from '../defineWeaponSkill.ts';
import {
    CARD_THEME,
    applyCard,
    CARD_VARIANTS,
    drawNextCard,
    getNextCard,
    HAND_SIZE,
    NEXT_CARD_COLORS,
} from '../tarotCards.ts';

const LIGHTS = 2;

/** How many light attacks she has made in a row. Hidden, as her weapon already shows it. */
export const drawing: BuffDef = { seconds: 1.8, maxStacks: LIGHTS };

/** Draws a card so fabulously that it hurts, with whatever is in her hands, and all the more because of what is on it. */
export const fabulousDraw = defineWeaponSkill('fabulousDraw', 'tarotDeck', {
    name: 'Fabulous Draw',
    description: ({ tower, blast }) =>
        `Your next card is in the attack. Hit someone to draw it.\nThe Tower explodes for ${tower} damage. [[Death]] leaves enemies Withered. The Moon leaves them Slowed.\nA [[Heavy Attack]] also sets the card off, for ${blast} damage to everyone near it.\nWith ${HAND_SIZE} cards in your hand there is no next one, so spend them.`,
    icon: 'M3 16 L8 4 L13 6 L8 18 Z M10 18 L14.5 6.5 L19 9 L13 20 Z M15.5 20 L20 10.5 L22.5 13 L18 21 Z',
    theme: CARD_THEME,
    vfx: { withBuff: NEXT_CARD_COLORS, variants: CARD_VARIANTS },
    category: 'basic',

    scales: { damage: 'weapon', tower: 'spell', blast: 'spell' },
    adds: { blast: { attack: 0.1 } },
    pace: { windup: 0.3, recovery: 0.32 },
    combo: { lights: LIGHTS, buff: 'drawing' },
    values: { damage: 0.56, tower: 0.1, blast: 0.2, radius: 2, blastRadius: 2.4 },
    onHit(ctx, { targets, at, isFirst, isHeavy, reach }) {
        const card = getNextCard(ctx);
        if (!card) return;
        const { tower, blast, radius, blastRadius } = ctx.values;
        for (const target of targets) {
            applyCard(ctx, card, target);
            if (card !== 'tower' && !isHeavy) ctx.show(target.position, 0.8, { variant: card });
        }
        if (!isFirst) return;
        drawNextCard(ctx, card);
        const ofTower = card === 'tower' ? tower : 0;
        if (isHeavy)
            void ctx.explode(at, blastRadius, blast + ofTower, { variant: card }).then((hits) => {
                const landed = hits.flatMap((hit) => (hit.landed ? [hit.target] : []));
                for (const target of reach(landed)) applyCard(ctx, card, target);
            });
        else if (ofTower > 0) void ctx.explode(at, radius, ofTower, { variant: card });
    },
});
