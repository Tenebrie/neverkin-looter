import { shadeTheme } from './shadeTheme.ts';
import type { Shade } from './shadeTheme.ts';
import type { BuffDef, MomentContext, SelfContext, SkillContext, TakenDamage } from '../sim/api.ts';

/** Briar's resource. It rises by itself, and faster when she or her friends get hurt. */
export const SAP_LIMIT = 100;
const RISE = { amount: 1, seconds: 1 };
export const SAP_PER_SECOND = RISE.amount / RISE.seconds;
/** Sap for every point of damage. */
const PER_DAMAGE = { own: 0.2, friend: 0.7 };

export const SAP_THEME = { hot: 0xfff2b0, main: 0xf0a830, deep: 0x6a3a08 } as const;

/** Keeps it rising until there is no room for more, and spills what an item taken off had room for. */
export function raiseSap(self: SelfContext): void {
    const room = SAP_LIMIT + self.statOf('resourceLimit') - self.stacksOf('sap');
    if (room < 0) self.take('sap', -room);
    if (room > 0 && self.stacksOf('rising') === 0) self.give('rising');
}

/** Drops of it, of which so many are one sap. */
const DROPS = 100;

/** What rose in a while. What doesn't make a whole one waits for the next time. */
function gatherSap(self: SelfContext): void {
    const perSecond = SAP_PER_SECOND + self.statOf('resourceRecovery');
    self.give('sapDrops', Math.round(perSecond * RISE.seconds * DROPS));
    const whole = Math.floor(self.stacksOf('sapDrops') / DROPS);
    if (whole === 0) return;
    self.take('sapDrops', whole * DROPS);
    self.give('sap', whole);
}

export const gainSapWhenHurt = (ctx: MomentContext, { amount }: TakenDamage): void =>
    ctx.give(ctx.self, 'sap', Math.ceil(amount * PER_DAMAGE.own));

export const gainSapForFriend = (ctx: MomentContext, { amount }: TakenDamage): void =>
    ctx.give(ctx.self, 'sap', Math.ceil(amount * PER_DAMAGE.friend));

/**
 * Sap for an attack that hit anyone, however many: a crowd would fill her up at once. A part of one is given
 * by chance, so that a little spell power is worth something too.
 */
export function gainSap(
    { user, give, random }: Pick<SkillContext, 'user' | 'give' | 'random'>,
    sap: number,
    hits: readonly boolean[],
): void {
    if (!hits.includes(true)) return;
    const stacks = Math.floor(sap + random());
    if (stacks > 0) give(user, 'sap', { stacks });
}

/** The parts of a skill's definition that make it cost sap, and show that. Later than its other colours. */
export const costsSap = (sap: number, shade: Shade = {}) => ({
    theme: shadeTheme(SAP_THEME, shade),
    canUse: (self: Pick<SelfContext, 'stacksOf'>) => self.stacksOf('sap') >= sap,
    getReadiness: (self: Pick<SelfContext, 'stacksOf'>) => Math.min(1, self.stacksOf('sap') / sap),
    changeSelf: (self: SelfContext) => self.take('sap', sap),
});

/** For a skill that goes on for as long as there is sap. */
export const paySap =
    (sap: number) =>
    (self: SelfContext): boolean => {
        if (self.stacksOf('sap') < sap) return false;
        self.take('sap', sap);
        return true;
    };

export const sapBuffs = {
    sap: {
        name: 'Tree Sap',
        description:
            'What your other skills cost. Gain it by hitting with Aerial Slam and Hoofboxing, when you or another ally are hurt, and slowly over time.',
        theme: SAP_THEME,
        tile: 'gauge',
        maxStacks: SAP_LIMIT,
        isResource: true,
    },
    rising: { seconds: RISE.seconds, replay: { end: gatherSap } },
    sapDrops: { maxStacks: 100 * DROPS },
} satisfies Record<string, BuffDef>;
