import { TICK_RATE } from '../sim/config.ts';
import type { Content, SkillDef } from '../sim/content.ts';
import { getActorDef, getSkillDef } from '../sim/content.ts';
import { getSkillIn } from '../sim/skills.ts';
import type { Actor } from '../sim/world.ts';
import { SLOTS } from './bindings.ts';

/** Shorter wind-ups feel instant, so the tooltip only mentions the whole cast. */
const NOTABLE_WINDUP = 0.3;

export interface SkillBar {
    /** Cheap to call every frame. */
    show(player: Actor): void;
}

const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

function create(className: string, parent: HTMLElement, text = ''): HTMLElement {
    const element = document.createElement('div');
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
}

function createIcon(path: string): SVGElement {
    const space = 'http://www.w3.org/2000/svg';
    const icon = document.createElementNS(space, 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    const shape = document.createElementNS(space, 'path');
    shape.setAttribute('d', path);
    icon.append(shape);
    return icon;
}

/** Without floating point noise, so that 0.1 + 0.2 is 0.3. */
const inSeconds = (seconds: number) => `${Number(seconds.toFixed(2))} s`;

/** What sets a skill's pace. Leaves out what doesn't apply to it. */
export function getSkillStats({
    windup,
    recovery,
    moveFactor,
    cooldown,
}: SkillDef): [string, string][] {
    return [
        ['Cast time', inSeconds(windup + recovery)],
        ...(windup >= NOTABLE_WINDUP
            ? [['Takes effect at', inSeconds(windup)] as [string, string]]
            : []),
        ...(moveFactor !== 1
            ? [['Move speed during cast', `${Math.round(moveFactor * 100)}%`] as [string, string]]
            : []),
        ...(cooldown ? [['Cooldown', inSeconds(cooldown)] as [string, string]] : []),
    ];
}

function addTooltip(slot: HTMLElement, name: string, def: SkillDef): void {
    const tooltip = create('tooltip', slot);
    tooltip.setAttribute('role', 'tooltip');
    create('name', tooltip, name);
    const description = create('description', tooltip);
    // Numbers are what players compare, so they stand out.
    for (const part of (def.description?.(def.values ?? {}) ?? '').split(/(\d+(?:\.\d+)?%?)/)) {
        if (!/^\d/.test(part)) {
            description.append(part);
            continue;
        }
        const number = document.createElement('b');
        number.textContent = part;
        description.append(number);
    }
    const stats = create('stats', tooltip);
    for (const [label, value] of getSkillStats(def)) {
        create('label', stats, label);
        create('value', stats, value);
    }
}

/** The skills of one kind of player, with their keys, cooldowns and tooltips. */
export function createSkillBar(host: HTMLElement, content: Content, kind: string): SkillBar {
    const bar = create('', host);
    bar.id = 'skill-bar';
    // Clicks here aren't attacks.
    bar.addEventListener('pointerdown', (event) => event.stopPropagation());
    const player = getActorDef(content, kind);
    const slots = SLOTS.map(({ label, slot: position }) => {
        const slot = create('slot', bar);
        slot.dataset.position = `${position}`;
        const skill = getSkillIn(player, position);
        const def = skill === undefined ? undefined : getSkillDef(content, skill);
        if (skill !== undefined && def) {
            const name = def.name ?? skill;
            slot.dataset.skill = skill;
            const { main, hot } = def.look?.palette ?? { main: 0xffffff, hot: 0xffffff };
            slot.style.setProperty('--main', css(main));
            slot.style.setProperty('--hot', css(hot));
            if (def.icon !== undefined) slot.append(createIcon(def.icon));
            addTooltip(slot, name, def);
        }
        const shade = create('shade', slot);
        const seconds = create('seconds', slot);
        create('key', slot, label);
        return { slot, skill, total: (def?.cooldown ?? 0) * TICK_RATE, shade, seconds };
    });

    return {
        show({ health, action, cooldowns }) {
            for (const { slot, skill, total, shade, seconds } of slots) {
                if (skill === undefined) continue;
                const left = cooldowns[skill] ?? 0;
                const state = left > 0 ? 'cooling' : 'ready';
                // Changing to ready plays an animation, see index.html.
                if (slot.dataset.state !== state) slot.dataset.state = state;
                const isActive = `${health > 0 && action?.skill === skill}`;
                if (slot.dataset.active !== isActive) slot.dataset.active = isActive;
                const remaining = left / TICK_RATE;
                const text =
                    left <= 0
                        ? ''
                        : remaining < 1
                          ? remaining.toFixed(1)
                          : `${Math.ceil(remaining)}`;
                if (seconds.textContent !== text) seconds.textContent = text;
                if (left > 0) shade.style.setProperty('--left', (left / total).toFixed(3));
            }
        },
    };
}
