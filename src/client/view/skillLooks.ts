import type { Content } from '../../sim/content.ts';
import type { SkillLook } from '../../sim/looks.ts';

export const FULL_CIRCLE = Math.PI * 2;

export const getActorColor = (content: Content, kind: string): number =>
    content.actors[kind]?.look?.color ?? 0xffffff;

/** For skills that don't say how they look. */
function createPlainLook(color: number): SkillLook {
    return {
        palette: { hot: 0xffffff, main: color, deep: color },
        windup: 'area',
        cast: 'slash',
        explosion: 'fire',
    };
}

/** How a skill looks when used by this kind of actor. See `SkillLook.variants` for the last one. */
export function getSkillLook(
    content: Content,
    skill: string | undefined,
    kind: string,
    variant = '',
): SkillLook {
    const own = skill === undefined ? undefined : content.skills[skill]?.look;
    const look = own ?? createPlainLook(getActorColor(content, kind));
    return { ...look, ...look.variants?.[variant] };
}
