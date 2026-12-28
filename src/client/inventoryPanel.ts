import type { Account } from '../sim/accounts.ts';
import type { Collection } from '../sim/collection.ts';
import { EMPTY_COLLECTION, handIn, isMissing } from '../sim/collection.ts';
import type { Content } from '../sim/content.ts';
import { getActorDef, listAllBodies } from '../sim/content.ts';
import type { Screen } from '../sim/entities.ts';
import { nameBet } from '../sim/gambling.ts';
import type { ByHand, Inventory, ItemAction } from '../sim/inventory.ts';
import { getSlotsFor, isHighEnough } from '../sim/inventory.ts';
import type { BodyDef, Item, SlotDef, Turns } from '../sim/items.ts';
import { getCount } from '../sim/stacks.ts';
import { getCells, getItemDef, getSize, getTurnsInSlot } from '../sim/items.ts';
import { getLevel } from '../sim/levels.ts';
import { wouldLoveToWear } from '../sim/merchantClothes.ts';
import type { ShelfItem, ShopDef } from '../sim/trading.ts';
import type { Buyer } from '../sim/trading.ts';
import { getOffer, getBuyerOffer, listBuyers, staysOnShelf } from '../sim/trading.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import { COMPARE, SEND, TURN } from './bindings.ts';
import { createCraftPicker } from './craftPicker.ts';
import { markAsAbout, markAsPanel } from './elements.ts';
import { watchKeys } from './heldKeys.ts';
import { isTyping } from './input.ts';
import { createItemGrid, isInside } from './itemGrid.ts';
import type { ItemGrid } from './itemGrid.ts';
import { createItemIcon, createWornPicture } from './itemIcon.ts';
import { getItemPictureUrl } from './itemPictures.ts';
import { createItemTooltip } from './itemTooltip.ts';
import { createNewItems } from './newItems.ts';
import { addItemMark } from './itemMarks.ts';
import { createMissingMark } from './missingMark.ts';
import { createLovedMark } from './lovedMark.ts';
import { createPriceText, createScrapIcon } from './scrapIcon.ts';
import { getShownRarity } from './shownRarity.ts';
import { createShelfTabs, listShelfTabs } from './shelfTabs.ts';
import type { PriceText } from './tradeText.ts';
import {
    describeHandIn,
    describeOffer,
    describePrice,
    describeTag,
    getPriceKey,
} from './tradeText.ts';

/** How far to scroll to turn what is held, in pixels, and how often it can turn. */
const WHEEL_STEP = 40;
const TURN_MS = 160;

const SHOP_HINT = `Right click buys, ${SEND.label}+click sells`;

/** Something that only just came under the pointer isn't what a click was meant for, in milliseconds. */
const REACTION_MS = 400;

/** What can be open beside the bag. The collection has a panel of its own there, see `collectionPanel.ts`. */
type Beside = Exclude<Screen, { opens: 'cards' }>;

