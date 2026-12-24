import type { Content, SkillDef } from '../sim/content.ts';
import { getSkillDef } from '../sim/content.ts';
import { getSkillIn, getSlotLevel } from '../sim/skills.ts';
import type { Wielder } from '../sim/wornAffixes.ts';
import { SLOTS } from './bindings.ts';
import { create, createIcon, css } from './elements.ts';

/** The skills that open for someone on the way from one level to another, with their keys. */
export function getOpenedSkills(
    content: Content,
    actor: Wielder,
    from: number,
    level: number,
): { key: string; name: string; def: SkillDef }[] {
    return SLOTS.flatMap(({ slot, label }) => {
        const skill = getSkillIn(content, actor, slot);
        if (skill === undefined) return [];
        const opensAt = getSlotLevel(content, actor, slot);
        if (opensAt <= from || opensAt > level) return [];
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
                const { main, hot } = def.theme ?? { main: 0xffffff, hot: 0xffffff };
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
