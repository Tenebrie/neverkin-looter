import type { Account } from './accounts.ts';
import type { CraftAction } from './crafting.ts';
import { craft, isCraftable } from './crafting.ts';
import { getAccountInReach, setAccount } from './accounts.ts';
import { getRarity, isUnique, openFor } from './affixes.ts';
import { planHandIn } from './collection.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import type { SimEvent } from './events.ts';
import { getStyle } from './merchantClothes.ts';
import { getOdds, rollBet } from './gambling.ts';
import type { Ground } from './ground.ts';
import { hideGrown, showGrown } from './grownItems.ts';
import type { Inventory, ItemAction } from './inventory.ts';
import {
    addToBag,
    changeInventory,
    changeLocker,
    findRoomFor,
    shedUnfit,
    wearIfFree,
} from './inventory.ts';
import type { Item } from './items.ts';
import { getItemDef } from './items.ts';
import { getLevel } from './levels.ts';
import { slide } from './movement.ts';
import { getNextFloat } from './rng.ts';
import type { Notice } from './stickyFingers.ts';
import { noticeDrop } from './stickyFingers.ts';
import type { PaidOrder } from './trading.ts';
import { planTrade, planItemSale, receive } from './trading.ts';
import type { Actor, Vec2, World } from './world.ts';

/** An item on the ground. Its id is the item's, which is never used for anything else. */
export interface ItemDrop {
    readonly id: number;
    readonly item: Item;
    readonly position: Readonly<Vec2>;
    /** Where it flew from when it dropped, and when, so that can be seen. */
    readonly from: Readonly<Vec2>;
    readonly droppedAt: number;
    /** Whoever it dropped for. Only they can pick it up until `freeAt`. Everyone can see it. */
    readonly owner?: number;
    readonly freeAt?: number;
    /**
     * A unique of a kind that nobody has discovered yet, see `World.discovered`. Clients hear only of
     * its id and its shape: its kind is `UNKNOWN_KIND` to them, and it has nothing else. Picking it
     * up reveals it.
     */
    readonly unidentified?: { readonly shape: readonly string[] };
    /** A shopkeeper has their eye on it, see `stickyFingers.ts`. Clients don't hear of it. */
    readonly notice?: Notice;
    /** See `Item.extra`. */
    readonly extra?: Readonly<Record<string, unknown>>;
}

/** The kind of an item that clients don't know, see `ItemDrop.unidentified`. */
export const UNKNOWN_KIND = '';

/** An item to make: a kind, plain, or as `rollItem` rolled it. */
export type NewItem = string | Omit<Item, 'id'>;

/** Whom things that drop at once are for: one player, or each their own, in order. */
export type Owners = number | readonly (number | undefined)[];

/** How far players reach to pick something up. */
export const PICK_UP_REACH = 5;
/** How long something that dropped for one player is theirs alone. */
const RESERVED_SECONDS = 20;
/** How far apart things that drop at once land. */
const SPREAD = 0.55;
/** How far from what they drop out of things land, at least, beyond its solid part. */
const CLEARANCE = 0.45;
/** How far from them what players drop lands, at least, and how much further at random. Within `PICK_UP_REACH`. */
const TOSS = { least: 1.8, more: 0.7 };
/** How far to either side of where it was meant to go it may land, in radians. */
const TOSS_SPREAD = 0.3;
/** How far from walls things land, at least. Less than `CLEARANCE`, so that only walls move them. */
const WALL_CLEARANCE = 0.3;

/** Whether someone may pick this up now. */
export function canPickUp(drop: ItemDrop, actor: Pick<Actor, 'id'>, tick: number): boolean {
    return drop.owner === undefined || drop.owner === actor.id || tick >= (drop.freeAt ?? 0);
}

/** The closest drop that the player could pick up right now. */
export function findDropInReach(
    drops: readonly ItemDrop[],
    actor: Pick<Actor, 'id' | 'position'>,
    tick: number,
): ItemDrop | undefined {
    let best: ItemDrop | undefined;
    let closest = PICK_UP_REACH;
    for (const drop of drops) {
        const distance = Math.hypot(
            drop.position.x - actor.position.x,
            drop.position.y - actor.position.y,
        );
        if (distance > closest || !canPickUp(drop, actor, tick)) continue;
        [best, closest] = [drop, distance];
    }
    return best;
}

/** What an action does, without doing it. */
export interface ItemPlan {
    /**
     * Unchanged for an item whose kind is unknown, which only the server can put away, see
     * `ItemDrop.unidentified`.
     */
    inventory: Inventory;
    /** The drop that leaves the ground. */
    pickedUp?: number;
    /** The drop that there is no room for, which falls to the ground again. */
    redropped?: number;
    /** What goes on the ground. */
    dropped?: Item;
    /** What they can't wear any more, as they turned into something else or back. It falls around them. */
    shed?: Item[];
    /** What they have in the town then, if that changes. */
    account?: Account;
    /** The outfit that they finished, by its name in `CollectionDef.outfits`. */
    finished?: string;
    /** What they paid for that has yet to be made. */
    order?: PaidOrder;
    /** What they use on an item, of which only the server can tell what comes. */
    craft?: CraftAction;
}

