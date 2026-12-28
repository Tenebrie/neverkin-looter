import type { Hum } from './ambiences.ts';
import type { Content } from './content.ts';
import { findActorDefOfKind } from './content.ts';
import type { LevelRange } from './collection.ts';
import type { Item, ItemDef } from './items.ts';
import type { GroundRect, Model, StillModel } from './models.ts';
import type { NewItem } from './loot.ts';
import type { Rift, RiftChoice } from './rift.ts';
import type { TreatDef } from './treats.ts';
import type { EntityVfx } from './vfx.ts';
import type { Actor, Vec2, World } from './world.ts';

/**
 * Anything in the world that can appear or disappear. Players hear about it from the server. Those
 * that move, fight or have health are actors, which are entities too.
 */
export interface Entity {
    /** Never used again for something else. */
    readonly id: number;
    /** Key into `Content.entities`, or into `Content.actors` for an actor. */
    kind: string;
    position: Vec2;
    /** As for props. Actors have a `facing` instead. */
    turn?: number;
}

/** Static scenery. It is part of the map, so it never changes, and it has no code. */
export interface Prop {
    /** Key into `Content.props`. */
    readonly kind: string;
    readonly position: Readonly<Vec2>;
    /**
     * Around the up axis, in radians, on top of its model's own: counterclockwise as seen from above,
     * so a quarter turn takes its front from the south to the east. Everything that is placed turns
     * this way, and so do decks and solid rectangles. `Actor.facing` goes the other way round.
     */
    readonly turn?: number;
    /** How many times larger it is than it was made, with what is solid of it. 1 unless told. */
    readonly scale?: number;
}

/** Where something is going to be. */
export interface Placement {
    kind: string;
    position: Vec2;
    /** As for props. */
    turn?: number;
}

/** What using or touching an entity can see and do. */
export interface EntityContext {
    /** The one being used or touched. */
    readonly entity: Readonly<Entity>;
    /** Whoever uses or touches it. */
    readonly user: Readonly<Actor>;
    readonly rift: Rift | null;
    /** The `value` of what the player picked from its `controls`, if they were asked. */
    readonly choice: number | undefined;
    /** The `value` of the one of its `difficulties` that they picked with it, if any. */
    readonly difficulty: string | undefined;
    /**
     * Makes items, of these kinds as keys into `Content.items` or as rolled, and drops them around
     * the entity for the user.
     */
    dropItems(items: readonly NewItem[]): void;
    /** Drops what a rank in `LootTable.ranks` gives around the entity, for the players in the rift. */
    dropLoot(rank: string): void;
    /** Puts an entity of another kind in its place, such as an opened chest. */
    replaceWith(kind: string): void;
    /**
     * At a level that is open, which is the one that the user is offered unless told, and one of
     * `RiftDef.difficulties`, which is the first unless told. Does nothing for any other.
     */
    openRift(level?: number, difficulty?: string): void;
    /** Closes it at once if nobody is inside. Otherwise it waits a moment. */
    closeRift(): void;
    /** Changes one's mind about closing it. */
    keepRift(): void;
    /** Takes the player into the rift, to where they left it. */
    enterRift(): void;
    /** Takes the player to the town. */
    goHome(): void;
}

/** What a level gives to whoever asks, next to what is usual for them. */
export interface LevelWorth {
    /** What to show next to the level itself, such as "+20%". Nothing where it is as usual. */
    short?: string;
    text: string;
    is: 'more' | 'usual' | 'less';
}

/** Some of the levels that an entity can be used at, for the player to choose one. */
export interface EntityTier {
    label: string;
    /** What of the collection is shown with it, as in `CollectionDef.tiers`. */
    collects: LevelRange;
    /** From the lowest. */
    levels: readonly {
        /** Tells them apart, see `EntityContext.choice`. */
        value: number;
        /** What choosing it does, such as "Open rift 5". */
        does: string;
        /** What else to know about it, or that for each of the `difficulties`, by their `value`. */
        note: string | Readonly<Record<string, string>>;
        /** What it is worth to whoever asks, if that differs between levels. */
        worth?: LevelWorth;
        isOpen: boolean;
    }[];
    /** What opens the first of them that isn't open yet, if there is one. */
    opensBy?: string;
}

/** How hard something can be, for the player to choose one next to the level. */
export interface EntityDifficulty {
    /** Tells them apart, see `EntityContext.difficulty`. */
    value: string;
    label: string;
    /** What to know about it, whatever the level. */
    note: string;
}

