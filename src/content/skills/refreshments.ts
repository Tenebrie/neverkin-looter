import type { BuffDef } from '../../sim/api.ts';
import { defineMonsterSkill } from '../defineSkill.ts';

/** Someone nearby was hurt not long ago, and could use a drink. */
export const askedFor: BuffDef = { seconds: 4 };

/** How far ahead of its user the tin comes to lie, and for how long it rolls there. */
const ROLLS = { distance: 2, seconds: 0.45 };
/** Where the tin comes out, ahead of its middle. */
const SLOT = 0.5;
/** Half as wide as a tin is long. */
const TIN = 0.2;

/**
 * Not an attack: its eye shuts, something clunks, and a tin rolls out in front of it, for whoever gets there first.
 * A user has only one tin lying around.
 */
export const refreshments = defineMonsterSkill({
    theme: { hot: 0xf4ffe6, main: 0xb8f08a, deep: 0x2f5a2a },
    // It hurts nobody, so nothing warns of it but its eye.
    vfx: { flight: 'tin', pose: 'vend', sound: 'treat', isSudden: true },

    windup: 1,
    recovery: 0.6,
    cooldown: 8,
    moveFactor: 0,
    area: { range: 12, arc: Math.PI * 2 },
    canUse: (self) => self.stacksOf('askedFor') > 0,
    async execute(ctx) {
        const { position, facing } = ctx.user;
        const ahead = (distance: number) => ({
            x: position.x + Math.cos(facing) * distance,
            y: position.y + Math.sin(facing) * distance,
        });
        const spot = ctx.getRollEnd(ahead(ROLLS.distance), TIN);
        await ctx.telegraph(spot, 0.4, ROLLS.seconds, { from: ahead(SLOT) });
        ctx.lay('tin', spot);
    },
});
