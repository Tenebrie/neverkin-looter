import {
    getAlteredDef,
    findAffixDef,
    findWornEffect,
    findTier,
    getItemName,
    isUnique,
    raiseValue,
} from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import { getActorDef, listAllBodies } from '../sim/content.ts';
import type { BodyDef, Item, ItemDef, RolledAffix, SlotDef } from '../sim/items.ts';
import {
    fitsSlot,
    getCells,
    getImplicit,
    getItemDef,
    getRequiredLevel,
    getSize,
} from '../sim/items.ts';
import { getLevel } from '../sim/levels.ts';
import type { ItemDrop } from '../sim/loot.ts';
import type { DamageMix } from '../sim/stats.ts';
import { findWeaponInHand, isHolding } from '../sim/stats.ts';
import type { Inventory } from '../sim/inventory.ts';
import { changeInventory, getWornItems, isHighEnough } from '../sim/inventory.ts';
import type { PelletsDef, WeaponDef } from '../sim/weapons.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import { countPieces, getAffixValue, getWornState } from '../sim/wornAffixes.ts';
import { UNIDENTIFIED_NAME } from './dropLabels.ts';
import { createAlignmentBar, getItemAlignment, listShares, getAffixTypes } from './alignmentBar.ts';
import { create, createDigitIcon, css, markAsAbout, markAsPanel } from './elements.ts';
import type { GearChangeText } from './gearChangeText.ts';
import { describeGearChanges } from './gearChangeText.ts';
import type { GearComparison } from './gearComparison.ts';
import { compareGear } from './gearComparison.ts';
import { createLovedText } from './lovedMark.ts';
import { createMissingText } from './missingMark.ts';
import { getShownRarity } from './shownRarity.ts';
import { createPriceText } from './scrapIcon.ts';
import type { PriceText } from './tradeText.ts';
import { getPriceKey } from './tradeText.ts';
import { getItemPictureUrl } from './itemPictures.ts';
import { appendKeywordText, explainOnHover, getKeyword, getKeywords } from './keywords.ts';
import type { BaseStatText } from './statText.ts';
import { listRolledRanges } from './rolledRange.ts';
import { sortAffixes } from './statOrder.ts';
import { describeAffix, listBaseStats, stressRolled } from './statText.ts';
import { markAsPinnable, onPinButton, onPinKey } from './tooltipPin.ts';
import { COMPARE } from './bindings.ts';
import { watchKeys } from './heldKeys.ts';

/** From the pointer to the item tooltip, in pixels. */
const OFFSET = 12;
/** From what the tooltip explains, when it keeps clear of it, in pixels. */
const GAP = 4;
/** From the edges of the window, in pixels. */
const MARGIN = 8;
/** How many worn items show beside one, such as two weapons that a two-handed one would replace. */
const MOST_COMPARED = 2;
/** How far from a pinned tooltip the pointer may stray on its way there, and keep it, in pixels. */
const PINNED_SLACK = 24;

/** A box on screen, as `getBoundingClientRect` gives it. */
type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;
type Size = { width: number; height: number };

/** What to call an item by the slots it fits on one body, `fills` of them at once. */
function nameFit(slots: readonly SlotDef[], fills: number): string[] {
    // One that fits only one of them, such as the off hand, is named after that.
    const names = slots.map(
        ({ label, itemNames }) => (slots.length > 1 ? itemNames?.[fills - 1] : undefined) ?? label,
    );
    const isNamed = slots.some(({ itemNames }) => itemNames?.[fills - 1] !== undefined);
    if (fills > 1 && !isNamed) return [names.slice(0, fills).join(' and ')];
    return [...new Set(names)];
}

/**
 * Where an item goes on this body, by the place, such as `Hooves`, or for one that goes in several like
 * it, as those say, such as `One-Handed Weapon`. Slots of the same label, such as two pairs of hooves,
 * are named once. If this body can't wear it, where it goes on the others, which the tooltip shows in
 * red as an unmet requirement. `bodies` are all of them.
 */
export function describeFit(
    def: Pick<ItemDef, 'wornOn' | 'fills'>,
    body: Pick<BodyDef, 'slots'>,
    bodies: readonly Pick<BodyDef, 'slots'>[],
): { text: string; fits: boolean } {
    const { fills = 1 } = def;
    // Nobody wears it.
    if (def.wornOn.length === 0) return { text: 'Memento', fits: true };
    const findSlots = ({ slots }: Pick<BodyDef, 'slots'>) =>
        slots.filter((slot) => fitsSlot(def, slot));
    const own = findSlots(body);
    if (own.length >= fills) {
        // Shoes that also go on hooves say so, or they would seem to be for hooves alone.
        const others = Array.isArray(def.wornOn)
            ? bodies.map(findSlots).filter((slots) => slots.length >= fills)
            : [];
        const names = [own, ...others].flatMap((slots) => nameFit(slots, fills));
        return { text: [...new Set(names)].join(' or '), fits: true };
    }
    const elsewhere = bodies.map(findSlots).filter((slots) => slots.length >= fills);
    // What no body has yet is named after what it takes.
    const names =
        elsewhere.length > 0
            ? elsewhere.flatMap((slots) => nameFit(slots, fills))
            : [def.wornOn].flat().map((name) => name.charAt(0).toUpperCase() + name.slice(1));
    return { text: [...new Set(names)].join(' or '), fits: false };
}

/**
 * Whoever would wear the item, as if they put it on now: a rapier takes the place of a spear in both hands,
 * which leaves the other one empty. As they are, if they wear it already or can't. It goes where a right click
 * would put it, or in `slot`.
 */
