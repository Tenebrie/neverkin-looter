import type { ComposureShift } from './composure.ts';
import type { SkillChoice } from './skillChoice.ts';
import type { BuffName, SkillName } from './names.ts';
import type { Account } from './accounts.ts';
import { createFreshFields } from './actorFields.ts';
import { getMaxHealth } from './actorStats.ts';
import type { Buff } from './buffs.ts';
import { giveBuff } from './buffs.ts';
import type { Verdict } from './combat.ts';
import type { AttackKind, Content } from './content.ts';
import { getActorDef, getUsualBody, isPlayer } from './content.ts';
import { getExperienceAt } from './levels.ts';
import type { Entity } from './entities.ts';
import { spawnEntity } from './entities.ts';
import { growItems } from './grownItems.ts';
import type { Inventory, ItemAction } from './inventory.ts';
import type { Item } from './items.ts';
import { dress, EMPTY_INVENTORY } from './inventory.ts';
import type { ItemDrop } from './loot.ts';
import type { ItemRecipe } from './lootQueue.ts';
import { addToQueue } from './lootQueue.ts';
import { getFacing } from './rectangles.ts';
import type { Rift } from './rift.ts';
import type { Rng } from './rng.ts';
import { createRng, getNextFloat } from './rng.ts';
import type { Action } from './skills.ts';
import type { DamageType, StatLine } from './stats.ts';
import type { BuffNews } from './heardBuffs.ts';
import type { Knock, KnockRules } from './knocks.ts';
import type { StepRules } from './strikeSteps.ts';
import type { Reel, SetBackRules } from './setBacks.ts';
import type { Tie } from './ties.ts';

/** A point on the ground. +x is screen right, +y is towards the camera. */
export interface Vec2 {
    x: number;
    y: number;
}

/** Plain data, so the world can be copied, compared and sent over the network. */
export interface World {
    tick: number;
    nextId: number;
    rng: Rng;
    /** Ticks until the spawner may act again. */
    spawnIn: number;
    actors: Actor[];
    /**
     * Every entity that isn't an actor. Replaced, never changed, so it is easy to tell when something
     * is different.
     */
    plainEntities: readonly Entity[];
    /** Items on the ground. Replaced, never changed, like `plainEntities`. */
    drops: readonly ItemDrop[];
    /** What ties actors to each other or to the ground. Replaced, never changed. None, if missing. */
    ties?: readonly Tie[];
    /** The open dungeon, if any. */
    rift: Rift | null;
    /** Where players who left the rift return to, by actor id. */
    returnTo: Readonly<Record<number, Vec2>>;
    /**
     * Whose turn it is to get what monsters drop: players by id, the next one first. Replaced, never
     * changed. Nobody has had one yet, if missing.
     */
    lootTurns?: readonly number[];
    /**
     * The kinds of unique that someone has picked up, which everyone in the world knows from then
     * on, see `ItemDrop.unidentified`. Replaced, never changed. None yet, if missing.
     */
    discovered?: readonly string[];
    /**
     * The highest level of a rift whose boss has died, for everyone. None yet, if missing. See
     * `getCompletedRiftLevel`, which also knows where it begins, and what else follows from it there.
     */
    completedRiftLevel?: number;
    /** How many rifts have closed since the server started. None yet, if missing. */
    riftsClosed?: number;
    /**
     * The places that rifts were in since the server started, as keys into `Content.tilesets`, each once and the latest
     * last. Replaced, never changed. None yet, if missing.
     */
    riftPlaces?: readonly string[];
    /**
     * What each player has in the town, see `Actor.account`. Replaced, never changed. Clients only hear
     * about their own. None yet, if missing.
     */
    accounts?: Readonly<Record<number, Account>>;
    /** Replaced, never changed. As usual, if missing. */
    handling?: Handling;
    /** Lets enemies attack whenever they like, rather than take turns, see `auction.ts`. For trying out the difference. */
    auction?: 'off';
}

