import { TICK_RATE } from '../sim/config.ts';
import type { Content, SkillDef } from '../sim/content.ts';
import { getSkillDef } from '../sim/content.ts';
import {
    getCharges,
    getCooldown,
    getRecharge,
    getNextSkill,
    getReadiness,
    getListedSkill,
    getSkillIn,
    getSlotLevel,
    hasNeeds,
    isInUse,
    isUnlocked,
    isWorthUsing,
} from '../sim/skills.ts';
import type { Theme } from '../sim/theme.ts';
import type { Actor } from '../sim/world.ts';
import type { ButtonState } from './bar/buttonMotion.ts';
import type { ButtonPlace } from './bar/barLayout.ts';
import { BUTTONS } from './bar/barLayout.ts';
import { rgbOf } from './bar/motion.ts';
import { SLOTS } from './bindings.ts';
import { create, createIcon, css, markAsAbout, markAsValue } from './elements.ts';
import { describeSkillState, showSkill } from './skillTooltip.ts';
import { makePinnable } from './tooltipPin.ts';

/** A padlock. */
const LOCK =
    'M7 10 L7 7.5 A5 5 0 0 1 17 7.5 L17 10 L18.5 10 L18.5 20 L5.5 20 L5.5 10 Z M9.2 10 L14.8 10 L14.8 7.5 A2.8 2.8 0 0 0 9.2 7.5 Z';

export interface SkillBar {
    /** Cheap to call every frame. Returns what each of the `BUTTONS` should look like. */
    show(player: Actor): readonly ButtonState[];
}

/** A place without a skill, or with one that is still locked, sleeps without a line where it wakes. */
const FAST_ASLEEP = 1.2;
const STEEL: Theme = { hot: 0xc3c9e6, main: 0x5a6076, deep: 0x20222c };

/** The colours of a skill right now, such as those of the card that comes next. */
function getThemeNow({ theme = STEEL, vfx }: SkillDef, { buffs }: Actor): Theme {
    const name = Object.keys(vfx?.withBuff ?? {}).find((buff) => buff in buffs);
    return (name !== undefined && vfx?.withBuff?.[name]?.theme) || theme;
}

/** Seconds as they are counted down, in tenths at the end. */
export const formatCountdown = (seconds: number): string =>
    seconds <= 0 ? '' : seconds < 1 ? seconds.toFixed(1) : `${Math.ceil(seconds)}`;

/** The left or right button of a mouse. */
const MOUSE_LABELS: Readonly<Record<string, string>> = {
    LMB: 'M4 1.2 A3.4 3.4 0 0 0 1.1 5.6 H4 Z',
    RMB: 'M5 1.2 A3.4 3.4 0 0 1 7.9 5.6 H5 Z',
};

/** Says which key it is, or for a button of the mouse shows it. */
function appendKey(slot: HTMLElement, label: string): void {
    const key = create('key', slot);
    markAsValue(key);
    const text = document.createElement('span');
    text.textContent = label;
    key.append(text);
    const side = MOUSE_LABELS[label];
    if (side === undefined) return;
    key.dataset.mouse = '';
    const mouse = createIcon(
        `${side} M4.5 0 A4.5 4.5 0 0 0 0 4.5 V8.5 A4.5 4.5 0 0 0 9 8.5 V4.5 A4.5 4.5 0 0 0 4.5 0 Z M4.5 1 A3.5 3.5 0 0 1 8 4.5 V8.5 A3.5 3.5 0 0 1 1 8.5 V4.5 A3.5 3.5 0 0 1 4.5 1 Z`,
    );
    mouse.setAttribute('viewBox', '0 0 9 13');
    key.append(mouse);
}

/**
 * Our skills, with their keys, cooldowns and tooltips. How the buttons look is up to whoever draws them,
 * see `vesselBar.ts`.
 */
