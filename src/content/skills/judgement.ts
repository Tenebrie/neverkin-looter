import type { BuffDef } from '../../sim/api.ts';
import { defineWeaponSkill } from '../defineWeaponSkill.ts';
import { ARCANA_THEME, pullOutCards } from '../tarotCards.ts';
import { VERDICT } from './verdict.ts';

const SECONDS = 6;
/** The share of the cooldown that comes back if she hits nobody. */
const BACK_ON_MISS = 0.75;

/** Not a condition itself, so that it is a mark for one, however many share their conditions. */
export const judged: BuffDef = {
    name: 'Judged',
    icon: 'M8.14 6.17 L17.33 15.36 L21.86 10.83 L12.67 1.64 Z M11.68 9.7 L3.47 17.9 L5.6 20.03 L13.8 11.82 Z',
    description: `Explodes on death or after ${SECONDS} s, and every card that hit them meanwhile goes off once more`,
    theme: ARCANA_THEME,
    vfx: { mark: 'verdict' },
    seconds: SECONDS,
    burstsInto: 'verdict',
};

/** Passes judgement on one enemy with whatever is in her hands, which explodes sooner or later. */
export const judgement = defineWeaponSkill('judgement', 'tarotDeck', {
    name: 'Judgement',
    description: ({ blast }) =>
        `The first enemy hit is Judged, or of several the one closest to the cursor. On death or after ${SECONDS} s, they explode for ${blast} damage, and every card that hit them meanwhile goes off once more.\nRestore ${BACK_ON_MISS * 100}% of the cooldown if it hits no enemies.`,
    // Scales.
    icon: 'M11 2 L13 2 L13 5 L20 6.5 L23 14 A4 4 0 0 1 15 14 L18 8 L13 7 L13 19 L17 21 L7 21 L11 19 L11 7 L6 8 L9 14 A4 4 0 0 1 1 14 L4 6.5 L11 5 Z',
    styles: {
        // They hang from a sword that points down.
        swing: {
            icon: 'M11 0.5 L13 0.5 L13 4 L20.5 5 L23.5 13 A4 4 0 0 1 15.5 13 L18.3 6.9 L13.9 6.4 L13.9 19 L12 23.5 L10.1 19 L10.1 6.4 L5.7 6.9 L8.5 13 A4 4 0 0 1 0.5 13 L3.5 5 L11 4 Z',
        },
        // They hang from a thin blade that points up, above its round guard.
        thrust: {
            icon: 'M12 0.5 L12.8 3.5 L12.8 5 L20 6 L23 12.5 A3.8 3.8 0 0 1 15.4 12.5 L18 7.8 L12.8 7 L12.8 16 L16.5 16 A4.5 4 0 0 1 13 19.8 L13 23.5 L11 23.5 L11 19.8 A4.5 4 0 0 1 7.5 16 L11.2 16 L11.2 7 L6 7.8 L8.6 12.5 A3.8 3.8 0 0 1 1 12.5 L4 6 L11.2 5 L11.2 3.5 Z',
        },
    },
    theme: ARCANA_THEME,
    vfx: { variants: { judged: { explosion: 'pop' } } },
    category: 'offense',

    scales: { damage: 'weapon', blast: 'spell' },
    pace: { windup: 0.3, recovery: 0.4 },
    combo: 'heavy',
    // It did hit whoever was closest to the cursor before, so it forgives a lot.
    margin: 1.2,
    cooldown: { seconds: 8, backOnMiss: BACK_ON_MISS },
    values: { damage: 2.1, blast: VERDICT.blast },
    onHit(ctx, { targets, isFirst }) {
        if (!isFirst) return;
        const measure = ({ position }: (typeof targets)[number]) =>
            Math.hypot(position.x - ctx.aim.x, position.y - ctx.aim.y);
        const [target] = targets
            .filter(({ health }) => health > 0)
            .toSorted((one, other) => measure(one) - measure(other));
        if (!target) return;
        pullOutCards(ctx, target);
        ctx.give(target, 'judged');
        ctx.show(target.position, 1, { variant: 'judged' });
    },
});
