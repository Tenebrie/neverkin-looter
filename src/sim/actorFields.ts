import type { Actor } from './world.ts';

// What becomes of each part of an actor when something happens to the whole of it, and whether its player hears
// about it. A new part doesn't compile until all of that is decided here.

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

/**
 * How a player hears about this part of their own character, whose every move their client predicts:
 * - `numbers`: exactly, see `OWN_FIELDS` in `ownFields.ts`.
 * - `apart`: exactly too, but as something else than numbers, see `snapshot.ts`.
 *
 * Or why they don't:
 * - `derived`: their client works it out for itself.
 * - `serverOnly`: only the server decides what goes by it.
 * - `notPlayers`: only others have it.
 */
type Hearing = 'numbers' | 'apart' | 'derived' | 'serverOnly' | 'notPlayers';

const [numbers, apart] = ['numbers', 'apart'] as const;
const [derived, serverOnly, notPlayers] = ['derived', 'serverOnly', 'notPlayers'] as const;

export const ACTOR_FIELDS = {
    // Whoever comes back has the same id, which what they left in the world goes by.
    id: {
        death: kept,
        classChange: kept,
        leaving: set,
        restart: fresh,
        restoring: kept,
        owner: numbers,
    },
    kind: {
        death: kept,
        classChange: set,
        leaving: kept,
        restart: kept,
        restoring: kept,
        owner: numbers,
    },
    name: {
        death: kept,
        classChange: kept,
        leaving: kept,
        restart: kept,
        restoring: kept,
        owner: apart,
    },
    // Not every class can have every body, and some kinds have neither to choose.
    body: {
        death: kept,
        classChange: set,
        leaving: kept,
        restart: kept,
        restoring: kept,
        owner: apart,
    },
    gender: {
        death: kept,
        classChange: set,
        leaving: kept,
        restart: kept,
        restoring: kept,
        owner: apart,
    },
    position: {
        death: kept,
        classChange: kept,
        leaving: set,
        restart: fresh,
        restoring: kept,
        owner: numbers,
    },
    // For entities that aren't actors, which have a `facing`.
    turn: {
        death: kept,
        classChange: kept,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: notPlayers,
    },
    velocity: {
        death: fresh,
        classChange: kept,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: numbers,
    },
    facing: {
        death: kept,
        classChange: kept,
        leaving: kept,
        restart: fresh,
        restoring: kept,
        owner: numbers,
    },
    health: {
        death: kept,
        classChange: set,
        leaving: set,
        restart: fresh,
        restoring: set,
        owner: numbers,
    },
    respawnIn: {
        death: set,
        classChange: kept,
        leaving: fresh,
        restart: fresh,
        restoring: fresh,
        owner: numbers,
    },
    action: {
        death: fresh,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: numbers,
    },
    // Leaving is no way to have skills back sooner, or to get rid of a curse.
    cooldowns: {
        death: fresh,
        classChange: fresh,
        leaving: kept,
        restart: fresh,
        restoring: kept,
        owner: apart,
    },
    buffs: {
        death: fresh,
        classChange: fresh,
        leaving: kept,
        restart: fresh,
        restoring: kept,
        owner: apart,
    },
    news: {
        death: fresh,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: apart,
    },
    composure: {
        death: fresh,
        classChange: fresh,
        leaving: kept,
        restart: fresh,
        restoring: fresh,
        owner: serverOnly,
    },
    turnRate: {
        death: fresh,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: notPlayers,
    },
    reel: {
        death: fresh,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: fresh,
        owner: notPlayers,
    },
    knocks: {
        death: fresh,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: fresh,
        owner: notPlayers,
    },
    stamina: {
        death: fresh,
        classChange: fresh,
        leaving: kept,
        restart: fresh,
        restoring: fresh,
        owner: notPlayers,
    },
    evasion: {
        death: fresh,
        classChange: fresh,
        leaving: kept,
        restart: fresh,
        restoring: fresh,
        owner: numbers,
    },
    barrier: {
        death: fresh,
        classChange: fresh,
        leaving: kept,
        restart: fresh,
        restoring: fresh,
        owner: numbers,
    },
    ablation: {
        death: fresh,
        classChange: fresh,
        leaving: kept,
        restart: fresh,
        restoring: fresh,
        owner: apart,
    },
    // Hopping on again is quick, and whoever they rode on may be gone.
    ridesOn: {
        death: fresh,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: numbers,
    },
    fromMount: {
        death: fresh,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: derived,
    },
    // Whoever carried them goes on without them.
    carriedBy: {
        death: fresh,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: numbers,
    },
    runOut: {
        death: fresh,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: numbers,
    },
    drag: {
        death: fresh,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: numbers,
    },
    leftover: {
        death: fresh,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: numbers,
    },
    luck: {
        death: kept,
        classChange: kept,
        leaving: kept,
        restart: fresh,
        restoring: kept,
        owner: numbers,
    },
    swings: {
        death: kept,
        classChange: kept,
        leaving: kept,
        restart: fresh,
        restoring: kept,
        owner: numbers,
    },
    asleep: {
        death: kept,
        classChange: kept,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: notPlayers,
    },
    summoned: {
        death: kept,
        classChange: kept,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: notPlayers,
    },
    unit: {
        death: kept,
        classChange: kept,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: notPlayers,
    },
    pen: {
        death: kept,
        classChange: kept,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: notPlayers,
    },
    experience: {
        death: kept,
        classChange: kept,
        leaving: kept,
        restart: kept,
        restoring: kept,
        owner: numbers,
    },
    // For trying things out, so it doesn't outlast the server.
    invulnerable: {
        death: kept,
        classChange: kept,
        leaving: kept,
        restart: fresh,
        restoring: kept,
        owner: serverOnly,
    },
    label: {
        death: kept,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: apart,
    },
    pace: {
        death: fresh,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: numbers,
    },
    sinceDodge: {
        death: fresh,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: numbers,
    },
    inGroup: {
        death: fresh,
        classChange: kept,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: numbers,
    },
    impact: {
        death: fresh,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: derived,
    },
    spin: {
        death: fresh,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: serverOnly,
    },
    // What the new body can't wear goes in the bag.
    inventory: {
        death: kept,
        classChange: set,
        leaving: kept,
        restart: kept,
        restoring: kept,
        owner: apart,
    },
    // Another class has other skills.
    chosenSkills: {
        death: kept,
        classChange: fresh,
        leaving: kept,
        restart: kept,
        restoring: kept,
        owner: apart,
    },
    // It was made for the last class.
    lootQueue: {
        death: kept,
        classChange: fresh,
        leaving: kept,
        restart: kept,
        restoring: kept,
        owner: serverOnly,
    },
    // Which one it is means something only in the world it is in.
    account: {
        death: kept,
        classChange: kept,
        leaving: kept,
        restart: fresh,
        restoring: kept,
        owner: apart,
    },
    memory: {
        death: kept,
        classChange: fresh,
        leaving: fresh,
        restart: fresh,
        restoring: kept,
        owner: notPlayers,
    },
} as const satisfies Record<keyof Actor, Record<Moment, Fate> & { owner: Hearing }>;

type Fields = typeof ACTOR_FIELDS;
type Field = keyof Fields;
type FieldsWith<When extends Moment, Its extends Fate> = {
    [Name in Field]: Fields[Name][When] extends Its ? Name : never;
}[Field];

/** The parts that a player hears about in this way. */
export type OwnerHears<How extends Hearing> = {
    [Name in Field]: Fields[Name]['owner'] extends How ? Name : never;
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
    const starts: Partial<Actor> = {
        ...createFreshFields(),
        // Whoever has a client still has one, which hears of nothing sooner than before.
        ...(actor.news && { news: [] }),
    };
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
