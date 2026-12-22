import { TICK_RATE } from '../sim/config.ts';
import type { ActorDef, Content, SkillDef, SkillValues } from '../sim/content.ts';
import { getActorDef, getSkillDef } from '../sim/content.ts';
import { getCharges, getSkillIn, hasNeeds, isInUse, isUnlocked } from '../sim/skills.ts';
import { getOpeningLevel } from '../sim/levels.ts';
import { getCooldownRate, getSkillSpeed } from '../sim/actorStats.ts';
import type { Lane, StatName } from '../sim/stats.ts';
import { getIncrease, getSkillMix, getSkillValues, getStats } from '../sim/stats.ts';
import { describeMix } from './statText.ts';
import type { Actor } from '../sim/world.ts';
import { SLOTS } from './bindings.ts';
import { create, createIcon, css, markAsAbout, markAsValue } from './elements.ts';
import { appendKeywordText, createShareElement, getKeyword, getKeywords } from './keywords.ts';
import { pinOnRest } from './tooltipPin.ts';

/** Shorter wind-ups feel instant, so the tooltip only mentions the whole cast. */
const NOTABLE_WINDUP = 0.3;

/** A padlock. */
const LOCK =
    'M7 10 L7 7.5 A5 5 0 0 1 17 7.5 L17 10 L18.5 10 L18.5 20 L5.5 20 L5.5 10 Z M9.2 10 L14.8 10 L14.8 7.5 A2.8 2.8 0 0 0 9.2 7.5 Z';

