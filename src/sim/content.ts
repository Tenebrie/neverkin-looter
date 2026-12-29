import type { ItemTagDef } from './itemTags.ts';
import type { BuffName, SkillName, TieName } from './names.ts';
import type { SkillContext } from './abilities.ts';
import type { TrackingDef } from './aiming.ts';
import type { Fan, SkillArea } from './area.ts';
import type { AffixDef, ImplicitDef, RareNames } from './affixes.ts';
import type { Ambience } from './ambiences.ts';
import type { AilmentContext } from './ailments.ts';
import type { AuctionRole } from './ai.ts';
import type { AuctionDef, Wish } from './auction.ts';
import type { BuffDef, SelfContext } from './buffs.ts';
import type { HeavyTurn } from './heavyTurns.ts';
import type { ActorContext, MomentContext, Reactions, Replayed } from './moments.ts';
import type {
    AnyEntityDef,
    EntityContext,
    EntityDef,
    Placement,
    Prop,
    PropDef,
} from './entities.ts';
import type { Deck } from './decks.ts';
import type { Ground } from './ground.ts';
import type { ItemRecipe } from './lootQueue.ts';
import type { LootTable } from './monsterDrops.ts';
import type { TradeTable } from './trading.ts';
import type { CollectionDef } from './collection.ts';
import { getFormName, transform } from './forms.ts';
import type { BodyDef, ItemDef, SlotDef } from './items.ts';
import { fitsSlot } from './items.ts';
import type { LevelTable } from './levels.ts';
import type { ActorModel, PlainActorModel } from './models.ts';
import type { RiftDef } from './rift.ts';
import type {
    DamageMix,
    DamageType,
    HarmfulType,
    HealingType,
    Power,
    SkillPower,
    StatLine,
    PairShapes,
} from './stats.ts';
import type { IconPath } from './iconPath.ts';
import type { Mood } from './mood.ts';
import type { Singing } from './song.ts';
import type { Theme } from './theme.ts';
import type { TieDef, TieSupply } from './ties.ts';
import type { TilesetDef } from './tileset.ts';
import type { UnitRankDef } from './units.ts';
import type { ActorVfx, DamageTypeVfx, SkillVfx, VesselDef } from './vfx.ts';
import type { WeaponDef, WeaponKindDef } from './weapons.ts';
import type { Actor, ActorIdentity, Gender, World } from './world.ts';

/**
 * The shapes of content the simulation needs. The values live in `src/content`. Definitions may
 * contain code, but anything that changes during play belongs in `World`, as plain data.
 */
export interface WordLimits {
    /** Low health is below this share of the maximum. */
    lowHealth: number;
    /** Stationary is whoever has stood still for this many seconds. */
    stationary: number;
    /** Recently is up to this many seconds ago. */
    recently: number;
}

