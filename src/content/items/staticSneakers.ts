import type { BuffDef } from '../../sim/api.ts';
import { defineItem } from '../defineItem.ts';
import { FEET_SPEED } from '../feetSpeed.ts';

/** How near a dodge has to pass. */
const REACH = 0.9;

/** Can't be sparked by the same dodge twice. */
export const sparked: BuffDef = { seconds: 0.6 };

/** Rubber soles on a carpet of copper wire. Nobody knows where it all goes. */
export const staticSneakers = defineItem({
    name: 'Static Sneakers',
    wornOn: ['feet', 'hooves'],
    shape: ['##', '##'],
    // As a unique, among uniques.
    drop: 1,
    wornModel: { name: 'sneakers', color: 0x54606e, trim: 0xa9a294 },
    icon:
        'M4 4 L20 4 L21 26 L30 29 Q44 31 45 40 L45 43 L4 43 Z M3 44 L46 44 L46 47 L3 47 Z ' +
        'M14 9 L9 20 L13 20 L10 29 L17 17 L13 17 L16 9 Z',
    image: {
        alt: 'A pair of worn high-top sneakers. Thick cracked rubber soles and faded canvas uppers, stitched all over with a mesh of fine copper wire. Tiny blue-white sparks crackle between the wires.',
        style: 'facetedFantasy',
        seed: 13,
        size: 512,
    },
    stats: { movementSpeed: FEET_SPEED, staticResistance: 15 },
    effect: 'Dodging past enemies leaves Static Buildup on them, as much as a static hit of yours.',
    flavor: 'A courier wore these through the first storm after the Awakening, and delivered on time.',
    hint: 'Get out of the way, and leave a shock behind.',
    react: {
        update(ctx) {
            if (!ctx.isEvading()) return;
            for (const enemy of ctx.opponentsNear(ctx.wearer.position, REACH)) {
                if (ctx.stacksOf(enemy, 'sparked') > 0) continue;
                ctx.give(enemy, 'sparked');
                // Static goes by who deals it, not by how much.
                ctx.afflict(enemy, { static: 1 });
                ctx.show(enemy.position, 0.7, 'static', 'burst');
            }
        },
    },
});
