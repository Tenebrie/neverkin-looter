import type { Content } from '../../sim/content.ts';
import type { SkillVfx } from '../../sim/vfx.ts';

export const FULL_CIRCLE = Math.PI * 2;

export const getActorColor = (content: Content, kind: string): number =>
    content.actors[kind]?.model?.color ?? 0xffffff;

/** For skills that don't have their own. */
function createPlainVfx(color: number): SkillVfx {
    return {
        palette: { hot: 0xffffff, main: color, deep: color },
        windup: 'area',
        cast: 'slash',
        explosion: 'fire',
    };
}

/** The vfx of a skill used by this kind of actor. See `SkillVfx.variants` for the last one. */
export function getSkillVfx(
    content: Content,
    skill: string | undefined,
    kind: string,
    variant = '',
): SkillVfx {
    const own = skill === undefined ? undefined : content.skills[skill]?.vfx;
    const vfx = own ?? createPlainVfx(getActorColor(content, kind));
    return { ...vfx, ...vfx.variants?.[variant] };
}
