import { chasseEffect } from '../../../content/skills/chasse/chasseEffect.ts';
import { costumeChangeEffect } from '../../../content/skills/costumeChange/costumeChangeEffect.ts';
import { everythingMustGoEffect } from '../../../content/skills/everythingMustGo/everythingMustGoEffect.ts';
import { fanDanceEffect } from '../../../content/skills/fanDance/fanDanceEffect.ts';
import { hoofboopEffect } from '../../../content/skills/hoofboop/hoofboopEffect.ts';
import { leapEffect } from '../../../content/skills/leap/leapEffect.ts';
import { stackTheDeckEffect } from '../../../content/skills/stackTheDeck/stackTheDeckEffect.ts';
import type { Content } from '../../../sim/content.ts';
import type { CustomStyle, EffectStyle } from '../renderer.ts';
import { EFFECT_SECONDS, getCustomStyle } from '../renderer.ts';
import type { Effect } from './effects.ts';
import type { Silk } from './effects/ribbonEffects.ts';
import type { Looks } from './looks/allLooks.ts';
import type { Stage } from './stage.ts';
import type { StarTrails } from './starTrails.ts';

/** What effects are made with. */
export interface EffectTools {
    stage: Stage;
    looks: Looks;
    silk: Silk;
    layStars: StarTrails;
}

/** What a skill with `cast: 'custom'` shows as it takes effect. It lies next to the skill, which doesn't know of it. */
export interface SkillEffect {
    seconds: number;
    /**
     * A strike hits all of the skill's area, so it is heard as what it strikes with, and knocks over what stands there.
     * A spell is heard as one, and a motion isn't heard.
     */
    kind: 'strike' | 'spell' | 'motion';
    create(tools: EffectTools): Effect;
}

/** By the name of the skill. */
export const skillEffects: Readonly<Record<string, SkillEffect>> = {
    chasse: chasseEffect,
    costumeChange: costumeChangeEffect,
    everythingMustGo: everythingMustGoEffect,
    fanDance: fanDanceEffect,
    hoofboop: hoofboopEffect,
    leap: leapEffect,
    stackTheDeck: stackTheDeckEffect,
};

export function getSkillEffect(skill: string): SkillEffect {
    const effect = skillEffects[skill];
    if (!effect) throw new Error(`No effect for the skill ${skill}, which has a custom one`);
    return effect;
}

const secondsOf = new Map<EffectStyle, number>([
    ...(Object.entries(EFFECT_SECONDS) as [EffectStyle, number][]),
    ...Object.entries(skillEffects).map(([skill, { seconds }]): [CustomStyle, number] => [
        getCustomStyle(skill),
        seconds,
    ]),
]);
/** How many seconds an effect takes. 0 if it lasts as long as what causes it. */
export const getEffectSeconds = (style: EffectStyle): number => secondsOf.get(style) ?? 0;

/** Throws if a skill has a custom cast without an effect, or an effect no skill that asks for it. */
export function checkSkillEffects({ skills }: Pick<Content, 'skills'>): void {
    const asking = Object.entries(skills)
        .filter(([, { vfx = {} }]) =>
            [vfx, ...Object.values({ ...vfx.variants, ...vfx.withBuff })].some(
                ({ cast }) => cast === 'custom',
            ),
        )
        .map(([skill]) => skill);
    asking.forEach(getSkillEffect);
    const unused = Object.keys(skillEffects).filter((skill) => !asking.includes(skill));
    if (unused.length > 0)
        throw new Error(`Effects of skills without \`cast: 'custom'\`: ${unused.join(', ')}`);
}