/** What the interface shows of an entity before the player uses it. Using it is one button in each. */
export type EntityControls =
    | {
          readonly asks: 'level';
          /** The usual one first. Nothing to choose, if missing. */
          readonly difficulties?: readonly EntityDifficulty[];
          readonly tiers: readonly EntityTier[];
          /** The `value` of the open level that is chosen to begin with. */
          readonly start: number;
      }
    | {
          readonly asks: 'once';
          /** What it is about, such as the rift that is open, and how that is doing. */
          readonly title: string;
          readonly note: string;
          readonly does: string;
          /** See `EntityContext.choice`. */
          readonly value: number;
      };

/**
 * A screen that something in the world can open. The client knows what is on it. `shop` is a key of
 * `TradeTable.shops`.
 */
export type Screen =
    | { readonly opens: 'cards' }
    | { readonly opens: 'locker' }
    | { readonly opens: 'collection' }
    | { readonly opens: 'shop'; readonly shop: string };

/** What someone does for the player who talks to them. */
export type Offer = { readonly label: string } & Exclude<Screen, { opens: 'cards' }>;

/** The days of the week, in the order of `Date.getDay`. */
export const WEEKDAYS = [
    'sunday',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** What one can say to someone only for the fun of it. It gets an answer, which may be another one
 * on each day where the player is, or a game of cards. */
export type SmallTalk = { readonly label: string } & (
    | Extract<Screen, { opens: 'cards' }>
    | { readonly answers: string | Readonly<Record<Weekday, string>> }
);

/** What a shopkeeper thinks of things on the ground, see `stickyFingers.ts`. */
export interface DropOpinion {
    /** What they say as they take one. */
    readonly takes: string;
    /** What they would never take, and may complain about with one of these. What they love is never among it. */
    readonly scorns: (def: ItemDef, item: Item) => boolean;
    readonly complaints: readonly [string, ...string[]];
}

/** Someone to talk to. The interface adds a way to say goodbye. */
export interface Talk {
    readonly name: string;
    /** What they say first. */
    readonly greeting: string;
    /** What they say instead while they wear something that the player sold them. */
    readonly showsOff?: string;
    /** What they make of what a player drops in front of them. Nothing, if missing. */
    readonly drops?: DropOpinion;
    readonly smallTalk?: readonly SmallTalk[];
    readonly offers: readonly Offer[];
}

/** What any entity can have, whether it is an actor or not. */
export interface AnyEntityDef {
    model?: Model;
    vfx?: EntityVfx;
    /** How far from its middle a player may be to use or touch it. */
    reach?: number;
    /** What pressing the interaction key would do now. Undefined if nothing. */
    prompt?: (rift: Rift | null) => string | undefined;
    /** What the player is asked before using it now. */
    controls?: (rift: Rift | null, choice: RiftChoice) => EntityControls;
    /** What a click does is plain to see, so that the pointer on it brings its outline but no words. */
    isPlain?: true;
    /**
     * What pressing the interaction key next to it does: something in the world, or it talks to that player
     * alone, which the world never hears of. Those who talk need no `prompt`.
     */
    interact?: ((ctx: EntityContext) => void) | Talk;
    /**
     * What happens when a player walks into its reach. Walks to somewhere else keep out of it. Or where players
     * are only noticed, which is told to everyone as using it is, to be seen and heard.
     */
    touch?: ((ctx: EntityContext) => void) | { readonly noticesIn: readonly GroundRect[] };
}

/** Everything about a kind of entity that isn't an actor. Those have an `ActorDef`. */
export interface EntityDef extends AnyEntityDef {
    model?: StillModel;
    /** What it sounds like to use it, if anything. */
    sound?: 'chest' | 'tin';
    hum?: Hum;
    /** Something that lies there for whoever comes into its `reach` first, see `treats.ts`. */
    treat?: TreatDef;
    /** The radius of the part that can't be walked through, before its model's scale. */
    solid?: number;
    /**
     * The kind of the entity that works at this one, and can be talked to. The two are one thing to use: from
     * near either of them, and with a click on either. What they say is next to the `controls`.
     */
    mindedBy?: string;
    /** See `PropDef.isTall`. */
    isTall?: boolean;
}

/** Everything about a kind of prop. */
/** What of a prop holds people up, if anything. */
type PropBody =
    | {
          /**
           * The part that can't be walked through: the radius of a circle, or a rectangle around its middle,
           * along x and y as the model was made. It follows the turn of the model and of the prop. What stands on
           * cells of a room is in the way with all of them, unless this is told and leaves room beside it.
           */
          solid?: number | Readonly<{ width: number; depth: number }>;
          /**
           * Nobody can leap over its solid part, and it stops attacks, such as a wall. For whatever is taller than a person,
           * which a test checks. Everything else can be leapt over.
           */
          isTall?: boolean;
          topples?: undefined;
      }
    | {
          /**
           * How far around its middle someone knocks it over, who walks into it or strikes there. It falls away from them and
           * breaks. Only for the eye: the rules don't know of it, and everyone breaks their own.
           */
          topples: number;
          solid?: undefined;
          isTall?: undefined;
      };

export type PropDef = PropBody & {
    model?: StillModel;
    hum?: Hum;
    /**
     * Drawn a little beside its place where its model would reach into the walls of a dungeon. Only
     * for what isn't solid, because the rules don't know about it.
     */
    avoidsWalls?: boolean;
};

/** How many times larger than it was made something is, together with its model's own scale. */
export const getScale = (
    { model }: Pick<PropDef, 'model'>,
    { scale = 1 }: Pick<Prop, 'scale'>,
): number => (model?.scale ?? 1) * scale;

/** How far something that was placed is turned, together with its model's own turn. */
export const getTurn = (
    { model }: Pick<PropDef, 'model'>,
    { turn = 0 }: Pick<Prop, 'turn'>,
): number => (model?.turn ?? 0) + turn;

/** What someone says and offers, if this can be talked to. */
export const getTalk = ({ interact }: AnyEntityDef): Talk | undefined =>
    typeof interact === 'object' ? interact : undefined;

/** What pressing the interaction key would do now, see `AnyEntityDef.prompt`. */
export const getPrompt = (def: AnyEntityDef, rift: Rift | null): string | undefined =>
    getTalk(def) ? 'Talk' : def.prompt?.(rift);

/** Works for actors as well. */
export function getEntityDef(content: Content, kind: string): AnyEntityDef {
    const def = content.entities?.[kind] ?? findActorDefOfKind(content, kind);
    if (!def) throw new Error(`Unknown entity kind: ${kind}`);
    return def;
}

/** Adds an entity that isn't an actor. For those, see `spawnActor`. */
export function spawnEntity(world: World, { kind, position, turn }: Placement): Entity {
    const entity: Entity = {
        ...{ id: world.nextId++, kind, position: { ...position } },
        ...(turn !== undefined && { turn }),
    };
    world.plainEntities = [...world.plainEntities, entity];
    return entity;
}

export function removeEntities(world: World, isGone: (entity: Entity) => boolean): void {
    world.plainEntities = world.plainEntities.filter((entity) => !isGone(entity));
}

/** The closest entity to a player, within its own reach, that does what is asked for. */
export function findEntityInReach(
    content: Content,
    { plainEntities, actors }: Pick<World, 'plainEntities' | 'actors'>,
    { id, position: { x, y } }: Pick<Actor, 'id' | 'position'>,
    isWanted: (def: AnyEntityDef) => boolean,
): { entity: Entity; def: AnyEntityDef } | undefined {
    let best: { entity: Entity; def: AnyEntityDef } | undefined;
    let closest = Infinity;
    const consider = (entity: Entity) => {
        const def = getEntityDef(content, entity.kind);
        if (def.reach === undefined || !isWanted(def)) return;
        const distance = Math.hypot(entity.position.x - x, entity.position.y - y);
        if (distance > def.reach || distance >= closest) return;
        best = { entity, def };
        closest = distance;
    };
    plainEntities.forEach(consider);
    for (const actor of actors) if (actor.id !== id && actor.health > 0) consider(actor);
    return best;
}

/** What has this id, if a player is close enough to use it. */
export function findInReachById(
    content: Content,
    { plainEntities }: Pick<World, 'plainEntities'>,
    { position }: Pick<Actor, 'position'>,
    id: number,
): { entity: Entity; def: AnyEntityDef } | undefined {
    const entity = plainEntities.find((other) => other.id === id);
    const def = entity && getEntityDef(content, entity.kind);
    if (!entity || def?.reach === undefined) return undefined;
    return getDistance(entity.position, position) <= def.reach ? { entity, def } : undefined;
}

/** Whether a point, as seen from what a rectangle belongs to, is in it. */
export const isInRect = ({ at, width, depth }: GroundRect, x: number, y: number): boolean =>
    Math.abs(x - at.x) <= width / 2 && Math.abs(y - at.y) <= depth / 2;

/** What a player has walked into, see `AnyEntityDef.touch`. */
export function findTouched(
    content: Content,
    world: Pick<World, 'plainEntities' | 'actors'>,
    player: Pick<Actor, 'id' | 'position'>,
): { entity: Entity; def: AnyEntityDef } | undefined {
    const inReach = findEntityInReach(
        content,
        world,
        player,
        ({ touch }) => typeof touch === 'function',
    );
    if (inReach) return inReach;
    for (const entity of world.plainEntities) {
        const def = getEntityDef(content, entity.kind);
        if (typeof def.touch !== 'object') continue;
        const [x, y] = [
            player.position.x - entity.position.x,
            player.position.y - entity.position.y,
        ];
        if (def.touch.noticesIn.some((rect) => isInRect(rect, x, y))) return { entity, def };
    }
    return undefined;
}

const isSameScreen = (one: Screen, other: Screen): boolean =>
    one.opens === 'shop'
        ? other.opens === 'shop' && one.shop === other.shop
        : one.opens === other.opens;

/** Whether someone in reach offers this. */
export const isOffered = (
    content: Content,
    world: Pick<World, 'plainEntities' | 'actors'>,
    player: Pick<Actor, 'id' | 'position'>,
    screen: Screen,
): boolean =>
    findEntityInReach(
        content,
        world,
        player,
        (def) =>
            getTalk(def)?.offers.some(
                (offer) => 'opens' in offer && isSameScreen(offer, screen),
            ) === true,
    ) !== undefined;

type PlainEntities = Pick<World, 'plainEntities'>;

const getDistance = (a: Readonly<Vec2>, b: Readonly<Vec2>) => Math.hypot(a.x - b.x, a.y - b.y);

/** Who works at this, see `EntityDef.mindedBy`. The closest, if there are several of their kind. */
export function findMinder(
    content: Content,
    { plainEntities }: PlainEntities,
    { kind, position }: Entity,
): Entity | undefined {
    const mindedBy = content.entities?.[kind]?.mindedBy;
    if (mindedBy === undefined) return undefined;
    return plainEntities
        .filter((other) => other.kind === mindedBy)
        .reduce<Entity | undefined>(
            (best, other) =>
                best &&
                getDistance(best.position, position) <= getDistance(other.position, position)
                    ? best
                    : other,
            undefined,
        );
}

/** What someone works at, or the entity itself: what a click on it uses. */
export const findMinded = (content: Content, world: PlainEntities, entity: Entity): Entity =>
    world.plainEntities.find((other) => findMinder(content, world, other)?.id === entity.id) ??
    entity;

/**
 * Whether a click uses it: people and what they work at, and outside of fights all that the interaction key does. In a
 * fight, a click next to a chest is meant for an opponent.
 */
export function isClickable(content: Content, kind: string, isInFight = false): boolean {
    const def = getEntityDef(content, kind);
    if (content.entities?.[kind]?.mindedBy !== undefined || getTalk(def) !== undefined) return true;
    return !isInFight && typeof def.interact === 'function';
}

/**
 * What the interaction key uses here: the closest thing that does something, or without one, the closest
 * person to talk to. Someone who works next to a thing never gets in its way. What someone minds is as close
 * as they are.
 */
export function findUsable(
    content: Content,
    world: Pick<World, 'plainEntities' | 'actors'>,
    player: Pick<Actor, 'id' | 'position'>,
): { entity: Entity; def: AnyEntityDef } | undefined {
    const doesSomething = ({ interact }: AnyEntityDef) => typeof interact === 'function';
    const thing = findEntityInReach(content, world, player, doesSomething);
    const person = findEntityInReach(content, world, player, (def) => getTalk(def) !== undefined);
    const minded = person && findMinded(content, world, person.entity);
    if (!person || !minded || minded === person.entity) return thing ?? person;
    const isThingCloser =
        thing &&
        getDistance(thing.entity.position, player.position) <=
            getDistance(person.entity.position, player.position);
    return isThingCloser ? thing : { entity: minded, def: getEntityDef(content, minded.kind) };
}