export function imagineWearing(content: Content, wearer: Actor, item: Item, slot?: string): Actor {
    const { worn = {} } = wearer.inventory ?? {};
    const { body } = getActorDef(content, wearer);
    if (!body || Object.values(worn).some((one) => one.id === item.id)) return wearer;
    // Also what they are too low a level for, to see what it would do.
    const wearing = { body, level: Infinity };
    const bag = [{ item, x: 0, y: 0, turns: 0 as const }];
    const equipped =
        slot === undefined
            ? changeInventory(content, wearing, { bag, worn }, { type: 'equip', item: item.id })
            : changeInventory(
                  content,
                  wearing,
                  { bag: [], worn, held: item },
                  { type: 'wear', slot },
              );
    return { ...wearer, inventory: equipped ?? { bag: [], worn } };
}

/** Whether an affix's condition holds for whoever would wear the item, as if they put it on now. */
export const wouldHold = (
    content: Content,
    wearer: Actor,
    item: Item,
    id: string,
    slot?: string,
): boolean => isHolding(content, imagineWearing(content, wearer, item, slot), item, id);

/** Whether whoever looks at it is of the level that it takes. Without anyone, nothing is wrong with it. */
const canPutOn = (content: Content, wearer: Actor | undefined, item: Item): boolean =>
    !wearer || isHighEnough(content, getLevel(content, wearer), item);

/** Whether an item's effect does anything for whoever would wear it, see `ItemDef.needs`. */
const hasItsNeeds = (content: Content, imagined: Actor, def: ItemDef): boolean =>
    def.needs?.(getWornState(content, imagined)) ?? true;

/** What it and its affixes come to for whoever would wear it, and how much of its outfit they wear, as text, which says when they change. */
const getValuesKey = (content: Content, imagined: Actor, item: Item): string => {
    const implicit = getImplicit(content, item);
    return [
        countPieces(content, imagined, item),
        findWeaponInHand(content, imagined, item)?.damage.max,
        ...[...(implicit ? [implicit] : []), ...(item.affixes ?? [])].map(
            (rolled) => getAffixValue(content, imagined, item, rolled).value,
        ),
    ].join();
};

/**
 * What can change about a tooltip while it shows: which of its conditions hold for whoever would
 * wear it, what its affixes come to, and what they remember.
 */
function getLiveKey(
    content: Content,
    item: Item,
    wearer: Actor | undefined,
    slot?: string,
): string {
    const def = getItemDef(content, item.kind);
    if (!item.affixes && !def.needs && !def.implicit && !def.weapon) return '';
    const imagined = wearer && imagineWearing(content, wearer, item, slot);
    const works = imagined ? Number(hasItsNeeds(content, imagined, def)) : '';
    const holding = [...(def.implicit ? [def.implicit] : []), ...(item.affixes ?? [])].map(
        ({ id }) => {
            const def = findWornEffect(content, id);
            return imagined && (def?.when ?? def?.needs)
                ? Number(isHolding(content, imagined, item, id))
                : '';
        },
    );
    const values = imagined ? getValuesKey(content, imagined, item) : '';
    return `${works}.${holding.join('')}.${values}.${item.state?.version ?? 0}`;
}

/** A stat with its icon, which explains itself: its value, and `label` as its name if it shows one. */
function createStat(
    host: HTMLElement,
    content: Content,
    { name, value }: BaseStatText,
    className: string,
    label?: string,
): void {
    const element = create(className, host);
    const keyword = getKeyword(getKeywords(content), name);
    if (keyword) {
        const color = keyword.iconColor ?? keyword.color;
        if (color !== undefined) element.style.setProperty('--icon', css(color));
        if (keyword.icon !== undefined) element.append(createDigitIcon(keyword.icon));
        explainOnHover(element, keyword);
    }
    create('amount', element, value);
    if (label !== undefined) create('label', element, label);
}

/**
 * What the item is before its affixes: its main stat, large, with the second one beside it, such as a
 * weapon's attack speed and damage per second, its alignment as a bar, and its other stats, smaller. Nothing for an item without any.
 */
function appendBaseStats(
    host: HTMLElement,
    content: Content,
    def: ItemDef,
    ofAffixes: DamageMix,
    inHand: WeaponDef | undefined,
): void {
    const { main, second, third, others } = listBaseStats(content, def, inHand);
    const shares = listShares(getItemAlignment(def, ofAffixes));
    if (!main && shares.length === 0) return;
    const element = create('base-stats', host);
    const isWeapon = def.weapon !== undefined;
    if (main) {
        const row = create('main-stats', element);
        // Their icons say enough, and every weapon has the same.
        createStat(row, content, main, 'stat main', isWeapon ? undefined : main.label);
        for (const stat of [second, third])
            if (stat) createStat(row, content, stat, 'stat', isWeapon ? undefined : stat.label);
    }
    const appendBar = () => {
        if (shares.length > 0) createAlignmentBar(element, content, shares);
    };
    // Under the damage that it is made of, or else after everything the item adds.
    if (isWeapon) appendBar();
    if (others.length > 0) {
        const grid = create('other-stats', element);
        for (const stat of others) createStat(grid, content, stat, 'stat', stat.label);
    }
    if (!isWeapon) appendBar();
}

/** What a weapon trades for firing pellets. */
export const describePellets = ({ count, less }: PelletsDef): string =>
    `Shoots ${count} pellets, each deals ${Math.round(less * 100)}% less damage`;

/**
 * What a piece of an outfit does, how many of them it needs and how many `imagined` has on, who would wear it.
 * One that needs only itself doesn't say so. Nothing for an item without an implicit.
 */
