import type { Collection } from './collection.ts';
import type { Content } from './content.ts';
import type { Screen } from './entities.ts';
import { isOffered } from './entities.ts';
import type { BagItem } from './inventory.ts';
import { getWornItems } from './inventory.ts';
import type { KeptClothes } from './merchantClothes.ts';
import type { Shelves } from './trading.ts';
import type { Actor, World } from './world.ts';

// What players have in the town. It belongs to a person rather than to a character: two of someone's
// characters can be here at once, and share it. So it is in the world, once, and each of them only knows
// which one is theirs.

/** What someone has apart from what their characters carry. Replaced, never changed. */
export interface Account {
    /** What lies in their locker. */
    readonly locker: readonly BagItem[];
    /** What shops are paid in. Whole, and never below 0. */
    readonly scrap: number;
    /** What each shop has for them, which nobody else sees. */
    readonly shelves: Shelves;
    /** What shopkeepers wear that can't be bought back any more, see `merchantClothes.ts`. */
    readonly clothes: KeptClothes;
    /**
     * What they paid for what they bought, by the item's id. Any shop takes it back for that, until it or
     * one of their characters leaves town, see `endRefunds`.
     */
    readonly paid: Readonly<Record<number, number>>;
    /** What they have handed in to the tailor. */
    readonly collection: Collection;
}

/** What someone has, while they stand where this can be opened. */
export function getAccountInReach(
    content: Content,
    world: Pick<World, 'plainEntities' | 'actors' | 'accounts'>,
    actor: Pick<Actor, 'id' | 'position' | 'health' | 'account'>,
    screen: Screen,
): Account | undefined {
    if (actor.account === undefined || actor.health <= 0) return undefined;
    return isOffered(content, world, actor, screen) ? world.accounts?.[actor.account] : undefined;
}

/**
 * Call when someone leaves town. What they bought is theirs to keep from then on, and so is what they
 * carry for whoever bought it.
 */
export function endRefunds(
    world: Pick<World, 'accounts'>,
    { account: own, inventory }: Pick<Actor, 'account' | 'inventory'>,
): void {
    const { bag = [], held } = inventory ?? {};
    const worn = inventory ? getWornItems(inventory) : [];
    const carried = new Set([...bag.map(({ item }) => item), ...worn, held].map((one) => one?.id));
    for (const [id, account] of Object.entries(world.accounts ?? {})) {
        const paid = Object.entries(account.paid);
        const left = Number(id) === own ? [] : paid.filter(([item]) => !carried.has(Number(item)));
        if (left.length < paid.length)
            setAccount(
                world,
                { account: Number(id) },
                { ...account, paid: Object.fromEntries(left) },
            );
    }
}

/** Replaces what someone has. */
export function setAccount(
    world: Pick<World, 'accounts'>,
    { account }: Pick<Actor, 'account'>,
    now: Account,
): void {
    if (account !== undefined) world.accounts = { ...world.accounts, [account]: now };
}