export interface Content {
    /** Where players start. */
    room: RoomDef;
    /** All but the classes: whoever has one body, which is theirs alone. */
    actors: Readonly<Record<string, ActorDef>>;
    /** What players choose from when they create a character. A name is never also one in `actors`. */
    classes?: Readonly<Record<string, ClassDef>>;
    /** The bodies that classes can have. */
    bodies?: Readonly<Record<string, ClassBodyDef>>;
    /** What players can turn into, see `forms.ts`. */
    forms?: Readonly<Record<string, FormDef>>;
    skills: Readonly<Record<SkillName, SkillDef>>;
    buffs?: Readonly<Record<BuffName, BuffDef>>;
    spawner?: SpawnerDef;
    /** What can tie actors to each other or to the ground. */
    ties?: Readonly<Record<TieName, TieDef>>;
    /** All but the actors. */
    entities?: Readonly<Record<string, EntityDef>>;
    props?: Readonly<Record<string, PropDef>>;
    items?: Readonly<Record<string, ItemDef>>;
    /** How far away someone in another's presence may be, in world units. Without it, nobody is. */
    presence?: number;
    /** What some words in texts stand for. Without them, they are true of nobody. */
    words?: WordLimits;
    /** What items can roll, see `rollItem`. */
    affixes?: Readonly<Record<string, AffixDef>>;
    /** What pieces of outfits do with enough of theirs on, see `ItemDef.implicit`. No affix has the same id. */
    implicits?: Readonly<Record<string, ImplicitDef>>;
    /** The words that rares are named with. */
    rareNames?: RareNames;
    /** The kinds of weapons, by `WeaponDef.kind`. */
    weaponKinds?: Readonly<Record<string, WeaponKindDef>>;
    /** The tags that items can be given, see `ItemDef.tags`. */
    itemTags?: Readonly<Record<string, ItemTagDef>>;
    /** What each type of damage is called and looks like. */
    damageTypes?: Readonly<
        Record<HarmfulType, DamageTypeDef> & Record<HealingType, HealingTypeDef>
    >;
    /** What is made of two of them looks like one, in the colours of the other. Without it, like the main one. */
    pairShapes?: PairShapes;
    /**
     * What a point of each power is worth next to a point of attack damage, for those that come in more points.
     * 1 for the others, see `getPowerWorth`.
     */
    powerWorth?: Readonly<Partial<Record<Power, number>>>;
    /** Words that tooltips explain and that no other definition owns, such as stats. */
    glossary?: Readonly<Record<string, GlossaryEntry>>;
    rift?: RiftDef;
    /** How rifts can look. */
    tilesets?: Readonly<Record<string, TilesetDef>>;
    /** What can set units of monsters apart, by the buff that gives the rank, from the least on. */
    unitRanks?: Readonly<Record<string, UnitRankDef>>;
    /** What monsters in the rift drop. Nothing, if missing. */
    loot?: LootTable;
    /** What items are worth, and who deals in them. Nobody, if missing. */
    trade?: TradeTable;
    /** What there is to collect, and what it gives. Nothing, if missing. */
    collection?: CollectionDef;
    /** How players level up. They don't, if missing. */
    levels?: LevelTable;
    /** How enemies take turns to attack a player. Everyone attacks when they like, if missing. */
    auction?: AuctionDef;
}

/**
 * A word that tooltips mark and explain when clicked, also in its plural with an s. Named buffs and
 * damage types are such words too, and explain themselves. An explanation may name other such words.
 * Text may also mark one explicitly, as `[[word]]` or as `[[shown text|word]]`.
 */
export interface GlossaryEntry {
    name: string;
    description: string;
    icon?: IconPath;
    theme?: Theme;
    /** The colour of its icon where that stands for a stat, if not its theme's. Words keep theirs. */
    iconColor?: number;
    /** Found only where text marks it, because the word also has an everyday meaning. */
    onlyWhereMarked?: boolean;
    /** An ordinary word rather than a name, such as `stationary`, so that text writes it in lower case. */
    isPlainWord?: boolean;
}

export interface DamageTypeDef {
    name: string;
    /** What tooltips say about it, before what it leaves. */
    description?: string;
    icon?: IconPath;
    /** Of its words, numbers and bars. Skills that deal it take it too, unless `vfx` has another. */
    theme: Theme;
    /** What it leaves behind on whoever took this much of it, and lives. */
    onHit?(ctx: AilmentContext, amount: number): void;
    /** The status that its hits lead to, so that tooltips can name it. What fills up before is no status. */
    ailment?: BuffName;
    /** What fills up on the way there, in one word: `Bleed` for `Bleed Buildup`. The name of the type, unless set. */
    buildsUp?: string;
    /**
     * Other buffs that count as its status, for what goes by whether someone has one, such as what
     * its ailment fills up to. Its `ailment` always counts.
     */
    statuses?: readonly string[];
    /** Its look, and its explosion for when it sets one off by itself, see `AilmentContext.strike`. */
    vfx?: DamageTypeVfx;
    /** Only those that heal instead of hurting do, see `HealingTypeDef`. */
    heals?: number;
}

/**
 * A type that does nothing to enemies. It heals the allies that the same areas and flights touch, and
 * `onHit` gets what it healed them by, also if they needed less.
 */
export interface HealingTypeDef extends DamageTypeDef {
    /** The share of the damage it would have been that it heals. */
    heals: number;
}

/** The town: a rectangle centred on the origin, in world units, or decks in the sea within it. */
export interface RoomDef {
    width: number;
    height: number;
    /** With any, one can walk only on them. Gangplanks are decks too, which overlap those they join. */
    decks?: readonly Deck[];
    /** What it sounds like when nothing happens. Silent if missing. */
    ambience?: Ambience;
    /** What colours it leans towards. As they are if missing. */
    mood?: Mood;
    props?: readonly Prop[];
    // What and who is there from the start.
    entities?: readonly Placement[];
    actors?: readonly (Placement & { facing?: number })[];
}