function appendImplicit(
    host: HTMLElement,
    content: Content,
    item: Item,
    { outfit }: ItemDef,
    imagined: Actor | undefined,
): void {
    const implicit = getImplicit(content, item);
    if (!implicit || outfit === undefined) return;
    const def = content.implicits?.[implicit.id];
    if (!def) return;
    const element = create('implicit', host);
    const now = { ...implicit };
    if (imagined) now.value = getAffixValue(content, imagined, item, implicit).value;
    for (const { text } of describeAffix(content, item, now)) {
        const line = create('affix', element);
        appendKeywordText(line, text, getKeywords(content), { asNamed: true });
        line.dataset.affix = implicit.id;
        line.dataset.holds = `${!imagined || isHolding(content, imagined, item, implicit.id)}`;
    }
    const { pieces } = def;
    if (pieces <= 1) return;
    const worn = imagined && countPieces(content, imagined, item);
    const count = worn === undefined ? '' : ` (${worn} on)`;
    const need = create('need', element, `With ${pieces} ${outfit} pieces${count}`);
    need.dataset.met = `${worn === undefined || worn >= pieces}`;
}

/**
 * Its tooltip. A header with its picture on the left, and its name in the colour of its rarity,
 * where it goes on this body and its base values to the right; then its affixes, prefixes and
 * suffixes in colours of their own, with the conditions that don't hold for `wearer` dimmed, and values
 * as they are in their hands, marked where Affix Power raises them. What it does beyond them comes
 * before the affixes, as its implicit does, and its story last. `describeLines` says what each affix reads as, which
 * the item workshop tries other words for. `slot` is where it would go, if not where `imagineWearing` puts it.
 */
export function describeItem(
    content: Content,
    body: BodyDef,
    item: Item,
    wearer: Actor | undefined,
    {
        describeLines = describeAffix,
        slot,
    }: { describeLines?: typeof describeAffix; slot?: string | undefined } = {},
): HTMLElement {
    const def = getItemDef(content, item.kind);
    const tooltip = document.createElement('div');
    const line = (className: string, text: string, parent: HTMLElement) => {
        const element = document.createElement('div');
        element.className = className;
        element.textContent = text;
        parent.append(element);
        return element;
    };
    const header = document.createElement('div');
    header.className = 'header';
    tooltip.append(header);
    const picture = getItemPictureUrl(item.kind, def);
    if (picture) {
        tooltip.className = 'pictured';
        const image = document.createElement('img');
        image.className = 'picture';
        image.src = picture;
        image.alt = def.image?.alt ?? def.name;
        header.append(image);
    }
    const heading = document.createElement('div');
    heading.className = 'heading';
    header.append(heading);
    // What does more than its stats stands out.
    const { name, kind } = getItemName(content, item);
    line(isUnique(def) ? 'name unique' : 'name', name, heading);
    if (isUnique(def)) line('kind unique', 'Unique', heading);
    if (kind !== undefined) line('kind', kind, heading);
    const fit = describeFit(def, body, listAllBodies(content));
    line(fit.fits ? 'fit' : 'fit unfit', fit.text, heading);
    const level = getRequiredLevel(def);
    if (level > 1)
        line(
            canPutOn(content, wearer, item) ? 'level' : 'level unfit',
            `Requires level ${level}`,
            heading,
        );
    const keywords = getKeywords(content);
    const imagined = wearer && imagineWearing(content, wearer, item, slot);
    const valueOf = (rolled: RolledAffix) =>
        imagined
            ? getAffixValue(content, imagined, item, rolled)
            : { value: rolled.value, power: 0 };
    appendBaseStats(
        heading,
        content,
        getAlteredDef(content, item),
        getAffixTypes(content, item, (rolled) => valueOf(rolled).value),
        imagined && findWeaponInHand(content, imagined, item),
    );
    const { pairedShare, pellets } = def.weapon ?? {};
    if (pellets) line('effect', describePellets(pellets), line('details', '', tooltip));
    if (pairedShare !== undefined) {
        const element = line('effect', '', line('details', '', tooltip));
        const less = Math.round((1 - pairedShare) * 100);
        element.textContent = `${less}% less base damage while your off-hand isn’t empty`;
        const { isSingleWielding } = imagined ? getWornState(content, imagined) : {};
        element.dataset.holds = `${isSingleWielding !== true}`;
    }
    // Right below what it is, as it is what makes it unlike others.
    if (def.effect) {
        const details = document.createElement('div');
        details.className = 'details';
        tooltip.append(details);
        const element = line('effect', '', details);
        appendKeywordText(element, def.effect, keywords, { asNamed: true });
        const works = !imagined || hasItsNeeds(content, imagined, def);
        if (def.needs) {
            element.dataset.holds = `${works}`;
            element.dataset.needs = '';
        }
    }
    appendImplicit(tooltip, content, item, def, imagined);
    if (item.affixes) {
        const affixes = document.createElement('div');
        affixes.className = 'affixes';
        tooltip.append(affixes);
        for (const rolled of sortAffixes(content, item)) {
            const affix = findAffixDef(content, rolled.id);
            if (!affix) continue;
            // The lines of one affix, whose name shows beside them on request.
            const group = line(`affix-lines ${affix.kind}`, '', affixes);
            const { value, power } = valueOf(rolled);
            const found = findTier(affix, item.level ?? 1, rolled.value);
            group.dataset.rolled = rolled.id;
            group.dataset.name = [
                // With only one, there is nothing better to look for.
                ...(found && found.count > 1 ? [`T${found.rank}`] : []),
                affix.name,
                ...(power > 0 ? [`▲ ${Math.round(power * 100)}%`] : []),
            ].join(' · ');
            if (affix.details !== undefined) group.dataset.details = affix.details;
            if (power > 0) group.dataset.raised = '';
            const read = (rolledValue: number) =>
                describeLines(content, item, { ...rolled, value: rolledValue }, power);
            const others = read(value * 2 + 1);
            const ends =
                found &&
                [found.tier.min, found.tier.max].map((end) => read(raiseValue(end, power)));
            for (const [index, { text, conditional }] of read(value).entries()) {
                const element = line(`affix ${affix.kind}`, '', group);
                appendKeywordText(element, stressRolled(text, others[index]?.text), keywords, {
                    asNamed: true,
                });
                if (ends) {
                    const [low, high] = ends.map((lines) => lines[index]?.text ?? text);
                    const ranges = listRolledRanges(
                        text,
                        others[index]?.text ?? text,
                        low ?? text,
                        high ?? text,
                    );
                    for (const [at, number] of element.querySelectorAll('b').entries())
                        if (ranges[at] !== undefined) number.dataset.range = ranges[at];
                }
                const holds = !imagined || isHolding(content, imagined, item, rolled.id);
                if (conditional) {
                    element.dataset.affix = rolled.id;
                    element.dataset.holds = `${holds}`;
                }
            }
        }
    }
    if (def.flavor) line('flavor', def.flavor, tooltip);
    return tooltip;
}