/** An entity that moves, fights or has health: players, monsters and the target dummy. */
export interface Actor extends Entity {
    velocity: Vec2;
    /** Radians. 0 faces +x, and the angle grows towards +y. */
    facing: number;
    /** How fast it turns right now, in radians per second, for whoever turns with their weight, see `heavyTurns.ts`. */
    turnRate?: number;
    /** 0 means dead. */
    health: number;
    /** Ticks until a dead actor returns. */
    respawnIn: number;
    /** The skill in use, if any. */
    action: Action | null;
    /** Ticks until skills can be used again, by key into `Content.skills`. Others are ready. */
    cooldowns: Record<SkillName, number>;
    /** By key into `Content.buffs`. Replaced, never changed. Others only hear about the stacks. */
    buffs: Readonly<Record<BuffName, Buff>>;
    /**
     * What it had before the server changed something that its client hasn't heard of, the oldest first, see `heardBuffs.ts`.
     * Replaced, never changed. Missing for those who have no client, such as monsters.
     */
    news?: readonly BuffNews[];
    /** Set while it reels from a hit, and for a while afterwards, see `setBacks.ts`. Only the server knows of it. */
    reel?: Reel;
    /** What hits have just knocked it by, and how far that has come, see `knocks.ts`. Replaced, never changed. */
    knocks?: readonly Knock[];
    /** How much further it can be pushed before it breaks, see `ActorDef.stamina`. Full if missing. */
    stamina?: number;
    /** How much better or worse than usual it bears each buff that takes away control, see `composure.ts`. */
    composure?: Readonly<Record<BuffName, ComposureShift>>;
    /**
     * How many of its evasion charges are used, and how far the next one is on its way back, from 0 to 1. All are there
     * if missing.
     */
    evasion?: { spent: number; recovered: number };
    /** What there is of its barrier, which may be more than it settles at. None if missing. */
    barrier?: number;
    /**
     * How many points of each resistance have worn away, and the tick of the last hit of that type.
     * Replaced, never changed. Whole if missing.
     */
    ablation?: Readonly<Partial<Record<DamageType, { lost: number; since: number }>>>;
    /** Being moved by someone else, in units per second, for this many more ticks. */
    drag?: {
        velocity: Vec2;
        ticksLeft: number;
        /** Only dragged along with someone else, see `TieDef.dragsAlong`. */
        along?: true;
    };
    /** Has just landed from a leap, and runs out their speed for up to this many more ticks. */
    runOut?: number;
    /** The fraction of a tick by which the last skill ended late, if it ended on the last tick. */
    leftover: number;
    /** Changes with every skill use, and decides which of its hits are critical. */
    luck: number;
    /**
     * How many skills it has used that go by its weapons, which decides which of two takes its turn, see
     * `getTurn`. Kept for those with a body.
     */
    swings?: number;
    /** Does nothing until something wakes it. */
    asleep?: boolean;
    /** Brought by a skill rather than placed, so it drops nothing. Only the server knows. */
    summoned?: boolean;
    /**
     * The unit it came in, whose members share the id, and how many there were. A unit of its own, if
     * missing. Only the server knows.
     */
    unit?: { id: number; size: number };
    /** Which of `Rift.training.pens` it lives in, by its place there, see `pens.ts`. Only the server knows. */
    pen?: number;
    /**
     * All that a player has gained so far, in fractions too, which decides their level, see
     * `getLevel`. Missing for monsters, and in worlds saved before there were levels.
     */
    experience?: number;
    /** Takes hits but never loses health, like all of a kind with `ActorDef.invulnerable`. */
    invulnerable?: boolean;
    /** Shown above its head. */
    label?: string;
    /**
     * How many of its turns it has stood still, how many it moved before that, and how long ago it was
     * last stationary, for what goes by them, such as the conditions of affixes. Up to `LONGEST_FACT`.
     * Kept for those with a body.
     */
    pace?: { still: number; moved: number; sinceRest: number };
    /**
     * Whether someone else on its side is in its presence, see `Content.presence`, for the conditions of
     * affixes. Only the server finds out. Kept for those with a body.
     */
    inGroup?: boolean;
    /**
     * Its turns since its last dodge took effect, up to `LONGEST_FACT`, for the hit that a dodge
     * readies, see `AffixDef.afterDodge`. Kept for those with a body.
     */
    sinceDodge?: number;
    /**
     * How squarely its last dash ran into something solid at worst, from 0 for not at all to 1 for
     * head-on, and the `luck` of the skill use it was. Clients work it out for themselves.
     */
    impact?: { luck: number; share: number };
    /**
     * How far it has turned one way, in radians, more to the right than to the left if positive. Wears
     * off, see `ActorDef.dizzyFrom`. Clients don't hear about it.
     */
    spin?: number;
    /** What the player called their character. Text from outside, so never put it in HTML. */
    name?: string;
    /**
     * Whose back it is on, by id, see `riding.ts`, and what their items give it for that, which is worked out anew
     * all the time.
     */
    ridesOn?: number;
    fromMount?: StatLine;
    /** Who has picked it up and takes it along, by id, see `carrying.ts`. */
    carriedBy?: number;
    /** The body that a player of a class has, as a key into `Content.bodies`. */
    body?: string;
    /** That of a player of a class. */
    gender?: Gender;
    /** What it carries, if it has a body. Others only hear about what it wears. */
    inventory?: Inventory;
    /** What a player has put in their slots. As their class lists it, if missing. Replaced, never changed. */
    chosenSkills?: SkillChoice;
    /**
     * Items that drop for a player soon, in no order, see `lootQueue.ts`. Replaced, never changed. None, if missing.
     * Clients don't hear about it.
     */
    lootQueue?: readonly ItemRecipe[];
    /** Which of `World.accounts` is theirs. Someone's characters share one. */
    account?: number;
    /** See `ActorDef.memory`. Clients don't hear about it. */
    memory?: object;
}

