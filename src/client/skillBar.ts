import { TICK_RATE } from '../sim/config.ts';
import type { Content, SkillDef, SkillValues } from '../sim/content.ts';
import { getSkillDef } from '../sim/content.ts';
import {
    getCharges,
    getCooldown,
    getRecharge,
    getNextSkill,
    getReadiness,
    getSkillIn,
    getSlotLevel,
    getVariations,
    hasNeeds,
    hasWeapon,
    isInUse,
    isUnlocked,
    isWorthUsing,
} from '../sim/skills.ts';
import { getCooldownRate, getSkillSpeed } from '../sim/actorStats.ts';
import type { Growth, Power, StatName } from '../sim/stats.ts';
import {
    getIncrease,
    getGrowth,
    getSkillMix,
    getSkillValues,
    getStats,
    getWeaponsFor,
    usesWeapons,
} from '../sim/stats.ts';
import type { Theme } from '../sim/theme.ts';
import type { Actor } from '../sim/world.ts';
import type { ButtonState } from './bar/buttonMotion.ts';
import type { ButtonPlace } from './bar/barLayout.ts';
import { BUTTONS } from './bar/barLayout.ts';
import { rgbOf } from './bar/motion.ts';
import { SLOTS } from './bindings.ts';
import { create, createIcon, css, markAsAbout, markAsValue } from './elements.ts';
import { appendKeywordText, createShareElement, getKeyword, getKeywords } from './keywords.ts';
import { makePinnable } from './tooltipPin.ts';

/** Shorter wind-ups feel instant, so the tooltip only mentions the whole cast. */
const NOTABLE_WINDUP = 0.3;

/** A padlock. */
const LOCK =
    'M7 10 L7 7.5 A5 5 0 0 1 17 7.5 L17 10 L18.5 10 L18.5 20 L5.5 20 L5.5 10 Z M9.2 10 L14.8 10 L14.8 7.5 A2.8 2.8 0 0 0 9.2 7.5 Z';

export interface SkillBar {
    /** Cheap to call every frame. Returns what each of the `BUTTONS` should look like. */
    show(player: Actor): readonly ButtonState[];
}

/** Without floating point noise, so that 0.1 + 0.2 is 0.3. */
const inSeconds = (seconds: number) => `${Number(seconds.toFixed(2))} s`;

/** How much faster its user casts it and gets it back, from haste, weapons and tempo. */
export interface SkillPace {
    speed: number;
    cooldownRate: number;
}

/**
 * What sets a skill's pace. Leaves out what doesn't apply to it. Times are as fast as `pace` makes
 * them.
 */
export function getSkillStats(
    def: SkillDef,
    { speed, cooldownRate }: SkillPace = { speed: 1, cooldownRate: 1 },
): [string, string][] {
    const { recovery, moveFactor } = def;
    const { seconds, charges } = getRecharge(def);
    const windup = def.windup / speed;
    return [
        ['Cast time', inSeconds(windup + recovery / speed)],
        ...(windup >= NOTABLE_WINDUP
            ? [['Takes effect at', inSeconds(windup)] as [string, string]]
            : []),
        ...(moveFactor !== 1
            ? [['Move speed during cast', `${Math.round(moveFactor * 100)}%`] as [string, string]]
            : []),
        ...(seconds > 0
            ? [['Cooldown', inSeconds(seconds / cooldownRate)] as [string, string]]
            : []),
        ...(charges > 1 ? [['Charges', `${charges}`] as [string, string]] : []),
    ];
}

/**
 * Why its user can't use a skill with the weapons they hold, such as `Needs a ranged weapon`. One with
 * variations takes what any of them needs.
 */
export function describeNeeds(content: Content, skill: string): string {
    const names = getVariations(content, skill).flatMap((one) => {
        const { needs } = getSkillDef(content, one);
        if (needs === undefined) return [];
        const name =
            content.weaponKinds?.[needs] ?? `${content.itemTags?.[needs]?.name ?? needs} weapon`;
        return [`${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`];
    });
    return `Needs ${[...new Set(names)].join(' or ')}`;
}

