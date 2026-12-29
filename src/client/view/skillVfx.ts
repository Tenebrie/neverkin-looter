import type { Content } from '../../sim/content.ts';
import { findActorDefOfKind } from '../../sim/content.ts';
import type { Theme } from '../../sim/theme.ts';
import type { DamageMix, DamageType, PairLook } from '../../sim/stats.ts';
import { getMainPair, getMainType, getNaturalTypes, getSkillMix } from '../../sim/stats.ts';
import type { BuffVfx, SkillVfx } from '../../sim/vfx.ts';
import type { WeaponTurn } from '../../sim/weaponTurns.ts';
import { getTurn } from '../../sim/weaponTurns.ts';
import type { Actor, ActorIdentity } from '../../sim/world.ts';
import type { LookName } from '../render/mixes.ts';
import { findMix, isMixName, nameMix } from '../render/mixes.ts';
import type { EffectView } from '../render/renderer.ts';
import { shownElement } from '../shownElement.ts';
import { shareOut } from './shareOut.ts';

export const FULL_CIRCLE = Math.PI * 2;

export const getActorColor = (content: Content, kind: string): number =>
    findActorDefOfKind(content, kind)?.model?.color ?? 0xffffff;

/** For whatever doesn't have its own. */
export const createPlainTheme = (color = 0xffffff): Theme => ({
    hot: 0xffffff,
    main: color,
    deep: color,
});

/** How strong a buff's mark and glow are, from 0 to 1. See `BuffVfx.full`. */
export const getMarkStrength = ({ full = 1 }: BuffVfx, stacks: number): number =>
    Math.min(1, stacks / full);

/** For skills that don't have their own. */
const PLAIN_VFX: SkillVfx = { windup: 'area', cast: 'slash', explosion: 'fire' };

/** The colours that a skill's effects have, and the look, if they have one. */
export interface Dressed {
    theme: Theme;
    look?: LookName;
    /** See `EffectView.madeOf`. */
    madeOf?: NonNullable<EffectView['madeOf']>;
}

type User = ActorIdentity & Pick<Actor, 'buffs' | 'inventory' | 'swings' | 'action'>;

const isEnemy = (content: Content, kind: string): boolean =>
    findActorDefOfKind(content, kind)?.team === 'monsters';

/**
 * What a damage type makes of an effect. What enemies do only takes its colours, so that it is told apart. `shot` is
 * its number in a fan.
 */
export function getTypeDress(
    content: Content,
    type: DamageType,
    kind: string,
    shot?: number,
): Dressed | undefined {
    const isTheirs = isEnemy(content, kind);
    const def = content.damageTypes?.[isTheirs ? type : shownElement.apply(type, shot)];
    if (!def || isTheirs) return def && { theme: def.theme };
    const { look, theme = def.theme } = def.vfx ?? {};
    return { theme, ...(look && { look }) };
}

/**
 * What a mix of types makes of an effect: of two that both show, it has the shape of one and the colours of the other,
 * see `Content.pairShapes`.
 */
function getMixDress(content: Content, types: DamageMix, kind: string): Dressed | undefined {
    const main = getTypeDress(content, getMainType(types), kind);
    if (isEnemy(content, kind)) return main;
    const pair = getMainPair(shownElement.applyToMix(types));
    const found = pair && findPairLook(content, pair);
    if (!found) return main;
    const { shape, theme: own } =
        typeof found === 'object' ? found : { shape: found, theme: undefined };
    const color = pair[0] === shape ? pair[1] : pair[0];
    const mix = findMix(content, found);
    const look = mix ? nameMix(mix) : content.damageTypes?.[shape].vfx?.look;
    const { theme, vfx } = content.damageTypes?.[color] ?? {};
    const colors = own ?? vfx?.theme ?? theme;
    return look && colors ? { look, theme: colors } : main;
}

/** Each pair is only listed once, below the type that comes first. */
function findPairLook(
    { pairShapes }: Content,
    [one, other]: readonly [DamageType, DamageType],
): PairLook | undefined {
    const shapes: Partial<Record<DamageType, Partial<Record<DamageType, PairLook>>>> =
        pairShapes ?? {};
    return shapes[one]?.[other] ?? shapes[other]?.[one];
}