export const GENDERS = ['female', 'male', 'nonbinary'] as const;
export type Gender = (typeof GENDERS)[number];

/**
 * What decides everything that an actor is, see `getActorDef`. `kind` is a player's class, and what they wear may
 * turn them into something else, see `forms.ts`.
 */
export type ActorIdentity = Pick<Actor, 'kind' | 'body' | 'gender' | 'inventory'>;

/** A position in `ActorDef.skills`, or one of the skills with a place of their own. */
export type SkillSlot = number | 'secondary' | 'dodge' | 'recall';

/** What one actor wants to do this tick. Players and AI both act through this. */
export interface ActorInput {
    /** Desired direction. Lengths above 1 are treated as 1. */
    move: Vec2;
    /** The ground position being aimed at. */
    aim: Vec2;
    /**
     * The ally being aimed at, by id, whose place on the player's screen `aim` then is. Counts only for
     * skills that heal them, see `canHeal`.
     */
    ally?: number;
    /** The opponent that someone without a player attacks or is about to, by id. An attack keeps to them, see `keepTarget`. */
    target?: number;
    /** The skill to use. */
    skill?: SkillSlot;
    /** Use the entity with this id, if it is in reach, or the closest one that can be used. */
    interact?: number | true;
    /** Which level of its `tiers` the player wants from what they use, by its `value`. */
    choice?: number;
    /** Which of its `difficulties` goes with that, by its `value`. */
    difficulty?: string;
    /** Whom the player wants to ride on, by id, or that they want to hop off. */
    ride?: number | 'off';
    /** Something done with items. */
    item?: ItemAction;
    /** What the player wants in their slots from now on, all of them. */
    skillChoice?: SkillChoice;
    /** Which tick was on the player's screen. What they hit is judged by where things were then. */
    saw?: number;
    /** The tick of the latest snapshot that its client had, which its pace goes by, see `heardBuffs.ts`. */
    heard?: number;
    /** Answers to `incoming` events. The position is the one after this input. */
    verdicts?: readonly Verdict[];
}

/**
 * How quickly players get going and stop, in units per second squared, in place of what their bodies say, and more. For
 * trying numbers out, see `game` in the terminal.
 */
export type Handling = Partial<Record<'acceleration' | 'braking', number>> & {
    /** Instead of `SkillDef.moveFactor`, for attacks with weapons. */
    attackPace?: Partial<Record<AttackKind, number>>;
    /** Instead of `SET_BACK`, for what hits do to what monsters are doing. */
    setBack?: Partial<SetBackRules>;
    /** The same instead of `KNOCK`, for how far hits knock them. */
    knock?: Partial<KnockRules>;
    /** The same instead of `STRIKE_STEP`, for the step into each blow. */
    step?: Partial<StepRules>;
};

