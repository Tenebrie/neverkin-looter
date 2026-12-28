import { ROLL_STOPS_AT } from '../../sim/api.ts';
import { defineWarnedAttack } from '../defineSkill.ts';
import { getWarnedDamage } from '../warnedAttacks.ts';

const LENGTH = 10;
/** In units per second. */
const SPEED = 12;
const ROLLS_FOR = LENGTH / SPEED;
/** Between two looks at what is in the way, in seconds. */
const STEP = 0.05;
/** Slower than this it has come to its end, in units per second. */
const STOPPED = 1;
/** What being run over deals. */
const BUMP = 9;
/** How far ahead it tips out whoever is in it. */
const TIPS_OUT = 1.4;

/**
 * Folds its legs onto its wheels and rolls down a lane. The first one in it is scooped up, taken along to the end and
 * tipped out there, unless they dodge out of it. Whatever stops it on the way makes it fall over: a wall, a push, or
 * something that has just got in its way. They are tipped out all the same.
 */
export const checkout = defineWarnedAttack({
    theme: { hot: 0xffe4d0, main: 0xff4a2c, deep: 0x7a1408 },
    vfx: {
        windup: 'area',
        pose: 'freewheel',
        ghosts: true,
        sound: 'rattle',
        strike: { material: 'blunt' },
        variants: { crash: { explosion: 'slam', sound: 'crash' } },
    },

    windup: 0.8,
    // Then it stands there for a moment, and unfolds its legs again.
    recovery: ROLLS_FOR + 0.55,
    cooldown: 7,
    moveFactor: 0,
    area: { range: LENGTH, width: 2 },
    aims: 'shot',
    leastDistance: 3.5,
    // Whoever is only run over gets away with a part of it.
    values: { bump: BUMP, damage: getWarnedDamage(0.8) - BUMP, touch: 0.7 },
    dealsInAll: ({ bump = 0, damage = 0 }) => bump + damage,
    carries: {
        by: 'dash',
        speed: (seconds) => (seconds < ROLLS_FOR ? SPEED : 0),
        steering: 'none',
    },
    async execute(ctx) {
        const { user, values } = ctx;
        const isBlocked = () =>
            ctx.getImpact() >= ROLL_STOPS_AT ||
            user.drag !== undefined ||
            ctx
                .friends(user.position, values.touch)
                .some(({ id, buffs }) => id !== user.id && 'inTheWay' in buffs);
        let hasFallen = false;
        do {
            await ctx.wait(STEP);
            if (!ctx.isInUse()) return;
            ctx.runOver(2, values.bump, { picksUp: true });
            hasFallen = isBlocked();
            // Thrown into the air, it lets go of whoever is in it, who gets away with a bump.
            if (!hasFallen && ctx.hasLostControl()) {
                ctx.endUse();
                return;
            }
        } while (!hasFallen && Math.hypot(user.velocity.x, user.velocity.y) > STOPPED);

        const ahead = {
            x: Math.cos(user.facing) * TIPS_OUT,
            y: Math.sin(user.facing) * TIPS_OUT,
        };
        for (const passenger of ctx.passengers()) {
            ctx.putDown(passenger, ahead);
            ctx.damage(passenger, values.damage, { direct: true });
        }
        if (!hasFallen) return;
        ctx.endUse();
        ctx.show(user.position, 1.3, { variant: 'crash' });
        ctx.give(user, 'toppled');
    },
});
