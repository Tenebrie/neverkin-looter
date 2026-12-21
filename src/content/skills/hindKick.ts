import type { BuffDef } from '../../sim/api.ts';
import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { toVector } from '../direction.ts';

const AIR_SECONDS = 1.2;
/** It hits a circle of this radius, whose middle is half as far ahead of her. So does its effect. */
const RADIUS = 3.4;
const THEME = { hot: 0xfff4dc, main: 0xd9a566, deep: 0x5a3818 };

/** Helpless until it lands. */
export const airborne: BuffDef = {
    name: 'Airborne',
    icon: 'M4 9.5 L12 1.5 L20 9.5 L20 13 L12 5 L4 13 Z M4 16.5 L12 8.5 L20 16.5 L20 20 L12 12 L4 20 Z M7 21.5 L17 21.5 L17 23 L7 23 Z',
    description: 'In the air.',
    theme: THEME,
    vfx: { lifts: true },
    seconds: AIR_SECONDS,
    stuns: true,
};

/** Turns around and kicks with both hind legs. Everyone flies the same way, so they stay together. */
export const hindKick = definePlayerSkill({
    name: 'Hind Kick',
    description: ({ damage, tear }) =>
        `Kick everyone around your hooves into the air for ${damage} damage, and interrupt their attacks. Kicking someone off a spear deals ${tear} more. Heavy enemies stay on the ground and move half as far, but lose stamina, and break when it runs out.`,
    // A cloven hoof from below, striking.
    icon:
        'M9.5 5 Q6.2 9.5 6.6 14.4 Q7.3 18.2 10.2 18.2 Q11.4 18 11.4 16 L11.4 8.6 Q11 6 9.5 5 Z ' +
        'M14.5 5 Q17.8 9.5 17.4 14.4 Q16.7 18.2 13.8 18.2 Q12.6 18 12.6 16 L12.6 8.6 Q13 6 14.5 5 Z ' +
        'M2 7 L4.6 8.4 L4 9.6 L1.4 8.2 Z M1 12.4 L4 12.4 L4 13.8 L1 13.8 Z ' +
        'M2 18.6 L4.6 17.2 L5.2 18.4 L2.6 19.8 Z M22 7 L19.4 8.4 L20 9.6 L22.6 8.2 Z ' +
        'M23 12.4 L20 12.4 L20 13.8 L23 13.8 Z M22 18.6 L19.4 17.2 L18.8 18.4 L21.4 19.8 Z',
    theme: THEME,
    vfx: { cast: 'kick', pose: 'kick' },

    lane: 'attack',
    scales: { damage: 'attack', tear: 'attack' },
    windup: 0.3,
    recovery: 0.32,
    cooldown: 4,
    moveFactor: 0.4,
    area: { range: RADIUS, arc: toRadians(110) },
    values: { damage: 2.25, push: 7, seconds: 0.5, tear: 2.5 },
    async execute(ctx) {
        const { damage, push, seconds, tear } = ctx.values;
        const { position, facing } = ctx.user;
        const by = toVector(facing, push);
        const middle = toVector(facing, RADIUS / 2);
        const spot = { x: position.x + middle.x, y: position.y + middle.y };
        await Promise.all(
            ctx.opponents(spot, RADIUS).map(async (target) => {
                const isHeld = 'pinned' in target.buffs || 'impaled' in target.buffs;
                const { landed } = await ctx.damage(target, damage + (isHeld ? tear : 0), {
                    direct: true,
                });
                if (!landed) return;
                for (const buff of ['pinned', 'impaled']) ctx.takeFrom(target, buff);
                if (ctx.push(target, by, seconds)) ctx.give(target, 'airborne');
            }),
        );
    },
});
