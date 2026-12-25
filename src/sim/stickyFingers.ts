import { setAccount } from './accounts.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import type { DropOpinion, Entity, Talk } from './entities.ts';
import { getEntityDef, getTalk } from './entities.ts';
import type { SimEvent } from './events.ts';
import { getItemDef } from './items.ts';
import type { ItemDrop } from './loot.ts';
import { isLoved } from './merchantClothes.ts';
import { getNextFloat } from './rng.ts';
import { findSoldSpot } from './shelfPages.ts';
import type { ShelfItem } from './trading.ts';
import { getSellingPrice } from './trading.ts';
import type { Actor, World } from './world.ts';

// Shopkeepers may help themselves to what a player drops right in front of them. It goes on their shelf for
// that player, for next to nothing: it is a joke, not a loss. Other things they may only complain about.

/** How close to a shopkeeper something has to lie. */
const REACH = 3;
/** How often they can't resist, and how often they can't keep quiet. */
const CHANCE = { take: 1 / 3, complain: 1 / 2 };
/** What they ask for it, as a share of what they would have paid. */
const PRICE = 0.2;
const toTicks = (seconds: number) => Math.round(seconds * TICK_RATE);
/**
 * How long they look at it first, then at the player, and at it again. Then it is theirs, once it has flown to
 * them like any drop.
 */
const TICKS = { look: toTicks(1.1), stare: toTicks(1.4), again: toTicks(0.5), fly: toTicks(0.55) };

/** What a shopkeeper does next about something on the ground. */
export interface Notice {
    /** The shopkeeper, an entity. */
    readonly keeper: number;
    /** The player who dropped it. */
    readonly loser: Pick<Actor, 'id' | 'account'>;
    /** The tick at which they do it. */
    readonly at: number;
    readonly next: { readonly does: 'stare' | 'grab' | 'keep' } | { readonly says: string };
}

/** The shop of someone who minds what is on the ground, and what they think of it. */
function getMinder(
    content: Content,
    { kind }: Entity,
): { shop: string; opinion: DropOpinion } | undefined {
    const talk: Talk | undefined = getTalk(getEntityDef(content, kind));
    const shop = talk?.offers.flatMap((offer) => (offer.opens === 'shop' ? [offer.shop] : []))[0];
    return shop !== undefined && talk?.drops ? { shop, opinion: talk.drops } : undefined;
}

/** What a shopkeeper will do about what a player just dropped, if anything. */
export function noticeDrop(
    content: Content,
    world: World,
    { item, position: { x, y } }: ItemDrop,
    { id, account }: Actor,
): Notice | undefined {
    if (!content.trade || account === undefined || !world.accounts?.[account]) return undefined;
    let closest: { keeper: Entity; distance: number } | undefined;
    for (const keeper of world.plainEntities) {
        const distance = Math.hypot(keeper.position.x - x, keeper.position.y - y);
        if (distance <= (closest?.distance ?? REACH) && getMinder(content, keeper))
            closest = { keeper, distance };
    }
    const minder = closest && getMinder(content, closest.keeper);
    if (!closest || !minder) return undefined;
    const { shop, opinion } = minder;
    const isScorned =
        !isLoved(content, shop, item) && opinion.scorns(getItemDef(content, item.kind), item);
    if (getNextFloat(world.rng) >= (isScorned ? CHANCE.complain : CHANCE.take)) return undefined;
    const { complaints } = opinion;
    const says =
        complaints[Math.floor(getNextFloat(world.rng) * complaints.length)] ?? complaints[0];
    return {
        ...{ keeper: closest.keeper.id, loser: { id, account }, at: world.tick + TICKS.look },
        next: isScorned ? { says } : { does: 'stare' },
    };
}

/** Call every tick. Whoever picks something up in time keeps it. */
export function updateNotices(
    content: Content,
    world: World,
    emit: (event: SimEvent) => void,
): void {
    for (const drop of world.drops) {
        const { notice, item, position } = drop;
        if (!notice || notice.at > world.tick) continue;
        const { keeper, loser, next } = notice;
        const entity = world.plainEntities.find(({ id }) => id === keeper);
        const minder = entity && getMinder(content, entity);
        const account = world.accounts?.[loser.account ?? -1];
        const others = world.drops.filter((other) => other !== drop);
        const stare = (says?: string) => {
            if (!entity) return;
            emit({
                ...{ type: 'stare', actor: loser.id, entity: keeper, ticks: TICKS.stare },
                ...(says !== undefined && { says }),
                position: { ...entity.position },
            });
        };
        const goOn = (does: 'grab' | 'keep', ticks: number, moved: Partial<ItemDrop> = {}) => {
            const later: Notice = { ...notice, at: world.tick + ticks, next: { does } };
            world.drops = [...others, { ...drop, ...moved, notice: later }];
        };
        if (!minder || !account || 'says' in next) {
            if ('says' in next) stare(next.says);
            const left = { ...drop };
            delete left.notice;
            world.drops = [...others, left];
        } else if (next.does === 'stare') {
            stare();
            goOn('grab', TICKS.stare + TICKS.again);
        } else if (next.does === 'grab') {
            const flying = { position: { ...entity.position }, from: position };
            goOn('keep', TICKS.fly, { ...flying, droppedAt: world.tick });
        } else {
            const { shop, opinion } = minder;
            const shelf = account.shelves[shop] ?? [];
            const price = Math.max(1, Math.round(getSellingPrice(content, item) * PRICE));
            const spot = findSoldSpot(content, shelf, item);
            const taken: ShelfItem = { item, ...spot, price, from: 'player' };
            world.drops = others;
            const shelves = { ...account.shelves, [shop]: [...shelf, taken] };
            setAccount(world, loser, { ...account, shelves });
            emit({
                ...{ type: 'grab', actor: loser.id, keeper, says: opinion.takes, item, price },
                position: { ...entity.position },
            });
        }
    }
}
