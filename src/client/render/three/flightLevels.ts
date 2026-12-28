import type { Aim } from '../renderer.ts';
import type { Contacts } from './contacts.ts';

/** How high something is that flies, `far` metres from where it set off, if it would be this high by itself. */
export type FlightLevel = (far: number, usual: number) => number;

/** How quickly something finds its way to someone else than it set off for, per second. */
const TURNS = 26;

/** From 0, where something sets off, to 1, where it arrives. */
const ease = (part: number) => {
    const held = Math.min(1, Math.max(0, part));
    return held * held * (3 - 2 * held);
};

/**
 * Has what flies come down, or up, to the body that it is on its way to, and go on from there as high. What meets
 * nobody flies as it would by itself. `update` once a frame, before asking for a level.
 */
export function createFlightLevel(contacts: Pick<Contacts, 'findLevel'>, user?: number) {
    let goal: { level: number; away: number } | undefined;
    /** How much of the way it goes for its goal, from 0 to 1. */
    let weight = 0;
    let isNew = true;
    return {
        update: (aim: Aim | undefined, seconds: number): void => {
            const level = aim && contacts.findLevel(aim.at, user);
            const turned = isNew ? 1 : 1 - Math.exp(-seconds * TURNS);
            isNew = false;
            if (aim && level !== undefined) {
                goal ??= { level, away: aim.away };
                goal.level += (level - goal.level) * turned;
                goal.away += (aim.away - goal.away) * turned;
                weight += (1 - weight) * turned;
            }
        },
        getLevel: ((far, usual) =>
            goal
                ? usual + (goal.level - usual) * weight * ease(far / Math.max(0.1, goal.away))
                : usual) satisfies FlightLevel,
    };
}
