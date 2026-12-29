import { getCastPace, getCooldownRate, getSkillSpeed } from '../sim/actorStats.ts';
import type { Content, SkillDef, SkillValues } from '../sim/content.ts';
import { getActorDef, getSkillDef } from '../sim/content.ts';
import { getLevel, getOpeningLevel } from '../sim/levels.ts';
import type { SkillName } from '../sim/names.ts';
import { getRecharge, getVariation, hasWeapon, listVariationsInTurn } from '../sim/skills.ts';
import { getVariations } from '../sim/skillVariations.ts';
import type { Growth, Power, StatName } from '../sim/stats.ts';
import {
    getGrowth,
    getIncrease,
    getSkillMix,
    getSkillValues,
    getStats,
    getWeaponsFor,
    getWidening,
    usesBoth,
    usesWeapons,
} from '../sim/stats.ts';
import type { WeaponDef } from '../sim/weapons.ts';
import type { Actor } from '../sim/world.ts';
import { create, markAsValue } from './elements.ts';
import { appendKeywordText, createShareElement, getKeyword, getKeywords } from './keywords.ts';

/** Shorter wind-ups feel instant, so the tooltip only mentions the whole cast. */
const NOTABLE_WINDUP = 0.3;

/** Without floating point noise, so that 0.1 + 0.2 is 0.3. */
const inSeconds = (seconds: number) => `${Number(seconds.toFixed(2))} s`;

/** How much faster its user casts it and gets it back, from haste, weapons and tempo. */
export interface SkillPace {
    speed: number;
    cooldownRate: number;
    /** How fast they walk while they use it, from its `moveFactor`. */
    getWalk: (moveFactor: number) => number;
}

/**
 * What sets a skill's pace. Leaves out what doesn't apply to it. Times are as fast as `pace` makes
 * them.
 */
export function getSkillStats(
    def: SkillDef,
    { speed, cooldownRate, getWalk }: SkillPace = {
        ...{ speed: 1, cooldownRate: 1, getWalk: (moveFactor) => moveFactor },
    },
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
            ? [
                  ['Move speed during cast', `${Math.round(getWalk(moveFactor) * 100)}%`] as [
                      string,
                      string,
                  ],
              ]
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
            content.weaponKinds?.[needs]?.name ??
            `${content.itemTags?.[needs]?.name ?? needs} weapon`;
        return [`${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`];
    });
    return `Needs ${[...new Set(names)].join(' or ')}`;
}

