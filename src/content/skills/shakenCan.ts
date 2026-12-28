import type { Vec2 } from '../../sim/api.ts';
import { defineWarnedAttack, toRadians } from '../defineSkill.ts';
import { getWarnedDamage } from '../warnedAttacks.ts';

/** How far in front of someone it stops, so that they decide whether to walk into it. */
const SHORT = 1.5;
/** Half as wide as a tin is long. */
const CAN = 0.2;
/** Where it comes out, ahead of its user's middle. */
const SLOT = 0.5;
/** How close to its middle feet have to be to kick it. */
const KICK_REACH = 0.3;

const FIZZ = { hot: 0xfff6e0, main: 0xffb347, deep: 0x8a3a10 };

/** From one place towards another, but only this far. */
function goTowards(from: Vec2, to: Vec2, distance: number): Vec2 {
    const [x, y] = [to.x - from.x, to.y - from.y];
    const part = distance / Math.max(0.01, Math.hypot(x, y));
    return { x: from.x + x * part, y: from.y + y * part };
}

/**
 * Rolls a can that somebody has shaken up to someone's feet, where it hisses and bursts. Whoever walks into it first kicks
 * it away, and then it sends the user's own friends flying instead. Where it can't roll, such as over water, it is tossed.
 */
export const shakenCan = defineWarnedAttack({
    theme: FIZZ,
    vfx: {
        flight: 'tin',
        explosion: 'geyser',
        pose: 'spit',
        // Only where it lies is dangerous.
        variants: {
            rolls: { isSudden: true },
            tossed: { isSudden: true, flight: 'tossedTin' },
            kicked: { isSudden: true },
        },
    },

    windup: 0.3,
    recovery: 0.6,
    cooldown: 3.2,
    moveFactor: 0.2,
    area: { range: 9.5, arc: toRadians(60) },
    aims: 'spot',
    values: {
        damage: getWarnedDamage(0.9, { inPassing: true }),
        radius: 1.8,
        roll: 0.55,
        fuse: 0.9,
        kick: 4.5,
        shove: 2.2,
    },
    async execute(ctx) {
        const { damage, radius, roll, fuse, kick, shove } = ctx.values;
        const start = { ...ctx.user.position };
        const away = Math.hypot(ctx.aim.x - start.x, ctx.aim.y - start.y);
        const slot = goTowards(start, ctx.aim, SLOT);
        const wanted = goTowards(start, ctx.aim, Math.max(SLOT, away - SHORT));
        const end = ctx.getRollEnd(wanted, CAN);
        // Over water and railings it is tossed, right to someone, as what is short of them may be the water.
        const isBlocked = Math.hypot(end.x - wanted.x, end.y - wanted.y) > CAN;
        const spot = isBlocked ? { ...ctx.aim } : end;
        const variant = isBlocked ? 'tossed' : 'rolls';
        await ctx.telegraph(spot, radius, roll, { from: slot, variant });

        let isOver = false;
        void ctx.telegraph(spot, radius, fuse, { from: spot, replaces: true }).then(() => {
            isOver = true;
        });
        // Someone may be standing there already, who hasn't kicked anything.
        const stoodThere = new Set(ctx.opponents(spot, KICK_REACH).map(({ id }) => id));
        while (!isOver) {
            const touching = ctx.opponents(spot, KICK_REACH);
            const kicker = touching.find(({ id }) => !stoodThere.has(id));
            if (kicker) {
                const far = Math.hypot(spot.x - kicker.position.x, spot.y - kicker.position.y);
                const to = goTowards(kicker.position, spot, far + kick);
                const end = ctx.getRollEnd(to, CAN, spot);
                const how = { from: spot, variant: 'kicked', replaces: true };
                await ctx.telegraph(end, radius, roll, how);
                ctx.show(end, radius);
                for (const friend of ctx.friends(end, radius)) {
                    const { position } = friend;
                    const to = goTowards(end, position, shove);
                    ctx.push(friend, { x: to.x - end.x, y: to.y - end.y }, 0.3);
                }
                return;
            }
            // Whoever has left can come back and kick it.
            for (const id of stoodThere)
                if (!touching.some((one) => one.id === id)) stoodThere.delete(id);
            await ctx.wait(0);
        }
        ctx.explode(spot, radius, damage);
    },
});