/** Where somebody wears an item, such as `Main Hand`, if it could be in another place as well. */
function nameWornPlace(
    content: Content,
    body: Pick<BodyDef, 'slots'>,
    worn: Inventory['worn'],
    item: Item,
): string | undefined {
    const places = body.slots.filter((slot) => fitsSlot(getItemDef(content, item.kind), slot));
    const own = places.filter(({ name }) => worn[name]?.id === item.id);
    // One that fills all of them is in no other place than usual.
    return own.length < places.length ? own.map(({ label }) => label).join(' and ') : undefined;
}

/**
 * Makes the numbers of a weapon smaller if the three wouldn't fit beside each other, as in a font with wide letters. Call it once
 * they are on the page.
 */
function fitNumbers(tooltip: HTMLElement): void {
    const row = tooltip.querySelector<HTMLElement>('.main-stats');
    // Those of other items may be below each other.
    if (!row || row.children.length < 3) return;
    row.style.removeProperty('--squeeze');
    const gaps = parseFloat(getComputedStyle(row).columnGap) * (row.children.length - 1);
    const needed = [...row.children].reduce(
        (sum, one) => sum + one.getBoundingClientRect().width,
        gaps,
    );
    const room = row.getBoundingClientRect().width;
    // A hair less, as letters don't shrink by exactly as much.
    if (needed > room) row.style.setProperty('--squeeze', `${(room / needed) * 0.99}`);
}

/** What the glossary calls the list of changes. */
const COMPARING = 'Comparing';

/**
 * What would change for whoever put the item on, in one list: everything added up, over all that they wear, see
 * `gearComparison.ts`.
 */
function describeChanges(content: Content, lines: readonly GearChangeText[]): HTMLElement {
    const element = document.createElement('div');
    element.className = 'changes';
    const keywords = getKeywords(content);
    const title = create(
        'title',
        element,
        lines.length > 0 ? 'If you wear it' : 'If you wear it, your stats stay the same',
    );
    const keyword = getKeyword(keywords, COMPARING);
    if (keyword) explainOnHover(title, keyword);
    const list = create('list', element);
    for (const { is, amount, name, condition } of lines) {
        const line = create('change', list);
        line.dataset.is = is;
        create('by', line, amount);
        const what = create('what', line);
        appendKeywordText(what, name, keywords, { asNamed: true });
        if (condition === undefined) continue;
        const when = document.createElement('span');
        when.className = 'when';
        appendKeywordText(when, condition, keywords, { asNamed: true });
        what.append(' ', when);
    }
    return element;
}

/** The tooltip of something to bet on: a kind of weapon, or a place where clothes go. */
function describeBet(content: Content, body: BodyDef, item: Item, bet: string): HTMLElement {
    const def = getItemDef(content, item.kind);
    const fit = describeFit(def, body, listAllBodies(content));
    const tooltip = document.createElement('div');
    const lines = [
        ['name', `Random ${bet}`],
        [fit.fits ? 'fit' : 'fit unfit', fit.text],
        ['hint', 'At least magic. No refunds.'],
    ] as const;
    for (const [className, text] of lines) {
        const line = document.createElement('div');
        line.className = className;
        line.textContent = text;
        tooltip.append(line);
    }
    return tooltip;
}

/**
 * The tooltip of a unique that nobody has discovered yet, which tells nothing but its shape: a
 * silhouette of its cells where its picture would be, its name, and how to learn what it is.
 */
function describeUnidentified(shape: readonly string[]): HTMLElement {
    const tooltip = document.createElement('div');
    tooltip.className = 'pictured unidentified';
    const header = document.createElement('div');
    header.className = 'header';
    tooltip.append(header);
    const silhouette = document.createElement('div');
    silhouette.className = 'picture silhouette';
    const cells = document.createElement('div');
    cells.className = 'cells';
    const { width, height } = getSize(getCells(shape));
    // As large as the picture would be, whichever way it lies.
    cells.style.width = `${(78 * width) / Math.max(width, height, 1)}%`;
    cells.style.setProperty('--columns', `${width}`);
    cells.style.setProperty('--rows', `${height}`);
    for (const [x, y] of getCells(shape)) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.style.gridArea = `${y + 1} / ${x + 1}`;
        cells.append(cell);
    }
    const mark = document.createElement('div');
    mark.className = 'mark';
    mark.textContent = '?';
    silhouette.append(cells, mark);
    header.append(silhouette);
    const heading = document.createElement('div');
    heading.className = 'heading';
    header.append(heading);
    for (const [className, text] of [
        ['name unique', UNIDENTIFIED_NAME],
        ['kind unique', 'Unique'],
        ['hint', 'Pick it up to learn what it is'],
    ] as const) {
        const line = document.createElement('div');
        line.className = className;
        line.textContent = text;
        heading.append(line);
    }
    return tooltip;
}