/** From here on, decimals say nothing any more. */
const LARGE = 20;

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
    const mix = getSkillMix(content, player, skill, turn);
    return Object.fromEntries(
        Object.entries(values).map(([name, value]) => {
            if (name in scales) {
                const dealt = value * getIncrease(content, player, stats, mix);
                // Less than 1 would read as nothing at all.
                return [name, dealt < 1 ? Number(dealt.toFixed(1)) : Math.round(dealt)];
            }
            if (name === 'radius') return [name, Number((value * getWidening(stats)).toFixed(1))];
            // Not an amount of damage, such as a duration, or what bleeding takes.
            return [name, growth[name] ? Number(value.toFixed(value < LARGE ? 1 : 0)) : value];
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
 * them, read as plain numbers. `growth` says what they grow by for someone, see `getGrowth`, and `weapon` is what they
 * use it with.
 */
export function getSkillText(
    def: Pick<SkillDef, 'description'>,
    shown: SkillValues,
    growth: SkillTurn['growth'] = {},
    weapon?: WeaponDef,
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
    const text = def.description?.(tagged, weapon) ?? '';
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
    weapon?: WeaponDef;
}

/** A skill with each of the weapons that it uses, in their order. */
export function getSkillTurns(content: Content, player: Actor, skill: string): SkillTurn[] {
    const weapons = usesWeapons(content, skill)
        ? (getWeaponsFor(content, player, skill) ?? [])
        : [];
    return Array.from({ length: Math.max(1, weapons.length) }, (_, turn) => {
        const growth = getGrowth(content, player, skill, turn);
        const { weapon } = weapons[turn] ?? {};
        const values = getShownValues(content, player, skill, growth, turn);
        return { growth, values, ...(weapon && { weapon }) };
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

/** What a skill does, with what its user has now. Each new line of it starts a paragraph. */
export function appendDescription(
    host: HTMLElement,
    content: Content,
    def: SkillDef,
    turns: readonly SkillTurn[],
    /** Whether each of them is there every time, rather than one after the other. */
    isAtOnce = false,
): void {
    const keywords = getKeywords(content);
    let description = create('description', host);
    const [text = [], ...others] = turns.map(({ values, growth, weapon }) =>
        getSkillText(def, values, growth, weapon),
    );
    for (const [place, part] of text.entries()) {
        if (typeof part !== 'string') {
            appendScaled(description, content, part);
            // What another weapon makes of it, when its turn comes or at the same time.
            for (const other of others) {
                const its = other[place];
                if (typeof its !== 'object') continue;
                if (its.value === part.value && hasSamePowers(its, part)) continue;
                description.append(isAtOnce ? ' and ' : ' or ');
                appendScaled(description, content, its);
            }
            continue;
        }
        // Each new line starts a paragraph.
        part.split('\n').forEach((text, index) => {
            if (index > 0) description = create('description', host);
            appendKeywordText(description, text, keywords, { boldNumbers: true });
        });
    }
}

function fillTooltip(
    tooltip: HTMLElement,
    content: Content,
    name: string,
    def: SkillDef,
    turns: readonly SkillTurn[],
    pace: SkillPace,
    isAtOnce: boolean,
    /** Why it can't be used for now, such as the level at which it opens. */
    obstacles: readonly string[],
): void {
    const keywords = getKeywords(content);
    tooltip.replaceChildren();
    create('name', tooltip, name);
    for (const obstacle of obstacles) create('obstacle', tooltip, obstacle);
    appendDescription(tooltip, content, def, turns, isAtOnce);
    const stats = create('stats', tooltip);
    const row = (label: string, value: string) => {
        appendKeywordText(create('label', stats), label, keywords);
        appendKeywordText(create('value', stats), value, keywords);
    };
    for (const [label, value] of getSkillStats(def, pace)) row(label, value);
}

/** Writes everything about a skill, in the variations that its user has now. */
export function showSkill(
    tooltip: HTMLElement,
    content: Content,
    player: Actor,
    /** As their class lists it. */
    listed: SkillName,
): void {
    const skill = getVariation(content, player, listed);
    const def = getSkillDef(content, skill);
    const pace = {
        speed: getSkillSpeed(content, player, 'now', skill),
        cooldownRate: getCooldownRate(content, player, 'now'),
        getWalk: (moveFactor: number) => getCastPace(content, player, 'now', moveFactor),
    };
    const obstacles = [
        ...getLock(content, player, listed),
        ...(hasWeapon(content, player, skill) ? [] : [describeNeeds(content, skill)]),
    ];
    const turns = getSkillTurns(content, player, skill);
    const isAtOnce = usesBoth(content, player, skill);
    fillTooltip(tooltip, content, def.name ?? skill, def, turns, pace, isAtOnce, obstacles);
    // With another kind of weapon in the other hand, that does something else every other time, or at the same time.
    const other = listVariationsInTurn(content, player, listed).find((one) => one !== skill);
    if (other === undefined) return;
    const otherDef = getSkillDef(content, other);
    create(
        'name',
        tooltip,
        `${isAtOnce ? 'Together with' : 'In turns with'} ${otherDef.name ?? other}`,
    );
    appendDescription(tooltip, content, otherDef, getSkillTurns(content, player, other));
}

interface SkillState {
    worn: object | undefined;
    level: number;
    text: string;
}
/** The last one with these stats. */
const skillStates = new WeakMap<object, SkillState>();

/**
 * What texts about someone's skills depend on: what they wear, buffs that change stats, and their level. Cheap to
 * call every frame: what they wear and their stats are replaced rather than changed, so the same ones say the same.
 */
export function describeSkillState(content: Content, player: Actor): string {
    const worn = player.inventory?.worn;
    const stats = getStats(content, player);
    const level = getLevel(content, player);
    const known = skillStates.get(stats);
    if (known && known.worn === worn && known.level === level) return known.text;
    const text = JSON.stringify([worn ?? {}, stats, level]);
    skillStates.set(stats, { worn, level, text });
    return text;
}

/** Says at which level a skill opens, if it has yet to. */
export function getLock(content: Content, player: Actor, listed: SkillName): string[] {
    const level = getOpeningLevel(getActorDef(content, player), listed);
    return level > getLevel(content, player) ? [`Opens at level ${level}`] : [];
}
