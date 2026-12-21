import type { BuffDef } from '../../sim/api.ts';
import { defineItem } from '../defineItem.ts';

/** How near a dodge has to pass. */
const REACH = 0.9;
/** Static left on whoever it passes, for each of their health. Two passes make lightning. */
const SPARK = 0.13;

/** Can't be sparked by the same dodge twice. */
export const sparked: BuffDef = { seconds: 0.6 };

/** Rubber soles on a carpet of copper wire. Nobody knows where it all goes. */
export const staticSneakers = defineItem({
    name: 'Static Sneakers',
    wornOn: ['feet', 'hooves'],
    shape: ['#.', '##'],
    icon:
        'M4 4 L20 4 L21 26 L30 29 Q44 31 45 40 L45 43 L4 43 Z M3 44 L46 44 L46 47 L3 47 Z ' +
        'M14 9 L9 20 L13 20 L10 29 L17 17 L13 17 L16 9 Z',
    image: {
        alt:
            'A single worn high-top sneaker seen from the side, the toe pointing right. A thick cracked rubber ' +
            'sole and a faded canvas upper, stitched all over with a mesh of fine copper wire. Tiny blue-white ' +
            'sparks crackle between the wires.',
        style: 'facetedFantasy',
        seed: 1,
        size: 512,
    },
    stats: { armor: 1, staticResistance: 15 },
    effect: 'Dodging past enemies charges them with static. Twice is enough for lightning.',
    flavor: 'A courier wore these through the first storm after the Awakening, and delivered on time.',
    react: {
        update(ctx) {
            if (!ctx.isEvading()) return;
            for (const enemy of ctx.opponentsNear(ctx.wearer.position, REACH)) {
                if (ctx.stacksOf(enemy, 'sparked') > 0) continue;
                ctx.give(enemy, 'sparked');
                ctx.afflict(enemy, { static: ctx.maxHealthOf(enemy) * SPARK });
                ctx.show(enemy.position, 0.7, 'static', 'burst');
            }
        },
    },
});