/**
 * Works out what an action would do, or returns undefined if it isn't possible. Clients use it to
 * see the result at once.
 */
export function planItemAction(
    content: Content,
    world: PlanningWorld,
    actor: Actor,
    action: ItemAction,
): ItemPlan | undefined {
    const plan = planChange(content, world, actor, action);
    return plan && { ...plan, ...shedAs(content, actor, plan.inventory) };
}

type PlanningWorld = Pick<World, 'drops' | 'tick' | 'plainEntities' | 'actors' | 'accounts'>;

/** What someone who carries this keeps, as what they wear may turn them into something else. */
function shedAs(
    content: Content,
    actor: Actor,
    inventory: Inventory,
): Pick<ItemPlan, 'inventory' | 'shed'> {
    const { body: before } = getActorDef(content, actor);
    const { body } = getActorDef(content, { ...actor, inventory });
    if (!before || !body || inventory.worn === actor.inventory?.worn) return { inventory };
    const { shed, inventory: left } = shedUnfit(content, body, hideGrown(before, inventory));
    return { inventory: showGrown(content, left), ...(shed.length > 0 && { shed }) };
}

/** What an action does to what someone carries, whether or not they can still wear all of it then. */
function planChange(
    content: Content,
    world: PlanningWorld,
    actor: Actor,
    action: ItemAction,
): ItemPlan | undefined {
    const { drops, tick } = world;
    const { inventory } = actor;
    const { body } = getActorDef(content, actor);
    if (!inventory || !body || actor.health <= 0) return undefined;
    const wearer = { body, level: getLevel(content, actor) };
    const useLocker = () => {
        const account = getAccountInReach(content, world, actor, { opens: 'locker' });
        const both =
            account && changeLocker(content, { inventory, locker: account.locker }, action);
        return both && { inventory: both.inventory, account: { ...account, locker: both.locker } };
    };
    if (action.type === 'sell' || action.type === 'buy') {
        const traded = planTrade(content, world, actor, action);
        return typeof traded === 'string' ? undefined : traded;
    }
    if (action.type === 'sellTo') {
        const sold = planItemSale(content, world, actor, action);
        return typeof sold === 'string' ? undefined : sold;
    }
    if (action.type === 'handIn') {
        const plan = planHandIn(content, world, actor, action.item);
        if (typeof plan === 'string') return undefined;
        const { inventory, account, outfit } = plan;
        return { inventory, account, ...(outfit !== undefined && { finished: outfit }) };
    }
    if (action.type === 'craft')
        return isCraftable(openFor(content, actor.kind), inventory, action)
            ? { inventory, craft: action }
            : undefined;
    if (action.type === 'pickUp') {
        const drop = drops.find(({ id }) => id === action.drop);
        if (!drop || !canPickUp(drop, actor, tick)) return undefined;
        const { x, y } = drop.position;
        const distance = Math.hypot(x - actor.position.x, y - actor.position.y);
        if (distance > PICK_UP_REACH) return undefined;
        if (drop.item.kind === UNKNOWN_KIND) {
            // Only whether it fits, which its shape says, so that a client can say so at once.
            const { shape = [] } = drop.unidentified ?? {};
            const inHand = action.toHand && !inventory.held;
            const fits = inHand || findRoomFor(content, 'bag', inventory.bag, shape);
            return { inventory, [fits ? 'pickedUp' : 'redropped']: drop.id };
        }
        const changed =
            (action.toHand && !inventory.held && { ...inventory, held: drop.item }) ||
            wearIfFree(content, wearer, inventory, drop.item) ||
            addToBag(content, inventory, drop.item);
        return changed
            ? { inventory: changed, pickedUp: drop.id }
            : { inventory, redropped: drop.id };
    }
    if (action.type === 'drop' || action.type === 'stow') {
        const { held, ...rest } = inventory;
        if (!held) return undefined;
        const stowed = action.type === 'stow' && addToBag(content, rest, held);
        if (stowed) return { inventory: stowed };
        return (action.type === 'stow' && useLocker()) || { inventory: rest, dropped: held };
    }
    const both = useLocker();
    if (both) return both;
    if (action.type === 'move') return undefined;
    const changed = changeInventory(content, wearer, inventory, action);
    return changed && { inventory: changed };
}

