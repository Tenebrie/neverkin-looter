import type { BuffDef } from '../../../sim/api.ts';
import { defineWarnedAttack } from '../../defineSkill.ts';
import { getWarnedDamage } from '../../warnedAttacks.ts';

// What is left of someone's patience, and then of their shopping.

export const clearanceBuffs: Record<'fedUp' | 'emptyHanded', BuffDef> = {
    /** It has had enough, and is about to say so. Without a name, as nobody sees it before it does. */
    fedUp: {},
    /** It has let go of everything: much lighter on its stand, and with nothing left to hit with. */
    emptyHanded: { moveFactor: 1.33, damageDealt: 0.67, vfx: { body: 'emptied' } },
};

/**
 * Both arms up, and then once around, with everything flying. It takes someone who is fed up, which it ends, so that
 * it happens once. Whoever is stopped on the way still has their bags, and tries again.
 */
export const everythingMustGo = defineWarnedAttack({
    // What it carried, in its colours.
    theme: { hot: 0xb08458, main: 0x6d6844, deep: 0x6b3c30 },
    vfx: {
        windup: 'area',
        cast: 'custom',
        pose: 'throwAway',
        sound: 'strewn',
        strike: { material: 'blunt' },
    },

    windup: 0.9,
    recovery: 0.8,
    moveFactor: 0,
    area: { range: 3, arc: Math.PI * 2 },
    hitsAllAround: true,
    values: { damage: getWarnedDamage(0.9) },
    canUse: (self) => self.stacksOf('fedUp') > 0,
    execute(ctx) {
        for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage);
        // Only after that, as it hits with all of it.
        ctx.takeFrom(ctx.user, 'fedUp');
        ctx.give(ctx.user, 'emptyHanded');
    },
});
