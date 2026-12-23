import type { Content } from '../sim/content.ts';
import { getActorDef } from '../sim/content.ts';
import type { BagItem, Inventory, ItemAction } from '../sim/inventory.ts';
import { getSlotsFor } from '../sim/inventory.ts';
import type { BodyDef, SlotDef, Turns } from '../sim/items.ts';
import { getRarity } from '../sim/affixes.ts';
import { getCells, getItemDef, getSize, getTurnsInSlot } from '../sim/items.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import { TURN } from './bindings.ts';
import { markAsAbout, markAsPanel } from './elements.ts';
import { isTyping } from './input.ts';
import { createItemGrid, isInside } from './itemGrid.ts';
import type { ItemGrid } from './itemGrid.ts';
import { createItemIcon, createWornPicture } from './itemIcon.ts';
import { getItemPictureUrl } from './itemPictures.ts';
import { createItemTooltip } from './itemTooltip.ts';

/** How far to scroll to turn what is held, in pixels, and how often it can turn. */
const WHEEL_STEP = 40;
const TURN_MS = 160;

export interface InventoryPanel {
    readonly isOpen: boolean;
    /** Whether the locker is there too, which leaves no room for other panels. */
    readonly isLockerOpen: boolean;
    toggle(): void;
    open(): void;
    /** Opens it with the player's locker beside the bag, which stays until it is out of reach. */
    openLocker(): void;
    /** `locker` is what is in theirs, if it is in reach. Cheap to call every frame. */
    show(player: Actor, locker: readonly BagItem[] | undefined): void;
}

const turn = (turns: Turns, by: number) => ((turns + by) % 4) as Turns;

/**
 * The picture whose outline shows in a slot while it is empty, from the item its body names for it,
 * or nothing if it names none or that has no picture.
 */
export function getSilhouetteUrl(content: Content, slot: SlotDef): string | undefined {
    const kind = slot.silhouette;
    return kind === undefined ? undefined : getItemPictureUrl(kind, getItemDef(content, kind));
}

/**
 * The bag and what the player wears, in slots laid out as their body says. Items can be picked up, turned,
 * put down, worn and dropped, as in other games of the kind.
 */
