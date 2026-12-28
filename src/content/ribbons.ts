import type {
    Actor,
    BuffDef,
    HitsWith,
    SelfContext,
    SkillContext,
    TieDef,
    TieInUse,
    Vec2,
} from '../sim/api.ts';
import { distanceToLine } from '../sim/api.ts';
import { STITCH_SHARE } from './conditions.ts';

// The Dancer's dress is six ribbons. Her basic skills send them out, and what she spends is a ribbon that is out, which
// comes home for it. Those she wears protect her, and those that are out make her fast. They also come home by
// themselves, see `src/sim/ties.ts`.

export const RIBBONS = 6;
/** What each ribbon does, worn or out. */
const PROTECTION = 0.05;
const HASTE = 0.05;
/** What dancing in step takes off the damage that both partners take. */
const IN_STEP = 0.25;
/** Long enough to send all of them out before the first is back. */
const HOME_AFTER = 10;
const BACK_WITHIN = 1.5;

/** The pearl of thin silk, which shimmers from rose to blue. */
export const SILK_THEME = { hot: 0xffffff, main: 0xc4ccff, deep: 0x3a3f86 } as const;
export const ROSE_THEME = { hot: 0xfff4fb, main: 0xffa9d6, deep: 0x7a2a62 } as const;

const percent = (share: number) => `${Math.round(share * 100)}%`;

export const ribbonBuffs = {
    dressed: {
        name: 'Ribbons',
        description: `What her dress is made of. Each one you wear takes ${percent(PROTECTION)} off the damage you take. Each one that is out makes you move and use skills ${percent(HASTE)} faster. Your basic skills send them out, and others call them home. They also come home after ${HOME_AFTER} s, or when the enemy they are tied to dies.`,
        icon: 'M5 1.5 C14 3 16 7 11 10.5 C6 14 8 18 19 22.5 C8 22.5 1.5 16.5 6.5 11.5 C10.5 7.5 9.5 4 5 1.5 Z M14 1.5 C20 4 21 8.5 16.5 12 C13.5 14.5 15 17.5 21 20 C12.5 18.5 9.5 14.5 13.5 11 C17 8 17 4.5 14 1.5 Z',
        theme: SILK_THEME,
        tile: 'gauge',
        vfx: { dresses: true },
        maxStacks: RIBBONS,
        damageTaken: 1 - PROTECTION,
    },
    unwound: {
        maxStacks: RIBBONS,
        moveFactor: 1 + HASTE,
        skillSpeed: 1 + HASTE,
    },
    /** One, two, and the third is the one that counts. */
    beat: { seconds: 2, maxStacks: 2 },
    /** After every other Costume Change. Only for the eye. */
    secondDress: { vfx: { changesDress: true } },
    /** Every other step leaves a ribbon behind. */
    offbeat: { seconds: 2 },
    /** Where a Glissade began. */
    glided: { seconds: BACK_WITHIN, remembersPlace: true },
    inStep: {
        name: 'In Step',
        description: `Takes ${percent(IN_STEP)} less damage while both partners stay close`,
        icon: 'M8 1.5 A2.4 2.4 0 1 0 8.01 1.5 Z M16 1.5 A2.4 2.4 0 1 0 16.01 1.5 Z M5.5 7.5 L10.5 7.5 L13.5 11 L18.5 7.5 L19.5 9 L14 14 L10.5 11.5 L11.5 22.5 L4 22.5 Z M15 15 L19 12 L20.5 22.5 L14 22.5 Z',
        theme: ROSE_THEME,
        vfx: { glows: true },
        seconds: 0.6,
        damageTaken: 1 - IN_STEP,
    },
} satisfies Record<string, BuffDef>;

export const WALTZ = { seconds: 6, every: 0.3, radius: 2.4 };

export const ribbonTies = {
    /** From her to someone it holds on to. */
    held: { seconds: HOME_AFTER, theme: SILK_THEME, vfx: { style: 'ribbon' } },
    /** From her to a spot where she left its end. */
    laid: { seconds: HOME_AFTER, theme: SILK_THEME, vfx: { style: 'ribbon' } },
    /** From one enemy to another. */
    seam: {
        seconds: HOME_AFTER,
        theme: ROSE_THEME,
        vfx: { style: 'ribbon' },
        shares: STITCH_SHARE,
        dragsAlong: true,
        gives: 'stitched',
    },
    /** From her to an ally, or to an empty suit that dances round a spot. */
    waltz: {
        seconds: WALTZ.seconds,
        theme: ROSE_THEME,
        vfx: { style: 'ribbon', partner: true },
        circles: { radius: WALTZ.radius, seconds: 2.4 },
        casts: { skill: 'waltzCut', every: WALTZ.every },
    },
} satisfies Record<string, TieDef>;

/** Half as wide as what a ribbon cuts. */
const RIBBON_WIDTH = 0.7;

/** Every opponent that a ribbon between two points touches, which it `hits` with this. */
export function findAlong(ctx: SkillContext, from: Vec2, to: Vec2, hits: HitsWith): Actor[] {
    // Allies are looked for along the ribbon itself, as the circle below is far wider.
    ctx.opponents(to, RIBBON_WIDTH, { from, hits });
    const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    const half = Math.hypot(to.x - from.x, to.y - from.y) / 2;
    return ctx
        .opponents(middle, half + RIBBON_WIDTH)
        .filter(
            (one) => distanceToLine(one.position, from, to) <= RIBBON_WIDTH + ctx.radiusOf(one),
        );
}

/** What is seen where a ribbon cuts, for `SkillVfx.variants`. */
export const CUT = { cut: { explosion: 'snip' } } as const;

/** The ribbon that flies along with a light shot also cuts others this close to whoever it hits, for this share of the damage. */
export const BESIDE = { beside: 0.5, radius: 1.2 };

export const cutBeside = (
    ctx: SkillContext<{ damage: number } & typeof BESIDE>,
    target: Actor,
): void => {
    const { damage, beside, radius } = ctx.values;
    void ctx.explode(target, radius, damage * beside, { spares: target, variant: 'cut' });
};

/** Hidden, so what it counts to is up to the skills. */
export const isTied = (ctx: SkillContext, target: Actor): boolean =>
    ctx.ties().some(({ ends }) => ends.some(({ actor }) => actor?.id === target.id));

type Dress = Pick<SelfContext, 'stacksOf'>;

export const hasRibbonOut = (self: Dress): boolean => self.stacksOf('unwound') > 0;

/**
 * The parts of a skill's definition that make it cost a ribbon that is out. What it does calls one home, on the server.
 * The client counts it by `changeSelf`, so that holding the button doesn't begin once more than there are ribbons.
 */
export const costsRibbon = {
    canUse: hasRibbonOut,
    getReadiness: (self: Dress) => Math.min(1, self.stacksOf('unwound')),
    changeSelf(self: Pick<SelfContext, 'give' | 'take'>) {
        self.take('unwound', 1);
        self.give('dressed', 1);
    },
} as const;

/** Where a ribbon is, other than at its owner. */
export const getFarEnds = ({ ends }: TieInUse, owner: Pick<Actor, 'id'>) =>
    ends.filter(({ actor }) => actor?.id !== owner.id);

/** Her ribbons that are out, the first to spend first. A partner is only let go of when there is nothing else. */
export const listSpendable = (ctx: Pick<SkillContext, 'ties'>): TieInUse[] => {
    const all = ctx.ties();
    return [
        ...all.filter(({ kind }) => kind !== 'waltz'),
        ...all.filter(({ kind }) => kind === 'waltz'),
    ];
};
