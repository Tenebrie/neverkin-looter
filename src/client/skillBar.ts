import { TICK_RATE } from '../sim/config.ts';
import type { ActorDef, Content, SkillDef, SkillValues } from '../sim/content.ts';
import { getActorDef, getBuffDef, getSkillDef } from '../sim/content.ts';
import { getCharges, getSkillIn, hasNeeds, isInUse } from '../sim/skills.ts';
import { getCooldownRate, getSkillSpeed } from '../sim/actorStats.ts';
import type { DamageType, Lane } from '../sim/stats.ts';
import { getIncrease, getSkillMix, getSkillValues, getStats } from '../sim/stats.ts';
import { describeMix } from './statText.ts';
import type { Actor } from '../sim/world.ts';
import { SLOTS } from './bindings.ts';
import { create, createIcon, css } from './elements.ts';

/** Shorter wind-ups feel instant, so the tooltip only mentions the whole cast. */
const NOTABLE_WINDUP = 0.3;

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

/** The damage types a skill deals, and what each leaves on whoever it hits, by name and in full. */
export function getSkillMechanics(
    content: Content,
    player: Actor,
    skill: string,
): { deals: string; leaves: { name: string; description: string }[] } {
    const mix = getSkillMix(content, player, skill);
    const leaves = (Object.keys(mix) as DamageType[]).flatMap((type) => {
        const buff = content.damageTypes?.[type].ailment;
        if (!buff || !mix[type]) return [];
        const { name = buff, description = '' } = getBuffDef(content, buff);
        return [{ name, description }];
    });
    return { deals: describeMix(content, mix), leaves };
}

function fillTooltip(
    tooltip: HTMLElement,
    name: string,
    def: SkillDef,
    values: SkillValues,
    pace: SkillPace,
    mechanics: ReturnType<typeof getSkillMechanics> | undefined,
): void {
    tooltip.replaceChildren();
    create('name', tooltip, name);
    const description = create('description', tooltip);
    const text = def.description?.(values) ?? '';
    // Numbers are what players compare, so they stand out.
    for (const part of text.split(/(\d+(?:\.\d+)?%?)/)) {
        if (!/^\d/.test(part)) {
            description.append(part);
            continue;
        }
        const number = document.createElement('b');
        number.textContent = part;
        description.append(number);
    }
    const stats = create('stats', tooltip);
    if (mechanics) {
        create('label', stats, 'Deals');
        create('value', stats, mechanics.deals);
        if (mechanics.leaves.length > 0) {
            create('label', stats, 'Leaves');
            const value = create('value', stats);
            for (const [index, { name: effect, description }] of mechanics.leaves.entries()) {
                if (index > 0) value.append(', ');
                create('effect', value, effect).title = description;
            }
        }
    }
    for (const [label, value] of getSkillStats(def, pace)) {
        create('label', stats, label);
        create('value', stats, value);
    }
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
                slot.dataset.skill = skill;
                const { main, hot } = def.theme ?? { main: 0xffffff, hot: 0xffffff };
                slot.style.setProperty('--main', css(main));
                slot.style.setProperty('--hot', css(hot));
                if (def.icon !== undefined) slot.append(createIcon(def.icon));
                const tooltip = create('tooltip', slot);
                tooltip.setAttribute('role', 'tooltip');
                tooltips.push({ tooltip, name, skill, def });
            }
            const shade = create('shade', slot);
            const seconds = create('seconds', slot);
            create('key', slot, label);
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
            // What they say depends on what the player wears, and on buffs that change stats.
            const stats = getStats(content, player);
            const state = JSON.stringify([player.inventory?.worn ?? {}, stats]);
            if (state !== shownFor) {
                shownFor = state;
                for (const { tooltip, name, skill, def } of tooltips) {
                    const pace = {
                        speed: getSkillSpeed(content, player, skill),
                        cooldownRate: getCooldownRate(content, player),
                    };
                    const values = getShownValues(content, player, skill, def);
                    const mechanics = isHarmful(def)
                        ? getSkillMechanics(content, player, skill)
                        : undefined;
                    fillTooltip(tooltip, name, def, values, pace, mechanics);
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
