import type { Theme } from '../renderer.ts';

/** What something leaves on the ground, as it is laid. All in metres and radians. */
export interface NewMark {
    x: number;
    y: number;
    radius: number;
    /** Which way it went that left it. */
    angle: number;
    /** How heavy that was: 1 for a heavy attack, see `strikeWeights.ts`. */
    weight: number;
    /** Of the attack that left it, see `EffectView.strength`: 1 is a usual one. */
    strength: number;
    /** Something random, to make each one look different. */
    seed: number;
    /** The colours of what glows in it. */
    theme: Theme;
}

/** How long marks last and glow, in seconds. */
export interface MarkTimes {
    /** For the faintest one, and how much longer for a weight of 1. */
    lasts: { least: number; perWeight: number };
    /** What they take to go, at the end of that. */
    fades: number;
    /** In which most of their heat is gone. */
    cools: number;
}

/** A mark as it is by now. Its numbers never jump, whatever happens to it. */
export interface AgingMark extends Omit<NewMark, 'weight'> {
    age: number;
    /** From 0 as it is laid to 1, and back to 0. */
    shown: number;
    /** Grows if something else hits the same place. */
    weight: number;
    /** From 0 to 1. */
    heat: number;
}
interface Kept extends AgingMark {
    /** The weight it is growing to. */
    fullWeight: number;
    /** Seconds until it is gone, and how many of those it fades for. */
    left: number;
    fades: number;
    /** Heat that is still coming in. */
    fuel: number;
    isMakingRoom: boolean;
}

/** Seconds for most of any sudden change, so that nothing pops. */
const EASE_SECONDS = 0.05;
/** Seconds that the least important one takes to make room for another. */
const ROOM_SECONDS = 0.5;
/** Whatever lands within this part of a mark's radius, and isn't much larger, makes it heavier rather than adding one. */
const SAME_PLACE = { within: 0.5, larger: 1.2 };
/** How much of the weight of what lands on a mark it gains, and the most that this gets it to. */
const GAIN = { share: 0.2, most: 1.6 };

const smooth = (part: number) => part * part * (3 - 2 * part);
const getPart = ({ left, fades }: Kept) => Math.max(0, Math.min(1, left / fades));

/**
 * Keeps track of the marks on the ground. There are never more than `most` for longer than it takes one of them to go,
 * and never more than `capacity`. Once there are too many, the one goes first that has the least left to show.
 */
export function createAgingMarks({
    most,
    capacity,
    lasts,
    fades,
    cools,
}: MarkTimes & { most: number; capacity: number }) {
    let marks: Kept[] = [];

    const makeRoom = () => {
        const staying = marks.filter(({ isMakingRoom }) => !isMakingRoom);
        if (staying.length < most) return;
        const least = staying.reduce((one, other) =>
            other.fullWeight * other.left < one.fullWeight * one.left ? other : one,
        );
        // From where it is by now, if it fades already.
        least.left = getPart(least) * ROOM_SECONDS;
        least.fades = ROOM_SECONDS;
        least.isMakingRoom = true;
    };

    return {
        lay: ({ weight, ...mark }: NewMark): void => {
            const time = lasts.least + lasts.perWeight * weight;
            const known = marks.find(
                ({ x, y, radius, isMakingRoom }) =>
                    !isMakingRoom &&
                    mark.radius <= radius * SAME_PLACE.larger &&
                    Math.hypot(mark.x - x, mark.y - y) < radius * SAME_PLACE.within,
            );
            if (known) {
                const heavier = Math.max(known.fullWeight, weight);
                const gained = Math.min(GAIN.most, known.fullWeight + weight * GAIN.share);
                known.fullWeight = Math.max(heavier, gained);
                known.left = Math.max(known.left, time);
                known.fuel = Math.max(known.fuel, 1 - known.heat);
                return;
            }
            if (marks.length >= capacity) return;
            makeRoom();
            marks.push({
                ...mark,
                ...{ weight, fullWeight: weight, age: 0, shown: 0, heat: 0, fuel: 1 },
                ...{ left: time, fades: Math.min(fades, time), isMakingRoom: false },
            });
        },

        /** Lets them age, and returns those that are left. */
        advance(seconds: number): readonly AgingMark[] {
            const eased = 1 - Math.exp(-seconds / EASE_SECONDS);
            const cooled = Math.exp(-seconds / cools);
            let isAnyGone = false;
            for (const mark of marks) {
                mark.age += seconds;
                mark.left -= seconds;
                mark.shown += (smooth(getPart(mark)) - mark.shown) * eased;
                mark.weight += (mark.fullWeight - mark.weight) * eased;
                const caught = mark.fuel * eased;
                mark.fuel -= caught;
                mark.heat = Math.min(1, mark.heat * cooled + caught);
                isAnyGone ||= mark.left <= 0 && mark.shown < 0.005;
            }
            if (isAnyGone) marks = marks.filter(({ left, shown }) => left > 0 || shown >= 0.005);
            return marks;
        },
    };
}
