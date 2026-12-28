import { shadeTheme } from '../../shadeTheme.ts';
import { CAST_PACE, definePlayerSkill, toRadians } from '../../defineSkill.ts';
import { hasRibbonOut, RIBBONS, ROSE_THEME } from '../../ribbons.ts';

/** A share of the maximum health of whoever is healed, for each ribbon. */
const HEALING = 0.06;
const percent = (share: number) => `${Math.round(share * 100)}%`;

/** Between two acts, and as good as new. */
export const costumeChange = definePlayerSkill({
    name: 'Costume Change',
    description: ({ healing, radius }) =>
        `Call all your ribbons home. For each, you and allies within ${radius} m regain ${percent(healing)} of your health.\nEvery [[Condition]] that you have is gone with your old dress.\nNeeds a ribbon that is out.`,
    // A dress on its hanger.
    icon: 'M11.2 5.6 L11.2 4.4 C13.4 4.2 13.2 2.4 12 2.4 C11.2 2.4 10.8 3 10.8 3.6 L9.4 3.6 C9.4 0.4 14.6 0.4 14.6 3.6 C14.6 4.8 13.8 5.4 12.8 5.6 L20 9.6 L19.2 11 L15.4 9 L14.6 13 L19.6 22.5 L4.4 22.5 L9.4 13 L8.6 9 L4.8 11 L4 9.6 Z',
    theme: shadeTheme(ROSE_THEME, { hue: -24, light: -0.02 }),
    vfx: { isCloth: true, cast: 'custom', castFollows: true, pose: 'raise', explosion: 'bloom' },
    category: 'support',

    windup: 0.1,
    recovery: 0.4,
    cooldown: 16,
    moveFactor: CAST_PACE,
    area: { range: 2, arc: toRadians(360) },
    hitsAllAround: true,
    values: { healing: HEALING, radius: 6 },
    canUse: hasRibbonOut,
    // Once none of it is wasted.
    shines: (self) =>
        self.stacksOf('unwound') >= RIBBONS / 2 &&
        self.healthLeft <= 1 - HEALING * self.stacksOf('unwound'),
    execute(ctx) {
        const { healing, radius } = ctx.values;
        const { user } = ctx;
        const all = ctx.ties();
        for (const tie of all) ctx.untie(tie);
        if (user.buffs['secondDress']) ctx.takeFrom(user, 'secondDress');
        else ctx.give(user, 'secondDress');
        // The last one may have come home while she began.
        const count = Math.max(1, all.length);
        for (const buff of Object.keys(user.buffs))
            if (ctx.isCondition(buff) && !ctx.isFromTie(buff)) ctx.takeFrom(user, buff);
        for (const friend of ctx.friends(user.position, radius)) {
            ctx.show(friend.position, 1.2, { unforeseen: true });
            ctx.heal(friend, healing * count * ctx.maxHealthOf(friend));
        }
    },
});