export interface SkillBar {
    /** Cheap to call every frame. */
    show(player: Actor): void;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Without floating point noise, so that 0.1 + 0.2 is 0.3. */
const inSeconds = (seconds: number) => `${Number(seconds.toFixed(2))} s`;

const LANE_NAMES: Record<Lane, string> = { attack: 'attack damage', spell: 'spell power' };

/** How much faster its user casts it and gets it back, from haste, weapons and tempo. */
export interface SkillPace {
    speed: number;
    cooldownRate: number;
}

/**
 * What sets a skill's pace, and what it grows with. Leaves out what doesn't apply to it. Times are
 * as fast as `pace` makes them.
 */
export function getSkillStats(
    { windup: baseWindup, recovery, moveFactor, cooldown, charges = 1, scales = {} }: SkillDef,
    { speed, cooldownRate }: SkillPace = { speed: 1, cooldownRate: 1 },
): [string, string][] {
    const windup = baseWindup / speed;
    const lanes = [...new Set(Object.values(scales) as Lane[])].map((lane) => LANE_NAMES[lane]);
    return [
        ...(lanes.length > 0
            ? [['Grows with', capitalize(lanes.join(' and '))] as [string, string]]
            : []),
        ['Cast time', inSeconds(windup + recovery / speed)],
        ...(windup >= NOTABLE_WINDUP
            ? [['Takes effect at', inSeconds(windup)] as [string, string]]
            : []),
        ...(moveFactor !== 1
            ? [['Move speed during cast', `${Math.round(moveFactor * 100)}%`] as [string, string]]
            : []),
        ...(cooldown ? [['Cooldown', inSeconds(cooldown / cooldownRate)] as [string, string]] : []),
        ...(charges > 1 ? [['Charges', `${charges}`] as [string, string]] : []),
    ];
}

/**
 * What a skill would deal with what its user has now, with every increase counted, in whole numbers
 * where they grow. Critical hits are left out, because they are a chance.
 */
function getShownValues(content: Content, player: Actor, skill: string, def: SkillDef) {
    const values = getSkillValues(content, player, skill);
    const stats = getStats(content, player);
    const mix = getSkillMix(content, player, skill);
    return Object.fromEntries(
        Object.entries(values).map(([name, value]) => {
            const lane = def.scales?.[name];
            return [name, lane ? Math.round(value * getIncrease(stats, lane, mix)) : value];
        }),
    );
}

/** The damage types a skill deals. What each leaves is part of their own explanations. */
export const getSkillDeals = (content: Content, player: Actor, skill: string): string =>
    describeMix(content, getSkillMix(content, player, skill));

/** A value in a skill's text that grows with a lane: what it comes to now, and its share. */
export interface ScaledValue {
    value: number;
    share: number;
    lane: Lane;
}

export type SkillTextPart = string | ScaledValue;

// Around the name of a value in text, where it grows with a lane. Private use, so never in text.
const OPEN = '\uE000';
const CLOSE = '\uE001';

/**
 * A skill's description, with each value that it `scales` apart from the text around it. `shown`
 * are the values as they come to now. Values that the description works out from those, such as
 * twice one of them, read as plain numbers.
 */
export function getSkillText(def: SkillDef, shown: SkillValues): SkillTextPart[] {
    const { scales = {}, values = {} } = def;
    // A number that reads as its name in text, but counts as itself in sums.
    const tag = (name: string, value: number): number =>
        Object.assign(Object(value) as number, { toString: () => `${OPEN}${name}${CLOSE}` });
    const tagged = Object.fromEntries(
        Object.entries(shown).map(([name, value]) => [
            name,
            scales[name] ? tag(name, value) : value,
        ]),
    );
    const text = def.description?.(tagged) ?? '';
    return text
        .split(new RegExp(`${OPEN}([^${CLOSE}]*)${CLOSE}`))
        .flatMap((part, index): SkillTextPart[] => {
            // Every other part is a name.
            if (index % 2 === 0) return part === '' ? [] : [part];
            const lane = scales[part];
            return lane ? [{ value: shown[part] ?? 0, share: values[part] ?? 0, lane }] : [];
        });
}

/** A lane's share as it reads in brackets, such as `110%`. */
export const formatShare = (share: number): string => `${Math.round(share * 100)}%`;

const LANE_STATS: Record<Lane, StatName> = { attack: 'attackDamage', spell: 'spellPower' };

/** A value that grows, then its share and the icon of its lane, such as `12 (110% ⚔)`. */
function appendScaled(parent: HTMLElement, content: Content, { value, share, lane }: ScaledValue) {
    const number = document.createElement('b');
    number.textContent = `${value}`;
    parent.append(number, ' ');
    const entry = content.glossary?.[LANE_STATS[lane]];
    const keyword = entry && getKeyword(getKeywords(content), entry.name);
    const text = formatShare(share);
    const scaling = keyword
        ? createShareElement(keyword, text)
        : Object.assign(document.createElement('span'), { textContent: `(${text})` });
    scaling.classList.add('scaling');
    scaling.dataset.lane = lane;
    markAsValue(scaling);
    parent.append(scaling);
}

function fillTooltip(
    tooltip: HTMLElement,
    content: Content,
    name: string,
    def: SkillDef,
    values: SkillValues,
    pace: SkillPace,
    deals: string | undefined,
    /** The level at which it opens, while it is locked. */
    opensAt: number | undefined,
): void {
    const keywords = getKeywords(content);
    tooltip.replaceChildren();
    create('name', tooltip, name);
    if (opensAt !== undefined) create('opens', tooltip, `Opens at level ${opensAt}`);
    const description = create('description', tooltip);
    for (const part of getSkillText(def, values)) {
        if (typeof part === 'string')
            appendKeywordText(description, part, keywords, { boldNumbers: true });
        else appendScaled(description, content, part);
    }
    const stats = create('stats', tooltip);
    const row = (label: string, value: string) => {
        appendKeywordText(create('label', stats), label, keywords);
        appendKeywordText(create('value', stats), value, keywords);
    };
    if (deals !== undefined) row('Deals', deals);
    for (const [label, value] of getSkillStats(def, pace)) row(label, value);
}

/** Whether a skill hurts anyone, so that its damage types mean something. */
const isHarmful = (def: SkillDef) => def.scales !== undefined || def.damageType !== undefined;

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
                markAsAbout(slot, 'skill', skill);
                const { main, hot } = def.theme ?? { main: 0xffffff, hot: 0xffffff };
                slot.style.setProperty('--main', css(main));
                slot.style.setProperty('--hot', css(hot));
                if (def.icon !== undefined) slot.append(createIcon(def.icon));
                const tooltip = create('tooltip', slot);
                tooltip.setAttribute('role', 'tooltip');
                tooltip.dataset.keywords = '';
                pinOnRest(slot, tooltip);
                tooltips.push({ tooltip, name, skill, def });
            }
            if (skill !== undefined && getOpeningLevel(player, skill) > 1)
                create('lock', slot).append(createIcon(LOCK));
            const shade = create('shade', slot);
            const seconds = create('seconds', slot);
            markAsValue(create('key', slot, label));
            const hasCharges = (def?.charges ?? 1) > 1;
            const count = hasCharges ? create('charges', slot) : undefined;
            const total = (def?.cooldown ?? 0) * TICK_RATE;
            return { slot, skill, total, shade, seconds, count };
        });

    let tooltips: { tooltip: HTMLElement; name: string; skill: string; def: SkillDef }[] = [];
    let kind: string | undefined;
    let slots: ReturnType<typeof createSlots> = [];
    /** What the tooltips were last written for. */
    let shownFor = '';
    return {
        show(player) {
            const { health, cooldowns } = player;
            if (kind !== player.kind) {
                ({ kind } = player);
                bar.replaceChildren();
                tooltips = [];
                slots = createSlots(getActorDef(content, kind));
                shownFor = '';
            }
            // What they say depends on what the player wears, on buffs that change stats, and on what
            // is still locked.
            const stats = getStats(content, player);
            const locked = tooltips.filter(({ skill }) => !isUnlocked(content, player, skill));
            const state = JSON.stringify([
                player.inventory?.worn ?? {},
                stats,
                locked.map(({ skill }) => skill),
            ]);
            if (state !== shownFor) {
                shownFor = state;
                for (const one of tooltips) {
                    const { tooltip, name, skill, def } = one;
                    const pace = {
                        speed: getSkillSpeed(content, player, skill),
                        cooldownRate: getCooldownRate(content, player),
                    };
                    const values = getShownValues(content, player, skill, def);
                    const deals = isHarmful(def)
                        ? getSkillDeals(content, player, skill)
                        : undefined;
                    const opensAt = locked.includes(one)
                        ? getOpeningLevel(getActorDef(content, player.kind), skill)
                        : undefined;
                    fillTooltip(tooltip, content, name, def, values, pace, deals, opensAt);
                }
            }
            for (const { slot, skill, total, shade, seconds, count } of slots) {
                if (skill === undefined) continue;
                const charges = getCharges(content, player, skill);
                // Until the next charge is back.
                const all = cooldowns[skill] ?? 0;
                const left = charges > 0 ? 0 : all % total || total;
                if (count && count.textContent !== `${charges}`) count.textContent = `${charges}`;
                const isUsable = hasNeeds(content, player, skill);
                const usable = isUsable ? 'ready' : 'lacking';
                const state = !isUnlocked(content, player, skill)
                    ? 'locked'
                    : left > 0
                      ? 'cooling'
                      : usable;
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