/** Spots around a centre for things that drop at once, the first ones closest. */
function spreadAround(center: Vec2, count: number, from: number, solid: number): Vec2[] {
    return Array.from({ length: count }, (_, index) => {
        const place = from + index;
        // A spiral, so each lands about as far from the ones before it.
        const distance = solid + CLEARANCE + SPREAD * Math.sqrt(place);
        const angle = place * 2.4;
        return {
            x: center.x + Math.cos(angle) * distance,
            y: center.y + Math.sin(angle) * distance,
        };
    });
}

/**
 * Where something flying from `center` towards `spot` lands: on the near side of any wall in the
 * way, so that nothing ever lies inside a wall, as when a monster dies against one.
 */
function landOnGround(center: Vec2, spot: Vec2, ground: Ground): Vec2 {
    const body = { position: { ...center }, velocity: { x: 0, y: 0 } };
    slide(body, { x: spot.x - center.x, y: spot.y - center.y }, WALL_CLEARANCE, ground);
    return body.position;
}

/** How things that drop at once drop. */
export interface DropOptions {
    /** How far from the centre the solid part of what they drop out of reaches. */
    solid?: number;
    /** Uniques of kinds that nobody has discovered drop unidentified, see `ItemDrop.unidentified`. */
    unidentified?: boolean;
}

/**
 * Items on the ground, and what players do with theirs. `groundOf` says where one can walk now.
 * Picking up a unique discovers its kind for everyone.
 */
