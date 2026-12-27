import { getSkillTheme } from './skillTheme.ts';
import type { Content, SkillDef } from '../sim/content.ts';
import { getActorDef, getSkillDef } from '../sim/content.ts';
import { getOpeningLevel } from '../sim/levels.ts';
import { getSkillChoice, listChoosableSkills, OPEN_SLOTS } from '../sim/skillChoice.ts';
import { getVariation } from '../sim/skills.ts';
import type { Wielder } from '../sim/wornAffixes.ts';
import { SKILLS, SLOTS } from './bindings.ts';
import { create, createIcon, css } from './elements.ts';

/**
 * The skills that open for someone on the way from one level to another, with their keys. For one that is in no
 * slot, it is the key of the list, to go and put it in one.
 */
export function getOpenedSkills(
    content: Content,
    actor: Wielder,
    from: number,
    level: number,
): { key: string; name: string; def: SkillDef }[] {
    const choice = getSkillChoice(content, actor);
    return listChoosableSkills(content, actor).flatMap((listed) => {
        const opensAt = getOpeningLevel(getActorDef(content, actor), listed);
        if (opensAt <= from || opensAt > level) return [];
        const slot = OPEN_SLOTS.find((other) => choice[other] === listed);
        const { label } = SLOTS.find((binding) => binding.slot === slot) ?? SKILLS;
        const skill = getVariation(content, actor, listed);
        const def = getSkillDef(content, skill);
        return [{ key: label, name: def.name ?? skill, def }];
    });
}

/** Tells us about our own new level and the skill it opened, for a moment. */
export function createLevelBanner(host: HTMLElement, content: Content) {
    let banner: HTMLElement | undefined;
    return {
        announce(player: Wielder, from: number, level: number): void {
            banner?.remove();
            const shown = create('hud', host);
            banner = shown;
            shown.id = 'level-up';
            create('level', shown, `Level ${level}`);
            for (const { key, name, def } of getOpenedSkills(content, player, from, level)) {
                const opened = create('opened', shown);
                const { main, hot } = getSkillTheme(content, player, def);
                opened.style.setProperty('--main', css(main));
                opened.style.setProperty('--hot', css(hot));
                if (def.icon !== undefined) opened.append(createIcon(def.icon));
                create('', opened, `${name} unlocked`);
                const cap = document.createElement('kbd');
                cap.textContent = key;
                opened.append(cap);
            }
            // Its animation in index.html says how long it stays.
            shown.addEventListener('animationend', () => shown.remove());
        },
    };
}
