import { describeField, getAffixName, getTagName } from '../net/workshopChangeText.ts';
import type { AffixDef } from '../sim/affixes.ts';
import { isUnique } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import { getItemTags } from '../sim/itemTags.ts';
import {
    describeDropLevels,
    findOutfit,
    getFamilyTitle,
    getPlaces,
    groupByFamily,
    groupItems,
    listAffixes,
    matches,
    toTitle,
} from './catalogue.ts';
import { isOwnFamily } from './affixFamilies.ts';
import { listLinesOf } from './applyDraft.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make } from '../workshopKit/pageParts.ts';
import type { ListedType } from './subjectParts.ts';
import { getMark, makeThumbnail, viewOf } from './subjectParts.ts';
import type { Workshop } from './workshopState.ts';
import { findAdded, getName, getTopValue } from './workshopState.ts';

/** The game with the draft, and what that removes, so that it can still be found and put back. */
const getEverything = ({ base, drafted }: Workshop): Content => ({
    ...drafted.content,
    items: { ...base.items, ...drafted.content.items },
    affixes: { ...base.affixes, ...drafted.content.affixes },
});

interface Row {
    id: string;
    name: string;
    detail: string;
    isUnique: boolean;
}

interface Group {
    title: string;
    kind?: string;
    rows: readonly Row[];
    /** What a new one starts in, see `Address.within`. Missing where nothing new can. */
    within?: string;
    /** The family that can be copied as a whole. */
    copy?: string;
    /** Shows only its title until it is opened. */
    isFolded?: boolean;
}

function listItemGroups(content: Content, search: string): Group[] {
    return groupItems(content).map(({ place, items }) => ({
        ...{ title: toTitle(place), within: place },
        rows: items
            .filter(([id, def]) =>
                matches(
                    search,
                    ...[id, def.name, def.effect, def.flavor, ...getPlaces(def)],
                    isUnique(def) ? 'unique' : '',
                    ...getItemTags(def).map((tag) => getTagName(content, tag)),
                ),
            )
            .map(([id, def]) => ({
                ...{ id, name: def.name, isUnique: isUnique(def) },
                detail: isUnique(def)
                    ? 'Unique'
                    : (findOutfit(id) ?? toTitle(describeDropLevels(def) ?? '')),
            })),
    }));
}

function listAffixGroups(workshop: Workshop, content: Content, search: string): Group[] {
    const readLines = (id: string, affix: AffixDef) =>
        listLinesOf(content, id, getTopValue(affix, 1) ?? 0, 1, workshop.drafted.describeLines)
            .map(({ text }) => text)
            .join(' ');
    const found = listAffixes(content).filter(([id, affix]) =>
        matches(
            search,
            id,
            getAffixName(affix),
            affix.kind,
            affix.family,
            describeField('rollsOn', affix.rollsOn, content),
            readLines(id, affix),
        ),
    );
    const makeRow = ([id, affix]: (typeof found)[number]): Row => {
        const like = findAdded(workshop, { type: 'affix', id })?.like;
        // Copies have no names to tell them apart by.
        const isLike = affix.name === '' && like !== undefined;
        const detail = isLike ? `like ${getName(workshop, { type: 'affix', id: like })}` : '';
        return { id, name: getAffixName(affix), detail, isUnique: false };
    };
    const shelved = found.filter(([, affix]) => affix.shelved);
    return [
        ...groupByFamily(found.filter(([, affix]) => !affix.shelved)).map(
            ({ kind, family, members }): Group => ({
                ...{ title: getFamilyTitle(family), kind, rows: members.map(makeRow) },
                ...(!isOwnFamily(family) && { within: family, copy: family }),
            }),
        ),
        { title: 'Shelved', rows: shelved.map(makeRow), isFolded: true },
    ];
}

/** Every item or affix in groups, with a search, and a way to add one. */
export function createSubjectList(workshop: Workshop, type: ListedType): Part {
    const search = make('input', {
        ...{ type: 'search', name: 'search', placeholder: 'Search  /', ariaLabel: 'Search' },
        autocomplete: 'off',
    });
    search.oninput = () => workshop.go({ search: search.value }, true);
    const rows = make('div', { className: 'rows' });
    const add = make(
        'a',
        { className: 'add' },
        type === 'item' ? 'New base item' : 'New affix in a new family',
    );
    const element = make('nav', { className: 'list' }, search, rows, add);
    const view = viewOf({ type, id: '' });
    let isUnfolded = false;
    const makeHeading = ({ title, kind, rows, within, copy, isFolded }: Group, isOpen: boolean) => {
        const makeLink = (name: string, text: string, to: { within: string } | { copy: string }) =>
            make(
                'a',
                {
                    ...{ className: 'act', title: name, ariaLabel: name },
                    href: workshop.link({ view, id: 'new', ...to }),
                    dataset: { key: name },
                },
                text,
            );
        const count = make('span', { className: 'about' }, kind ?? `${rows.length}`);
        if (isFolded)
            return make(
                'h2',
                {},
                make(
                    'button',
                    {
                        ...{ type: 'button', className: 'quiet fold' },
                        attributes: { 'aria-expanded': `${isOpen}` },
                        dataset: { key: title },
                        onclick() {
                            isUnfolded = !isOpen;
                            refresh();
                        },
                    },
                    title,
                ),
                count,
            );
        const start = type === 'item' ? `New base for ${title}` : `New affix in ${title}`;
        return make(
            'h2',
            { className: kind ?? '' },
            make('span', { className: 'title' }, title),
            count,
            copy !== undefined && makeLink(`Duplicate the family ${title}`, '⧉', { copy }),
            within !== undefined && makeLink(start, '+', { within }),
        );
    };
    const refresh = () => {
        const { address } = workshop;
        if (document.activeElement !== search) search.value = address.search;
        const content = getEverything(workshop);
        const groups =
            type === 'item'
                ? listItemGroups(content, address.search)
                : listAffixGroups(workshop, content, address.search);
        const shown = groups.filter(({ rows }) => rows.length > 0);
        const makeRow = ({ id, name, detail, isUnique }: Row) => {
            const mark = getMark(workshop, { type, id });
            return make(
                'a',
                {
                    className: 'row',
                    href: workshop.link({ view, id, search: address.search }),
                    dataset: {
                        ...{ key: id, unique: `${isUnique}` },
                        ...(mark && { mark }),
                    },
                    attributes: id === address.id ? { 'aria-current': 'true' } : {},
                },
                type === 'item' && makeThumbnail(content, id),
                make('span', { className: 'name' }, name),
                detail !== '' && make('span', { className: 'about' }, detail),
            );
        };
        fill(
            rows,
            ...shown.flatMap((group) => {
                const isOpen =
                    !group.isFolded ||
                    isUnfolded ||
                    address.search !== '' ||
                    group.rows.some(({ id }) => id === address.id);
                return [makeHeading(group, isOpen), ...(isOpen ? group.rows.map(makeRow) : [])];
            }),
            shown.length === 0 && make('p', { className: 'empty' }, 'Nothing like that.'),
        );
        add.href = workshop.link({ view, id: 'new', search: address.search });
    };
    return { element, refresh };
}
