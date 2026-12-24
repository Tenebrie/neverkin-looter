import type { Content } from '../sim/content.ts';
import { getSkillDef } from '../sim/content.ts';
import { getNextSkill, isInUse } from '../sim/skills.ts';
import type { Actor, SkillSlot, Vec2 } from '../sim/world.ts';
import { RECALL, SLOTS } from './bindings.ts';

/** What the pointer is on: a place on the ground, or someone, who may move. */
export interface PointedPlace {
    /** Where it is, or where they were when last seen. */
    at: Vec2;
    who?: { id: number; isAlly: boolean };
}

/**
 * Remembers for each slot what the pointer was on when its key was last down. A skill goes there, even if
 * the pointer has moved on since, as a tap is meant for what is under it.
 */
export function createPressAim() {
    const places = new Map<SkillSlot, PointedPlace>();
    return {
        /** Call as the key goes down, and for as long as it is. */
        point(slot: SkillSlot, place: PointedPlace): void {
            places.set(slot, place);
        },
        /** Where that is now. `find` says where someone is, or nothing once they are gone. */
        find(slot: SkillSlot, find: (id: number) => Vec2 | undefined): PointedPlace | undefined {
            const place = places.get(slot);
            const now = place?.who && find(place.who.id);
            if (!place || !now) return place && { at: place.at };
            const moved = { ...place, at: now };
            places.set(slot, moved);
            return moved;
        },
    };
}

/**
 * The slot whose skill the player's aim is for right now: the one in use, or else the one that is asked for.
 * None while a skill carries them along and is steered.
 */
export function getAimedSlot(
    content: Content,
    player: Actor,
    asked: SkillSlot | undefined,
): SkillSlot | undefined {
    const next = asked === undefined ? undefined : getNextSkill(content, player, asked);
    if (!player.action || (next !== undefined && getSkillDef(content, next).interrupts))
        return asked;
    const { skill, executed } = player.action;
    if (executed && getSkillDef(content, skill).carries) return undefined;
    return [...SLOTS, RECALL].find(({ slot }) => isInUse(content, player, slot))?.slot;
}