export type Team = 'players' | 'monsters';

/** Whether someone is a player, rather than only on their side. */
export function isPlayer(content: Content, actor: ActorIdentity): boolean {
    const { team, unplayed = false } = getActorDef(content, actor);
    return team === 'players' && !unplayed;
}

/** Everything about a kind of actor, in one place. */
export interface ActorDef<Memory extends object = object> extends AnyEntityDef {
    // What players see when they choose a class or look at a monster.
    name?: string;
    description?: string;
    model?: ActorModel;
    vfx?: ActorVfx;
    /** Only what isn't an actor can be talked to so far. */
    interact?: (ctx: EntityContext) => void;
    /** Shows what its skills cost. */
    vessel?: VesselDef;

    team: Team;
    /** On the side of the players, but none of them: it gets no loot, and nothing waits for it. */
    unplayed?: boolean;
    /** What it can wear. Those without one carry nothing. */
    body?: BodyDef;
    /** What it wears from the start, as keys into `Content.items`. */
    wears?: readonly string[];
    /** What is in its loot queue from the start, see `lootQueue.ts`. What its body can't wear is left out. */
    firstLoot?: readonly ItemRecipe[];
    radius: number;
    /** Units per second. */
    moveSpeed: number;
    /** How quickly it gets going, in units per second squared. */
    acceleration: number;
    /** The same for stopping, slowing down and turning. As its `acceleration`, if missing. */
    braking?: number;
    /**
     * How quickly it turns to face where it aims, in radians per second. It only starts a skill once
     * it faces where the skill goes, unless the skill `hitsAllAround`. Without this, it faces there
     * at once. Someone heavy gathers way first, see `HeavyTurn`.
     */
    turnSpeed?: number | HeavyTurn;
    maxHealth: number;
    /** What it has before it wears anything, such as a chance of critical hits. */
    stats?: StatLine;
    /** What its damage is made of as far as its items say nothing. Physical if missing. */
    types?: DamageMix;
    /** Keys into `Content.skills`. Input refers to them by position in this list. */
    skills: readonly SkillName[];
    /**
     * The levels at which some of its skills open, by key into `Content.skills`. It can use the
     * others from the start.
     */
    opensAt?: Readonly<Partial<Record<SkillName, number>>>;
    // Skills with a place of their own, also as keys into `Content.skills`.
    /** The big one that goes with the first. */
    secondary?: SkillName;
    /** Gets out of trouble. Players have their body's. */
    dodge?: SkillName;
    /** Other ways to do that, which its player can choose instead. */
    otherDodges?: readonly SkillName[];
    /** Returns to the town. */
    recall?: SkillName;
    /** The colours of whatever skill has none of its own, such as the dodge of a body that several classes have. */
    theme?: Theme;
    /** How close a player must come to wake it, if it starts out asleep. */
    wakeDistance?: number;
    /** Important enough to show its name and health to everyone nearby. */
    title?: string;
    /**
     * How many of them make a unit, from 1 to 100: always as many, or from the least to the most. 1 if
     * missing.
     */
    unitSize?: number | readonly [least: number, most: number];
    /**
     * What it drops when it dies, as a key into `LootTable.ranks`, if its buffs say less. The
     * experience it gives goes by the same name, see `LevelTable.worth`.
     */
    loot?: string;
    /** Seconds until it returns after dying. Without this, it is removed instead. */
    respawnTime?: number;
    /** Pushes apart from others that also do this, so groups don't stack up on one spot. */
    spreads?: boolean;
    /** Stands in one place for good. If the room places it, nobody can walk through it either. */
    fixed?: boolean;
    /** Pushed and dragged only half as far, never interrupted by it, and slowed less. */
    heavy?: boolean;
    /** The share of a push that moves someone heavy, from 0 to 1. Half if missing. */
    pushedBy?: number;
    /** What pushes wear down, for someone heavy. */
    stamina?: StaminaDef;
    /** Takes hits like anyone else, but never loses health. */
    invulnerable?: boolean;
    /** Loses health like anyone else, but never the last of it. */
    neverDies?: boolean;
    /** What its reactions remember, with the starting values. Plain values only. */
    memory?: Memory;
    /** What it does when something happens to it, see `Reactions`. */
    react?: Reactions<ActorContext<Memory>>;
    /** What it does every tick, which clients replay. */
    replay?: Pick<Replayed, 'update'>;
    /** How many ties it can have out at once, if they are limited. */
    ties?: TieSupply;
    /** The buff it gets from turning on the spot, quickly and always the same way, for long. */
    dizzyFrom?: BuffName;
    /** Decides what to do when no input is given. */
    think?: Think;
    /** The song that it sings now, from what clients know of it and of everyone else. */
    sings?(self: Readonly<Actor>, everyone: readonly Readonly<Actor>[]): Singing | undefined;
}

