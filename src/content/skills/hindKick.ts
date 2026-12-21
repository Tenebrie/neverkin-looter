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
    icon: 'M4 3 L10 3 L11 11 L17 15 L21 14 L22 20 L14 21 L5 14 Z M15 5 L21 3 L21.6 5 L15.6 7 Z M15.5 9 L21 9 L21 11 L15.5 11 Z',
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
