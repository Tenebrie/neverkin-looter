import { getKeyword, getKeywords, listMarkedWords } from '../client/keywords.ts';
import { describeLevels, getTagName } from '../net/workshopChangeText.ts';
import type { NoteSubject } from '../net/workshopChanges.ts';
import type { AffixKind } from '../sim/affixes.ts';
import { canRollOn, growValue, isUnique, RARITIES } from '../sim/affixes.ts';
import type { DraftedContent } from './applyDraft.ts';
import { listLinesOf } from './applyDraft.ts';
import {
    countFamilies,
    getPlaces,
    getTopLevel,
    LEVELS,
    listAffixes,
    listItems,
    listLevels,
    listPlaces,
    toTitle,
} from './catalogue.ts';
import { getStatWorth, measureItem } from './itemMeasures.ts';
import {
    listAffixesAsking,
    listItemsTagged,
    listOwnTags,
    listSkillsNeeding,
} from './tagCatalogue.ts';

export interface Issue {
    about: NoteSubject;
    text: string;
}

/** One kind of problem, and how to find it. To look for another, add it to `issueRules`. */
export interface IssueRule {
    id: string;
    title: string;
    /** Why it matters, in a sentence. */
    help: string;
    find: (drafted: DraftedContent) => Issue[];
}

const KINDS: readonly AffixKind[] = ['prefix', 'suffix'];

const tooFewFamilies: IssueRule = {
    id: 'tooFewFamilies',
    title: 'Too few families for a legendary',
    help: `A legendary has up to ${RARITIES.legendary.ofEach} prefixes and ${RARITIES.legendary.ofEach} suffixes, each of another family.`,
    find: ({ content }) =>
        listPlaces(content).flatMap((place) =>
            KINDS.flatMap((kind): Issue[] => {
                const here = listItems(content).filter(([, def]) => getPlaces(def).includes(place));
                const short = Map.groupBy(
                    here.map(([, def]) => ({
                        name: def.name,
                        count: countFamilies(content, def, kind, getTopLevel(def)),
                    })),
                    ({ count }) => count,
                );
                return [...short]
                    .filter(([count]) => count < RARITIES.legendary.ofEach)
                    .map(([count, some]) => {
                        const who =
                            some.length === here.length
                                ? `everything on ${toTitle(place)}`
                                : some.map(({ name }) => name).join(', ');
                        const families = `${count} ${kind} ${count === 1 ? 'family' : 'families'}`;
                        return {
                            about: { type: 'place', id: place },
                            text: `${families} for ${who}, of ${RARITIES.legendary.ofEach}`,
                        };
                    });
            }),
        ),
};

const rollsNowhere: IssueRule = {
    id: 'rollsNowhere',
    title: 'Affixes that nothing can roll',
    help: 'No item goes where they roll, or they have no tier that the level of such an item reaches.',
    find: ({ content }) =>
        listAffixes(content).flatMap(([id, affix]): Issue[] => {
            const about = { type: 'affix', id } as const;
            const able = listItems(content).filter(([, def]) => canRollOn(affix, def));
            if (able.length === 0) return [{ about, text: 'No item can have it' }];
            const top = Math.max(...able.map(([, def]) => getTopLevel(def)));
            return affix.tiers.some(({ level }) => level <= top)
                ? []
                : [{ about, text: `No tier up to level ${top}, the highest of what can have it` }];
        }),
};

const missingParts: IssueRule = {
    id: 'missingParts',
    title: 'Items that lack something',
    help: 'Every item has a picture and a model for whoever wears it, and uniques have a line of flavour.',
    find: ({ content }) =>
        listItems(content).flatMap(([id, def]): Issue[] => {
            const lacks = [
                def.image?.style === undefined || def.image.seed === undefined ? 'picture' : '',
                def.wornModel ? '' : 'worn model',
                isUnique(def) && !def.flavor ? 'flavour' : '',
            ].filter(Boolean);
            if (lacks.length === 0) return [];
            return [{ about: { type: 'item', id }, text: `No ${lacks.join(', no ')}` }];
        }),
};

const unknownKeywords: IssueRule = {
    id: 'unknownKeywords',
    title: 'Marked words that nothing explains',
    help: 'A text marks a word as [[word]], but the glossary, damage types and buffs don’t have it.',
    find(drafted) {
        const { content, describeLines } = drafted;
        const keywords = getKeywords(content);
        const check = (about: Issue['about'], texts: readonly string[]): Issue[] =>
            [...new Set(texts.flatMap(listMarkedWords))]
                .filter((word) => !getKeyword(keywords, word))
                .map((word) => ({ about, text: `[[${word}]]` }));
        return [
            ...listItems(content).flatMap(([id, { effect = '', flavor = '' }]) =>
                check({ type: 'item', id }, [effect, flavor]),
            ),
            ...listAffixes(content).flatMap(([id, affix]) => {
                const texts = affix.tiers.flatMap(({ level, max }) =>
                    listLinesOf(content, id, growValue(affix, max, level), level, describeLines),
                );
                return check(
                    { type: 'affix', id },
                    texts.map(({ text }) => text),
                );
            }),
        ];
    },
};

/** Words that say nothing about an affix. */
const LITTLE_WORDS = ['of', 'the', 'a', 'an', 'and'];

