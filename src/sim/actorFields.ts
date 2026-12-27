import type { Actor } from './world.ts';

// What becomes of each part of an actor when something happens to the whole of it. A new part doesn't
// compile until it is decided here, once for each moment.

/**
 * - `kept`: stays as it is.
 * - `fresh`: starts over, as for someone who has just appeared.
 * - `set`: whoever handles the moment gives it a value that depends on more than the actor.
 */
type Fate = 'kept' | 'fresh' | 'set';

export type Moment =
    /** It lost its last health. Those who respawn go on with what is left. */
    | 'death'
    /** A player becomes another class. */
    | 'classChange'
    /** A player leaves, and may come back while the world lasts. */
    | 'leaving'
    /** The server ends, and only what is saved remains, see `savedGame.ts`. */
    | 'restart'
    /** Someone is made whole from outside the rules, see `Interventions.restore`. */
    | 'restoring';

const [kept, fresh, set] = ['kept', 'fresh', 'set'] as const;

export const ACTOR_FIELDS = {
    // Whoever comes back has the same id, which what they left in the world goes by.
    id: { death: kept, classChange: kept, leaving: set, restart: fresh, restoring: kept },
    kind: { death: kept, classChange: set, leaving: kept, restart: kept, restoring: kept },
    name: { death: kept, classChange: kept, leaving: kept, restart: kept, restoring: kept },
    // Not every class can have every body, and some kinds have neither to choose.
    body: { death: kept, classChange: set, leaving: kept, restart: kept, restoring: kept },
    gender: { death: kept, classChange: set, leaving: kept, restart: kept, restoring: kept },
    position: { death: kept, classChange: kept, leaving: set, restart: fresh, restoring: kept },
    // For entities that aren't actors, which have a `facing`.
    turn: { death: kept, classChange: kept, leaving: fresh, restart: fresh, restoring: kept },
    velocity: { death: fresh, classChange: kept, leaving: fresh, restart: fresh, restoring: kept },
    facing: { death: kept, classChange: kept, leaving: kept, restart: fresh, restoring: kept },
    health: { death: kept, classChange: set, leaving: set, restart: fresh, restoring: set },
    respawnIn: { death: set, classChange: kept, leaving: fresh, restart: fresh, restoring: fresh },
    action: { death: fresh, classChange: fresh, leaving: fresh, restart: fresh, restoring: kept },
    // Leaving is no way to have skills back sooner, or to get rid of a curse.
    cooldowns: { death: fresh, classChange: fresh, leaving: kept, restart: fresh, restoring: kept },
    buffs: { death: fresh, classChange: fresh, leaving: kept, restart: fresh, restoring: kept },
    composure: {
        death: fresh,
        classChange: fresh,
        leaving: kept,
        restart: fresh,
        restoring: fresh,
    },
    stamina: { death: fresh, classChange: fresh, leaving: kept, restart: fresh, restoring: fresh },
    barrier: { death: fresh, classChange: fresh, leaving: kept, restart: fresh, restoring: fresh },
    ablation: { death: fresh, classChange: fresh, leaving: kept, restart: fresh, restoring: fresh },
    // Hopping on again is quick, and whoever they rode on may be gone.
    ridesOn: { death: fresh, classChange: fresh, leaving: fresh, restart: fresh, restoring: kept },
    fromMount: {
        death: fresh,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
    },
    // Whoever carried them goes on without them.
    carriedBy: {
        death: fresh,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
    },
    runOut: { death: fresh, classChange: fresh, leaving: fresh, restart: fresh, restoring: kept },
    drag: { death: fresh, classChange: fresh, leaving: fresh, restart: fresh, restoring: kept },
    leftover: { death: fresh, classChange: fresh, leaving: fresh, restart: fresh, restoring: kept },
    luck: { death: kept, classChange: kept, leaving: kept, restart: fresh, restoring: kept },
    swings: { death: kept, classChange: kept, leaving: kept, restart: fresh, restoring: kept },
    asleep: { death: kept, classChange: kept, leaving: fresh, restart: fresh, restoring: kept },
    summoned: { death: kept, classChange: kept, leaving: fresh, restart: fresh, restoring: kept },
    unit: { death: kept, classChange: kept, leaving: fresh, restart: fresh, restoring: kept },
    experience: { death: kept, classChange: kept, leaving: kept, restart: kept, restoring: kept },
    // For trying things out, so it doesn't outlast the server.
    invulnerable: {
        death: kept,
        classChange: kept,
        leaving: kept,
        restart: fresh,
        restoring: kept,
    },
    label: { death: kept, classChange: fresh, leaving: fresh, restart: fresh, restoring: kept },
    pace: { death: fresh, classChange: fresh, leaving: fresh, restart: fresh, restoring: kept },
    sinceDodge: {
        death: fresh,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
    },
    inGroup: { death: fresh, classChange: kept, leaving: fresh, restart: fresh, restoring: kept },
    impact: { death: fresh, classChange: fresh, leaving: fresh, restart: fresh, restoring: kept },
    spin: { death: fresh, classChange: fresh, leaving: fresh, restart: fresh, restoring: kept },
    // What the new body can't wear goes in the bag.
    inventory: { death: kept, classChange: set, leaving: kept, restart: kept, restoring: kept },
    // Another class has other skills.
    chosenSkills: {
        death: kept,
        classChange: fresh,
        leaving: kept,
        restart: kept,
        restoring: kept,
    },
    // Which one it is means something only in the world it is in.
    account: { death: kept, classChange: kept, leaving: kept, restart: fresh, restoring: kept },
    memory: { death: kept, classChange: fresh, leaving: fresh, restart: fresh, restoring: kept },
} as const satisfies Record<keyof Actor, Record<Moment, Fate>>;

type Fields = typeof ACTOR_FIELDS;
type Field = keyof Fields;
type FieldsWith<When extends Moment, Its extends Fate> = {
    [Name in Field]: Fields[Name][When] extends Its ? Name : never;
}[Field];

/** What of an actor outlasts a moment. */
export type Kept<When extends Moment> = Pick<Actor, FieldsWith<When, 'kept'>>;

/** The moments that change an actor who is there, rather than make a new one of what was kept. */
type Change = 'death' | 'classChange' | 'restoring';
type Required<Name extends keyof Actor> = Name extends unknown
    ? undefined extends Actor[Name]
        ? never
        : Name
    : never;

/** How those parts start that every actor has. The others are missing at first. */
export const createFreshFields = () =>
    ({
        velocity: { x: 0, y: 0 },
        respawnIn: 0,
        action: null,
        cooldowns: {},
        buffs: {},
        leftover: 0,
    }) satisfies Pick<Actor, Required<FieldsWith<Change, 'fresh'>>>;

const FIELDS = Object.keys(ACTOR_FIELDS) as Field[];

/** Starts over what doesn't outlast this moment. What is `set` is up to the caller. */
export function refresh(actor: Actor, moment: Change): void {
    const starts: Partial<Actor> = createFreshFields();
    for (const name of FIELDS) {
        if (ACTOR_FIELDS[name][moment] !== 'fresh') continue;
        if (name in starts) Object.assign(actor, { [name]: starts[name] });
        else Reflect.deleteProperty(actor, name);
    }
}

/** The parts that outlast a moment, without those that are missing. */
export const pickKept = <When extends Moment>(actor: Actor, moment: When): Kept<When> =>
    Object.fromEntries(
        FIELDS.filter(
            (name) => ACTOR_FIELDS[name][moment] === 'kept' && actor[name] !== undefined,
        ).map((name) => [name, actor[name]]),
    ) as unknown as Kept<When>;
