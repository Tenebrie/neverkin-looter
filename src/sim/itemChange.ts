import { getMaxHealth } from './actorStats.ts';
import type { Content } from './content.ts';
import { getFormName } from './forms.ts';
import { settleLostAffixes } from './lostAffixes.ts';
import type { Actor } from './world.ts';

/**
 * Does something with an actor's items, and then all that follows from it for them alone: whatever they were doing
 * ends if they turned into something else, and what their gear gave them goes with it. The server and the client
 * that predicts it both go through here. Returns whether they turned into something else.
 */
export function changeItems(content: Content, actor: Actor, change: () => void): boolean {
    const before = actor.inventory;
    const form = getFormName(content, actor);
    change();
    const isTransformed = getFormName(content, actor) !== form;
    // Whatever they were doing, they were someone else.
    if (isTransformed) actor.action = null;
    settleLostAffixes(content, actor, before);
    // Taking off what gave health takes it away.
    actor.health = Math.min(actor.health, getMaxHealth(content, actor));
    return isTransformed;
}