/**
 * What a skill would deal with what its user has now, with every increase counted, in whole numbers
 * where they grow. Critical hits are left out, because they are a chance.
 */
function getShownValues(
    content: Content,
    player: Actor,
    skill: string,
    growth: SkillTurn['growth'],
    turn: number,
) {
    const scales = getSkillDef(content, skill).scales ?? {};
    const values = getSkillValues(content, player, skill, undefined, turn);
    const stats = getStats(content, player);
    const mix = getSkillMix(content, player, skill);
    return Object.fromEntries(
        Object.entries(values).map(([name, value]) => {
            if (name in scales) return [name, Math.round(value * getIncrease(stats, mix))];
            // Not an amount of damage, such as a radius.
            return [name, growth[name] ? Number(value.toFixed(1)) : value];
        }),
    );
}

/** A value in a skill's text that grows: what it comes to now, and what by. */
export interface ScaledValue {
    value: number;
    growth: readonly Growth[];
}

export type SkillTextPart = string | ScaledValue;

// Around the name of a value in text, where it grows with a power. Private use, so never in text.
const OPEN = '\uE000';
const CLOSE = '\uE001';

/**
 * A skill's description, with each value that grows apart from the text around it. `shown` are the
 * values as they come to now. Values that the description works out from those, such as twice one of
 * them, read as plain numbers. `growth` says what they grow by for someone, see `getGrowth`.
 */
export function getSkillText(
    def: Pick<SkillDef, 'description'>,
    shown: SkillValues,
    growth: SkillTurn['growth'] = {},
): SkillTextPart[] {
    // A number that reads as its name in text, but counts as itself in sums.
    const tag = (name: string, value: number): number =>
        Object.assign(Object(value) as number, { toString: () => `${OPEN}${name}${CLOSE}` });
    const tagged = Object.fromEntries(
        Object.entries(shown).map(([name, value]) => [
            name,
            growth[name] ? tag(name, value) : value,
        ]),
    );
    const text = def.description?.(tagged) ?? '';
    return text
        .split(new RegExp(`${OPEN}([^${CLOSE}]*)${CLOSE}`))
        .flatMap((part, index): SkillTextPart[] => {
            // Every other part is a name.
            if (index % 2 === 0) return part === '' ? [] : [part];
            return [{ value: shown[part] ?? 0, growth: growth[part] ?? [] }];
        });
}

/** A share as it reads in brackets, such as `110%`, or `1.5%` for a small one. */
export const formatShare = (share: number): string => {
    const percent = share * 100;
    return `${percent < 10 ? Number(percent.toFixed(1)) : Math.round(percent)}%`;
};

const POWER_STATS: Record<Power, StatName> = {
    attack: 'attackDamage',
    spell: 'spellPower',
    thorns: 'thorns',
};

/** What a skill comes to when it is the turn of one of its user's weapons. */
interface SkillTurn {
    values: SkillValues;
    /** What its values grow by, see `getGrowth`. */
    growth: Readonly<Record<string, readonly Growth[]>>;
}

/** A skill with each of the weapons that it uses, in their order. */
export function getSkillTurns(content: Content, player: Actor, skill: string): SkillTurn[] {
    const count = usesWeapons(content, skill)
        ? (getWeaponsFor(content, player, skill)?.length ?? 1)
        : 1;
    return Array.from({ length: Math.max(1, count) }, (_, turn) => {
        const growth = getGrowth(content, player, skill, turn);
        return { growth, values: getShownValues(content, player, skill, growth, turn) };
    });
}

