import { getTagName } from '../net/workshopChangeText.ts';
import type { RollsOnValue } from '../net/workshopChanges.ts';
import type { AffixDef, SlotRule } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { ItemDef } from '../sim/items.ts';
import { getItemTags, getWeaponTags, hasTag } from '../sim/itemTags.ts';
import type { Named } from './catalogue.ts';
import { getPlaces, listAffixes, listItems } from './catalogue.ts';

// Which tags there are, and who has them or asks for them.

type Tagged = Pick<Content, 'items' | 'itemTags' | 'weaponKinds'>;

/** Those that every weapon has some of, beside its kind. */
const WAYS_TO_FIGHT: Readonly<Record<string, string>> = {
    melee: 'Fights up close.',
    ranged: 'Fights from afar.',
    attack: 'Its skills grow with attack damage.',
    spell: 'Its skills grow with spell damage.',
};

/** The tags that items can be given. */
export const listOwnTags = ({ itemTags = {} }: Pick<Content, 'itemTags'>): string[] =>
    Object.keys(itemTags);

/** The tags that weapons have for what they are: first their kinds, then how they fight. */
export const listWeaponTags = (content: Tagged): string[] => {
    const ways = Object.keys(WAYS_TO_FIGHT);
    const had = listItems(content).flatMap(([, def]) => getWeaponTags(def));
    const kinds = [...Object.keys(content.weaponKinds ?? {}), ...had];
    return [...new Set([...kinds.filter((tag) => !ways.includes(tag)), ...ways])];
};

/** What a tag means that weapons have for what they are. */
export const describeWeaponTag = (content: Tagged, tag: string): string =>
    WAYS_TO_FIGHT[tag] ?? `Every ${getTagName(content, tag)}.`;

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
    const offered = new Set([...own, ...fromWeapon.filter((tag) => had.has(tag))]);
    // Such as one that a draft has removed since, which is here to be taken off.
    const others = (rule === 'any' ? [] : (rule ?? [])).filter((tag) => !offered.has(tag));
    return [
        { title: 'Kind', tags: fromWeapon.filter((tag) => had.has(tag) && !isWay(tag)) },
        { title: 'Fights', tags: fromWeapon.filter((tag) => had.has(tag) && isWay(tag)) },
        { title: 'Own', tags: own.filter((tag) => had.has(tag)) },
        { title: 'On nothing there yet', tags: [...own.filter((tag) => !had.has(tag)), ...others] },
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