/**
 * Where the item tooltip goes, by its top left corner: close to the pointer, so that it is a short way
 * to its keywords once it pins. In the inventory it is always left of the pointer, so that it doesn't
 * flip from side to side, unless the window, which is `room` large, has no room there. It is below the
 * pointer, or above it with `isAbove`, for what is low on the screen. With `corner`, for an item on
 * the ground, its bottom right corner is always there, out of the way of the fight.
 */
export function placeItemTooltip(
    pointer: Vec2,
    size: Size,
    room: Size,
    corner?: Vec2,
    isAbove = false,
): Vec2 {
    if (corner)
        return {
            x: Math.max(MARGIN, corner.x - size.width),
            y: Math.max(MARGIN, corner.y - size.height),
        };
    const left = pointer.x - size.width - OFFSET;
    const right = Math.min(pointer.x + OFFSET, room.width - size.width - MARGIN);
    const isRight = left < MARGIN && right >= pointer.x;
    const x = Math.max(MARGIN, isRight ? right : left);
    const bottom = room.height - size.height - MARGIN;
    const y = isAbove ? pointer.y - OFFSET - size.height : pointer.y + OFFSET;
    return { x, y: Math.max(MARGIN, Math.min(y, bottom)) };
}

/**
 * What is worn where this item would go, to compare it with. Nothing for one that is worn itself, or
 * that this body can't wear.
 */
export function findCompared(
    content: Content,
    body: Pick<BodyDef, 'slots'>,
    worn: Inventory['worn'],
    item: Item,
): Item[] {
    if (Object.values(worn).some((other) => other?.id === item.id)) return [];
    const def = getItemDef(content, item.kind);
    const slots = body.slots.filter((slot) => fitsSlot(def, slot));
    if (slots.length < (def.fills ?? 1)) return [];
    // One that fills two slots is in both.
    const byId = new Map(slots.flatMap(({ name }) => worn[name] ?? []).map((one) => [one.id, one]));
    return [...byId.values()].slice(0, MOST_COMPARED);
}

/**
 * Where tooltips go that are compared with one at `main`, by their left edges: in a row to its left,
 * or else to its right. Those that there is no room for are left out.
 */
export function placeCompared(
    main: Pick<Box, 'left' | 'right'>,
    widths: readonly number[],
    roomWidth: number,
): (number | undefined)[] {
    let [left, right] = [main.left, main.right];
    return widths.map((width) => {
        if (left - GAP - width >= MARGIN) return (left -= GAP + width);
        if (right + GAP + width > roomWidth - MARGIN) return undefined;
        const at = right + GAP;
        right = at + width;
        return at;
    });
}

/**
 * Where several tooltips go that are compared with one at `main`, by their top left corners: beside its top in a row to its left, the
 * first next to it, or below each other if that is too narrow, the first on top. Undefined if there is no room for either, which
 * only moving `main` or covering what is right of it can help.
 */
export function placeComparedLeft(
    main: Pick<Box, 'left' | 'top'>,
    sizes: readonly Size[],
    room: Size,
): Vec2[] | undefined {
    const placeTop = (height: number) =>
        Math.max(MARGIN, Math.min(main.top, room.height - MARGIN - height));
    let { left } = main;
    const inRow = sizes.map(({ width, height }) => {
        left -= GAP + width;
        return { x: left, y: placeTop(height) };
    });
    if (left >= MARGIN) return inRow;
    const height = sizes.reduce((sum, one) => sum + one.height + GAP, -GAP);
    const x = main.left - GAP - Math.max(...sizes.map(({ width }) => width));
    if (x < MARGIN || height > room.height - 2 * MARGIN) return undefined;
    let y = placeTop(height) - GAP;
    return sizes.map((_, index) => {
        y += GAP + (sizes[index - 1]?.height ?? 0);
        return { x, y };
    });
}

/**
 * The left edge of a tooltip at `main` once those compared with it have room, by their `widths`: where it
 * is, or as much further right as they need, if the window is wide enough.
 */
export function makeRoomForCompared(
    main: Pick<Box, 'left' | 'right'>,
    widths: readonly number[],
    roomWidth: number,
): number {
    if (!placeCompared(main, widths, roomWidth).includes(undefined)) return main.left;
    const needed = widths.reduce((sum, width) => sum + width + GAP, MARGIN);
    const furthest = roomWidth - MARGIN - (main.right - main.left);
    return Math.max(main.left, Math.min(needed, furthest));
}

/** The affixes that an item has now and didn't have before, or not with this value, by their ids. */
export const listChangedAffixes = (before: Item, now: Item): string[] =>
    (now.affixes ?? []).flatMap(({ id, value }) =>
        before.affixes?.some((one) => one.id === id && one.value === value) ? [] : [id],
    );

/** What the pointer is on that has an item tooltip. */
export interface ItemUnder {
    /** Says what it is on, such as an item in a slot, so that moving to another starts the wait again. */
    key: string;
    item: Item;
    /** Whose eyes it is seen through, which says where it goes. */
    body: BodyDef;
    /** Who would wear it, whose state says which of its conditions hold. */
    wearer?: Actor;
    /** The same as they are now, for a tooltip that stays pinned while they move. */
    getWearer?: () => Actor | undefined;
    /** What one can bet on, such as `Boots`, if it only stands for that. */
    bet?: string | undefined;
    /** What it costs or sells for, while a shop is open. */
    price?: PriceText | undefined;
    /** Whether the shopkeeper would love to wear it. */
    isLoved?: boolean;
    /** Whether the player's collection lacks it. */
    isMissing?: boolean;
    /** Where it would go, if the player chose that, rather than where a right click puts it. */
    slot?: string;
    /** Whether the tooltip goes above the pointer rather than below it. */
    isAbove?: boolean;
    /** Where its bottom right corner always is, rather than close to the pointer. */
    corner?: Vec2;
    /** Set for a unique on the ground that nobody has discovered yet, whose `item` is unknown. */
    unidentified?: ItemDrop['unidentified'];
}