export interface InventoryPanel {
    readonly isOpen: boolean;
    /** Whether a locker, a shop or the collection is there too, which leaves no room for other panels. */
    readonly isBesideOpen: boolean;
    /** Which of them it is. */
    readonly besideOpens: Beside['opens'] | undefined;
    /** The item whose tooltip is open. */
    readonly readAbout: Item | undefined;
    toggle(): void;
    open(): void;
    /** Opens it with one of them beside the bag, which stays until it is out of reach. */
    openBeside(what: Beside): void;
    /** Closes what is beside the bag, and lets go of what was lifted off a shelf. */
    closeBeside(): void;
    /** The same for whoever is done there, which also closes a bag that only opened for it. */
    leaveBeside(): void;
    /** Makes something in the bag flash up, by its id, as a bet turns out to be of this rarity. */
    flash(id: number, rarity: string): void;
    /** Forgets which items are new, as another character has others. */
    startOver(): void;
    /**
     * `own` is what they can always see of what they have, and `getAccount` says what else, where that is in
     * reach. Cheap to call every frame.
     */
    show(
        player: Actor,
        own: Pick<Account, 'scrap' | 'collection'> | undefined,
        getAccount: (what: Beside) => Account | undefined,
    ): void;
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
/** What players do in the panel. Where they toss something is for the rest of the game to say. */
export type PanelAction = Exclude<ItemAction, { type: 'drop' }> | { type: 'drop' };

export function createInventoryPanel(
    host: HTMLElement,
    content: Content,
    act: (action: PanelAction) => void,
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
    const dollHeight = Math.max(0, ...listAllBodies(content).map(({ size }) => size.height));
    host.ownerDocument.documentElement.style.setProperty('--doll-height', `${dollHeight}`);
    const bag = createItemGrid(panel, content, 'bag');
    const purse = create('div', 'purse', panel);
    purse.append(createScrapIcon());
    const scrapCount = create('span', 'amount', purse);
    create('span', 'unit', purse).textContent = 'scrap';
    // Beside the bag. The space between them belongs to the panel, so that nothing drops there.
    const beside = create('div', 'beside', panel);
    beside.hidden = true;
    const lockerPanel = create('div', 'card', beside);
    create('div', 'locker-title', lockerPanel).textContent = 'My locker';
    const locker = createItemGrid(lockerPanel, content, 'locker');
    create('div', 'hint', lockerPanel).textContent =
        `Right click takes out, ${SEND.label}+click puts away`;
    const shopPanel = create('div', 'card shop', beside);
    const shopName = create('div', 'locker-title', shopPanel);
    const shopWish = create('div', 'wish', shopPanel);
    const shelfTabs = createShelfTabs(shopPanel, (index) => {
        shelfPage = index;
        if (account) drawBeside(account);
    });
    const shelf = createItemGrid(shopPanel, content, 'shelf');
    const shopHint = create('div', 'hint', shopPanel);
    shopHint.textContent = SHOP_HINT;
    /** Which price it says, if any. */
    let shownHint = '';
    let shownHeldPrice = '';
    const heldIcon = create('div', '', host);
    heldIcon.id = 'held-item';
    heldIcon.hidden = true;
    /** What an item that buys things would pay for what is held over it. */
    const heldPrice = create('div', 'price', heldIcon);
    const tooltip = createItemTooltip(host, content, 'item-tooltip');
    const compareKey = watchKeys(COMPARE.codes);
    const crafting = createCraftPicker(host, content, act);

    const newItems = createNewItems();

    let isOpen = false;
    let pointer: Vec2 = { x: 0, y: 0 };
    let player: Actor | undefined;
    let body: BodyDef | undefined;
    let inventory: Inventory | undefined;
    /** How the held item is turned, by its id. It is held by its middle. */
    let grip: { id: number; turns: Turns } | undefined;
    /** How items about to be picked up are turned, by their ids. */
    const nextTurns = new Map<number, Turns>();
    let besideNow: Beside | undefined;
    /** Whether the bag was closed before that. */
    let isOnlyForBeside = false;
    /** What they have beside the bag now, and what is drawn of it. */
    let account: Account | undefined;
    let shownAccount: Account | undefined;
    /** Which page of the shelf is shown, the first being 0. */
    let shelfPage = 0;
    const slotElements = new Map<string, HTMLElement>();
    let scrap = 0;
    let collection: Collection = EMPTY_COLLECTION;
    /**
     * What is carried off a shelf, by its id. It is only bought once it is put down, so until then it is
     * the shop's, and letting go of it leaves it there.
     */
    let offeredId: number | undefined;
    /** What came under the pointer by itself, by its id, and when. */
    let surprise: { id: number; at: number } | undefined;
    /** When what was beside the bag closed without a click. */
    let closedAt = -Infinity;
    /** Whether a bet was put down by hand, whose place only the server can clear. */
    let awaitsSwap = false;
    /** When what was in the way of a bet came into hand. */
    let swappedAt = -Infinity;
    let shownBody: BodyDef | undefined;
    let shownInventory: Inventory | undefined;
    let shownHeld: string | undefined;
    let stowAsked: number | undefined;

    const listGrids = (): ItemGrid[] => {
        if (besideNow?.opens === 'shop') return [bag, shelf];
        return besideNow?.opens === 'locker' ? [bag, locker] : [bag];
    };

    /** The shop that is open. */
    const getShop = (): ShopDef | undefined =>
        besideNow?.opens === 'shop' ? content.trade?.shops[besideNow.shop] : undefined;

    /** What is on the shelf of the open shop, on all of its pages. */
    const getShelf = (): readonly ShelfItem[] =>
        (besideNow?.opens === 'shop' && account?.shelves[besideNow.shop]) || [];

    /** What is carried off the shelf, for as long as it is there. */
    const getOffered = (): ShelfItem | undefined =>
        offeredId === undefined ? undefined : getShelf().find(({ item }) => item.id === offeredId);

    const isBet = ({ id }: Item): boolean =>
        getShelf().some(({ item, from }) => item.id === id && from === 'bet');

    /** What the gambler calls something on the shelf. */
    const getBetName = (item: Item): string | undefined => {
        const def = getShop();
        return def && 'bets' in def && isBet(item)
            ? nameBet(content, def.bets, item.kind)
            : undefined;
    };

    /** What is in hand: something of theirs, or something they have yet to pay for. */
    const getInHand = (): Item | undefined => inventory?.held ?? getOffered()?.item;

    /** What they can sell to wherever they are. Of several, the first in the order that they are worn. */
    const findWornBuyer = (): Buyer | undefined =>
        inventory && listBuyers(content, inventory).find(({ isWorn }) => isWorn);

    /**
     * What buys something that is dropped here, worn or in the bag. It takes everything, also what could be worn in its
     * place, for which one takes it off first, or equips the other with a right click.
     */
    const findBuyerUnder = (): Buyer | undefined => {
        const slot = getSlotUnder();
        const under = slot ? inventory?.worn[slot.name] : bag.getItemAt(pointer)?.item;
        return (
            inventory && listBuyers(content, inventory).find(({ item }) => item.id === under?.id)
        );
    };

    /** What the shop asks for something on its shelf, or pays for something in the bag, as the tailor does. */
    const getPrice = (item: Item): PriceText | undefined => {
        if (besideNow?.opens === 'collection' && account && inventory)
            return describeHandIn(handIn(content, { inventory, account }, item.id));
        const isInBag = inventory?.bag.some((one) => one.item.id === item.id);
        if (!besideNow) {
            const buyer = isInBag ? findWornBuyer() : undefined;
            return buyer && describeOffer(getBuyerOffer(content, buyer.buys, item));
        }
        if (besideNow.opens !== 'shop') return undefined;
        const offered = getShelf().find((one) => one.item.id === item.id);
        if (offered) return describePrice(offered, scrap);
        return isInBag && account ? describeOffer(getOffer(content, account, item)) : undefined;
    };

    const isLacking = ({ kind }: Item): boolean => isMissing(content, collection, kind);

    /** Wherever items lie in a grid, those that the collection lacks say so. */
    const markLacking = (element: HTMLElement, item: Item) => {
        if (isLacking(item)) addItemMark(element, createMissingMark());
    };

    /** Whether the shopkeeper would love to wear something in the bag. */
    const isLoved = (item: Item): boolean => {
        if (besideNow?.opens !== 'shop' || !account) return false;
        const isInBag = inventory?.bag.some((one) => one.item.id === item.id);
        // What is only given back goes on the shelf again.
        if (!isInBag || getOffer(content, account, item).isRefund) return false;
        return wouldLoveToWear(content, account, besideNow.shop, item);
    };

    const drawBag = () => {
        bag.draw(inventory?.bag ?? [], body, (element, { item }) => {
            markLacking(element, item);
            if (isLoved(item)) addItemMark(element, createLovedMark());
        });
    };

    /** The grid that a click would be for. */
    const getGridUnder = (): ItemGrid | undefined =>
        shelfTabs.isUnder(pointer)
            ? undefined
            : listGrids().find((grid) =>
                  grid.isUnder(pointer, grip !== undefined, getSlotUnder() !== undefined),
              );

    const getSlotUnder = (): SlotDef | undefined =>
        body?.slots.find(({ name }) => {
            const rect = slotElements.get(name)?.getBoundingClientRect();
            return rect && isInside(pointer, rect);
        });

    /** The size of what is held, as turned. */
    const getHeldSize = () => {
        const held = getInHand();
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
                element.dataset.rarity = getShownRarity(content, item);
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
        delete shopPanel.dataset.drop;
        delete shopPanel.dataset.hint;
        let hint: PriceText | undefined;
        let buyerPrice: PriceText | undefined;
        for (const element of slotElements.values()) delete element.dataset.drop;
        const held = getInHand();
        const offered = held && !inventory?.held ? getOffered() : undefined;
        const price = offered && describePrice(offered, scrap);
        const isAllowed = price?.isDeal ?? true;
        const grid = isOpen ? getGridUnder() : undefined;
        const slot = isOpen ? getSlotUnder() : undefined;
        const size = getHeldSize();
        const buyer = isOpen && held && !offered ? findBuyerUnder() : undefined;
        if (held && size) {
            heldIcon.style.left = `${pointer.x - (size.width / 2) * bag.getCellSize()}px`;
            heldIcon.style.top = `${pointer.y - (size.height / 2) * bag.getCellSize()}px`;
            heldIcon.style.setProperty('--w', `${size.width}`);
            heldIcon.style.setProperty('--h', `${size.height}`);
            if (price) {
                hint = price;
                if (!price.isDeal) shopPanel.dataset.hint = 'blocked';
            }
            if (grid === shelf && !offered && account) {
                // It is sold there, wherever on the shelf it is dropped.
                shopPanel.dataset.drop = 'free';
                hint = describeOffer(getOffer(content, account, held));
            } else if (buyer) buyerPrice = describeOffer(getBuyerOffer(content, buyer.buys, held));
            else if (grip && grid !== shelf) grid?.preview(pointer, held, grip.turns, isAllowed);
            if (slot && body && inventory) {
                const fits =
                    buyer ??
                    (isAllowed &&
                        player &&
                        isHighEnough(content, getLevel(content, player), held) &&
                        getSlotsFor(content, body, inventory, held, slot.name));
                const element = slotElements.get(slot.name);
                if (element) element.dataset.drop = fits ? 'free' : 'blocked';
            }
        }
        const hintKey = hint ? getPriceKey(hint) : '';
        if (hintKey !== shownHint) {
            shownHint = hintKey;
            shopHint.replaceChildren(...(hint ? createPriceText(hint) : [SHOP_HINT]));
        }
        const heldPriceKey = buyerPrice ? getPriceKey(buyerPrice) : '';
        if (heldPriceKey !== shownHeldPrice) {
            shownHeldPrice = heldPriceKey;
            heldPrice.replaceChildren(...(buyerPrice ? createPriceText(buyerPrice) : []));
        }
        // What the pointer is on, when the hand is free.
        const hovered = held || !isOpen || crafting.isListOpen ? undefined : getItemUnder();
        if (hovered) newItems.see(hovered.id);
        // Taking something in hand lets go of what it explained.
        if (held) tooltip.unpin();
        // Held over a slot, it can be compared there, such as with what is in the other hand.
        const triedOn =
            held &&
            !isBet(held) &&
            compareKey.isHeld &&
            slot &&
            slotElements.get(slot.name)?.dataset.drop === 'free' &&
            !buyer
                ? slot.name
                : undefined;
        if (held && body && player && triedOn !== undefined) {
            const about = { item: held, body, wearer: player, getWearer: () => player };
            tooltip.update(
                { key: `${held.id}>${triedOn}`, ...about, slot: triedOn },
                pointer,
                false,
            );
            return;
        }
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
                    price: getPrice(hovered),
                    bet: getBetName(hovered),
                    isLoved: isLoved(hovered),
                    isMissing: isLacking(hovered) && !isBet(hovered),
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
        if (!grip || !getInHand()) return;
        grip = { ...grip, turns: turn(grip.turns, 1) };
        shownHeld = undefined;
    };

    /** What the pointer is on, in the bag, beside it or worn. */
    const getItemUnder = () => {
        const slot = getSlotUnder();
        return getGridUnder()?.getItemAt(pointer)?.item ?? (slot && inventory?.worn[slot.name]);
    };

    const take = (item: number) => {
        awaitsSwap = false;
        act({ type: 'take', item });
    };

    /**
     * `isQuick` is a right click, or a click with Shift for trackpads without one. `isToss` is one
     * with Ctrl, which sends an item across: out of the bag to the shop, the locker or the tailor that is open, or
     * else to something worn that buys things, or else to the ground, and from there into the bag.
     */
    const click = (isQuick: boolean, isToss: boolean) => {
        if (!inventory || !body) return;
        // It was meant for an empty hand.
        if (performance.now() - swappedAt < REACTION_MS) return;
        // Sending something across never uses anything on it.
        if (isToss) crafting.stop();
        if (crafting.isUsing) {
            const under = getItemUnder();
            const isSwitching = isQuick && under && getItemDef(content, under.kind).memento;
            crafting.closeList();
            if (isSwitching && bag.getItemAt(pointer)) crafting.start(under, pointer);
            else if (!isQuick && under && crafting.usable?.has(under.id))
                crafting.choose(under, pointer);
            // A miss by a little isn't meant to put it away.
            else if (isQuick || !under) crafting.stop();
            return;
        }
        // What grows on them does nothing, however it is clicked.
        if (getSlotUnder()?.grows !== undefined && !getGridUnder()) return;
        const held = getInHand();
        const offered = inventory.held ? undefined : getOffered();
        const shop = besideNow?.opens === 'shop' ? besideNow.shop : undefined;
        /** Does something with what is in hand, which buys it first if it is the shop's. */
        const place = (how: ByHand) => {
            if (!offered) act(how);
            else if (shop !== undefined) {
                act({ type: 'buy', item: offered.item.id, shop, to: how });
                // What stays on the shelf doesn't say that it is bought.
                if (staysOnShelf(offered) && offered.price <= scrap) {
                    offeredId = undefined;
                    awaitsSwap = true;
                }
            }
        };
        if (shop !== undefined && getGridUnder() === shelf && !(isQuick && held)) {
            if (offered) offeredId = undefined;
            else if (held) act({ type: 'sell', item: held.id, shop });
            else {
                const wanted = shelf.getItemAt(pointer);
                if (!wanted) return;
                const { id } = wanted.item;
                const isSurprise = surprise?.id === id;
                if (isSurprise && performance.now() - (surprise?.at ?? 0) < REACTION_MS) return;
                if (isQuick || isToss) act({ type: 'buy', item: id, shop, to: 'bag' });
                else {
                    offeredId = id;
                    nextTurns.set(id, wanted.turns);
                }
            }
            return;
        }
        if (isToss && !held) {
            if (besideNow) {
                // What is worn has to be taken off first, so that nobody sells it by mistake.
                const given = getGridUnder()?.getItemAt(pointer)?.item.id;
                if (given === undefined) return;
                if (shop !== undefined) act({ type: 'sell', item: given, shop });
                else if (besideNow.opens === 'collection') act({ type: 'handIn', item: given });
                else act({ type: 'move', item: given });
                return;
            }
            const item = getItemUnder();
            if (!item) return;
            const buyer = getSlotUnder() ? undefined : findWornBuyer();
            if (buyer) {
                act({ type: 'sellTo', item: item.id, buyer: buyer.item.id });
                return;
            }
            take(item.id);
            act({ type: 'drop' });
            return;
        }
        if (isQuick && held) {
            rotate();
            return;
        }
        const buyer = held && !offered ? findBuyerUnder() : undefined;
        if (held && buyer) {
            act({ type: 'sellTo', item: held.id, buyer: buyer.item.id });
            return;
        }
        const grid = getGridUnder();
        const slot = getSlotUnder();
        if (grid && grid.storage !== 'shelf') {
            if (held && grip) {
                const { spot, inTheWay } = grid.getSpotFor(pointer, held, grip.turns);
                if (!inTheWay || inTheWay.length > 1) return;
                const [swapped] = inTheWay;
                if (swapped) nextTurns.set(swapped.item.id, swapped.turns);
                place({ type: 'put', into: grid.storage, spot });
                return;
            }
            const occupant = grid.getItemAt(pointer);
            if (!occupant) return;
            const { id } = occupant.item;
            if (isQuick && grid === bag && getItemDef(content, occupant.item.kind).memento) {
                crafting.start(occupant.item, pointer);
                return;
            }
            if (isQuick) {
                act({ type: grid.storage === 'locker' ? 'move' : 'equip', item: id });
                return;
            }
            nextTurns.set(id, occupant.turns);
            take(id);
            return;
        }
        if (!slot) return;
        if (held) {
            place({ type: 'wear', slot: slot.name });
            return;
        }
        const worn = inventory.worn[slot.name];
        if (!worn) return;
        if (isQuick) act({ type: 'unequip', slot: slot.name });
        else take(worn.id);
    };

    window.addEventListener('pointermove', (event) => {
        pointer = { x: event.clientX, y: event.clientY };
        crafting.move(pointer);
        if (isOpen) drawHover();
    });
    const isQuick = (event: PointerEvent) => event.button === 2 || event.shiftKey;
    panel.addEventListener('pointerdown', (event) => {
        // The middle button is for tooltips.
        if (event.button !== 1) click(isQuick(event), SEND.isHeld(event));
    });
    catcher.addEventListener('pointerdown', (event) => {
        if (crafting.isUsing) crafting.stop();
        else if (isQuick(event)) rotate();
        else if (!inventory?.held) offeredId = undefined;
        // It was meant for what was there a moment ago, such as to sell something.
        else if (performance.now() - Math.max(closedAt, swappedAt) >= REACTION_MS)
            act({ type: 'drop' });
    });
    // Trackpads send many small steps, so it takes a few to turn once.
    let scrolled = 0;
    let lastTurn = 0;
    window.addEventListener(
        'wheel',
        (event) => {
            if (!isOpen || !getInHand()) return;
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
        shownAccount = undefined;
        shownHeld = undefined;
    });

    const setOpen = (open: boolean) => {
        isOpen = open;
        panel.hidden = !open;
        if (open) return;
        tooltip.hide();
        crafting.stop();
        setBeside(undefined);
    };
    const setBeside = (what: Beside | undefined) => {
        besideNow = what;
        beside.hidden = !what || what.opens === 'collection';
        lockerPanel.hidden = what?.opens !== 'locker';
        shopPanel.hidden = what?.opens !== 'shop';
        const shop = getShop();
        shopName.textContent = shop?.name ?? '';
        shopWish.textContent = shop?.wish ? `“${shop.wish}”` : '';
        // The marks are about this shop.
        shownInventory = undefined;
        account = shownAccount = undefined;
        offeredId = surprise = undefined;
        shelfPage = 0;
        shelfTabs.startOver();
        locker.draw([], body);
        shelf.draw([], body);
    };
    const drawBeside = (account: Account) => {
        // What was there from the start surprises nobody.
        const isRedrawn = shownAccount !== undefined;
        shownAccount = account;
        const before = shelf.getItemAt(pointer)?.item.id;
        const shop = getShop();
        if (besideNow?.opens === 'locker')
            locker.draw(account.locker, body, (element, { item }) => markLacking(element, item));
        else if (shop) {
            const tabs = listShelfTabs(content, shop, getShelf());
            // The last page is gone once everything on it is bought back.
            shelfPage = Math.min(shelfPage, tabs.length - 1);
            shelfTabs.draw(tabs, shelfPage);
            shelf.draw(tabs[shelfPage]?.items ?? [], body, (element, { item, price, from }) => {
                if (from !== 'bet') markLacking(element, item);
                const tag = create('div', 'price', element);
                tag.textContent = describeTag(price);
                tag.toggleAttribute('data-long', tag.textContent.length > 3);
                tag.dataset.from = from;
                if (from === 'bet') element.dataset.bet = '';
                if (price > account.scrap) element.dataset.dear = '';
            });
            const now = shelf.getItemAt(pointer)?.item.id;
            if (isRedrawn && now !== undefined && now !== before)
                surprise = { id: now, at: performance.now() };
        }
        // It may be about something that moved, or its price.
        tooltip.markStale();
    };
    // Escape closes the inventory before it opens the menu, and Q and E turn what is held rather
    // than using skills.
    window.addEventListener(
        'keydown',
        (event) => {
            if (!isOpen || isTyping(event)) return;
            const turning = TURN.find(({ code }) => code === event.code);
            if (event.code === 'Escape' && crafting.isChoosing) crafting.closeList();
            else if (event.code === 'Escape' && crafting.isUsing) crafting.stop();
            else if (event.code === 'Escape') setOpen(false);
            else if (turning && getInHand()) {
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
        get isBesideOpen() {
            return besideNow !== undefined;
        },
        get besideOpens() {
            return besideNow?.opens;
        },
        get readAbout() {
            return tooltip.about;
        },
        toggle: () => setOpen(!isOpen),
        open: () => setOpen(true),
        closeBeside: () => setBeside(undefined),
        leaveBeside() {
            if (isOnlyForBeside) setOpen(false);
            else setBeside(undefined);
            closedAt = performance.now();
        },
        flash: (id, rarity) => bag.flash(id, rarity),
        startOver: () => newItems.startOver(),
        openBeside(what) {
            isOnlyForBeside = !isOpen || (isOnlyForBeside && besideNow !== undefined);
            setOpen(true);
            setBeside(what);
        },
        show(shown, own, getAccount) {
            player = shown;
            body = getActorDef(content, player).body;
            inventory = player.inventory;
            scrap = own?.scrap ?? 0;
            collection = own?.collection ?? EMPTY_COLLECTION;
            // Whoever walks away from it still has their bag open.
            account = besideNow && getAccount(besideNow);
            if (besideNow && !account) {
                setBeside(undefined);
                closedAt = performance.now();
            }
            const isShop = besideNow?.opens === 'shop';
            const besideIt = isShop ? getShelf() : (account?.locker ?? []);
            newItems.update(
                inventory,
                besideIt.map(({ item }) => item),
            );
            const held = getInHand();
            // Bought, or gone from the shelf.
            if (!getOffered()) offeredId = undefined;
            if (held?.id !== grip?.id) {
                if (awaitsSwap && inventory?.held) {
                    awaitsSwap = false;
                    swappedAt = performance.now();
                }
                grip = held && { id: held.id, turns: nextTurns.get(held.id) ?? 0 };
                nextTurns.clear();
            }
            // Nothing stays in hand with the panel closed. Asked once each time, as the answer takes a while.
            if (!held || isOpen) stowAsked = undefined;
            if (!isOpen && inventory?.held && stowAsked !== inventory.held.id) {
                stowAsked = inventory.held.id;
                act({ type: 'stow' });
            }
            crafting.update(inventory, player.kind);
            catcher.hidden = !isOpen || !(held || crafting.isUsing);
            heldIcon.hidden = !isOpen || !held;
            // Only open, where cells have a size.
            const heldKey =
                isOpen && held && grip ? `${held.id}@${grip.turns}×${getCount(held)}` : undefined;
            if (heldKey !== shownHeld) {
                shownHeld = heldKey;
                if (held) heldIcon.dataset.rarity = getShownRarity(content, held);
                heldIcon.toggleAttribute('data-bet', held !== undefined && isBet(held));
                heldIcon.replaceChildren(
                    ...(heldKey !== undefined && held && grip
                        ? [createItemIcon(content, held.kind, grip.turns, bag.getCellSize())]
                        : []),
                    heldPrice,
                );
                if (held && getCount(held) > 1)
                    create('div', 'count', heldIcon).textContent = `${getCount(held)}`;
            }
            // Also while closed, so that the panel has its full size from the moment it opens.
            if (body !== shownBody) {
                shownBody = body;
                drawDoll();
                shownInventory = undefined;
                shownAccount = undefined;
            }
            if (!isOpen) return;
            if (account && account !== shownAccount) {
                drawBeside(account);
                drawBag();
            }
            shelf.markLifted(offeredId);
            const amount = `${scrap}`;
            if (scrapCount.textContent !== amount) scrapCount.textContent = amount;
            if (inventory !== shownInventory) {
                shownInventory = inventory;
                drawBag();
                drawWorn();
                // It may be about something that moved.
                tooltip.markStale();
            }
            const isHandingIn = besideNow?.opens === 'collection';
            const wanted = isHandingIn
                ? new Set(inventory?.bag.flatMap(({ item }) => (isLacking(item) ? [item.id] : [])))
                : undefined;
            bag.markUsable(crafting.usable ?? wanted);
            for (const [name, element] of slotElements) {
                const worn = inventory?.worn[name];
                const isUseless = worn && crafting.usable && !crafting.usable.has(worn.id);
                element.toggleAttribute('data-useless', isUseless === true);
            }
            drawHover();
            bag.markNew(newItems.has);
        },
    };
}
