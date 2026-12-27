import type { Content } from './content.ts';
import { getActorDef, getOwnDef, listAllBodies } from './content.ts';
import { getFormName } from './forms.ts';
import type { Inventory } from './inventory.ts';
import type { BodyDef, Item } from './items.ts';
import { getLevel } from './levels.ts';
import type { SavedItem } from './savedGame.ts';
import { restoreItem } from './savedGame.ts';
import type { Actor, ActorIdentity } from './world.ts';

// Some items are part of a body, such as talons, see `SlotDef.grows`. Whoever has the body has them, always at their
// own level, and nothing takes them away. While someone is something else, theirs wait in `Inventory.dormant`.

/** Whether this kind of item is part of some body, and so never anywhere else. */
export const isGrown = (content: Content, kind: string): boolean =>
    listAllBodies(content).some(({ slots }) => slots.some(({ grows }) => grows === kind));

/** The slots of someone's own body in which something grows, with the kind of item that does. */
const listGrowing = (content: Content, actor: ActorIdentity): [slot: string, kind: string][] =>
    (getOwnDef(content, actor).body?.slots ?? []).flatMap(({ name, grows }) =>
        grows === undefined ? [] : [[name, grows] as [string, string]],
    );

/** Lets what grows on this body rest, before they change into something else or wear other things. */
export function hideGrown(
    { slots }: Pick<BodyDef, 'slots'>,
    { dormant, ...inventory }: Inventory,
): Inventory {
    const growing = new Set(slots.flatMap(({ name, grows }) => (grows === undefined ? [] : name)));
    const entries = Object.entries(inventory.worn);
    const grown = entries.filter(([slot]) => growing.has(slot));
    if (grown.length === 0) return { ...inventory, ...(dormant && { dormant }) };
    return {
        ...inventory,
        worn: Object.fromEntries(entries.filter(([slot]) => !growing.has(slot))),
        dormant: { ...dormant, ...Object.fromEntries(grown) },
    };
}

/** Puts it back in its slots, unless what they wear makes them something else. */
export function showGrown(content: Content, inventory: Inventory): Inventory {
    const { dormant, ...rest } = inventory;
    if (!dormant || getFormName(content, { inventory }) !== undefined) return inventory;
    return { ...rest, worn: { ...rest.worn, ...dormant } };
}

/**
 * Gives someone whatever grows on their own body and they lack, brings all of it to their level, and takes away what grew
 * on a body that they no longer have. Call whenever someone gets an inventory, another body or another level.
 */
export function growItems(content: Content, actor: Actor, createId: () => number): void {
    if (!actor.inventory) return;
    const growing = listGrowing(content, actor);
    if (growing.length === 0 && !actor.inventory.dormant) return;
    const { slots = [] } = getActorDef(content, actor).body ?? {};
    const { dormant: had = {}, ...rest } = hideGrown({ slots }, actor.inventory);
    const level = getLevel(content, actor);
    const grow = (slot: string, kind: string): Item => {
        const old = had[slot];
        if (old?.kind !== kind) return { id: createId(), kind, level };
        return old.level === level ? old : { ...old, level };
    };
    const dormant = Object.fromEntries(growing.map(([slot, kind]) => [slot, grow(slot, kind)]));
    actor.inventory = growing.length > 0 ? showGrown(content, { ...rest, dormant }) : rest;
}

/**
 * What a save says of what grows on someone, by its slot, and all their `others`. Whatever else of such a kind it has,
 * which nothing can have put there, is in neither.
 */
export function restoreGrown(
    content: Content,
    actor: ActorIdentity,
    saved: readonly SavedItem[],
    createId: () => number,
): { dormant: Readonly<Record<string, Item>>; others: SavedItem[] } {
    const dormant = Object.fromEntries(
        listGrowing(content, actor).flatMap(([slot, kind]) => {
            const its = saved.find((one) => one.kind === kind && one.worn?.includes(slot));
            return its ? [[slot, restoreItem(content, its, createId())]] : [];
        }),
    );
    // Whoever has no body can carry nothing, so all of it stays as it was saved.
    const hasBody = getOwnDef(content, actor).body !== undefined;
    const others = saved.filter(({ kind }) => !hasBody || !isGrown(content, kind));
    return { dormant, others };
}
