import { findAffixDef, getItemName, getRarity, isUnique } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { BodyDef, Item, ItemDef, SlotDef } from '../sim/items.ts';
import { fitsSlot, getCells, getItemDef, getSize } from '../sim/items.ts';
import type { ItemDrop } from '../sim/loot.ts';
import { getGrownDef, isHolding } from '../sim/stats.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import { UNIDENTIFIED_NAME } from './dropLabels.ts';
import { createAlignmentBar, getItemAlignment, listShares } from './alignmentBar.ts';
import { create, createIcon, css, markAsAbout, markAsPanel } from './elements.ts';
import { getItemPictureUrl } from './itemPictures.ts';
import { appendKeywordText, explainOnHover, getKeyword, getKeywords } from './keywords.ts';
import type { BaseStatText } from './statText.ts';
import { describeAffix, listBaseStats } from './statText.ts';
import { createRestPin } from './tooltipPin.ts';

/** From the pointer to the item tooltip, in pixels. */
const OFFSET = 12;
/** From what the tooltip explains, when it keeps clear of it, in pixels. */
const GAP = 4;
/** From the edges of the window, in pixels. */
const MARGIN = 8;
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
    const findSlots = ({ slots }: Pick<BodyDef, 'slots'>) =>
        slots.filter((slot) => fitsSlot(def, slot));
    const own = findSlots(body);
    if (own.length >= fills) return { text: nameFit(own, fills).join(' or '), fits: true };
    const elsewhere = bodies.map(findSlots).filter((slots) => slots.length >= fills);
    // What no body has yet is named after what it takes.
    const names =
        elsewhere.length > 0
            ? elsewhere.flatMap((slots) => nameFit(slots, fills))
            : [def.wornOn].flat().map((name) => name.charAt(0).toUpperCase() + name.slice(1));
    return { text: [...new Set(names)].join(' or '), fits: false };
}

/**
 * What can change about a tooltip while it shows: which of its conditions hold for whoever would
 * wear it, and what its affixes remember.
 */
function getLiveKey(content: Content, item: Item, wearer: Actor | undefined): string {
    if (!item.affixes) return '';
    const holding = item.affixes.map(({ id }) =>
        wearer && findAffixDef(content, id)?.when
            ? Number(isHolding(content, wearer, item, id))
            : '',
    );
    return `${holding.join('')}.${item.state?.version ?? 0}`;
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
        if (keyword.icon !== undefined) element.append(createIcon(keyword.icon));
        explainOnHover(element, keyword);
    }
    create('amount', element, value);
    if (label !== undefined) create('label', element, label);
}

/**
 * What the item is before its affixes: its main stat, large, with a weapon's attack speed beside it,
 * its alignment as a bar, and its other stats, smaller. Nothing for an item without any.
 */
function appendBaseStats(host: HTMLElement, content: Content, def: ItemDef): void {
    const { main, speed, others } = listBaseStats(content, def);
    const shares = listShares(getItemAlignment(def));
    if (!main && shares.length === 0) return;
    const element = create('base-stats', host);
    if (main) {
        const row = create('main-stats', element);
        // The sword and the clock say enough, and every weapon has both.
        createStat(row, content, main, 'stat main', speed ? undefined : main.name);
        if (speed) createStat(row, content, speed, 'stat');
    }
    const appendBar = () => {
        if (shares.length > 0) createAlignmentBar(element, content, shares);
    };
    // Under the damage that it is made of, or else after everything the item adds.
    if (speed) appendBar();
    if (others.length > 0) {
        const grid = create('other-stats', element);
        for (const stat of others) createStat(grid, content, stat, 'stat', stat.label);
    }
    if (!speed) appendBar();
}

/**
 * Its tooltip. A header with its picture on the left, and its name in the colour of its rarity,
 * where it goes on this body and its base values to the right; then its affixes, prefixes and
 * suffixes in colours of their own, with the conditions that don't hold for `wearer` dimmed; below a
 * line, what it does beyond them and its story.
 */
