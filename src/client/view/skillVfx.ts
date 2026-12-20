import type { Content } from '../../sim/content.ts';
import type { Theme } from '../../sim/theme.ts';
import type { SkillVfx } from '../../sim/vfx.ts';

export const FULL_CIRCLE = Math.PI * 2;

export const getActorColor = (content: Content, kind: string): number =>
    content.actors[kind]?.model?.color ?? 0xffffff;

/** For whatever doesn't have its own. */
export const createPlainTheme = (color = 0xffffff): Theme => ({
    hot: 0xffffff,
    main: color,
    deep: color,
});

/** For skills that don't have their own. */
const PLAIN_VFX: SkillVfx = { windup: 'area', cast: 'slash', explosion: 'fire' };

/** What a skill shows when used by this kind of actor. See `SkillVfx.variants` for the last one. */
export function getSkillVfx(
    content: Content,
    skill: string | undefined,
    kind: string,
    variant = '',
): SkillVfx & { theme: Theme } {
    const { theme = createPlainTheme(getActorColor(content, kind)), vfx = PLAIN_VFX } =
        content.skills[skill ?? ''] ?? {};
    return { theme, ...vfx, ...vfx.variants?.[variant] };
}
