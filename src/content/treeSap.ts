import type { ActorContext, BuffDef, SelfContext, TakenHit } from '../sim/api.ts';

/** Briar's resource. It rises by itself, and faster when she or her friends get hurt. */
export const SAP_LIMIT = 100;
const RISE = { amount: 2, seconds: 0.4 };
/** Sap for every point of damage. */
const PER_DAMAGE = { own: 0.2, friend: 0.7 };

export const SAP_PALETTE = { hot: 0xfff2b0, main: 0xf0a830, deep: 0x6a3a08 } as const;
export const LEAF_PALETTE = { hot: 0xf0ffc0, main: 0x7ed957, deep: 0x1f5a24 } as const;

/** Keeps it rising until there is no room for more. */
export function raiseSap(self: SelfContext): void {
    if (self.stacksOf('sap') < SAP_LIMIT && self.stacksOf('rising') === 0) self.give('rising');
}

export const gainSapWhenHurt = (ctx: ActorContext, { amount }: TakenHit): void =>
    ctx.give('sap', Math.ceil(amount * PER_DAMAGE.own));

export const gainSapForFriend = (ctx: ActorContext, { amount }: TakenHit): void =>
    ctx.give('sap', Math.ceil(amount * PER_DAMAGE.friend));

/** The parts of a skill's definition that make it cost sap. */
export const costsSap = (sap: number) => ({
    canUse: (self: Pick<SelfContext, 'stacksOf'>) => self.stacksOf('sap') >= sap,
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
        description: 'Spent on Sapflow and Stampede.',
        vfx: { palette: SAP_PALETTE },
        tile: 'gauge',
        maxStacks: SAP_LIMIT,
    },
    rising: { seconds: RISE.seconds, onEnd: (self) => self.give('sap', RISE.amount) },
} satisfies Record<string, BuffDef>;
