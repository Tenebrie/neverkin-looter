import type { Content } from '../sim/content.ts';
import { getExperienceAt, getHighestLevel, getLevel } from '../sim/levels.ts';
import type { Actor } from '../sim/world.ts';
import { create } from './elements.ts';

/** How far a player is from the next level. Nothing in a game without levels. */
export function describeExperience(
    content: Pick<Content, 'levels'>,
    player: Pick<Actor, 'experience'>,
): { level: number; part: number; text: string } | undefined {
    const { levels } = content;
    if (!levels) return undefined;
    const level = getLevel(content, player);
    if (level === getHighestLevel(levels))
        return { level, part: 1, text: `Level ${level}, the highest for now` };
    const from = getExperienceAt(levels, level);
    const needed = getExperienceAt(levels, level + 1) - from;
    const gained = Math.max(0, (player.experience ?? 0) - from);
    const text = `${Math.floor(gained)} of ${needed} experience to level ${level + 1}`;
    return { level, part: Math.min(1, gained / needed), text };
}

/** Our level and the way to the next one, along the bottom of the skill bar. */
export function createExperienceBar(host: HTMLElement, content: Content) {
    const bar = create('', host);
    bar.id = 'experience';
    bar.hidden = true;
    // Clicks here aren't attacks.
    bar.addEventListener('pointerdown', (event) => event.stopPropagation());
    bar.addEventListener('mousedown', (event) => event.stopPropagation());
    const badge = create('level', bar);
    badge.append('Level');
    const number = document.createElement('b');
    badge.append(number);
    const fill = create('fill', bar);
    let shown = '';
    return {
        /** Cheap to call every frame. */
        show(player: Pick<Actor, 'experience'>): void {
            const state = describeExperience(content, player);
            if (!state || state.text === shown) return;
            shown = state.text;
            bar.hidden = false;
            bar.title = state.text;
            bar.dataset.level = `${state.level}`;
            number.textContent = `${state.level}`;
            fill.style.transform = `scaleX(${state.part.toFixed(4)})`;
        },
    };
}