function describeItem(
    content: Content,
    body: BodyDef,
    item: Item,
    wearer: Actor | undefined,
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
    const bodies = Object.values(content.actors).flatMap((actor) => actor.body ?? []);
    const fit = describeFit(def, body, bodies);
    line(fit.fits ? 'fit' : 'fit unfit', fit.text, heading);
    appendBaseStats(heading, content, getGrownDef(content, item));
    const keywords = getKeywords(content);
    if (item.affixes) {
        const affixes = document.createElement('div');
        affixes.className = 'affixes';
        tooltip.append(affixes);
        for (const rolled of item.affixes) {
            const affix = findAffixDef(content, rolled.id);
            if (!affix) continue;
            for (const { text, conditional } of describeAffix(content, item, rolled)) {
                const element = line(`affix ${affix.kind}`, '', affixes);
                appendKeywordText(element, text, keywords);
                const holds = !wearer || isHolding(content, wearer, item, rolled.id);
                if (conditional) element.dataset.holds = `${holds}`;
            }
        }
    }
    if (!def.effect && !def.flavor) return tooltip;
    const details = document.createElement('div');
    details.className = 'details';
    tooltip.append(details);
    if (def.effect) appendKeywordText(line('effect', '', details), def.effect, keywords);
    if (def.flavor) line('flavor', def.flavor, details);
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
 * flip from side to side, unless the window, which is `room` large, has no room there. With `beside`,
 * for an item on the ground, it is on whichever side has room, and keeps clear of that, above it or
 * else below it, so that it never covers what it explains.
 */
export function placeItemTooltip(pointer: Vec2, size: Size, room: Size, beside?: Box): Vec2 {
    const left = pointer.x - size.width - OFFSET;
    const right = Math.min(pointer.x + OFFSET, room.width - size.width - MARGIN);
    const isRight = beside ? right >= pointer.x : left < MARGIN && right >= pointer.x;
    const x = Math.max(MARGIN, isRight ? right : left);
    const bottom = room.height - size.height - MARGIN;
    if (!beside) return { x, y: Math.max(MARGIN, Math.min(pointer.y + OFFSET, bottom)) };
    const above = beside.top - GAP - size.height;
    const y = above >= MARGIN ? above : Math.min(beside.bottom + GAP, bottom);
    return { x, y: Math.max(MARGIN, y) };
}

/** What the pointer is on that has an item tooltip. */
export interface ItemUnder {
    /** Says what it is on, such as an item in a slot, so that moving to another starts the wait again. */
    key: string;
    item: Item;
    /** Whose eyes it is seen through, which says where it goes. */
    body: BodyDef;
    /** Who would wear it, whose state says which of its conditions hold. */
    wearer?: Actor;
    /** What the tooltip keeps clear of, such as the label of an item on the ground. */
    beside?: Box;
    /** Set for a unique on the ground that nobody has discovered yet, whose `item` is unknown. */
    unidentified?: ItemDrop['unidentified'];
}

export interface ItemTooltip {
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
 * pointer rests on the item. Then it pins, and takes the pointer, so that its keywords can be clicked.
 * See `tooltipPin.ts`.
 */
export function createItemTooltip(host: HTMLElement, content: Content, id: string): ItemTooltip {
    const element = document.createElement('div');
    element.className = 'tooltip item-tooltip';
    element.id = id;
    element.hidden = true;
    markAsPanel(element);
    element.dataset.ui = '';
    element.dataset.keywords = '';
    host.append(element);
    const pin = createRestPin();
    /** What it is pinned for, as a key like `shownFor`. */
    let pinnedFor: string | undefined;
    let shownFor: string | undefined;
    let shownBody: BodyDef | undefined;
    let shownLive = '';

    /** How far the pointer is from it, in pixels. Zero on it. */
    const getDistance = (pointer: Vec2) => {
        const rect = element.getBoundingClientRect();
        return Math.hypot(
            Math.max(rect.left - pointer.x, 0, pointer.x - rect.right),
            Math.max(rect.top - pointer.y, 0, pointer.y - rect.bottom),
        );
    };

    const unpin = () => {
        pin.unpin();
        pinnedFor = undefined;
        delete element.dataset.pinned;
    };

    return {
        get pinnedFor() {
            return pinnedFor;
        },
        update(under, pointer, mayStray) {
            const key = under?.key;
            if (pinnedFor !== undefined) {
                // Pinned, it stays while the pointer is on it or what it explains, or on its way
                // between them, and while it explains a keyword.
                const distance = getDistance(pointer);
                const isOnIt =
                    distance === 0 || key === pinnedFor || (mayStray && distance <= PINNED_SLACK);
                if (isOnIt || element.dataset.held !== undefined) return;
                unpin();
            }
            const live = !under
                ? ''
                : under.unidentified
                  ? 'unidentified'
                  : getLiveKey(content, under.item, under.wearer);
            if (key !== shownFor || under?.body !== shownBody || live !== shownLive) {
                [shownFor, shownBody, shownLive] = [key, under?.body, live];
                element.hidden = !under;
                if (under) {
                    element.dataset.rarity = getRarity(under.item);
                    const { body, item, wearer, unidentified } = under;
                    element.toggleAttribute('data-unidentified', unidentified !== undefined);
                    if (unidentified) delete element.dataset.item;
                    else markAsAbout(element, 'item', item.kind);
                    element.replaceChildren(
                        unidentified
                            ? describeUnidentified(unidentified.shape)
                            : describeItem(content, body, item, wearer),
                    );
                }
            }
            if (pin.update(key, performance.now())) {
                pinnedFor = key;
                element.dataset.pinned = '';
                return;
            }
            if (!under) return;
            const { width, height } = element.getBoundingClientRect();
            const screen = { width: window.innerWidth, height: window.innerHeight };
            const at = placeItemTooltip(pointer, { width, height }, screen, under.beside);
            element.style.left = `${at.x}px`;
            element.style.top = `${at.y}px`;
        },
        unpin,
        hide() {
            element.hidden = true;
            shownFor = undefined;
            unpin();
        },
        markStale() {
            shownFor = 'stale';
        },
    };
}
