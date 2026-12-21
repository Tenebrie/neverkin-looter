import { toRadians, definePlayerSkill } from '../defineSkill.ts';

/** Lands where you aim, then bounces onward, with a larger explosion at every landing. */
export const jumpingGrenade = definePlayerSkill({
    name: 'Jumping Grenade',
    description: ({ damage, landings }) => {
        const later = Array.from({ length: landings - 1 }, (_, i) => damage * (i + 2));
        return `Throw a grenade that explodes where you aim, then bounces on. It explodes ${landings} times, for ${[damage, ...later].join(', ')} damage, over a larger area each time.`;
    },
    icon:
        'M9 9 A6 6 0 1 0 9.1 9 Z M11 8 L13 5 L15 6.5 L13.2 9.2 Z ' +
        'M16 2 L17 4.4 L19.5 4 L18 6 L19.5 8 L17 7.4 L16 9 L15.6 6.6 L14 5 L16 4.6 Z ' +
        'M17 19 A1.2 1.2 0 1 0 17.1 19 Z M20.5 16 A1 1 0 1 0 20.6 16 Z',
    theme: { hot: 0xffe9a0, main: 0xff7a14, deep: 0x8a1604, warning: 0xffdf8a },
    vfx: { cast: 'throw', flight: 'orb', explosion: 'fire' },

    lane: 'spell',
    scales: { damage: 'spell' },
    windup: 0.15,
    recovery: 0.45,
    cooldown: 3,
    moveFactor: 0.5,
    area: { range: 1, arc: toRadians(60) },
    values: {
        /** Of the first explosion. The second does twice as much, and so on. */
        damage: 0.8,
        landings: 3,
        maxThrow: 10,
        bounce: 3,
        /** What each landing adds to the explosion's radius. The first has twice this. */
        growth: 0.75,
    },
    async execute(ctx) {
        const { damage, landings, maxThrow, bounce, growth } = ctx.values;
        const { facing } = ctx.user;
        const start = { ...ctx.user.position };
        let from = start;
        let distance = Math.min(maxThrow, Math.hypot(ctx.aim.x - start.x, ctx.aim.y - start.y));
        for (let landing = 1; landing <= landings; landing++) {
            const spot = {
                x: start.x + Math.cos(facing) * distance,
                y: start.y + Math.sin(facing) * distance,
            };
            const radius = growth * (landing + 1);
            await ctx.telegraph(spot, radius, 0.5, { from });
            ctx.explode(spot, radius, landing * damage);
            from = spot;
            distance += bounce;
        }
    },
});