/**
 * What the affixes of an item come to for whoever would wear it, as text. Empty for a unique that nobody
 * has discovered, which clients know nothing about that they could try on.
 */
export const getShownValues = (
    content: Content,
    { item, unidentified, slot }: Pick<ItemUnder, 'item' | 'unidentified' | 'slot'>,
    wearer: Actor | undefined,
): string =>
    unidentified || !wearer
        ? ''
        : getValuesKey(content, imagineWearing(content, wearer, item, slot), item);

export interface ItemTooltip {
    /** The item that it is open for. */
    readonly about: Item | undefined;
    /** The key of what it is pinned for, if it is. */
    readonly pinnedFor: string | undefined;
    /**
     * Call whenever the pointer moves and once a frame, with what it is on. `mayStray` is whether it
     * is on nothing else that has a tooltip, such as an empty cell, so that it can stray a little from
     * a pinned tooltip on its way there.
     */
    update(under: ItemUnder | undefined, pointer: Vec2, mayStray: boolean): void;
    unpin(): void;
    hide(): void;
    /** Draws it again next time, as what it is about may have changed. */
    markStale(): void;
}

/**
 * The tooltip of an item, wherever it is. It follows the pointer and lets it through, until the
 * middle button or the key for that pins it. Then it takes the pointer, so that its keywords can be
 * clicked. See `tooltipPin.ts`. Beside it is what the wearer has on instead.
 */
