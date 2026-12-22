import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import type { Ground } from './ground.ts';
import type { Inventory, ItemAction } from './inventory.ts';
import { addToBag, changeInventory } from './inventory.ts';
import type { Item } from './items.ts';
import { slide } from './movement.ts';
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
}

/** An item to make: a kind, plain, or as `rollItem` rolled it. */
export type NewItem = string | Omit<Item, 'id'>;

/** Whom things that drop at once are for: one player, or each their own, in order. */
export type Owners = number | readonly (number | undefined)[];

/** How far players reach to pick something up. */
export const PICK_UP_REACH = 3.5;
/** How long something that dropped for one player is theirs alone. */
const RESERVED_SECONDS = 20;
/** How far apart things that drop at once land. */
const SPREAD = 0.55;
/** How far from what they drop out of things land, at least, beyond its solid part. */
const CLEARANCE = 0.45;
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
    inventory: Inventory;
    /** The drop that leaves the ground. */
    pickedUp?: number;
    /** What goes on the ground. */
    dropped?: Item;
}

/**
 * Works out what an action would do, or returns undefined if it isn't possible. Clients use it to
 * see the result at once.
 */
export function planItemAction(
    content: Content,
    { drops, tick }: Pick<World, 'drops' | 'tick'>,
    actor: Actor,
    action: ItemAction,
): ItemPlan | undefined {
    const { inventory } = actor;
    const { body } = getActorDef(content, actor.kind);
    if (!inventory || !body || actor.health <= 0) return undefined;
    if (action.type === 'pickUp') {
        const drop = drops.find(({ id }) => id === action.drop);
        if (!drop || !canPickUp(drop, actor, tick)) return undefined;
        const { x, y } = drop.position;
        const distance = Math.hypot(x - actor.position.x, y - actor.position.y);
        if (distance > PICK_UP_REACH) return undefined;
        const inHand = !inventory.held && { ...inventory, held: drop.item };
        const changed =
            (action.toHand && inHand) || addToBag(content, inventory, drop.item) || inHand;
        return changed ? { inventory: changed, pickedUp: drop.id } : undefined;
    }
    if (action.type === 'drop' || action.type === 'stow') {
        const { held, ...rest } = inventory;
        if (!held) return undefined;
        const stowed = action.type === 'stow' && addToBag(content, rest, held);
        return stowed ? { inventory: stowed } : { inventory: rest, dropped: held };
    }
    const changed = changeInventory(content, body, inventory, action);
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

/** Items on the ground, and what players do with theirs. `groundOf` says where one can walk now. */
export function createLoot(content: Content, world: World, groundOf: (world: World) => Ground) {
    const place = (items: readonly Item[], center: Vec2, owner?: Owners, solid = 0) => {
        const ground = groundOf(world);
        const spots = spreadAround(center, items.length, countNear(center), solid).map((spot) =>
            landOnGround(center, spot, ground),
        );
        const landed = items.map((item, index): ItemDrop => {
            const its = typeof owner === 'number' ? owner : owner?.[index];
            return {
                id: item.id,
                item,
                position: spots[index] ?? { ...center },
                from: { ...center },
                droppedAt: world.tick,
                ...(its !== undefined && {
                    owner: its,
                    freeAt: world.tick + Math.round(RESERVED_SECONDS * TICK_RATE),
                }),
            };
        });
        world.drops = [...world.drops, ...landed];
    };

    /** How many have landed near a spot, so the next one lands a little further out. */
    const countNear = (center: Vec2) =>
        world.drops.filter(
            ({ position }) => Math.hypot(position.x - center.x, position.y - center.y) < SPREAD * 2,
        ).length;

    return {
        act(actor: Actor, action: ItemAction): void {
            const plan = planItemAction(content, world, actor, action);
            if (!plan) return;
            actor.inventory = plan.inventory;
            if (plan.pickedUp !== undefined)
                world.drops = world.drops.filter(({ id }) => id !== plan.pickedUp);
            if (plan.dropped) place([plan.dropped], actor.position);
        },

        /** Makes new items, of these kinds or as rolled, and drops them around a spot for someone. */
        drop(made: readonly NewItem[], center: Vec2, owner?: Owners, solid = 0): void {
            const items = made.map((item) =>
                typeof item === 'string'
                    ? { id: world.nextId++, kind: item }
                    : { id: world.nextId++, ...item },
            );
            place(items, center, owner, solid);
        },

        /** Drops items that someone no longer has room for at their feet. */
        dropAt(items: readonly Item[], actor: Actor): void {
            place(items, actor.position);
        },
    };
}

export type Loot = ReturnType<typeof createLoot>;
