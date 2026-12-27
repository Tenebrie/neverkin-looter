import { shadeTheme } from '../shadeTheme.ts';
import type { Actor } from '../../sim/api.ts';
import { definePlayerSkill, toRadians, CAST_PACE } from '../defineSkill.ts';
import { findAlong, getFarEnds, RIBBONS, SILK_THEME } from '../ribbons.ts';

/** Someone cut by many ribbons at once takes this much less from each one after the first. */
const NEXT_CUT = 0.85;
/** Where those who are pulled stop, all around her. */
const GAP = 1.6;

/** Winds the whole dress back on, with everyone who holds on to it. */
export const pirouette = definePlayerSkill({
    name: 'Pirouette',
    description: ({ damage, cut }) =>
        `Spin for ${damage} damage to enemies around you, and wind in every ribbon.\nEach cuts everyone on its way home for ${cut} damage, and pulls whoever it was tied to over to you.`,
    icon: 'M12 1.5 A2.3 2.3 0 1 0 12.01 1.5 Z M11 7 L13 7 L14 12 L12.8 12 L12.4 18 L11.6 18 L11.2 12 L10 12 Z M2 13 C3 8.5 7 8.5 9 10 C5.5 10 4 12 5 14 C7 17.5 17 17.5 19 14 C20 12 18.5 10 15 10 C17 8.5 21 8.5 22 13 C22.5 20.5 1.5 20.5 2 13 Z M7 20.5 C10 22 14 22 17 20.5 C15 24 9 24 7 20.5 Z',
    theme: shadeTheme(SILK_THEME, { hue: -18, light: -0.02 }),
    vfx: {
        isCloth: true,
        cast: 'pirouette',
        castFollows: true,
        pose: 'pirouette',
        explosion: 'snip',
    },
    category: 'offense',

    scales: { damage: 'attack', cut: 'attack' },
    adds: { damage: { spell: 0.8 }, cut: { spell: 0.35 } },
    windup: 0.08,
    recovery: 0.42,
    cooldown: 8,
    moveFactor: CAST_PACE,
    area: { range: 2.8, arc: toRadians(360) },
    hitsAllAround: true,
    values: { damage: 1.6, cut: 0.9, seconds: 0.28 },
    // Most of them are out.
    shines: (self) => self.stacksOf('dressed') <= RIBBONS - 4,
    execute(ctx) {
        const { damage, cut, seconds } = ctx.values;
        const { user } = ctx;
        for (const target of ctx.targets({ by: 'body', damage })) void ctx.damage(target, damage);

        const cuts = new Map<number, { target: Actor; amount: number; next: number }>();
        // Allies are healed by one of the ribbons, however many cross them. The client knows of none.
        const healed = new Set<number>();
        const hits = { by: 'body', damage: cut, met: healed, unforeseen: true } as const;
        const pulled = new Map<number, Actor>();
        const home = { ...user.position };
        for (const tie of ctx.ties()) {
            const away = getFarEnds(tie, user);
            // The waltz is danced with an ally. All other ribbons hold on to enemies, also behind a wall.
            for (const { actor } of away)
                if (actor && tie.kind !== 'waltz') pulled.set(actor.id, actor);
            // One between two enemies comes home from both, and is still one ribbon.
            const met = away.flatMap(({ position }) => findAlong(ctx, position, home, hits));
            for (const target of new Set(met)) {
                const before = cuts.get(target.id) ?? { target, amount: 0, next: cut };
                cuts.set(target.id, {
                    target,
                    amount: before.amount + before.next,
                    next: before.next * NEXT_CUT,
                });
            }
            ctx.untie(tie, { snaps: true });
        }
        for (const { target, amount } of cuts.values()) {
            ctx.show(target.position, 0.8, { unforeseen: true });
            void ctx.damage(target, amount, { direct: true, unforeseen: true });
        }
        for (const target of pulled.values()) {
            const [x, y] = [target.position.x - home.x, target.position.y - home.y];
            const distance = Math.max(0.01, Math.hypot(x, y));
            if (distance <= GAP) continue;
            ctx.release(target);
            const part = (distance - GAP) / distance;
            ctx.push(target, { x: -x * part, y: -y * part }, seconds);
        }
    },
});
