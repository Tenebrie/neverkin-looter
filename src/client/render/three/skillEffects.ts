import { chasseEffect } from '../../../content/skills/chasse/chasseEffect.ts';
import { costumeChangeEffect } from '../../../content/skills/costumeChange/costumeChangeEffect.ts';
import { everythingMustGoEffect } from '../../../content/skills/everythingMustGo/everythingMustGoEffect.ts';
import { fanDanceEffect } from '../../../content/skills/fanDance/fanDanceEffect.ts';
import { hoofboopEffect } from '../../../content/skills/hoofboop/hoofboopEffect.ts';
import { leapEffect } from '../../../content/skills/leap/leapEffect.ts';
import { pirouetteEffect } from '../../../content/skills/pirouette/pirouetteEffect.ts';
import { stackTheDeckEffect } from '../../../content/skills/stackTheDeck/stackTheDeckEffect.ts';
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

/** What a skill shows whose cast or trail is `custom`. It lies next to the skill, which doesn't know of it. */
export interface SkillEffect {
    seconds: number;
    /**
     * A strike hits all of the skill's area, so it is heard as what it strikes with, and knocks over what stands there.
     * A spell is heard as one, and a motion isn't heard.
     */
    kind: 'strike' | 'spell' | 'motion';
    create(tools: EffectTools): Effect;
}

/** By the name of the skill, also for its variations. */
export const skillEffects: Readonly<Record<string, SkillEffect>> = {
    chasse: chasseEffect,
    costumeChange: costumeChangeEffect,
    everythingMustGo: everythingMustGoEffect,
    fanDance: fanDanceEffect,
    hoofboop: hoofboopEffect,
    leap: leapEffect,
    pirouette: pirouetteEffect,
    stackTheDeck: stackTheDeckEffect,
};

const secondsOf = new Map<EffectStyle, number>([
    ...(Object.entries(EFFECT_SECONDS) as [EffectStyle, number][]),
    ...Object.entries(skillEffects).map(([skill, { seconds }]): [CustomStyle, number] => [
        getCustomStyle(skill),
        seconds,
    ]),
]);
/** How many seconds an effect takes. 0 if it lasts as long as what causes it. */
export const getEffectSeconds = (style: EffectStyle): number => secondsOf.get(style) ?? 0;