/** What a body decides about whoever has it. */
type BodyPart = 'radius' | 'moveSpeed' | 'acceleration' | 'braking' | 'maxHealth';

/**
 * What a player can be, whatever their body. Together with a body it makes an `ActorDef`, see
 * `getActorDef`.
 */
export interface ClassDef<Memory extends object = object> extends Omit<
    ActorDef<Memory>,
    BodyPart | 'body' | 'model' | 'dodge'
> {
    /** Keys into `Content.bodies`: those whose animations can carry its skills, the usual one first. */
    bodies: readonly [usual: string, ...others: string[]];
    /** The colours of its model, whichever that is. */
    look?: Pick<ActorModel, 'color' | 'light'>;
}

/** A body that classes can have: what it can wear, and what it is like to be in. */
export interface ClassBodyDef extends BodyDef, Pick<ActorDef, BodyPart | 'dodge'> {
    /** What players see when they choose one. */
    name: string;
    description?: string;
    /** See `ActorModel.height`. */
    height: number;
    /** What each class looks like in it, by gender. One without a model is shown as the female one. */
    models?: Readonly<Record<string, ClassModels>>;
}

/** What someone of any class can turn into, see `forms.ts`: a body, how it looks, and the skills that it has. */
export interface FormDef
    extends
        BodyDef,
        Pick<ActorDef, BodyPart | 'skills' | 'secondary' | 'dodge' | 'recall' | 'opensAt'> {
    name: string;
    model: ActorModel;
    /** Nothing grows on a form: what does is part of whoever turns into it. */
    slots: readonly (SlotDef & { grows?: never })[];
}

export type ClassModels = Readonly<
    { female: ClassModelName } & Partial<Record<Gender, ClassModelName>>
>;
type ClassModelName = PlainActorModel['name'];

export type Think = (
    world: World,
    content: Content,
    actor: Actor,
    ground: Ground,
    /** As if nobody had to wait, if missing. */
    role?: AuctionRole,
) => Wish | undefined;

export interface StaminaDef {
    /** How far it has to be pushed in total, in world units, before it breaks. */
    amount: number;
    regainedPerSecond: number;
    /** Key into `Content.buffs`, for what it gets when it breaks. It also stops what it is doing. */
    broken: BuffName;
}

/** The numbers of a skill, by name. */
export type SkillValues = Readonly<Record<string, number>>;

/** Straight on, for as long as the skill recovers, unless it says for how long. */
export interface DashDef<Values extends SkillValues = SkillValues> {
    by: 'dash';
    /** In units per second. Clients replay it to predict movement, so go only by what is passed in. */
    speed(seconds: number, values: Values): number;
    /**
     * What bends it, in radians per second. By `aim`, the user turns towards their aim, as quickly at
     * any angle, and dashes where they face. By `moving`, they go on facing their aim, and dash
     * where they set off to: moving sideways to that bends it, less at other angles and not at all
     * straight back. With `none`, they dash where they face, and can't turn.
     */
    steering: { by: 'moving' | 'aim'; speed: number } | 'none';
    /**
     * Only a step on the way: it takes so many seconds, and then its user walks on as the skill lets them. They stay
     * where they are if their aim is closer than `leastAim` as it takes effect. It has no steering. With more Area of Effect
     * it goes as many times as far as its skill gets longer.
     */
    step?: { seconds: number; leastAim: number };
}

/**
 * Back to where the user got a buff that `remembersPlace`, evenly over the recovery. They go on facing
 * their aim.
 */
export interface ReturnDef {
    by: 'return';
    /** Key into `Content.buffs`. */
    to: BuffName;
}