/**
 * The types that a player's skill is made of, as the terminal's `element` has it: the largest first, and a second one only
 * if both show. None if it takes no type.
 */
export function listShownTypes(
    content: Content,
    skill: string,
    user: User,
    turn?: WeaponTurn,
): readonly DamageType[] {
    if (isEnemy(content, user.kind)) return [];
    const own = content.skills[skill]?.damageType;
    const mix = own ? { [own]: 1 } : findTakenMix(content, skill, user.kind, user, turn);
    if (!mix) return [];
    const shown = shownElement.applyToMix(mix);
    return getMainPair(shown) ?? [getMainType(shown)];
}

/** Something in other colours than those of what it is made of, which only shows in what it leaves behind. */
export const colorOver = (dress: Dressed | undefined, theme: Theme): Dressed => ({
    theme,
    ...(dress?.look && { madeOf: { look: dress.look, theme: dress.theme } }),
});

/** What a skill is made of, if it looks like that rather than like itself. */
function findTakenMix(
    content: Content,
    skill: string | undefined,
    kind: string,
    user: User | undefined,
    turn: WeaponTurn | undefined,
): DamageMix | undefined {
    const def = content.skills[skill ?? ''];
    if (!skill || !def || def.damageType || !user) return undefined;
    // Only skills that scale take a type, and the skills of monsters that have one.
    const takesType = def.scales !== undefined || getNaturalTypes(content, user) !== undefined;
    if (!takesType) return undefined;
    const mix = getSkillMix(content, user, skill, turn ?? getTurn(user));
    // Plain claws and teeth keep their own colours.
    return isEnemy(content, kind) && getMainType(mix) === 'physical' ? undefined : mix;
}

/** Types that leave cloth in its own colours: nothing shines in physical, and moonlight is as pale as silk is. */
const LEAVES_CLOTH: ReadonlySet<DamageType> = new Set(['physical', 'astral']);

/**
 * What a skill shows when used by this kind of actor. See `SkillVfx.variants` for the variant. A skill
 * that takes its type from what its user wears takes that type's theme and look, by `turn` with a weapon that isn't the
 * one they are using now.
 */
export function getSkillVfx(
    content: Content,
    skill: string | undefined,
    kind: string,
    variant = '',
    user?: User,
    turn?: WeaponTurn,
): SkillVfx & Dressed {
    const def = content.skills[skill ?? ''];
    const { vfx = PLAIN_VFX } = def ?? {};
    const theme =
        def?.theme ??
        findActorDefOfKind(content, kind)?.theme ??
        createPlainTheme(getActorColor(content, kind));
    const changed = vfx.variants?.[variant];
    const own = { theme, ...vfx, ...changed };
    // Parts with a theme of their own keep it.
    const mix = findTakenMix(content, skill, kind, user, turn);
    if (!mix) return own;
    const dress = getMixDress(content, mix, kind);
    if (changed?.theme) return { ...own, ...colorOver(dress, changed.theme) };
    const taken = { ...own, ...dress };
    // Cloth is as colourful as it was, unless it is made of something else as well.
    const isPlain = LEAVES_CLOTH.has(getMainType(mix)) && !getMainPair(mix);
    return own.isCloth && isPlain ? { ...taken, theme } : taken;
}

/**
 * What each shot of a fan looks like, from left to right, if it takes that from its user's types. They share
 * the shots between them, unless they are something of their own together, see `Mix`. A single one is made of all of them,
 * see `getMixDress`.
 */
export function getFanDress(
    content: Content,
    skill: string,
    kind: string,
    user: User | undefined,
    shots: number,
    turn?: WeaponTurn,
): (Dressed | undefined)[] {
    const mix = shots > 1 ? findTakenMix(content, skill, kind, user, turn) : undefined;
    const dress = mix && getMixDress(content, mix, kind);
    if (dress?.look && isMixName(dress.look)) return Array.from({ length: shots }, () => dress);
    return mix
        ? shareOut(mix, shots).map((type, shot) => getTypeDress(content, type, kind, shot))
        : [];
}
