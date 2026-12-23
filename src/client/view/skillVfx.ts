import type { Content } from '../../sim/content.ts';
import { findActorDefOfKind } from '../../sim/content.ts';
import type { Theme } from '../../sim/theme.ts';
import { getMainType, getNaturalTypes, getSkillMix } from '../../sim/stats.ts';
import type { BuffVfx, SkillVfx } from '../../sim/vfx.ts';
import type { Actor, ActorIdentity } from '../../sim/world.ts';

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

/**
 * What a skill shows when used by this kind of actor. See `SkillVfx.variants` for the variant. A skill
 * that takes its type from what its user wears takes that type's theme, unless it is physical.
 */
export function getSkillVfx(
    content: Content,
    skill: string | undefined,
    kind: string,
    variant = '',
    user?: ActorIdentity & Pick<Actor, 'buffs' | 'inventory'>,
): SkillVfx & { theme: Theme } {
    const def = content.skills[skill ?? ''];
    const { theme = createPlainTheme(getActorColor(content, kind)), vfx = PLAIN_VFX } = def ?? {};
    const changed = vfx.variants?.[variant];
    const own = { theme, ...vfx, ...changed };
    // Parts with a theme of their own keep it. Only skills that scale take a type, and the skills
    // of monsters that have one.
    const takesType =
        def?.scales !== undefined ||
        getNaturalTypes(content, user ?? { kind, buffs: {} }) !== undefined;
    if (!takesType || def?.damageType || changed?.theme || !user || !skill) return own;
    const type = getMainType(getSkillMix(content, user, skill));
    const taken = type === 'physical' ? undefined : content.damageTypes?.[type].theme;
    return taken ? { ...own, theme: taken } : own;
}
