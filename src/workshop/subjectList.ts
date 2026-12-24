import { describeField, getTagName } from '../net/workshopChangeText.ts';
import type { AffixDef } from '../sim/affixes.ts';
import { isUnique } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import { getItemTags } from '../sim/itemTags.ts';
import {
    describeDropLevels,
    findOutfit,
    getPlaces,
    groupByFamily,
    groupItems,
    listAffixes,
    matches,
    toTitle,
} from './catalogue.ts';
import { listLinesOf } from './applyDraft.ts';
import { getTopValue } from './lineEditors.ts';
import type { Part } from './pageParts.ts';
import { fill, make } from './pageParts.ts';
import type { ListedType } from './subjectParts.ts';
import { getMark, makeThumbnail, viewOf } from './subjectParts.ts';
import type { Workshop } from './workshopState.ts';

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
}

function listItemGroups(content: Content, search: string): Group[] {
    return groupItems(content).map(({ place, items }) => ({
        title: toTitle(place),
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
            affix.name,
            affix.kind,
            affix.family,
            describeField('rollsOn', affix.rollsOn, content),
            readLines(id, affix),
        ),
    );
    return groupByFamily(found).map(({ kind, family, members }) => ({
        ...{ title: toTitle(family), kind },
        rows: members.map(([id, { name }]) => ({ id, name, detail: '', isUnique: false })),
    }));
}

/** Every item or affix in groups, with a search, and a way to add one. */
export function createSubjectList(workshop: Workshop, type: ListedType): Part {
    const search = make('input', {
        ...{ type: 'search', name: 'search', placeholder: 'Search  /', ariaLabel: 'Search' },
        autocomplete: 'off',
    });
    search.oninput = () => workshop.go({ search: search.value }, true);
    const rows = make('div', { className: 'rows' });
    const add = make('a', { className: 'add' }, type === 'item' ? 'New base item' : 'New affix');
    const element = make('nav', { className: 'list' }, search, rows, add);
    const view = viewOf({ type, id: '' });
    return {
        element,
        refresh() {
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
                    make('span', { className: 'name' }, name || id),
                    detail !== '' && make('span', { className: 'about' }, detail),
                );
            };
            fill(
                rows,
                ...shown.flatMap(({ title, kind, rows }) => [
                    make(
                        'h2',
                        { className: kind ?? '' },
                        title,
                        make('span', { className: 'about' }, kind ?? `${rows.length}`),
                    ),
                    ...rows.map(makeRow),
                ]),
                shown.length === 0 && make('p', { className: 'empty' }, 'Nothing like that.'),
            );
            add.href = workshop.link({ view, id: 'new', search: address.search });
        },
    };
}
