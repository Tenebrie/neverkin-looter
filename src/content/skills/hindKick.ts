import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { toVector } from '../direction.ts';

/** It hits a circle of this radius, whose middle is half as far ahead of her. So does its effect. */
const RADIUS = 3.4;
const THEME = { hot: 0xfff4dc, main: 0xd9a566, deep: 0x5a3818 };

/** Turns around and kicks with both hind legs. Everyone flies the same way, so they stay together. */
export const hindKick = definePlayerSkill({
    name: 'Hind Kick',
    description: ({ damage, tear, spear }) =>
        `Kick everyone around your hooves for ${damage} damage. Enemies hit are Knocked Back and Airborne.\nThose who were Pinned or Immobilized are torn loose and take another ${tear}. Every spear they are Impaled by is kicked out, for another ${spear} each.`,
    // A cloven hoof from below, striking.
    icon:
        'M9.5 5 Q6.2 9.5 6.6 14.4 Q7.3 18.2 10.2 18.2 Q11.4 18 11.4 16 L11.4 8.6 Q11 6 9.5 5 Z ' +
        'M14.5 5 Q17.8 9.5 17.4 14.4 Q16.7 18.2 13.8 18.2 Q12.6 18 12.6 16 L12.6 8.6 Q13 6 14.5 5 Z ' +
        'M2 7 L4.6 8.4 L4 9.6 L1.4 8.2 Z M1 12.4 L4 12.4 L4 13.8 L1 13.8 Z ' +
        'M2 18.6 L4.6 17.2 L5.2 18.4 L2.6 19.8 Z M22 7 L19.4 8.4 L20 9.6 L22.6 8.2 Z ' +
        'M23 12.4 L20 12.4 L20 13.8 L23 13.8 Z M22 18.6 L19.4 17.2 L18.8 18.4 L21.4 19.8 Z',
    theme: THEME,
    vfx: { cast: 'kick', strike: { material: 'hoof', lands: 'slam' }, pose: 'kick' },
    section: 'power',

    scales: { damage: 'attack', tear: 'attack', spear: 'attack' },
    windup: 0.57,
    // Short enough for a spear to still find them in the air.
    recovery: 0.45,
    cooldown: 4,
    moveFactor: 0.4,
    area: { range: RADIUS, arc: toRadians(110) },
    values: { damage: 2.25, push: 7, seconds: 0.5, tear: 2.5, spear: 1.2 },
    async execute(ctx) {
        const { damage, push, seconds, tear, spear } = ctx.values;
        const { position, facing } = ctx.user;
        const by = toVector(facing, push);
        const middle = toVector(facing, RADIUS / 2);
        const spot = { x: position.x + middle.x, y: position.y + middle.y };
        await Promise.all(
            ctx.opponents(spot, RADIUS, { hits: { by: 'body', damage } }).map(async (target) => {
                const spears = target.buffs.impaled?.stacks ?? 0;
                const loose = (ctx.isHeld(target) ? tear : 0) + spear * spears;
                const { landed } = await ctx.damage(target, damage + loose, { direct: true });
                if (!landed) return;
                ctx.release(target);
                ctx.takeFrom(target, 'impaled');
                ctx.push(target, by, seconds);
                ctx.give(target, 'airborne');
            }),
        );
    },
});
