import { describeItem } from '../client/itemTooltip.ts';
import type { Subject } from '../net/workshopChanges.ts';
import type { AffixDef, Rarity } from '../sim/affixes.ts';
import { getAffixName } from '../net/workshopChangeText.ts';
import { getRarity, isUnique, openFor, RARITIES, rollItem } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import { listAllBodies } from '../sim/content.ts';
import type { ItemDef } from '../sim/items.ts';
import { fitsSlot } from '../sim/items.ts';
import { createRng } from '../sim/rng.ts';
import { getReach } from './reachableAffixes.ts';
import { getPlaces, groupItems, LEVELS, listItems, listLevels, toTitle } from './catalogue.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make, makeChoices } from '../workshopKit/pageParts.ts';
import type { Workshop } from './workshopState.ts';
import { findShown, getContentOf, getLevel } from './workshopState.ts';

const RARITY_NAMES = Object.keys(RARITIES) as Rarity[];

/** One that is shelved as it would be if it weren't, to be looked at all the same. */
function unshelve(content: Content, id: string): Content {
    const affix = content.affixes?.[id];
    if (!affix?.shelved) return content;
    const taken = Object.fromEntries(
        Object.entries(affix).filter(([field]) => field !== 'shelved'),
    ) as unknown as AffixDef;
    return { ...content, affixes: { ...content.affixes, [id]: taken } };
}

/** An item that can have an affix, and which others have to alter it first. */
export interface ItemWith {
    id: string;
    def: ItemDef;
    through: readonly string[];
}

/**
 * Items that can have an affix, or could if it weren't shelved. First those that need no other affix for
 * it, and of these the plain ones, as they say the least besides it.
 */
export function listItemsWith(content: Content, affix: string): ItemWith[] {
    const taken = unshelve(content, affix);
    return listItems(taken)
        .flatMap(([id, def]) => {
            const found = getReach(taken, def).affixes.find((one) => one.id === affix);
            return found ? [{ id, def, through: found.through }] : [];
        })
        .sort(
            (a, b) =>
                a.through.length - b.through.length ||
                Number(isUnique(a.def)) - Number(isUnique(b.def)),
        );
}

/** Of those that also drop at a level. */
const listItemsAt = (content: Content, affix: string, level: number): ItemWith[] =>
    listItemsWith(content, affix).filter(({ def }) => listLevels(def).includes(level));

/** The first rarity from one on that has room for all of these affixes at once. */
function fitRarity(content: Content, from: Rarity, ids: readonly string[]): Rarity {
    const countOf = (kind: string) =>
        ids.filter((id) => content.affixes?.[id]?.kind === kind).length;
    const needed = Math.max(countOf('prefix'), countOf('suffix'));
    const [first = 'legendary'] = RARITY_NAMES.slice(RARITY_NAMES.indexOf(from)).filter(
        (rarity) => RARITIES[rarity].ofEach >= needed,
    );
    return first;
}

/** With a word for each affix that has none yet, as tooltips name items after them. */
const withNames = (content: Content): Content => ({
    ...content,
    affixes: Object.fromEntries(
        Object.entries(content.affixes ?? {}).map(([id, affix]) => [
            id,
            affix.name === '' ? { ...affix, name: getAffixName(affix) } : affix,
        ]),
    ),
});

/** A choice of the item level that is shown: for an item, of those that it drops at. */
export function createLevelChoice(workshop: Workshop, about?: Subject): HTMLElement {
    const shown = about ? getLevel(workshop, about) : workshop.address.level;
    const choices = makeChoices(
        'Level',
        LEVELS,
        (level) => level === shown,
        (level) => workshop.go({ level }, true),
    );
    if (about?.type !== 'item') return choices;
    const levels = listLevels((findShown(workshop, about) ?? {}) as ItemDef);
    for (const button of choices.querySelectorAll('button'))
        if (!levels.includes(Number(button.dataset.value))) {
            button.disabled = true;
            button.title = 'It doesn’t drop at this level';
        }
    return choices;
}

/** Rolls the next item of the same kind. */
export const rollAgain = (workshop: Workshop): void =>
    workshop.go({ seed: workshop.address.seed + 1 }, true);

