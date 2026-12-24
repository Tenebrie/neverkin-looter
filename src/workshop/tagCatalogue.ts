import { getTagName } from '../net/workshopChangeText.ts';
import type { AltersValue, RollsOnValue } from '../net/workshopChanges.ts';
import type { AffixDef, SlotRule } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { ItemDef } from '../sim/items.ts';
import { getItemTags, getWeaponTags, hasTag } from '../sim/itemTags.ts';
import { DAMAGE_TYPES } from '../sim/stats.ts';
import type { Named } from './catalogue.ts';
import { getPlaces, listAffixes, listItems } from './catalogue.ts';
import { getReach } from './reachableAffixes.ts';

// Which tags there are, and who has them or asks for them.

type Tagged = Pick<Content, 'items' | 'affixes' | 'itemTags' | 'weaponKinds' | 'damageTypes'>;

/** Those that every weapon has some of, beside its kind. */
const WAYS_TO_FIGHT: Readonly<Record<string, string>> = {
    melee: 'Fights up close.',
    ranged: 'Fights from afar.',
    attack: 'Its skills grow with attack damage.',
    spell: 'Its skills grow with spell damage.',
    oneHanded: 'Takes one hand.',
    twoHanded: 'Takes both hands.',
};

/** The types that a weapon can deal on its own, which it has as a tag. */
export const listDamageTypes = ({ damageTypes }: Pick<Content, 'damageTypes'>) =>
    DAMAGE_TYPES.filter((type) => damageTypes?.[type]);
const isDamageType = (tag: string): boolean => DAMAGE_TYPES.some((type) => type === tag);

/** The tags that items can be given. */
export const listOwnTags = ({ itemTags = {} }: Pick<Content, 'itemTags'>): string[] =>
    Object.keys(itemTags);

/** The tags that weapons have for what they are: their kinds, how they fight, and what they deal. */
export const listWeaponTags = (content: Tagged): string[] => {
    const ways = Object.keys(WAYS_TO_FIGHT);
    const had = listItems(content).flatMap(([, def]) => getWeaponTags(def));
    const kinds = [...Object.keys(content.weaponKinds ?? {}), ...had].filter(
        (tag) => !ways.includes(tag) && !isDamageType(tag),
    );
    return [...new Set([...kinds, ...ways, ...had.filter(isDamageType)])];
};

/** What a tag means that weapons have for what they are. */
export const describeWeaponTag = (content: Tagged, tag: string): string =>
    WAYS_TO_FIGHT[tag] ??
    (isDamageType(tag)
        ? `Its weak alignment is ${getTagName(content, tag)}.`
        : `Every ${getTagName(content, tag)}.`);

export const listItemsTagged = (content: Tagged, tag: string): Named<ItemDef>[] =>
    listItems(content).filter(([, def]) => hasTag(def, tag));

export const isAskedFor = (rule: SlotRule | undefined, tag: string): boolean =>
    rule !== undefined && rule !== 'any' && rule.includes(tag);

export const listAffixesAsking = (
    content: Pick<Content, 'affixes'>,
    tag: string,
): Named<AffixDef>[] =>
    listAffixes(content).filter(([, { rollsOn }]) =>
        Object.values(rollsOn).some((rule) => isAskedFor(rule, tag)),
    );

/** Those that make their item have a tag. */
export const listAffixesGiving = (
    content: Pick<Content, 'affixes'>,
    tag: string,
): Named<AffixDef>[] =>
    listAffixes(content).filter(
        ([, { alters }]) => alters?.tags?.includes(tag) || alters?.weakType === tag,
    );

/** Without a tag that is no more, or nothing if that was all it changed. */
export function withoutGiven({ tags, weakType }: AltersValue, tag: string): AltersValue | null {
    const [first, ...others] = (tags ?? []).filter((one) => one !== tag);
    if (first !== undefined)
        return { tags: [first, ...others], ...(weakType !== undefined && { weakType }) };
    return weakType === undefined ? null : { weakType };
}

/** The names of the skills that need it. */
export const listSkillsNeeding = ({ skills }: Pick<Content, 'skills'>, tag: string): string[] =>
    Object.entries(skills)
        .filter(([, { needs }]) => needs === tag)
        .map(([id, { name }]) => name ?? id);

export interface TagGroup {
    title: string;
    tags: readonly string[];
}

/** What an affix can ask for in a slot: what items there have, what they could be given, and what it asks. */
export function groupTagsAt(content: Tagged, slot: string, rule: SlotRule | undefined): TagGroup[] {
    const here = listItems(content).filter(([, def]) => getPlaces(def).includes(slot));
    const had = new Set(here.flatMap(([, def]) => getItemTags(def)));
    const [own, fromWeapon] = [listOwnTags(content), listWeaponTags(content)];
    const isWay = (tag: string) => Object.hasOwn(WAYS_TO_FIGHT, tag);
    const isKind = (tag: string) => !isWay(tag) && !isDamageType(tag);
    const given = new Set(
        here.flatMap(([, def]) => [...getReach(content, def).tags]).filter((tag) => !had.has(tag)),
    );
    // Only weapons deal anything on their own.
    const types = here.some(([, { weapon }]) => weapon) ? listDamageTypes(content) : [];
    const left = [...own, ...types].filter((tag) => !had.has(tag) && !given.has(tag));
    const offered = new Set([...own, ...types, ...given, ...had]);
    // Such as one that a draft has removed since, which is here to be taken off.
    const others = (rule === 'any' ? [] : (rule ?? [])).filter((tag) => !offered.has(tag));
    return [
        { title: 'Kind', tags: fromWeapon.filter((tag) => had.has(tag) && isKind(tag)) },
        { title: 'Fights', tags: fromWeapon.filter((tag) => had.has(tag) && isWay(tag)) },
        { title: 'Deals', tags: fromWeapon.filter((tag) => had.has(tag) && isDamageType(tag)) },
        { title: 'Own', tags: own.filter((tag) => had.has(tag)) },
        { title: 'Once an affix gives it', tags: [...given] },
        { title: 'On nothing there yet', tags: [...left, ...others] },
    ].filter(({ tags }) => tags.length > 0);
}

/** With another rule for one slot, or without the slot. */
export const withRule = (
    rollsOn: RollsOnValue,
    slot: string,
    rule: SlotRule | undefined,
): RollsOnValue => {
    const others = Object.entries(rollsOn).filter(([other]) => other !== slot);
    if (rule === undefined) return Object.fromEntries(others);
    // In its place, if it has one.
    return { ...rollsOn, [slot]: rule };
};

/** With a tag asked for or not. What asks for none takes anything. */
export function toggleTag(rule: SlotRule | undefined, tag: string): SlotRule {
    const tags: readonly string[] = rule === 'any' || rule === undefined ? [] : rule;
    const [first, ...others] = tags.includes(tag)
        ? tags.filter((one) => one !== tag)
        : [...tags, tag];
    return first === undefined ? 'any' : [first, ...others];
}

/** Without a tag that is no more. What asked for nothing else in a slot no longer rolls there. */
export const withoutTag = (rollsOn: RollsOnValue, tag: string): RollsOnValue =>
    Object.entries(rollsOn).reduce((left, [slot, rule]) => {
        if (!isAskedFor(rule, tag)) return left;
        const rest = toggleTag(rule, tag);
        return withRule(left, slot, rest === 'any' ? undefined : rest);
    }, rollsOn);
