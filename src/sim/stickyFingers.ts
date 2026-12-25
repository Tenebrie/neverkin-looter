import { setAccount } from './accounts.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import type { Entity, Talk } from './entities.ts';
import { getEntityDef, getTalk } from './entities.ts';
import type { SimEvent } from './events.ts';
import { getNextFloat } from './rng.ts';
import { findSoldSpot } from './shelfPages.ts';
import type { ShelfItem } from './trading.ts';
import { getSellingPrice } from './trading.ts';
import type { Actor, Vec2, World } from './world.ts';

// Shopkeepers may help themselves to what a player drops right in front of them. It goes on their shelf for
// that player, for next to nothing: it is a joke, not a loss.

/** How close to a shopkeeper something has to lie. */
const GRAB_REACH = 3;
/** How often they can't resist. */
const GRAB_CHANCE = 1 / 3;
/** What they ask for it, as a share of what they would have paid. */
const GRAB_PRICE = 0.2;
/** How long they look at it first, once it was dropped, and how long it flies to them, as any drop. */
const GRAB_TICKS = { look: Math.round(1.6 * TICK_RATE), fly: Math.round(0.55 * TICK_RATE) };

/** Who takes something, for whom it is on the shelf then, and when. */
export interface Grab {
    /** The shopkeeper, an entity. */
    readonly keeper: number;
    /** The player who dropped it. */
    readonly loser: Pick<Actor, 'id' | 'account'>;
    /** The tick at which it flies to them, or then gets there. */
    readonly at: number;
    readonly isFlying?: true;
}

/** The shop of someone who takes things, and what they say then. */
function getGrabber(content: Content, { kind }: Entity) {
    const talk: Talk | undefined = getTalk(getEntityDef(content, kind));
    const shop = talk?.offers.flatMap((offer) => (offer.opens === 'shop' ? [offer.shop] : []))[0];
    return shop !== undefined && talk?.grabs !== undefined && { shop, says: talk.grabs };
}

/** Whether a shopkeeper will take what a player drops here. */
export function planGrab(
    content: Content,
    world: World,
    { x, y }: Vec2,
    { id, account }: Actor,
): Grab | undefined {
    if (!content.trade || account === undefined || !world.accounts?.[account]) return undefined;
    let keeper: Entity | undefined;
    let closest = GRAB_REACH;
    for (const entity of world.plainEntities) {
        const distance = Math.hypot(entity.position.x - x, entity.position.y - y);
        if (distance > closest || !getGrabber(content, entity)) continue;
        [keeper, closest] = [entity, distance];
    }
    if (!keeper || getNextFloat(world.rng) >= GRAB_CHANCE) return undefined;
    return { keeper: keeper.id, loser: { id, account }, at: world.tick + GRAB_TICKS.look };
}

/** Call every tick. Whoever picks something up in time keeps it. */
export function updateGrabs(content: Content, world: World, emit: (event: SimEvent) => void): void {
    for (const drop of world.drops) {
        const { grab, item, position } = drop;
        if (!grab || grab.at > world.tick) continue;
        const { keeper, loser, isFlying } = grab;
        const entity = world.plainEntities.find(({ id }) => id === keeper);
        const grabber = entity && getGrabber(content, entity);
        const account = world.accounts?.[loser.account ?? -1];
        const others = world.drops.filter((other) => other !== drop);
        if (!grabber || !account) {
            const left = { ...drop };
            delete left.grab;
            world.drops = [...others, left];
        } else if (!isFlying) {
            const flying = {
                ...{ ...drop, position: { ...entity.position }, from: position },
                droppedAt: world.tick,
                grab: { ...grab, isFlying: true, at: world.tick + GRAB_TICKS.fly } as const,
            };
            world.drops = [...others, flying];
        } else {
            const { shop, says } = grabber;
            const shelf = account.shelves[shop] ?? [];
            const price = Math.max(1, Math.round(getSellingPrice(content, item) * GRAB_PRICE));
            const spot = findSoldSpot(content, shelf, item);
            const taken: ShelfItem = { item, ...spot, price, from: 'player' };
            world.drops = others;
            const shelves = { ...account.shelves, [shop]: [...shelf, taken] };
            setAccount(world, loser, { ...account, shelves });
            emit({
                ...{ type: 'grab', actor: loser.id, keeper, says, item, price },
                position: { ...entity.position },
            });
        }
    }
}
