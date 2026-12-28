import type { OwnerHears } from '../sim/actorFields.ts';
import type { Action } from '../sim/skills.ts';
import type { Actor, Vec2 } from '../sim/world.ts';

// What players hear about their own character in numbers, exactly and whenever one of them changes. Both ends of
// the connection go by the one table here. Which fields are in it is decided in `ACTOR_FIELDS`, and it doesn't
// compile without one of those.

// Names are sent as positions in a list, which both ends fill in the same order.
type PositionOf = (name: string) => number;
type NameAt = (position: number) => string;

type Part<Value> = (value: Value, positionOf: PositionOf) => number;

interface OwnField<Value> {
    /** The numbers that it is sent as. The first is never `NaN`, which stands for all of it being missing. */
    parts: readonly Part<Value>[];
    /** Makes it of those numbers again. */
    build: (numbers: readonly number[], nameAt: NameAt) => Value;
}

const define =
    <Value>() =>
    <const Parts extends readonly Part<Value>[]>(
        parts: Parts,
        build: (numbers: { [Index in keyof Parts]: number }, nameAt: NameAt) => Value,
    ): OwnField<Value> => ({ parts, build: build as unknown as OwnField<Value>['build'] });

/** For a part that isn't always there. */
const orMissing = (value: number | undefined): number => value ?? NaN;
const isThere = (value: number): boolean => !Number.isNaN(value);

const number = define<number>()([(value) => value], ([value]) => value);
const flag = define<boolean>()([(value) => (value ? 1 : 0)], ([value]) => value === 1);
const point = define<Vec2>()([({ x }) => x, ({ y }) => y], ([x, y]) => ({ x, y }));

const OWN_FIELDS: {
    readonly [Name in OwnerHears<'numbers'>]: OwnField<NonNullable<Actor[Name]>>;
} = {
    id: number,
    kind: define<string>()([(kind, positionOf) => positionOf(kind)], ([kind], nameAt) =>
        nameAt(kind),
    ),
    position: point,
    velocity: point,
    facing: number,
    health: number,
    respawnIn: number,
    leftover: number,
    action: define<Action>()(
        [
            ({ skill }, positionOf) => positionOf(skill),
            ({ executed }) => (executed ? 1 : 0),
            ({ elapsed }) => elapsed,
            ({ aim }) => aim.x,
            ({ aim }) => aim.y,
            ({ heading }) => orMissing(heading),
            ({ ally }) => orMissing(ally),
        ],
        ([skill, executed, elapsed, x, y, heading, ally], nameAt) => ({
            skill: nameAt(skill),
            executed: executed === 1,
            elapsed,
            aim: { x, y },
            ...(isThere(heading) && { heading }),
            ...(isThere(ally) && { ally }),
        }),
    ),
    luck: number,
    evasion: define<NonNullable<Actor['evasion']>>()(
        [({ spent }) => spent, ({ recovered }) => recovered],
        ([spent, recovered]) => ({ spent, recovered }),
    ),
    barrier: define<NonNullable<Actor['barrier']>>()(
        [({ left }) => left, ({ since }) => since],
        ([left, since]) => ({ left, since }),
    ),
    pace: define<NonNullable<Actor['pace']>>()(
        [({ still }) => still, ({ moved }) => moved, ({ sinceRest }) => sinceRest],
        ([still, moved, sinceRest]) => ({ still, moved, sinceRest }),
    ),
    sinceDodge: number,
    experience: number,
    swings: number,
    inGroup: flag,
    ridesOn: number,
    carriedBy: number,
    runOut: number,
    drag: define<NonNullable<Actor['drag']>>()(
        [
            ({ velocity }) => velocity.x,
            ({ velocity }) => velocity.y,
            ({ ticksLeft }) => ticksLeft,
            ({ along }) => (along ? 1 : 0),
        ],
        ([x, y, ticksLeft, along]) => ({
            velocity: { x, y },
            ticksLeft,
            ...(along === 1 && { along: true }),
        }),
    ),
};

const FIELDS = Object.entries(OWN_FIELDS) as unknown as [keyof Actor, OwnField<unknown>][];

/** All of the numbers, always as many and in the same order. */
export const toOwnNumbers = (actor: Actor, positionOf: PositionOf): number[] =>
    FIELDS.flatMap(([name, { parts }]) => {
        const value = actor[name] ?? undefined;
        return parts.map((part) => (value === undefined ? NaN : part(value, positionOf)));
    });

/** What `toOwnNumbers` was given, but for what was missing. */
export function fromOwnNumbers(
    numbers: readonly number[],
    nameAt: NameAt,
): Pick<Actor, OwnerHears<'numbers'>> {
    const found: Partial<Record<keyof Actor, unknown>> = { action: null };
    let start = 0;
    for (const [name, { parts, build }] of FIELDS) {
        const its = numbers.slice(start, start + parts.length);
        start += parts.length;
        if (isThere(its[0] ?? NaN)) found[name] = build(its, nameAt);
    }
    return found as Pick<Actor, OwnerHears<'numbers'>>;
}