const sameWord: IssueRule = {
    id: 'sameWord',
    title: 'Affixes that share a word',
    help: 'Items are named after their affixes, so that one word stands for one affix.',
    find({ content }) {
        const words = listAffixes(content).flatMap(([id, { name }]) =>
            [...new Set(name.toLowerCase().match(/[\p{L}'’]+/gu) ?? [])]
                .filter((word) => !LITTLE_WORDS.includes(word))
                .map((word) => ({ id, name, word })),
        );
        return [...Map.groupBy(words, ({ word }) => word).values()].flatMap((some) =>
            some.length < 2
                ? []
                : some.map(({ id, word }) => ({
                      about: { type: 'affix' as const, id },
                      text: `“${word}” is also in ${some
                          .filter((other) => other.id !== id)
                          .map(({ name }) => name)
                          .join(', ')}`,
                  })),
        );
    },
};

/** How many times more or less than the others is far. */
const FAR = 1.4;
/** With fewer, nothing says which of them is off. */
const FEWEST_COMPARED = 3;

const getMedian = (values: readonly number[]): number => {
    const sorted = values.toSorted((a, b) => a - b);
    const middle = sorted.length / 2;
    return ((sorted[Math.ceil(middle) - 1] ?? 0) + (sorted[Math.floor(middle)] ?? 0)) / 2;
};

/** Levels in words, each stretch of them by itself, such as `levels 1–2, level 9`. */
const describeRuns = (levels: readonly number[]): string =>
    levels
        .filter((level) => !levels.includes(level - 1))
        .map((from) => {
            let to = from;
            while (levels.includes(to + 1)) to++;
            return describeLevels({ from, to });
        })
        .join(', ');

const farBudget: IssueRule = {
    id: 'farBudget',
    title: 'Bases far from the others',
    help: `Worth ${FAR} times more or less than the middle one of the same place, of those that drop at the same item level. Weapons go by damage per second, among those for as many hands and with the same power.`,
    find({ content }) {
        const bases = listItems(content)
            .filter(([, def]) => !isUnique(def))
            .flatMap(([id, def]) => {
                const measures = measureItem(content, id);
                const { weapon } = measures;
                const worth = weapon ? weapon.perSecond : getStatWorth(measures);
                const unit = weapon ? 'per second' : 'points';
                const group = def.weapon ? `${def.fills ?? 1} ${def.weapon.power}` : '';
                return getPlaces(def).map((place) => ({
                    ...{ id, worth, unit, place, levels: listLevels(def) },
                    group: `${place} ${group}`,
                }));
            });
        return [...Map.groupBy(bases, ({ group }) => group).values()].flatMap((some) => {
            // Levels at which the same ones drop say the same.
            const byDrops = Map.groupBy(LEVELS, (level) =>
                some
                    .filter(({ levels }) => levels.includes(level))
                    .map(({ id }) => id)
                    .join(),
            );
            return [...byDrops.values()].flatMap((levels) => {
                const [from = 1] = levels;
                const rivals = some.filter((one) => one.levels.includes(from));
                if (rivals.length < FEWEST_COMPARED) return [];
                const middle = getMedian(rivals.map(({ worth }) => worth));
                const when = levels.length === LEVELS.length ? '' : ` at ${describeRuns(levels)}`;
                return rivals
                    .filter(({ worth }) => worth > middle * FAR || worth * FAR < middle)
                    .map(({ id, worth, unit, place }) => ({
                        about: { type: 'item' as const, id },
                        text: `${worth.toFixed(1)} ${unit} on ${toTitle(place)}${when}, where the middle is ${middle.toFixed(1)}`,
                    }));
            });
        });
    },
};

const uselessTags: IssueRule = {
    id: 'uselessTags',
    title: 'Tags that change nothing',
    help: 'A tag needs an item that has it, and an affix or a skill that asks for it. Those that weapons have anyway don’t count.',
    find: ({ content }) =>
        listOwnTags(content).flatMap((id): Issue[] => {
            const isAsked =
                listAffixesAsking(content, id).length + listSkillsNeeding(content, id).length > 0;
            const lacks = [
                listItemsTagged(content, id).length > 0 ? '' : 'No item has it',
                isAsked ? '' : 'No affix or skill asks for it',
            ].filter(Boolean);
            return lacks.length > 0 ? [{ about: { type: 'tag', id }, text: lacks.join('. ') }] : [];
        }),
};

const askedInVain: IssueRule = {
    id: 'askedInVain',
    title: 'Affixes that ask for what nothing has',
    help: 'An affix asks for a tag that no item in that slot has.',
    find: ({ content }) =>
        listAffixes(content).flatMap(([id, { rollsOn }]) =>
            Object.entries(rollsOn).flatMap(([slot, rule = 'any']) =>
                (rule === 'any' ? [] : rule)
                    .filter(
                        (tag) =>
                            !listItemsTagged(content, tag).some(([, def]) =>
                                getPlaces(def).includes(slot),
                            ),
                    )
                    .map((tag) => ({
                        about: { type: 'affix' as const, id },
                        text: `Nothing on ${toTitle(slot)} is “${getTagName(content, tag)}”`,
                    })),
            ),
        ),
};

const unknownTags: IssueRule = {
    id: 'unknownTags',
    title: 'Tags that there aren’t',
    help: 'An item has a tag that isn’t on the list of tags, such as one whose adding was taken back.',
    find: ({ content }) =>
        listItems(content).flatMap(([id, { tags = [] }]) =>
            tags
                .filter((tag) => !listOwnTags(content).includes(tag))
                .map((tag) => ({ about: { type: 'item' as const, id }, text: `“${tag}”` })),
        ),
};

export const issueRules: readonly IssueRule[] = [
    tooFewFamilies,
    rollsNowhere,
    missingParts,
    unknownKeywords,
    sameWord,
    uselessTags,
    askedInVain,
    unknownTags,
    farBudget,
];
