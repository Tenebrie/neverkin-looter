import { describeItem } from '../client/itemTooltip.ts';
import type { Subject } from '../net/workshopChanges.ts';
import type { AffixDef, Rarity } from '../sim/affixes.ts';
import { canRollOn, getRarity, getTier, isUnique, RARITIES, rollItem } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import { listAllBodies } from '../sim/content.ts';
import type { ItemDef } from '../sim/items.ts';
import { fitsSlot } from '../sim/items.ts';
import { createRng } from '../sim/rng.ts';
import type { Named } from './catalogue.ts';
import { getPlaces, groupItems, LEVELS, listItems, listLevels, toTitle } from './catalogue.ts';
import type { Part } from './pageParts.ts';
import { fill, make, makeChoices } from './pageParts.ts';
import type { Workshop } from './workshopState.ts';
import { findShown, getContentOf, getLevel } from './workshopState.ts';

const RARITY_NAMES = Object.keys(RARITIES) as Rarity[];

/** Items that can have an affix, plain ones first, as those say the least besides it. */
export const listItemsWith = (content: Content, affix: AffixDef): Named<ItemDef>[] =>
    listItems(content)
        .filter(([, def]) => canRollOn(affix, def))
        .sort(([, a], [, b]) => Number(isUnique(a)) - Number(isUnique(b)));

/** Of those that also drop at a level. */
const listItemsAt = (content: Content, affix: AffixDef, level: number): Named<ItemDef>[] =>
    listItemsWith(content, affix).filter(([, def]) => listLevels(def).includes(level));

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
    const affix = content.affixes?.[about.id];
    const able = affix ? listItemsAt(content, affix, level) : [];
    // At another level, what takes the place of the chosen one.
    const chosen = content.items?.[on];
    const instead = able.find(
        ([, def]) => chosen && getPlaces(def).some((place) => getPlaces(chosen).includes(place)),
    );
    const [kind] = able.find(([id]) => id === on) ?? instead ?? able[0] ?? [];
    // Common ones have no affixes at all.
    const least = rarity === 'common' ? 'magic' : rarity;
    return { kind, wanted: [about.id], rarity: least } as const;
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
        const affix = content.affixes?.[about.id];
        const { level } = workshop.address;
        const able = affix ? listItemsAt(content, affix, level).map(([id]) => id) : [];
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
            const content = getContentOf(workshop, about);
            const { seed } = workshop.address;
            const level = getLevel(workshop, about);
            const { kind, wanted, rarity } = planPreview(workshop, about, content);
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
                about.type === 'affix' && makeItemChoice(content, kind),
                again,
            );
            if (kind === undefined) {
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
            const rolled = rollItem(content, kind, level, rarity, createRng(seed), { wanted });
            const item = { id: 1, ...rolled };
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
                describeItem(content, body, item, undefined, workshop.drafted.describeLines),
            );
            const affix = about.type === 'affix' ? content.affixes?.[about.id] : undefined;
            const isTooLow = affix && !getTier(affix, level);
            fill(
                place,
                isTooLow &&
                    make('p', { className: 'empty' }, `It doesn’t roll at level ${level} yet.`),
                tooltip,
            );
        },
    };
}
