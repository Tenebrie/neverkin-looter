import type { Content } from '../sim/content.ts';
import { getSkillDef } from '../sim/content.ts';
import { getNextSkill } from '../sim/skills.ts';
import type { Actor, SkillSlot, Vec2 } from '../sim/world.ts';

/** What the pointer is on: a place on the ground, or someone, who may move. */
export interface PointedPlace {
    /** Where it is, or where they were when last seen. */
    at: Vec2;
    who?: { id: number; isAlly: boolean };
}

/** One press of a skill's key, and what the pointer was on when it was last down. */
interface Press {
    slot: SkillSlot;
    place: PointedPlace;
}

/**
 * Remembers what the pointer was on for each press of a skill's key. The skill goes there, even if the pointer
 * has moved on since, as a tap is meant for what is under it. The next press has a place of its own, also of
 * the same key, so it never turns what is still going on.
 */
export function createPressAim() {
    /** The last press of each slot. */
    const presses = new Map<SkillSlot, Press>();
    /** The one whose skill is in use. */
    let started: Press | undefined;

    /** The press that the aim is for: of the skill in use, or else of the one asked for. */
    const findPress = (content: Content, player: Actor, asked: SkillSlot | undefined) => {
        const next = asked === undefined ? undefined : getNextSkill(content, player, asked);
        const isNow = next !== undefined && getSkillDef(content, next).interrupts;
        if (!player.action || isNow) return asked === undefined ? undefined : presses.get(asked);
        const { skill, executed } = player.action;
        // It is steered while it carries them along.
        if (executed && getSkillDef(content, skill).carries) return undefined;
        return started;
    };

    return {
        /** Call as a key goes down. */
        press(slot: SkillSlot, place: PointedPlace): void {
            presses.set(slot, { slot, place });
        },
        /** Call for as long as it is. */
        point(slot: SkillSlot, place: PointedPlace): void {
            const press = presses.get(slot);
            if (press) press.place = place;
        },
        /** Call when the skill in a slot has started. */
        start(slot: SkillSlot): void {
            started = presses.get(slot);
        },
        /**
         * Where to aim now, or nothing to follow the pointer, as while the key is still down. `find` says where
         * someone is, or nothing once they are gone.
         */
        find(
            content: Content,
            player: Actor,
            asked: SkillSlot | undefined,
            isHeld: (slot: SkillSlot) => boolean,
            find: (id: number) => Vec2 | undefined,
        ): PointedPlace | undefined {
            const press = findPress(content, player, asked);
            if (!press) return undefined;
            if (isHeld(press.slot) && presses.get(press.slot) === press) return undefined;
            const { place } = press;
            const now = place.who && find(place.who.id);
            press.place = now ? { ...place, at: now } : { at: place.at };
            return press.place;
        },
    };
}
