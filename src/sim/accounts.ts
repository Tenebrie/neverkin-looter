import type { Content } from './content.ts';
import type { Screen } from './entities.ts';
import { isOffered } from './entities.ts';
import type { BagItem } from './inventory.ts';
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
    /**
     * What they paid for what they bought since one of their characters last left town, by the item's id.
     * For as long, any shop takes it back for that.
     */
    readonly paid: Readonly<Record<number, number>>;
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

/** Makes what someone bought theirs to keep, once they leave town with it. */
export function endRefunds(world: Pick<World, 'accounts'>, actor: Pick<Actor, 'account'>): void {
    const account = world.accounts?.[actor.account ?? -1];
    if (!account || Object.keys(account.paid).length === 0) return;
    setAccount(world, actor, { ...account, paid: {} });
}

/** Replaces what someone has. */
export function setAccount(
    world: Pick<World, 'accounts'>,
    { account }: Pick<Actor, 'account'>,
    now: Account,
): void {
    if (account !== undefined) world.accounts = { ...world.accounts, [account]: now };
}