/**
 * Over anything that isn't tall, for as long as the skill recovers. Where they land is settled as they set off,
 * and kept free for them, see `findLanding`. They go on facing their aim.
 */
export interface LeapDef {
    by: 'leap';
    /** How far, if there is room there. */
    distance: number;
}

/**
 * What players use a skill for, in the order that they are listed:
 * - `basic` builds up their resource.
 * - `secondary` spends it, as often as it lasts.
 * - `offense` deals damage and has a cooldown.
 * - `support` heals or protects.
 * - `movement` dodges.
 * - `utility` is anything else.
 */
export const SKILL_CATEGORIES = [
    'basic',
    'secondary',
    'offense',
    'support',
    'movement',
    'utility',
] as const;
export type SkillCategory = (typeof SKILL_CATEGORIES)[number];

/** What a weapon does with one use of a skill: one of its usual attacks, or a slower one that deals more. */
export type AttackKind = 'light' | 'heavy';

/** Everything about a skill, in one place. The simulation only uses the rules. */
export interface SkillDef<Values extends SkillValues = SkillValues> {
    // What players see.
    name?: string;
    /**
     * Gets the same numbers as the rules, so the two can't differ, and the weapon that it is used with, if any. A new line
     * starts a paragraph.
     */
    description?(values: Values, weapon?: WeaponDef): string;
    icon?: IconPath;
    /** Of its own type. When it takes another from the user's mix, it takes that type's theme. */
    theme?: Theme;
    vfx?: SkillVfx;