/** A value that grows, then each share and the icon of its power, such as `12 (110% ⚔)`. */
function appendScaled(parent: HTMLElement, content: Content, { value, growth }: ScaledValue) {
    const number = document.createElement('b');
    number.textContent = `${value}`;
    parent.append(number);
    for (const { power, share } of growth) {
        parent.append(' ');
        const entry = content.glossary?.[POWER_STATS[power]];
        const keyword = entry && getKeyword(getKeywords(content), entry.name);
        const text = formatShare(share);
        const scaling = keyword
            ? createShareElement(keyword, text)
            : Object.assign(document.createElement('span'), { textContent: `(${text})` });
        scaling.classList.add('scaling');
        scaling.dataset.power = power;
        markAsValue(scaling);
        parent.append(scaling);
    }
}

const hasSamePowers = (one: ScaledValue, other: ScaledValue): boolean =>
    one.growth.map(({ power }) => power).join() === other.growth.map(({ power }) => power).join();

function fillTooltip(
    tooltip: HTMLElement,
    content: Content,
    name: string,
    def: SkillDef,
    turns: readonly SkillTurn[],
    pace: SkillPace,
    /** Why it can't be used for now, such as the level at which it opens. */
    obstacles: readonly string[],
): void {
    const keywords = getKeywords(content);
    tooltip.replaceChildren();
    create('name', tooltip, name);
    for (const obstacle of obstacles) create('obstacle', tooltip, obstacle);
    let description = create('description', tooltip);
    const [text = [], ...others] = turns.map(({ values, growth }) =>
        getSkillText(def, values, growth),
    );
    for (const [place, part] of text.entries()) {
        if (typeof part !== 'string') {
            appendScaled(description, content, part);
            // What another weapon makes of it when its turn comes.
            for (const other of others) {
                const its = other[place];
                if (typeof its !== 'object') continue;
                if (its.value === part.value && hasSamePowers(its, part)) continue;
                description.append(' or ');
                appendScaled(description, content, its);
            }
            continue;
        }
        // Each new line starts a paragraph.
        part.split('\n').forEach((text, index) => {
            if (index > 0) description = create('description', tooltip);
            appendKeywordText(description, text, keywords, { boldNumbers: true });
        });
    }
    const stats = create('stats', tooltip);
    const row = (label: string, value: string) => {
        appendKeywordText(create('label', stats), label, keywords);
        appendKeywordText(create('value', stats), value, keywords);
    };
    for (const [label, value] of getSkillStats(def, pace)) row(label, value);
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
    const createSlot = (
        { slot: position, x, y, size, isExtra = false }: ButtonPlace,
        player: Actor,
    ) => {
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
        slot.hidden = isExtra && skill === undefined;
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
            // Another weapon can bring another variation of a skill.
            slots = slots.map((old, index) => {
                const button = BUTTONS[index];
                if (!button || getSkillIn(content, player, old.position) === old.skill) return old;
                const changed = createSlot(button, player);
                old.slot.replaceWith(changed.slot);
                shownFor = '';
                return changed;
            });
            // What they say depends on what the player wears, on buffs that change stats, and on what
            // is still locked.
            const stats = getStats(content, player);
            const locked = slots
                .map(({ position }) => position)
                .filter((position) => !isUnlocked(content, player, position));
            const state = JSON.stringify([player.inventory?.worn ?? {}, stats, locked]);
            if (state !== shownFor) {
                shownFor = state;
                for (const { position, tooltip, skill, def } of slots) {
                    if (!tooltip || skill === undefined || !def) continue;
                    const pace = {
                        speed: getSkillSpeed(content, player, skill),
                        cooldownRate: getCooldownRate(content, player),
                    };
                    const turns = getSkillTurns(content, player, skill);
                    const obstacles = [
                        ...(locked.includes(position)
                            ? [`Opens at level ${getSlotLevel(content, player, position)}`]
                            : []),
                        ...(hasWeapon(content, player, skill)
                            ? []
                            : [describeNeeds(content, skill)]),
                    ];
                    const name = def.name ?? skill;
                    fillTooltip(tooltip, content, name, def, turns, pace, obstacles);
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