export function createLoot(
    content: Content,
    world: World,
    groundOf: (world: World) => Ground,
    emit: (event: SimEvent) => void,
) {
    const isUnknown = (kind: string) =>
        isUnique(getItemDef(content, kind)) && !(world.discovered ?? []).includes(kind);

    const createDrop = (
        item: Item,
        position: Vec2,
        from: Vec2,
        owner?: number,
        unidentified = false,
    ): ItemDrop => ({
        ...{ id: item.id, item, position, from: { ...from }, droppedAt: world.tick },
        ...(owner !== undefined && {
            owner,
            freeAt: world.tick + Math.round(RESERVED_SECONDS * TICK_RATE),
        }),
        ...(unidentified &&
            isUnknown(item.kind) && {
                unidentified: { shape: getItemDef(content, item.kind).shape },
            }),
    });

    /** Has each item fly from the centre to its spot, or as far as walls let it. */
    const land = (
        items: readonly Item[],
        center: Vec2,
        wanted: readonly Vec2[],
        owner?: Owners,
        unidentified = false,
    ) => {
        const ground = groundOf(world);
        const landed = items.map((item, index) =>
            createDrop(
                item,
                landOnGround(center, wanted[index] ?? center, ground),
                center,
                typeof owner === 'number' ? owner : owner?.[index],
                unidentified,
            ),
        );
        world.drops = [...world.drops, ...landed];
    };

    const place = (
        items: readonly Item[],
        center: Vec2,
        owner?: Owners,
        { solid = 0, unidentified = false }: DropOptions = {},
    ) =>
        land(
            items,
            center,
            spreadAround(center, items.length, countNear(center), solid),
            owner,
            unidentified,
        );

    /** Drops something of a player's in a direction, always about as far. It only hops where it lands. */
    const toss = (actor: Actor, item: Item, heading: number, owner?: number) => {
        const { x, y } = actor.position;
        const angle = heading + (getNextFloat(world.rng) * 2 - 1) * TOSS_SPREAD;
        const distance = TOSS.least + getNextFloat(world.rng) * TOSS.more;
        const spot = { x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance };
        const position = landOnGround(actor.position, spot, groundOf(world));
        const drop = createDrop(item, position, position, owner);
        const notice = owner === undefined && noticeDrop(content, world, drop, actor);
        world.drops = [...world.drops, notice ? { ...drop, notice } : drop];
    };

    /** Gives someone what they carry from now on. What they shed is theirs alone for a while. */
    const carry = (
        actor: Actor,
        { inventory, shed = [] }: Pick<ItemPlan, 'inventory' | 'shed'>,
    ) => {
        actor.inventory = inventory;
        place(shed, actor.position, actor.id, { solid: getActorDef(content, actor).radius });
    };

    /** How many have landed near a spot, so the next one lands a little further out. */
    const countNear = (center: Vec2) =>
        world.drops.filter(
            ({ position }) => Math.hypot(position.x - center.x, position.y - center.y) < SPREAD * 2,
        ).length;

    /**
     * Its kind is known to everyone from now on, if it is a unique, and whatever else of the kind
     * lies on the ground shows what it is.
     */
    const discover = ({ kind }: Item, finder: Actor) => {
        if (!isUnknown(kind)) return;
        world.discovered = [...(world.discovered ?? []), kind];
        world.drops = world.drops.map((drop) => {
            if (!drop.unidentified || drop.item.kind !== kind) return drop;
            const identified = { ...drop };
            delete identified.unidentified;
            return identified;
        });
        emit({ type: 'discovery', actor: finder.id, kind, position: { ...finder.position } });
    };

    /**
     * Makes what someone paid for, which is rolled for a bet, and gives it to them: where they wanted it, or
     * else wherever it fits.
     */
    const settle = (actor: Actor, { shop, on, to, isBet }: PaidOrder) => {
        const { body } = getActorDef(content, actor);
        const { inventory } = actor;
        const def = content.trade?.shops[shop];
        if (!body || !inventory || !def) return;
        const account = world.accounts?.[actor.account ?? -1];
        const style = account ? getStyle(content, world, account.clothes, shop) : 0;
        const made =
            isBet && 'bets' in def
                ? rollBet(openFor(content, actor.kind), world.rng, getOdds(def.bets, style), on)
                : { kind: on.kind };
        const item: Item = { id: world.nextId++, ...made };
        const wearer = { body, level: getLevel(content, actor) };
        const wanted = receive(content, wearer, inventory, item, to);
        const received = typeof wanted === 'string' ? addToBag(content, inventory, item) : wanted;
        if (received) carry(actor, shedAs(content, actor, received));
        else toss(actor, item, actor.facing, actor.id);
        if (!isBet) return;
        discover(item, actor);
        emit({
            ...{ type: 'betWon', actor: actor.id, item: item.id, position: { ...actor.position } },
            rarity: isUnique(getItemDef(content, item.kind)) ? 'unique' : getRarity(item),
        });
    };

    return {
        act(actor: Actor, action: ItemAction): void {
            const plan = planItemAction(content, world, actor, action);
            if (!plan) return;
            carry(actor, plan);
            if (plan.account) setAccount(world, actor, plan.account);
            if (plan.finished !== undefined)
                emit({
                    ...{ type: 'outfitFinished', actor: actor.id, outfit: plan.finished },
                    position: { ...actor.position },
                });
            const picked = world.drops.find(({ id }) => id === plan.pickedUp);
            if (picked) {
                world.drops = world.drops.filter((drop) => drop !== picked);
                discover(picked.item, actor);
            }
            // Up from where it lies and down again, still for whoever it was for.
            world.drops = world.drops.map((drop) =>
                drop.id === plan.redropped
                    ? { ...drop, from: { ...drop.position }, droppedAt: world.tick }
                    : drop,
            );
            if (plan.dropped) {
                const { x, y } = actor.position;
                const heading =
                    action.type === 'drop'
                        ? Math.atan2(action.towards.y - y, action.towards.x - x)
                        : actor.facing;
                toss(actor, plan.dropped, heading);
            }
            if (plan.order) settle(actor, plan.order);
            const crafted =
                plan.craft &&
                craft(openFor(content, actor.kind), world.rng, plan.inventory, plan.craft);
            if (!crafted || !plan.craft) return;
            actor.inventory = crafted.inventory;
            const { item } = plan.craft;
            emit({
                ...{ type: 'craft', actor: actor.id, memento: crafted.used, item },
                position: { ...actor.position },
            });
        },

        /** Makes new items, of these kinds or as rolled, and drops them around a spot for someone. Returns them. */
        drop(
            made: readonly NewItem[],
            center: Vec2,
            owner?: Owners,
            options?: DropOptions,
        ): Item[] {
            const items = made.map((item) =>
                typeof item === 'string'
                    ? { id: world.nextId++, kind: item }
                    : { id: world.nextId++, ...item },
            );
            place(items, center, owner, options);
            return items;
        },

        /**
         * Makes a new item for someone, in their bag if there is room, or else at their feet. Returns
         * it, and whether it went in the bag.
         */
        hand(made: Omit<Item, 'id'>, actor: Actor): { item: Item; isInBag: boolean } {
            const item = { id: world.nextId++, ...made };
            const { inventory } = actor;
            const filled = inventory && addToBag(content, inventory, item);
            if (filled) actor.inventory = filled;
            else place([item], actor.position);
            return { item, isInBag: filled !== undefined };
        },

        /** Lays an item on the ground, as close to this spot as anything can lie. */
        lay(
            item: Item,
            spot: Vec2,
            { unidentified = false, extra }: DropOptions & Pick<ItemDrop, 'extra'> = {},
        ): void {
            const position = groundOf(world).findSpot(spot, WALL_CLEARANCE);
            const drop = {
                ...createDrop(item, position, position, undefined, unidentified),
                ...(extra && { extra }),
            };
            world.drops = [...world.drops, drop];
        },

        /** Drops items that someone no longer has room for at their feet. */
        dropAt(items: readonly Item[], actor: Actor): void {
            place(items, actor.position);
        },
    };
}

export type Loot = ReturnType<typeof createLoot>;
