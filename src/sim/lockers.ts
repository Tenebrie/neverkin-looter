import type { Content } from './content.ts';
import { isOffered } from './entities.ts';
import type { BagItem } from './inventory.ts';
import type { Actor, World } from './world.ts';

// What players keep in the town. A locker belongs to a person rather than to a character: two of
// someone's characters can be here at once, and share it. So it is in the world, once, and each of them
// only knows which one is theirs.

/** What is in someone's locker, while they stand where it can be opened. */
export function getLockerInReach(
    content: Content,
    world: Pick<World, 'plainEntities' | 'actors' | 'lockers'>,
    actor: Pick<Actor, 'id' | 'position' | 'health' | 'locker'>,
): readonly BagItem[] | undefined {
    if (actor.locker === undefined || actor.health <= 0) return undefined;
    return isOffered(content, world, actor, 'locker') ? world.lockers?.[actor.locker] : undefined;
}

/** Replaces what is in someone's locker. */
export function setLocker(
    world: Pick<World, 'lockers'>,
    { locker }: Pick<Actor, 'locker'>,
    placed: readonly BagItem[],
): void {
    if (locker !== undefined) world.lockers = { ...world.lockers, [locker]: placed };
}
