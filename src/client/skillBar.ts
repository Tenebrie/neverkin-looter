import { TICK_RATE } from '../sim/config.ts';
import type { ActorDef, Content, SkillDef } from '../sim/content.ts';
import { getActorDef, getSkillDef } from '../sim/content.ts';
import { getCharges, getSkillIn, hasNeeds, isInUse } from '../sim/skills.ts';
import type { Actor } from '../sim/world.ts';
import { SLOTS } from './bindings.ts';
import { create, createIcon, css } from './elements.ts';

/** Shorter wind-ups feel instant, so the tooltip only mentions the whole cast. */
const NOTABLE_WINDUP = 0.3;

export interface SkillBar {
    /** Cheap to call every frame. */
    show(player: Actor): void;
}

/** Without floating point noise, so that 0.1 + 0.2 is 0.3. */
const inSeconds = (seconds: number) => `${Number(seconds.toFixed(2))} s`;

/** What sets a skill's pace. Leaves out what doesn't apply to it. */
export function getSkillStats({
    windup,
    recovery,
    moveFactor,
    cooldown,
    charges = 1,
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
        ...(charges > 1 ? [['Charges', `${charges}`] as [string, string]] : []),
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

/** Our skills, with their keys, cooldowns and tooltips. */
export function createSkillBar(host: HTMLElement, content: Content): SkillBar {
    const bar = create('', host);
    bar.id = 'skill-bar';
    // Clicks here aren't attacks.
    bar.addEventListener('pointerdown', (event) => event.stopPropagation());
    const createSlots = (player: ActorDef) =>
        SLOTS.map(({ label, slot: position }) => {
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
            const hasCharges = (def?.charges ?? 1) > 1;
            const count = hasCharges ? create('charges', slot) : undefined;
            const total = (def?.cooldown ?? 0) * TICK_RATE;
            return { slot, skill, total, shade, seconds, count };
        });

    let kind: string | undefined;
    let slots: ReturnType<typeof createSlots> = [];
    return {
        show(player) {
            const { health, cooldowns } = player;
            if (kind !== player.kind) {
                ({ kind } = player);
                bar.replaceChildren();
                slots = createSlots(getActorDef(content, kind));
            }
            for (const { slot, skill, total, shade, seconds, count } of slots) {
                if (skill === undefined) continue;
                const charges = getCharges(content, player, skill);
                // Until the next charge is back.
                const all = cooldowns[skill] ?? 0;
                const left = charges > 0 ? 0 : all % total || total;
                if (count && count.textContent !== `${charges}`) count.textContent = `${charges}`;
                const isUsable = hasNeeds(content, player, skill);
                const state = left > 0 ? 'cooling' : isUsable ? 'ready' : 'lacking';
                // Changing to ready plays an animation, see index.html.
                if (slot.dataset.state !== state) slot.dataset.state = state;
                const isActive = `${health > 0 && isInUse(content, player, skill)}`;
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