    // The rules.
    /**
     * The tag of the weapon it takes, see `getItemTags`, such as `melee` or its kind, or what that strikes with, see
     * `WeaponKindDef.strikes`. Bare hands count as melee. It only uses the weapons that have the tag, and can't be used without any.
     */
    needs?: string;
    /**
     * Skills that take its place in the slot when the user's weapon has what they need and not what
     * this one does, see `getSkillIn`. They share its cooldown and the level at which it opens, so
     * classes list only this one.
     */
    variations?: readonly SkillName[];
    /**
     * How it uses two weapons. `inTurn` is one after the other, each as fast as it is itself. `double` is both at the
     * same moment, as two attacks, each with the variation of the skill that fits it. `combined` is one attack of
     * the main hand with the damage and the types of both. Without it, they take turns at their average speed.
     */
    twoWeapons?: 'inTurn' | 'double' | 'combined';
    /**
     * Values that are shares of a power rather than numbers of their own: with `{ damage: 'attack' }`,
     * a damage of 1.2 deals 120% of attack damage. The code and the description see what they come
     * to. With any that go by weapons, the skill is also as fast as those are, see `usesWeapons`.
     */
    scales?: Readonly<Partial<Record<keyof Values & string, SkillPower>>>;
    /**
     * Shares of powers that values grow by on top of what they are: with `{ damage: { spell: 0.4 } }`, 40%
     * of spell power is added to the damage, whatever it `scales` with. Of a plain number, such as a radius,
     * it is that many units for each point of the power.
     */
    adds?: Readonly<
        Partial<Record<keyof Values & string, Readonly<Partial<Record<Power, number>>>>>
    >;
    /** A type of its own, rather than what the user's items make of it. */
    damageType?: DamageType;
    /**
     * Seconds before it takes effect. The user can't turn during this, so it can be dodged, unless
     * it `followsAim` or `tracks`.
     */
    windup: number;
    /** Goes by where the user aims when it takes effect, rather than when it began. */
    followsAim?: boolean;
    /**
     * The user goes on turning towards the one whom they chose for it, slowly, until it lands. Its area and whatever it
     * lets go turn along, but the spot aimed at stays. For attacks of monsters, see `aiming.ts`.
     */
    tracks?: TrackingDef;
    /** Where a player finds it among the skills of their class. */
    category?: SkillCategory;
    /**
     * Whether it is still undecided if it stays, and as what. It works like any other, and only lies in a pile of its own at
     * the end of that list, so that the categories show what a class really has.
     */
    isUnfinished?: true;
    /** Seconds after it takes effect before the user can act again. */
    recovery: number;
    /**
     * Seconds after it takes effect before it can be used again. If interrupted, it costs nothing. With
     * charges, it can be used that often first, and they come back one by one. `backOnMiss` is the share of it, from
     * 0 to 1, that comes back once all of the use is over and it has neither hit nor healed anyone. Only the server
     * knows about that.
     */
    cooldown?: number | { seconds: number; charges?: number; backOnMiss?: number };
    /** Multiplies the user's move speed for the whole skill. */
    moveFactor: number;
    /** Which attack of a weapon it is, for skills that attack with whatever is in hand. */
    attack?: AttackKind;
    /** Players take a short step into it, or back from the kick of a gun, unless it carries them, see `strikeSteps.ts`. */
    steps?: 'in' | 'back';
    area: SkillArea;
    /** Monsters only use it on someone further away than this, in world units. */
    leastDistance?: number;
    /**
     * Its area is all around the user rather than aimed, so someone who turns slowly starts it
     * whichever way they face, and doesn't turn for it.
     */
    hitsAllAround?: boolean;
    /** Points it where the user is moving, unless they stand still. Otherwise it goes by their aim. */
    aimBy?: 'movement';
    /** Carries the user along once it takes effect, instead of letting them walk and turn. */
    carries?: DashDef<Values> | LeapDef | ReturnDef;
    /** Attacks on an area miss the user for this many seconds after it takes effect. */
    dodges?: number;
    /**
     * Goes on after the recovery for as long as its key is held and `pay` agrees, which is asked
     * first thing and then every so many seconds. Clients replay it.
     */
    channel?: { every: number; pay(self: SelfContext): boolean };
    /** Can start in the middle of another skill, and ends that one. */
    interrupts?: boolean;
    /** Available to the code as `ctx.values`. */
    values?: Values;
    /**
     * What it deals in all to someone who stands where it goes, if that isn't just its `damage` once, such as for
     * several shots. For what an attack of a monster costs, see `getAttackPrice`.
     */
    dealsInAll?(values: Values): number;
    /**
     * Those it is for see where it lands in time to get away. So it may hurt a lot, and most of it is never dealt,
     * see `BuffDef.warnedDealt` and `AuctionDef.warnedCost`.
     */
    isWarned?: boolean;
    /** Moving or being hit during the wind-up stops it. */
    interruptible?: boolean;
    /** Whether the user has what it takes, apart from the cooldown. Clients replay it. */
    canUse?(self: Pick<SelfContext, 'stacksOf'>): boolean;
    /** How close the user is to having what it takes, from 0 to 1, which its button shows. */
    getReadiness?(self: Pick<SelfContext, 'stacksOf'>): number;
    /** Whether now is a good moment for it, which lights up its button. */
    shines?(self: Pick<SelfContext, 'stacksOf'> & Pick<MomentContext, 'healthLeft'>): boolean;
    /** What using it does to the user's own buffs. Clients replay it, unlike `execute`. */
    changeSelf?(self: SelfContext): void;
    /**
     * Area of Effect that only this skill gets, as a share on top of its user's own, by its values and by what they had just
     * before using it.
     */
    growsBy?(values: Values, self: Pick<SelfContext, 'stacksOf'>): number;
    /** The part of the usual way that it pushes anyone, and that hits of its attacks knock them, see `knocks.ts`. */
    knockback?: number;
    /**
     * What it fires if that is more than one shot, by the same as `growsBy` and by the weapon it is used with, if any.
     * Its effect shows as many.
     */
    fanBy?(values: Values, self: Pick<SelfContext, 'stacksOf'>, weapon: WeaponDef | undefined): Fan;
    /** Used instead of this one, from the same slot, while the user has this many stacks of a buff. */
    followUp?: { skill: SkillName; buff: BuffName; stacks: number };
    /** What it does, once the wind-up ends. May be async to act over time. */
    execute(ctx: SkillContext<Values>): void | Promise<void>;
    /** Keeps `execute` going if the user dies. Otherwise it stops at whatever it is awaiting. */
    outlivesUser?: boolean;
}

/** Keeps adding one kind of actor along the room's edges. */
export interface SpawnerDef {
    kind: string;
    /** Seconds between spawns. */
    interval: number;
    /** How many may be alive at once. */
    limit: number;
    /** Never spawns closer than this to a player, if the room allows it. */
    minDistance: number;
}

type ByGender = Partial<Record<Gender, ActorDef>>;
/** What was put together from each class and body, which is asked for all the time. */
const composed = new WeakMap<ClassDef, WeakMap<ClassBodyDef, ByGender>>();