export function createSkillBar(host: HTMLElement, content: Content): SkillBar {
    const bar = create('', host);
    bar.id = 'skill-bar';
    // Clicks here aren't attacks.
    bar.addEventListener('pointerdown', (event) => event.stopPropagation());
    bar.addEventListener('mousedown', (event) => event.stopPropagation());
    const createSlot = ({ slot: position, x, y, size }: ButtonPlace, player: Actor) => {
        const slot = create('slot', bar);
        slot.dataset.position = `${position}`;
        Object.assign(slot.style, {
            left: `${x - size / 2}px`,
            top: `${y - size / 2}px`,
            width: `${size}px`,
            height: `${size}px`,
        });
        const skill = getSkillIn(content, player, position);
        const def = skill === undefined ? undefined : getSkillDef(content, skill);
        let tooltip: HTMLElement | undefined;
        if (skill !== undefined && def) {
            markAsAbout(slot, 'skill', skill);
            const { main, hot } = def.theme ?? { main: 0xffffff, hot: 0xffffff };
            slot.style.setProperty('--main', css(main));
            slot.style.setProperty('--hot', css(hot));
            if (def.icon !== undefined) slot.append(createIcon(def.icon));
            tooltip = create('tooltip', slot);
            tooltip.setAttribute('role', 'tooltip');
            tooltip.dataset.keywords = '';
            makePinnable(slot, tooltip);
        }
        if (skill !== undefined && getSlotLevel(content, player, position) > 1)
            create('lock', slot).append(createIcon(LOCK));
        const seconds = create('seconds', slot);
        if (skill !== undefined)
            appendKey(slot, SLOTS.find((binding) => binding.slot === position)?.label ?? '');
        const recharge = getRecharge(def ?? {});
        const hasCharges = recharge.charges > 1;
        const count = hasCharges ? create('charges', slot) : undefined;
        const total = recharge.seconds * TICK_RATE;
        return { position, slot, skill, def, tooltip, total, seconds, count };
    };

    let kind: string | undefined;
    let slots: ReturnType<typeof createSlot>[] = [];
    /** What the tooltips were last written for. */
    let shownFor = '';
    return {
        show(player) {
            const { health } = player;
            if (kind !== player.kind) {
                ({ kind } = player);
                bar.replaceChildren();
                slots = BUTTONS.map((button) => createSlot(button, player));
                shownFor = '';
            }
            // Another weapon can bring another variation of a skill, and players choose what is where.
            slots = slots.map((old, index) => {
                const button = BUTTONS[index];
                if (!button || getSkillIn(content, player, old.position) === old.skill) return old;
                const changed = createSlot(button, player);
                old.slot.replaceWith(changed.slot);
                shownFor = '';
                return changed;
            });
            const state = describeSkillState(content, player);
            if (state !== shownFor) {
                shownFor = state;
                for (const { position, tooltip } of slots) {
                    const listed = getListedSkill(content, player, position);
                    if (tooltip && listed !== undefined)
                        showSkill(tooltip, content, player, listed);
                }
            }
            return slots.map(
                ({ position, slot, skill, def, total, seconds, count }): ButtonState => {
                    const [hue, light] = [rgbOf(STEEL.main), rgbOf(STEEL.hot)];
                    const still = { isCooling: false, shines: false, isDown: false };
                    if (skill === undefined || !def)
                        return { icon: undefined, hue, light, asleep: FAST_ASLEEP, ...still };
                    // What a press would use, which may be ready while the skill itself is not.
                    const next = getNextSkill(content, player, position) ?? skill;
                    const isFollowUp = next !== skill;
                    const charges = getCharges(content, player, skill);
                    // Until the next charge is back.
                    const all = getCooldown(content, player, skill);
                    const left = isFollowUp
                        ? getCooldown(content, player, next)
                        : charges > 0
                          ? 0
                          : all % total || total;
                    if (count && count.textContent !== `${charges}`)
                        count.textContent = `${charges}`;
                    const isUsable = hasNeeds(content, player, next);
                    const usable = isUsable ? 'ready' : 'lacking';
                    const state = !isUnlocked(content, player, position)
                        ? 'locked'
                        : left > 0
                          ? 'cooling'
                          : usable;
                    // Changing to ready plays an animation, see index.html.
                    if (slot.dataset.state !== state) slot.dataset.state = state;
                    const text = formatCountdown(left / TICK_RATE);
                    if (seconds.textContent !== text) seconds.textContent = text;
                    if (state === 'locked')
                        return { icon: LOCK, hue, light, asleep: FAST_ASLEEP, ...still };
                    const theme = getThemeNow(def, player);
                    return {
                        icon: def.icon,
                        hue: rgbOf(theme.main),
                        light: rgbOf(theme.hot),
                        asleep: Math.max(
                            left / (total || 1),
                            1 - getReadiness(content, player, next),
                        ),
                        isCooling: left > 0,
                        shines: left <= 0 && isWorthUsing(content, player, next),
                        isDown: health > 0 && !!def.channel && isInUse(content, player, position),
                    };
                },
            );
        },
    };
}