export function createWorld(seed = 0): World {
    return {
        tick: 0,
        nextId: 1,
        rng: createRng(seed),
        spawnIn: 0,
        actors: [],
        plainEntities: [],
        drops: [],
        rift: null,
        returnTo: {},
    };
}

/** What sets an actor apart from others of its kind. */
export interface Traits {
    /** How many stacks of each buff it starts with. */
    buffs?: Readonly<Record<BuffName, number>>;
    label?: string;
    /** That of someone who was in this world before, and goes on. A new one, if missing. */
    id?: number;
    /** See `Actor.unit`. */
    unit?: { id: number; size: number };
    /** See `Actor.pen`. */
    pen?: number | undefined;
    /** Which way it looks at first, as `Actor.facing`. Towards the camera, if missing. */
    facing?: number;
    name?: string | undefined;
    /** Those of a player of a class. The usual body and female, if missing. */
    body?: string | undefined;
    gender?: Gender | undefined;
    /** For someone without a body of their own: dressed as this one is, in copies without any affixes. */
    dressedAs?: Pick<Actor, 'inventory'>;
}

/** Only those of a class have a body and a gender to choose. */
export function createIdentity(
    content: Content,
    kind: string,
    { body = getUsualBody(content, kind), gender = 'female' }: Pick<Traits, 'body' | 'gender'> = {},
): ActorIdentity {
    return content.classes?.[kind] && body !== undefined ? { kind, body, gender } : { kind };
}

/** The same things to look at, each a new one. What fills several slots still does. */
function copyClothes(world: World, { worn }: Inventory): Inventory {
    const copies = new Map<number, Item>();
    const copy = ({ id, kind }: Item): Item => {
        const made = copies.get(id) ?? { id: world.nextId++, kind };
        copies.set(id, made);
        return made;
    };
    return {
        bag: [],
        worn: Object.fromEntries(Object.entries(worn).map(([slot, item]) => [slot, copy(item)])),
    };
}

export function spawnActor(
    world: World,
    content: Content,
    kind: string,
    position: Vec2,
    {
        buffs = {},
        label,
        unit,
        pen,
        facing = Math.PI / 2,
        id,
        name,
        dressedAs,
        ...traits
    }: Traits = {},
): Actor {
    const identity = createIdentity(content, kind, traits);
    const { stats, body, wears = [], firstLoot = [] } = getActorDef(content, identity);
    const { levels } = content;
    const actor: Actor = {
        id: id ?? world.nextId++,
        ...identity,
        position: { ...position },
        facing,
        health: 0,
        ...createFreshFields(),
        // Only those who can land critical hits need luck.
        luck:
            body || stats?.criticalChance !== undefined || stats?.precision !== undefined
                ? Math.floor(getNextFloat(world.rng) * 2 ** 31)
                : 0,
        ...(name !== undefined && { name }),
        ...(label !== undefined && { label }),
        ...(unit && { unit }),
        ...(pen !== undefined && { pen }),
        ...(levels &&
            isPlayer(content, identity) && {
                experience: getExperienceAt(levels, levels.start ?? 1),
            }),
    };
    for (const [buff, stacks] of Object.entries(buffs))
        if (stacks > 0) giveBuff(content, actor, buff, actor.id, { stacks });
    if (body) actor.inventory = dress(content, body, EMPTY_INVENTORY, wears, () => world.nextId++);
    else if (dressedAs?.inventory) actor.inventory = copyClothes(world, dressedAs.inventory);
    growItems(content, actor, () => world.nextId++);
    addToQueue(content, actor, firstLoot);
    actor.health = getMaxHealth(content, actor);
    world.actors.push(actor);
    return actor;
}

/** Adds every entity that is in the room from the start, actors or not. */
export function populateRoom(world: World, content: Content): void {
    const { entities = [], actors = [] } = content.room;
    for (const placement of entities) spawnEntity(world, placement);
    for (const { kind, position, turn, facing } of actors) {
        const actor = spawnActor(world, content, kind, position);
        actor.facing = facing ?? (turn === undefined ? actor.facing : getFacing(turn));
    }
}

/**
 * Input by actor id. A list makes the actor act once per entry, and an empty list not at all. The
 * server uses that so a remote player moves exactly as often as their own game did.
 */
export type Inputs = ReadonlyMap<number, ActorInput | readonly ActorInput[]>;