function composeActorDef(
    kind: string,
    classDef: ClassDef,
    body: ClassBodyDef,
    gender: Gender,
): ActorDef {
    const known = composed.get(classDef)?.get(body)?.[gender];
    if (known) return known;
    const { look = { color: 0xffffff } } = classDef;
    const { radius, moveSpeed, acceleration, braking, maxHealth, height, models, dodge } = body;
    const model = models?.[kind]?.[gender] ?? models?.[kind]?.female;
    const def: ActorDef = {
        ...classDef,
        ...{ body, radius, moveSpeed, acceleration, maxHealth },
        ...(braking !== undefined && { braking }),
        ...(dodge !== undefined && { dodge }),
        ...(model !== undefined && { model: { ...look, name: model, height } }),
    };
    const byBody = composed.get(classDef) ?? new WeakMap<ClassBodyDef, ByGender>();
    composed.set(classDef, byBody);
    byBody.set(body, { ...byBody.get(body), [gender]: def });
    return def;
}

/** Every body there is: those that classes can have, those of forms, and those that belong to one kind of actor. */
export const listAllBodies = ({ actors, bodies = {}, forms = {} }: Content): BodyDef[] => [
    ...Object.values(bodies),
    ...Object.values(forms),
    ...Object.values(actors).flatMap(({ body }) => body ?? []),
];

/** The body that those of a class have unless told otherwise. Undefined for any other kind. */
export const getUsualBody = (content: Content, kind: string): string | undefined =>
    content.classes?.[kind]?.bodies[0];

/** The definition of an actor, or undefined if the game doesn't have its kind or its body. */
function findActorDef(
    content: Content,
    { kind, body, gender = 'female' }: ActorIdentity,
): ActorDef | undefined {
    const own = content.actors[kind];
    if (own) return own;
    const classDef = content.classes?.[kind];
    const bodyDef = classDef && content.bodies?.[body ?? classDef.bodies[0]];
    return bodyDef && composeActorDef(kind, classDef, bodyDef, gender);
}

/** Everything about an actor: for a player, their class and their body in one, or what they turned into. */
export function getActorDef(content: Content, actor: ActorIdentity): ActorDef {
    const own = getOwnDef(content, actor);
    const name = getFormName(content, actor);
    if (name === undefined) return own;
    const form = content.forms?.[name];
    if (!form) throw new Error(`Unknown form: ${name}`);
    return transform(own, form);
}

/** What they are when they are themselves, whatever they turned into. */
export function getOwnDef(content: Content, actor: ActorIdentity): ActorDef {
    const def = findActorDef(content, actor);
    if (!def)
        throw new Error(
            `Unknown actor kind: ${actor.kind}${actor.body === undefined ? '' : ` with the body ${actor.body}`}`,
        );
    return def;
}

/** Whether someone has any slot that takes an item, when they are themselves. */
export function canEverWear(content: Content, who: ActorIdentity, def: ItemDef): boolean {
    return getOwnDef(content, who).body?.slots.some((slot) => fitsSlot(def, slot)) ?? false;
}

/**
 * For where there is no actor, such as before one is spawned. For a class, this has its usual body.
 * Who is there may have another, see `getActorDef`.
 */
export const getActorDefOfKind = (content: Content, kind: string): ActorDef =>
    getActorDef(content, { kind });

/** The same, or undefined if the game doesn't have this kind. */
export const findActorDefOfKind = (content: Content, kind: string): ActorDef | undefined =>
    findActorDef(content, { kind });

/** The kinds that players can be: every class, and actors that are played without being one. */
export const listPlayerKinds = ({ classes = {}, actors }: Content): string[] => [
    ...Object.keys(classes),
    ...Object.keys(actors).filter(
        (kind) => actors[kind]?.team === 'players' && !actors[kind].unplayed,
    ),
];

export function getBuffDef(content: Content, buff: BuffName): BuffDef {
    const def = content.buffs?.[buff];
    if (!def) throw new Error(`Unknown buff: ${buff}`);
    return def;
}

export function getSkillDef(content: Content, skill: SkillName): SkillDef {
    const def = content.skills[skill];
    if (!def) throw new Error(`Unknown skill: ${skill}`);
    return def;
}