export function createItemTooltip(host: HTMLElement, content: Content, id: string): ItemTooltip {
    const element = document.createElement('div');
    element.className = 'tooltip item-tooltip';
    element.id = id;
    element.hidden = true;
    markAsPanel(element);
    element.dataset.ui = '';
    element.dataset.keywords = '';
    markAsPinnable(element);
    const compared = Array.from({ length: MOST_COMPARED }, () => {
        const other = document.createElement('div');
        other.className = 'tooltip item-tooltip compared';
        other.hidden = true;
        host.append(other);
        return other;
    });
    host.append(element);
    /** Whether it is to be pinned for what the pointer is on. */
    let isPinAsked = false;
    /** What it is pinned for, as a key like `shownFor`. */
    let pinnedFor: string | undefined;
    let shownFor: string | undefined;
    let shownBody: BodyDef | undefined;
    let shown: ItemUnder | undefined;
    let shownLive = '';
    let lastKey: string | undefined;
    /** How close the pointer has come to it since it was pinned. */
    let closest = Infinity;

    /** How far the pointer is from it, in pixels. Zero on it. */
    const getDistance = (pointer: Vec2) => {
        const rect = element.getBoundingClientRect();
        return Math.hypot(
            Math.max(rect.left - pointer.x, 0, pointer.x - rect.right),
            Math.max(rect.top - pointer.y, 0, pointer.y - rect.bottom),
        );
    };

    /** What the affixes came to when it was drawn. */
    let shownValues = '';
    /**
     * Says anew which conditions hold, without drawing the rest again, which a pin keeps as it is. Its
     * affixes are drawn again when they come to something else, such as with a second weapon.
     */
    const refreshConditions = () => {
        const wearer = shown?.getWearer?.();
        if (!shown || shown.unidentified || shown.bet !== undefined || !wearer) return;
        const { item, body, slot } = shown;
        const values = getShownValues(content, shown, wearer);
        if (values !== shownValues) {
            shownValues = values;
            const now = describeItem(content, body, item, wearer, { slot });
            for (const part of ['.main-stats', '.details', '.implicit', '.affixes']) {
                const lines = [...now.querySelectorAll(part)];
                for (const [index, old] of element.querySelectorAll(part).entries())
                    if (lines[index]) old.replaceWith(lines[index]);
            }
            fitNumbers(element);
        }
        for (const line of element.querySelectorAll<HTMLElement>('.affix[data-affix]')) {
            const holds = `${wouldHold(content, wearer, item, line.dataset.affix ?? '', slot)}`;
            if (line.dataset.holds !== holds) line.dataset.holds = holds;
        }
        // Not that of a weapon that wants the other hand empty, which goes by what it comes to there.
        const effect = element.querySelector<HTMLElement>('.effect[data-needs]');
        const imagined = imagineWearing(content, wearer, item, slot);
        const works = `${hasItsNeeds(content, imagined, getItemDef(content, item.kind))}`;
        if (effect && effect.dataset.holds !== works) effect.dataset.holds = works;
    };

    const compareKey = watchKeys(COMPARE.codes);
    /** What shows beside it, as a key like `shownLive`. */
    let comparedFor = '';
    /** Whoever would wear it, as they are now. */
    const getWearer = (under: ItemUnder | undefined) => under?.getWearer?.() ?? under?.wearer;

    /** What was compared last, which stays the same for as long as they wear the same. */
    let known: { about: readonly unknown[]; comparison: GearComparison | undefined } | undefined;
    /** What would change if they wore it. Undefined for what they can't wear, or don't know yet. */
    const getComparison = (under: ItemUnder): GearComparison | undefined => {
        const { item, slot, body } = under;
        const wearer = getWearer(under);
        const worn = wearer?.inventory?.worn;
        if (!wearer || !worn || under.unidentified || under.bet !== undefined) return undefined;
        const about = [item, slot, body, worn, wearer.kind, canPutOn(content, wearer, item)];
        if (known?.about.every((one, index) => one === about[index])) return known.comparison;
        const after = imagineWearing(content, wearer, item, slot).inventory?.worn ?? worn;
        const canWear =
            canPutOn(content, wearer, item) &&
            !getWornItems({ bag: [], worn }).some(({ id }) => id === item.id) &&
            getWornItems({ bag: [], worn: after }).some(({ id }) => id === item.id);
        known = { about, comparison: canWear ? compareGear(content, wearer, after) : undefined };
        return known.comparison;
    };

    /** What is worn where it would go, what would come off first. */
    const findOthers = (under: ItemUnder) => {
        const worn = getWearer(under)?.inventory?.worn;
        if (!worn || under.unidentified) return [];
        const { comesOff = [] } = getComparison(under) ?? {};
        return findCompared(content, under.body, worn, under.item).sort(
            (a, b) => Number(comesOff.includes(b.id)) - Number(comesOff.includes(a.id)),
        );
    };

    /** What the end of it goes by, and says. Undefined once the tooltip was drawn again, without it. */
    let ending: { by: readonly unknown[]; says: string } | undefined;
    /**
     * Ends it with what would change while someone compares, and before that with how to. Nothing above that moves as the key goes
     * down, so it comes after everything else.
     */
    const drawEnding = (under: ItemUnder, isComparing: boolean) => {
        const comparison = getComparison(under);
        const canCompare = comparison !== undefined || findOthers(under).length > 0;
        const by = [comparison, canCompare, isComparing];
        if (ending?.by.every((one, index) => one === by[index])) return;
        const lines =
            isComparing && comparison
                ? describeGearChanges(content, comparison.changes)
                : undefined;
        const says = JSON.stringify([lines, canCompare, isComparing]);
        const isSame = ending?.says === says;
        ending = { by, says };
        // What is worn is another object with every message about it, and what is pinned stays as it is under the pointer.
        if (isSame) return;
        for (const old of element.querySelectorAll('.changes, .hint.choose, .hint.how'))
            old.remove();
        if (!isComparing && canCompare)
            create('hint how', element, `Hold ${COMPARE.label} to compare`);
        if (!lines) return;
        element.append(describeChanges(content, lines));
        const { slot, body, item, corner } = under;
        const def = getItemDef(content, item.kind);
        const places = body.slots.filter((one) => fitsSlot(def, one));
        if (slot === undefined && !corner && places.length > (def.fills ?? 1))
            create(
                'hint choose',
                element,
                'Take it and hold it over another slot to compare it there',
            );
    };

    /** Lists the changes in two columns if the window is too low for one, also once the names of affixes make it taller. */
    const fitChanges = () => {
        const changes = element.querySelector<HTMLElement>('.changes:not([data-tight])');
        if (changes && element.offsetHeight > window.innerHeight - 2 * MARGIN)
            changes.dataset.tight = '';
    };

    /** Where its top is while nobody compares, and how tall it is then. */
    const resting = { top: 0, height: 0 };
    /** It grows downwards from there, and is only as much higher as it takes to fit into the window. */
    const placeTop = () => {
        const lowest = window.innerHeight - element.offsetHeight - MARGIN;
        const top = `${Math.max(MARGIN, Math.min(resting.top, lowest))}px`;
        if (element.style.top !== top) element.style.top = top;
    };

    /** Shows what is worn instead beside it, while the key for that is held. */
    const compare = (under: ItemUnder | undefined) => {
        const others = under && compareKey.isHeld ? findOthers(under) : [];
        const wearer = getWearer(under);
        const comesOff = under && getComparison(under)?.comesOff;
        const key = [
            ...others.map((item) => `${item.id}:${getLiveKey(content, item, wearer)}`),
            // Whether they say that they come off, and which of them.
            comesOff ? `off ${comesOff.join(' ')}` : '',
        ].join();
        const isSame = key === comparedFor;
        comparedFor = key;
        if (under && !isSame) drawCompared(others, under);
        else if (!under) for (const other of compared) other.hidden = true;
        if (under && others.length > 0 && !(isSame && pinnedFor !== undefined))
            placeComparedBeside();
    };

    /** Whether the key that keeps tooltips in place is what pins it. */
    let isLocked = false;

    const unpin = () => {
        isLocked = false;
        isPinAsked = false;
        pinnedFor = undefined;
        delete element.dataset.pinned;
    };

    /** Before the inventory, which would take the item in hand. */
    onPinButton(
        window,
        () => {
            if (element.hidden || lastKey === undefined) return false;
            if (pinnedFor !== undefined) unpin();
            else isPinAsked = true;
            return true;
        },
        { capture: true },
    );

    onPinKey(
        () => {
            if (element.hidden || lastKey === undefined || pinnedFor !== undefined) return;
            isPinAsked = true;
            isLocked = true;
        },
        () => {
            if (!isLocked) return;
            isLocked = false;
            // An explanation that was opened from it keeps it.
            if (element.dataset.held === undefined) unpin();
        },
    );

    const drawCompared = (items: readonly Item[], under: ItemUnder) => {
        const { body } = under;
        const wearer = getWearer(under);
        const comparison = getComparison(under);
        for (const [index, other] of compared.entries()) {
            const item = items[index];
            other.hidden = !item;
            if (!item) continue;
            other.dataset.rarity = getShownRarity(content, item);
            const place = nameWornPlace(content, body, wearer?.inventory?.worn ?? {}, item);
            const stays = comparison && !comparison.comesOff.includes(item.id);
            const becomes = stays ? 'Stays on' : 'Comes off';
            const mark = document.createElement('div');
            mark.className = 'worn-mark';
            // Where only one can be worn, there is no question.
            mark.textContent = [
                'Worn',
                ...(place === undefined ? [] : [place, ...(comparison ? [becomes] : [])]),
            ].join(' · ');
            other.toggleAttribute('data-stays', stays === true);
            other.replaceChildren(mark, describeItem(content, body, item, wearer));
            fitNumbers(other);
        }
    };

    /** Beside the top of the tooltip, which only moves if there is no other room for them. */
    const placeComparedBeside = () => {
        const shown = compared.filter((other) => !other.hidden);
        if (shown.length === 0) return;
        const sizes = shown.map((other) => other.getBoundingClientRect());
        const room = { width: window.innerWidth, height: window.innerHeight };
        const place = (other: HTMLElement, at: Vec2 | undefined) => {
            other.style.visibility = at ? '' : 'hidden';
            other.style.left = `${at?.x ?? 0}px`;
            other.style.top = `${at?.y ?? 0}px`;
        };
        const places = placeComparedLeft(element.getBoundingClientRect(), sizes, room);
        if (places) {
            for (const [index, other] of shown.entries()) place(other, places[index]);
            return;
        }
        const widths = sizes.map(({ width }) => width);
        // Pinned, it stays where it is.
        if (pinnedFor === undefined) {
            const { left, right } = element.getBoundingClientRect();
            const at = makeRoomForCompared({ left, right }, widths, room.width);
            if (at !== left) element.style.left = `${at}px`;
        }
        const main = element.getBoundingClientRect();
        const lefts = placeCompared(main, widths, room.width);
        for (const [index, other] of shown.entries()) {
            const x = lefts[index];
            const lowest = room.height - (sizes[index]?.height ?? 0) - MARGIN;
            const y = Math.max(MARGIN, Math.min(main.top, lowest));
            place(other, x === undefined ? undefined : { x, y });
        }
    };

    return {
        get about() {
            return element.hidden ? undefined : shown?.item;
        },
        get pinnedFor() {
            return pinnedFor;
        },
        update(under, pointer, mayStray) {
            const key = under?.key;
            const isOther = key !== lastKey;
            if (pinnedFor !== undefined) {
                // Pinned, it stays while the pointer is on it or what it explains, or on its way
                // between them, however far, until it turns back, and while it explains a keyword.
                const distance = getDistance(pointer);
                closest = key === pinnedFor ? distance : Math.min(closest, distance);
                const isOnIt =
                    isLocked ||
                    distance === 0 ||
                    key === pinnedFor ||
                    (mayStray && distance <= closest + PINNED_SLACK);
                if (isOnIt || element.dataset.held !== undefined) {
                    refreshConditions();
                    if (shown) drawEnding(shown, compareKey.isHeld);
                    fitChanges();
                    placeTop();
                    compare(shown);
                    return;
                }
                unpin();
            }
            lastKey = key;
            if (isOther) isPinAsked = false;
            const live = !under
                ? ''
                : under.unidentified
                  ? `unidentified:${under.isMissing ?? false}`
                  : `${getLiveKey(content, under.item, under.wearer, under.slot)}:${canPutOn(content, under.wearer, under.item)}:${window.innerWidth}:${under.price ? getPriceKey(under.price) : ''}:${under.isLoved ?? false}:${under.isMissing ?? false}`;
            if (key !== shownFor || under?.body !== shownBody || live !== shownLive) {
                const changed =
                    under && !element.hidden && shown?.item.id === under.item.id
                        ? listChangedAffixes(shown.item, under.item)
                        : [];
                [shownFor, shownBody, shownLive, shown] = [key, under?.body, live, under];
                element.hidden = !under;
                if (under) {
                    element.dataset.rarity = getShownRarity(content, under.item);
                    const { body, item, wearer, unidentified, price, bet, slot } = under;
                    ending = undefined;
                    const { isMissing = false, isLoved = false } = under;
                    shownValues = getShownValues(content, under, wearer);
                    element.toggleAttribute('data-unidentified', unidentified !== undefined);
                    if (unidentified) delete element.dataset.item;
                    else markAsAbout(element, 'item', item.kind);
                    element.replaceChildren(
                        unidentified
                            ? describeUnidentified(unidentified.shape)
                            : bet !== undefined
                              ? describeBet(content, body, item, bet)
                              : describeItem(content, body, item, wearer, { slot }),
                    );
                    for (const line of element.querySelectorAll<HTMLElement>('.affix-lines'))
                        if (changed.includes(line.dataset.rolled ?? '')) line.dataset.changed = '';
                    if (isMissing) create('missing', element).append(...createMissingText());
                    if (price) {
                        const about = create('price', element);
                        about.dataset.deal = `${price.isDeal}`;
                        about.append(...createPriceText(price));
                    }
                    if (isLoved) create('wish', element).append(...createLovedText());
                    if (!price && !under.corner && getItemDef(content, item.kind).memento)
                        create('hint', element, 'Right click to use it on an item');
                    fitNumbers(element);
                    drawEnding(under, false);
                    resting.height = element.offsetHeight;
                }
            }
            if (isPinAsked && key !== undefined) {
                pinnedFor = key;
                closest = Infinity;
                element.dataset.pinned = '';
                return;
            }
            if (!under) {
                compare(undefined);
                return;
            }
            drawEnding(under, compareKey.isHeld);
            fitChanges();
            const { width, height } = element.getBoundingClientRect();
            if (!compareKey.isHeld) resting.height = height;
            const at = placeItemTooltip(
                pointer,
                { width, height: resting.height },
                { width: window.innerWidth, height: window.innerHeight },
                under.corner,
                under.isAbove,
            );
            element.style.left = `${at.x}px`;
            resting.top = at.y;
            placeTop();
            compare(under);
        },
        unpin,
        hide() {
            element.hidden = true;
            for (const other of compared) other.hidden = true;
            comparedFor = '';
            [shownFor, lastKey] = [undefined, undefined];
            unpin();
        },
        markStale() {
            shownFor = 'stale';
            comparedFor = 'stale';
        },
    };
}