/** What shows of an item or an affix: which item, with which affixes for sure. */
function planPreview(workshop: Workshop, about: Subject, content: Content) {
    const { on = '', wanted, rarity, level } = workshop.address;
    if (about.type === 'item') return { kind: about.id, wanted, rarity };
    const able = listItemsAt(content, about.id, level);
    // At another level, what takes the place of the chosen one.
    const chosen = content.items?.[on];
    const instead = able.find(
        ({ def }) => chosen && getPlaces(def).some((place) => getPlaces(chosen).includes(place)),
    );
    const { id: kind, through = [] } = able.find(({ id }) => id === on) ?? instead ?? able[0] ?? {};
    const all = [...through, about.id];
    return { kind, wanted: all, rarity: fitRarity(content, rarity, all) } as const;
}

/** What rolled for the preview of an item or an affix, or undefined if nothing that drops then can have it. */
export function rollPreview(workshop: Workshop, about: Subject, content: Content) {
    const { kind, wanted, rarity } = planPreview(workshop, about, content);
    const rng = createRng(workshop.address.seed);
    const level = getLevel(workshop, about);
    return {
        ...{ kind, rarity },
        item: kind && {
            id: 1,
            ...rollItem(openFor(content), kind, level, rarity, rng, { wanted }),
        },
    };
}

/**
 * The game's own tooltip of an item, as the draft has it, at a level and rarity of choice. For an
 * affix, it is of an item with that affix.
 */
export function createPreviewPane(workshop: Workshop, about: Subject): Part {
    const controls = make('div', { className: 'preview-controls' });
    const place = make('div', { className: 'preview-item' });
    const element = make('aside', { className: 'preview' }, controls, place);

    const makeItemChoice = (content: Content, kind: string | undefined) => {
        const { level } = workshop.address;
        const able = listItemsAt(content, about.id, level).map(({ id }) => id);
        const groups = groupItems(content).flatMap(({ place, items }) => {
            const some = items.filter(([id]) => able.includes(id));
            if (some.length === 0) return [];
            const options = some.map(([value, { name }]) =>
                make('option', { value, selected: value === kind }, name),
            );
            return [make('optgroup', { label: toTitle(place) }, ...options)];
        });
        const select = make('select', { ariaLabel: 'Shown on', dataset: { key: 'on' } }, ...groups);
        select.onchange = () => workshop.go({ on: select.value }, true);
        return select;
    };

    return {
        element,
        refresh() {
            const shown = getContentOf(workshop, about);
            const content = withNames(about.type === 'affix' ? unshelve(shown, about.id) : shown);
            const level = getLevel(workshop, about);
            const { kind, rarity, item } = rollPreview(workshop, about, content);
            const again = make(
                'button',
                {
                    ...{ type: 'button', dataset: { key: 'again' }, title: 'R' },
                    onclick: () => rollAgain(workshop),
                },
                'Roll again',
            );
            const rarities = makeChoices(
                'Rarity',
                RARITY_NAMES,
                (one) => one === rarity,
                (one) => workshop.go({ rarity: one }, true),
                toTitle,
            );
            for (const button of rarities.querySelectorAll('button'))
                button.dataset.rarity = button.dataset.value ?? '';
            fill(
                controls,
                make('div', { className: 'caption' }, 'Item level'),
                createLevelChoice(workshop, about),
                rarities,
                about.type === 'affix' && kind !== undefined && makeItemChoice(content, kind),
                again,
            );
            if (!kind || !item) {
                fill(
                    place,
                    make(
                        'p',
                        { className: 'empty' },
                        `Nothing that drops at level ${level} can have it.`,
                    ),
                );
                return;
            }
            const bodies = listAllBodies(content);
            const def = content.items?.[kind];
            // As whoever can wear it sees it.
            const body =
                bodies.find(({ slots }) => def && slots.some((slot) => fitsSlot(def, slot))) ??
                bodies[0];
            if (!body) return;
            const tooltip = make('div', {
                className: 'tooltip item-tooltip',
                dataset: { rarity: getRarity(item), keywords: '' },
            });
            tooltip.append(
                describeItem(content, body, item, undefined, {
                    describeLines: workshop.drafted.describeLines,
                }),
            );
            const isTooLow =
                about.type === 'affix' && !item.affixes?.some(({ id }) => id === about.id);
            fill(
                place,
                isTooLow &&
                    make('p', { className: 'empty' }, `It doesn’t roll at level ${level} yet.`),
                tooltip,
            );
        },
    };
}
