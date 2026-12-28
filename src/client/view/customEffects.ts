import type { Content } from '../../sim/content.ts';
import type { SkillName } from '../../sim/names.ts';
import { getListedOf } from '../../sim/skillVariations.ts';
import type { EffectStyle } from '../render/renderer.ts';
import { getCustomStyle } from '../render/renderer.ts';
import type { SkillEffect } from '../render/three/skillEffects.ts';
import { skillEffects } from '../render/three/skillEffects.ts';

type Skills = Pick<Content, 'skills'>;

/** The effect that a skill or a variation of it has of its own. */
export function getCustomEffect(content: Skills, skill: SkillName): SkillEffect {
    const effect = skillEffects[getListedOf(content, skill)];
    if (!effect) throw new Error(`No effect for the skill ${skill}, which has a custom one`);
    return effect;
}

/** What a skill's cast or trail is called among all effects. */
export const nameStyle = <Style extends EffectStyle>(
    content: Skills,
    skill: SkillName,
    style: Style | 'custom',
): EffectStyle => (style === 'custom' ? getCustomStyle(getListedOf(content, skill)) : style);

/** Throws if a skill has a custom cast or trail without an effect, or an effect no skill that asks for it. */
export function checkCustomEffects(content: Skills): void {
    const asking = Object.entries(content.skills)
        .filter(([, { vfx = {} }]) =>
            [vfx, ...Object.values({ ...vfx.variants, ...vfx.withBuff })].some(
                ({ cast, trail }) => cast === 'custom' || trail === 'custom',
            ),
        )
        .map(([skill]) => skill);
    for (const skill of asking) getCustomEffect(content, skill);
    const used = new Set(asking.map((skill) => getListedOf(content, skill)));
    const unused = Object.keys(skillEffects).filter((skill) => !used.has(skill));
    if (unused.length > 0)
        throw new Error(`Effects that no skill asks for with \`custom\`: ${unused.join(', ')}`);
}