export function createInventoryPanel(
    host: HTMLElement,
    content: Content,
    act: (action: ItemAction) => void,
): InventoryPanel {
    const create = <K extends keyof HTMLElementTagNameMap>(
        tag: K,
        className: string,
        parent: HTMLElement,
    ) => {
        const element = document.createElement(tag);
        element.className = className;
        parent.append(element);
        return element;
    };
    // Clicks outside the panel while holding something drop it.
    const catcher = create('div', '', host);
    catcher.id = 'item-catcher';
    catcher.dataset.ui = '';
    catcher.hidden = true;
    const panel = create('div', '', host);
    panel.id = 'inventory';
    panel.dataset.ui = '';
    markAsPanel(panel);
    panel.hidden = true;
    const title = create('div', 'title', panel);
    title.textContent = 'Inventory';
    const doll = create('div', 'doll', panel);
    // As tall for every body, so that the panel and its cells keep their size between characters.
    const dollHeight = Math.max(
        0,
        ...Object.values(content.actors).flatMap(({ body }) => (body ? [body.size.height] : [])),
    );
    host.ownerDocument.documentElement.style.setProperty('--doll-height', `${dollHeight}`);
    const bag = createItemGrid(panel, content, 'bag');
    // Beside the bag. The space between them belongs to the panel, so that nothing drops there.
    const beside = create('div', 'beside', panel);
    beside.hidden = true;
    const lockerPanel = create('div', 'card', beside);
    create('div', 'locker-title', lockerPanel).textContent = 'My locker';
    const locker = createItemGrid(lockerPanel, content, 'locker');
    create('div', 'hint', lockerPanel).textContent = 'Right click moves an item across';
    const heldIcon = create('div', '', host);
    heldIcon.id = 'held-item';
    heldIcon.hidden = true;
    const tooltip = createItemTooltip(host, content, 'item-tooltip');

    let isOpen = false;
    let pointer: Vec2 = { x: 0, y: 0 };
    let player: Actor | undefined;
    let body: BodyDef | undefined;
    let inventory: Inventory | undefined;
    /** How the held item is turned, by its id. It is held by its middle. */
    let grip: { id: number; turns: Turns } | undefined;
    /** How items about to be picked up are turned, by their ids. */
    const nextTurns = new Map<number, Turns>();
    let isLockerOpen = false;
    let shownLocker: readonly BagItem[] | undefined;
    const slotElements = new Map<string, HTMLElement>();
    let shownBody: BodyDef | undefined;
    let shownInventory: Inventory | undefined;
    let shownHeld: string | undefined;
    let stowAsked: number | undefined;

    /** The grid that a click would be for. */
    const getGridUnder = (): ItemGrid | undefined =>
        (isLockerOpen ? [bag, locker] : [bag]).find((grid) =>
            grid.isUnder(pointer, grip !== undefined, getSlotUnder() !== undefined),
        );

    const getSlotUnder = (): SlotDef | undefined =>
        body?.slots.find(({ name }) => {
            const rect = slotElements.get(name)?.getBoundingClientRect();
            return rect && isInside(pointer, rect);
        });

    /** The size of what is held, as turned. */
    const getHeldSize = () => {
        const held = inventory?.held;
        if (!held || !grip) return undefined;
        return getSize(getCells(getItemDef(content, held.kind).shape, grip.turns));
    };

    const drawDoll = () => {
        doll.replaceChildren();
        slotElements.clear();
        if (!body) return;
        doll.style.setProperty('--width', `${body.size.width}`);
        doll.style.setProperty('--height', `${dollHeight}`);
        // A shorter body in the middle.
        const top = (dollHeight - body.size.height) / 2;
        for (const slot of body.slots) {
            const element = create('div', 'slot', doll);
            element.dataset.slot = slot.name;
            element.style.setProperty('--x', `${slot.at.x}`);
            element.style.setProperty('--y', `${slot.at.y + top}`);
            element.style.setProperty('--w', `${slot.size.width}`);
            element.style.setProperty('--h', `${slot.size.height}`);
            element.setAttribute('aria-label', slot.label);
            // While empty, the outline of what goes there, or else its name.
            const silhouette = getSilhouetteUrl(content, slot);
            if (silhouette)
                create('div', 'silhouette', element).style.maskImage = `url("${silhouette}")`;
            else create('span', 'label', element).textContent = slot.label;
            slotElements.set(slot.name, element);
        }
    };

    const drawWorn = () => {
        for (const [name, element] of slotElements) {
            const item = inventory?.worn[name];
            element.querySelector('.worn')?.remove();
            element.dataset.state = item ? 'worn' : 'empty';
            if (item) {
                element.dataset.rarity = getRarity(item);
                markAsAbout(element, 'item', item.kind);
            } else {
                delete element.dataset.rarity;
                delete element.dataset.item;
            }
            // Its name, for a slot that shows an outline, but not over the tooltip of what is worn.
            const label = body?.slots.find((slot) => slot.name === name)?.label;
            if (item || label === undefined) element.removeAttribute('title');
            else element.title = label;
            if (!item) continue;
            const first = Object.keys(inventory?.worn ?? {}).find(
                (other) => inventory?.worn[other]?.id === item.id,
            );
            // The other hand only shows the two-handed weapon in the first.
            if (first !== name) element.dataset.state = 'echo';
            // At its size in the bag, turned if it only fits so.
            const def = getItemDef(content, item.kind);
            const size = getSize(getCells(def.shape));
            const slot = body?.slots.find((one) => one.name === name);
            const worn = createWornPicture(content, item.kind);
            worn.classList.add('worn');
            worn.style.setProperty('--item-w', `${size.width}`);
            worn.style.setProperty('--item-h', `${size.height}`);
            worn.style.setProperty('--turns', `${(slot && getTurnsInSlot(def, slot)) ?? 0}`);
            element.append(worn);
        }
    };

    /** Shows where the held item would go, and what is under the pointer. */
    const drawHover = () => {
        for (const grid of [bag, locker]) grid.clearPreview();
        for (const element of slotElements.values()) delete element.dataset.drop;
        const held = inventory?.held;
        const grid = isOpen ? getGridUnder() : undefined;
        const slot = isOpen ? getSlotUnder() : undefined;
        const size = getHeldSize();
        if (held && size) {
            heldIcon.style.left = `${pointer.x - (size.width / 2) * bag.getCellSize()}px`;
            heldIcon.style.top = `${pointer.y - (size.height / 2) * bag.getCellSize()}px`;
            heldIcon.style.setProperty('--w', `${size.width}`);
            heldIcon.style.setProperty('--h', `${size.height}`);
            if (grip) grid?.preview(pointer, held, grip.turns);
            if (slot && body && inventory) {
                const fits = getSlotsFor(content, body, inventory, held, slot.name);
                const element = slotElements.get(slot.name);
                if (element) element.dataset.drop = fits ? 'free' : 'blocked';
            }
        }
        // What the pointer is on, when the hand is free.
        const hovered = held || !isOpen ? undefined : getItemUnder();
        // Taking something in hand lets go of what it explained.
        if (held) tooltip.unpin();
        tooltip.update(
            hovered &&
                body && {
                    key: `${hovered.id}@${slot?.name ?? ''}`,
                    item: hovered,
                    body,
                    // Towards the middle of the screen: the bag is low on it, and what is worn high.
                    isAbove: !slot,
                    ...(player && { wearer: player }),
                    getWearer: () => player,
                },
            pointer,
            !grid && !slot,
        );
    };

    /** Turns what is held clockwise, by quarter turns. */
    const rotate = (by = 1) => {
        for (let turn = 0; turn < by; turn++) rotateOnce();
    };

    // Around its middle, which stays under the pointer.
    const rotateOnce = () => {
        if (!grip || !inventory?.held) return;
        grip = { ...grip, turns: turn(grip.turns, 1) };
        shownHeld = undefined;
    };

    /** What the pointer is on, in the bag, in the locker or worn. */
    const getItemUnder = () => {
        const slot = getSlotUnder();
        return getGridUnder()?.getItemAt(pointer)?.item ?? (slot && inventory?.worn[slot.name]);
    };

    /**
     * `isQuick` is a right click, or a click with Shift for trackpads without one. `isToss` is one
     * with Ctrl, which throws an item on the ground.
     */
    const click = (isQuick: boolean, isToss: boolean) => {
        if (!inventory || !body) return;
        const { held } = inventory;
        if (isToss && !held) {
            const item = getItemUnder();
            if (!item) return;
            act({ type: 'take', item: item.id });
            act({ type: 'drop' });
            return;
        }
        if (isQuick && held) {
            rotate();
            return;
        }
        const grid = getGridUnder();
        const slot = getSlotUnder();
        if (grid) {
            if (held && grip) {
                const { spot, inTheWay } = grid.getSpotFor(pointer, held, grip.turns);
                if (!inTheWay || inTheWay.length > 1) return;
                const [swapped] = inTheWay;
                if (swapped) nextTurns.set(swapped.item.id, swapped.turns);
                act({ type: 'put', into: grid.storage, spot });
                return;
            }
            const occupant = grid.getItemAt(pointer);
            if (!occupant) return;
            const { id } = occupant.item;
            if (isQuick) {
                act({ type: isLockerOpen ? 'move' : 'equip', item: id });
                return;
            }
            nextTurns.set(id, occupant.turns);
            act({ type: 'take', item: id });
            return;
        }
        if (!slot) return;
        if (held) {
            act({ type: 'wear', slot: slot.name });
            return;
        }
        const worn = inventory.worn[slot.name];
        if (!worn) return;
        act(isQuick ? { type: 'unequip', slot: slot.name } : { type: 'take', item: worn.id });
    };

    window.addEventListener('pointermove', (event) => {
        pointer = { x: event.clientX, y: event.clientY };
        if (isOpen) drawHover();
    });
    const isQuick = (event: PointerEvent) => event.button === 2 || event.shiftKey;
    panel.addEventListener('pointerdown', (event) => {
        // The middle button is for tooltips.
        if (event.button !== 1) click(isQuick(event), event.ctrlKey);
    });
    catcher.addEventListener('pointerdown', (event) => {
        if (isQuick(event)) rotate();
        else act({ type: 'drop' });
    });
    // Trackpads send many small steps, so it takes a few to turn once.
    let scrolled = 0;
    let lastTurn = 0;
    window.addEventListener(
        'wheel',
        (event) => {
            if (!isOpen || !inventory?.held) return;
            scrolled += event.deltaY;
            if (Math.abs(scrolled) < WHEEL_STEP || event.timeStamp - lastTurn < TURN_MS) return;
            scrolled = 0;
            lastTurn = event.timeStamp;
            rotate();
        },
        { passive: true },
    );

    // The gap around pictures is in pixels, and cells change size with the window.
    window.addEventListener('resize', () => {
        shownInventory = undefined;
        shownLocker = undefined;
        shownHeld = undefined;
    });

    const setOpen = (open: boolean) => {
        isOpen = open;
        panel.hidden = !open;
        if (open) return;
        tooltip.hide();
        setLockerOpen(false);
    };
    const setLockerOpen = (open: boolean) => {
        isLockerOpen = open;
        beside.hidden = !open;
        shownLocker = undefined;
        if (!open) locker.draw([], body);
    };
    // Escape closes the inventory before it opens the menu, and Q and E turn what is held rather
    // than using skills.
    window.addEventListener(
        'keydown',
        (event) => {
            if (!isOpen || isTyping(event)) return;
            const turning = TURN.find(({ code }) => code === event.code);
            if (event.code === 'Escape') setOpen(false);
            else if (turning && inventory?.held) {
                if (!event.repeat) rotate(turning.turns);
            } else return;
            event.stopImmediatePropagation();
        },
        { capture: true },
    );

    return {
        get isOpen() {
            return isOpen;
        },
        get isLockerOpen() {
            return isLockerOpen;
        },
        toggle: () => setOpen(!isOpen),
        open: () => setOpen(true),
        openLocker() {
            setOpen(true);
            setLockerOpen(true);
        },
        show(shown, inLocker) {
            player = shown;
            body = getActorDef(content, player).body;
            inventory = player.inventory;
            const held = inventory?.held;
            if (held?.id !== grip?.id) {
                grip = held && { id: held.id, turns: nextTurns.get(held.id) ?? 0 };
                nextTurns.clear();
            }
            // Nothing stays in hand with the panel closed. Asked once each time, as the answer takes a while.
            if (!held || isOpen) stowAsked = undefined;
            if (!isOpen && held && stowAsked !== held.id) {
                stowAsked = held.id;
                act({ type: 'stow' });
            }
            catcher.hidden = !isOpen || !held;
            heldIcon.hidden = !isOpen || !held;
            // Only open, where cells have a size.
            const heldKey = isOpen && held && grip ? `${held.id}@${grip.turns}` : undefined;
            if (heldKey !== shownHeld) {
                shownHeld = heldKey;
                if (held) heldIcon.dataset.rarity = getRarity(held);
                heldIcon.replaceChildren(
                    ...(heldKey !== undefined && held && grip
                        ? [createItemIcon(content, held.kind, grip.turns, bag.getCellSize())]
                        : []),
                );
            }
            if (!isOpen) return;
            if (body !== shownBody) {
                shownBody = body;
                drawDoll();
                shownInventory = undefined;
                shownLocker = undefined;
            }
            // Whoever walks away from it still has their bag open.
            if (isLockerOpen && !inLocker) setLockerOpen(false);
            if (isLockerOpen && inLocker && inLocker !== shownLocker) {
                shownLocker = inLocker;
                locker.draw(inLocker, body);
                tooltip.markStale();
            }
            if (inventory !== shownInventory) {
                shownInventory = inventory;
                bag.draw(inventory?.bag ?? [], body);
                drawWorn();
                // It may be about something that moved.
                tooltip.markStale();
            }
            drawHover();
        },
    };
}
