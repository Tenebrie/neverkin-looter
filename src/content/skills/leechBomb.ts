import type { Actor, SkillContext } from '../../sim/api.ts';
import { toRadians, definePlayerSkill } from '../defineSkill.ts';

const values = {
    drained: 0.8,
    /** The part of the drained health that heals the user. */
    healing: 0.5,
    damage: 1.4,
    radius: 2,
    /** Seconds until those drained explode. */
    delay: 1,
};

async function leech(ctx: SkillContext<typeof values>, target: Actor) {
    const { drained, healing, damage, radius, delay } = ctx.values;
    const hit = await ctx.damage(target, drained);
    if (!hit.landed) return;
    ctx.heal(ctx.user, hit.amount * healing);
    await ctx.telegraph(target, radius, delay);
    ctx.explode(target, radius, damage);
}

/** Drains everything around, then blows up whatever it drained. */
export const leechBomb = definePlayerSkill({
    name: 'Leech Bomb',
    description: ({ drained, healing, damage, delay }) =>
        `Drain ${drained} health from everyone around you, and heal for ${healing * 100}% of it. After ${delay} s, each of them explodes for ${damage} damage.`,
    icon:
        'M12 2 C15 7 18 10 18 14 A6 6 0 0 1 6 14 C6 10 9 7 12 2 Z ' +
        'M3 5 L6 7 L4.6 8.4 Z M21 5 L18 7 L19.4 8.4 Z M2 20 L5.6 18 L6.6 19.8 Z M22 20 L18.4 18 L17.4 19.8 Z',
    theme: { hot: 0xff9af0, main: 0xb41cff, deep: 0x4208a0 },
    vfx: { windup: 'area', charge: 'charge', cast: 'nova', link: 'leech', explosion: 'void' },

    scales: { drained: 'spell', damage: 'spell' },
    windup: 0.4,
    recovery: 0.4,
    cooldown: 8,
    moveFactor: 0.5,
    area: { range: 3, arc: toRadians(360) },
    hitsAllAround: true,
    values,
    async execute(ctx) {
        await Promise.all(
            ctx
                .targets({ by: 'body', damage: ctx.values.drained })
                .map((target) => leech(ctx, target)),
        );
    },
});
