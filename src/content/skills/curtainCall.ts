import { shadeTheme } from '../shadeTheme.ts';
import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { toVector } from '../direction.ts';
import { RIBBONS, SILK_THEME } from '../ribbons.ts';

/** Between two ribbons that come undone. */
const APART = 0.09;

/** Lets go of the whole dress at once. It was never going to survive the evening. */
export const curtainCall = definePlayerSkill({
    name: 'Curtain Call',
    description: ({ damage, delay }) =>
        `Let your whole dress fall. Enemies around you are Immobilized, and after ${delay} s each ribbon you wore unravels for ${damage} damage.\nThe ribbons lie all around you, until they come home or you wind them in.`,
    icon: 'M1.5 2 L22.5 2 L22.5 4.5 L1.5 4.5 Z M2.5 5.5 L10 5.5 C9.5 11 7.5 15 3 17 L3 22.5 L1.5 22.5 Z M21.5 5.5 L14 5.5 C14.5 11 16.5 15 21 17 L21 22.5 L22.5 22.5 Z M12 10 A2 2 0 1 0 12.01 10 Z M10.5 15 L13.5 15 L18 22.5 L6 22.5 Z',
    theme: shadeTheme(SILK_THEME, { hue: 20, light: -0.03 }),
    vfx: {
        isCloth: true,
        pose: 'curtsy',
        explosion: 'unravel',
        variants: { fall: { explosion: 'curtain' } },
    },
    category: 'offense',

    scales: { damage: 'attack' },
    adds: { damage: { spell: 0.25 } },
    windup: 0.2,
    recovery: 0.55,
    cooldown: 16,
    moveFactor: 0.35,
    area: { range: 6, arc: toRadians(360) },
    hitsAllAround: true,
    values: { damage: 0.5, delay: 0.8 },
    canUse: (self) => self.stacksOf('dressed') > 0,
    async execute(ctx) {
        const { damage, delay } = ctx.values;
        const radius = 6;
        const { user } = ctx;
        const spot = { ...user.position };
        const worn = Math.min(RIBBONS, ctx.stacks['dressed'] ?? 0);
        ctx.show(spot, radius, { variant: 'fall' });
        for (const target of ctx.targets()) ctx.give(target, 'immobilized');
        for (let ribbon = 0; ribbon < worn; ribbon++) {
            const out = toVector((ribbon / worn) * Math.PI * 2 + user.facing, radius * 0.9);
            ctx.tie('laid', user, { x: spot.x + out.x, y: spot.y + out.y });
        }
        await ctx.wait(delay);
        for (let ribbon = 0; ribbon < worn; ribbon++) {
            void ctx.explode(spot, radius, damage);
            await ctx.wait(APART);
        }
    },
});
