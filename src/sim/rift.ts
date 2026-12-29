import type { TierOdds } from './affixes.ts';
import type { Ambience } from './ambiences.ts';
import type { BuffName } from './names.ts';
import { getMaxHealth, getRadius } from './actorStats.ts';
import type { Combat } from './combat.ts';
import { asItIs } from './healing.ts';
import { toTicks } from './config.ts';
import type { Content } from './content.ts';
import { getActorDef, isPlayer } from './content.ts';
import type { Dungeon } from './dungeon.ts';
import { endRefunds } from './accounts.ts';
import { isInside } from './dungeon.ts';
import type { SimEvent } from './events.ts';
import type { Entity, EntityContext, Placement, Prop } from './entities.ts';
import {
    findTouched,
    findInReachById,
    findUsable,
    removeEntities,
    spawnEntity,
} from './entities.ts';
import type { Ground } from './ground.ts';
import { getLevel } from './levels.ts';
import type { Loot } from './loot.ts';
import type { MonsterDrops } from './monsterDrops.ts';
import { letGo } from './carrying.ts';
import { dismount, findRiders } from './riding.ts';
import type { Pen } from './pens.ts';
import { createPens } from './pens.ts';
import { refresh } from './actorFields.ts';
import type { Rng } from './rng.ts';
import { getRandomInt } from './rng.ts';
import type { Actor, Traits, Vec2, World } from './world.ts';
import { spawnActor } from './world.ts';

/** The one open dungeon. Never changed, only replaced, so it is easy to tell when to send it. */
export interface Rift extends RiftStatus {
    // The map, which stays the same for as long as the rift exists.
    readonly dungeon: Dungeon;
    readonly props: readonly Prop[];
    /** Chosen by whoever opened it. 1 if missing, as in worlds saved before it could be. */
    readonly level?: number;
    /** Chosen with it, as a key into `RiftDef.difficulties`. The first of them if missing. */
    readonly difficulty?: string;
    /** How it looks, as a key into `Content.tilesets`. The first of them if missing. */
    readonly tileset?: string;
    /** What colours it leans towards, as a key into `TilesetDef.moods`. The first of them if missing. */
    readonly mood?: string;
    /** Its boss by id, and where that lives. Filled in for worlds saved before it was kept. */
    readonly boss?: { readonly id: number; readonly home: Readonly<Vec2> };
    /** Where the way home is in one without a boss. */
    readonly exit?: Readonly<Vec2>;
    /** The id of the portal to it in the town. Filled in like `boss`. */
    readonly portal?: number;
    /**
     * It is for trying fights out, in pens around a safe middle, see `pens.ts`. Nothing there gives anything, dying
     * costs nothing, and the town doesn't know of it.
     */
    readonly training?: { readonly pens: readonly Pen[] };
}

/** The parts of a rift that stay the same for as long as it exists. */
export const getRiftBase = ({
    dungeon,
    props,
    level,
    difficulty,
    tileset,
    mood,
    boss,
    exit,
    portal,
    training,
}: Rift): Omit<Rift, keyof RiftStatus> => ({
    dungeon,
    props,
    ...(level !== undefined && { level }),
    ...(difficulty !== undefined && { difficulty }),
    ...(tileset !== undefined && { tileset }),
    ...(mood !== undefined && { mood }),
    ...(boss && { boss }),
    ...(exit && { exit }),
    ...(portal !== undefined && { portal }),
    ...(training && { training }),
});

/** The rift as the town knows it: one for training is none. */
export const getOpenRift = ({ rift }: Pick<World, 'rift'>): Rift | null =>
    rift?.training ? null : rift;

/** Whether someone is where fights are only tried out, see `Rift.training`. */
export const isTraining = (
    { rift }: Pick<World, 'rift'>,
    { position }: Pick<Actor, 'position'>,
): boolean => rift?.training !== undefined && isInside(rift.dungeon, position);

/** How far along a rift is. */
export interface RiftStatus {
    /** The tick at which it was opened. */
    readonly openedAt: number;
    /** The tick at which its boss died. */
    readonly completedAt?: number;
    /** The tick at which it closes, if someone has asked for that. */
    readonly closesAt?: number;
}

export const getRiftStatus = ({ openedAt, completedAt, closesAt }: Rift): RiftStatus => ({
    openedAt,
    ...(completedAt !== undefined && { completedAt }),
    ...(closesAt !== undefined && { closesAt }),
});

export type PlacedMonster = Placement & Traits;

/** Where a boss is to be beaten, before the way home opens, or only the way home, which is open from the start. */
export type RiftEnd = { boss: PlacedMonster; exit?: undefined } | { boss?: undefined; exit: Vec2 };

/** A freshly generated rift. */
export type RiftPlan = RiftEnd & {
    dungeon: Dungeon;
    props: Prop[];
    /** Members of a unit share the id of `unit`, which only has to be unique in this plan. */
    monsters: PlacedMonster[];
    /** What else is there, such as chests. */
    entities?: Placement[];
    /** See `Rift.tileset`. */
    tileset?: string;
};

/** Which place a rift is going to be in. */
export interface PlaceWish {
    /** Those that rifts were in, each once and the latest last, see `World.riftPlaces`. */
    seen: readonly string[];
    /** The one that somebody asked for, if they did. */
    asked?: string | undefined;
}

/** How hard a rift can be besides its level. What it does to monsters is up to `RiftDef.getCrowdBuffs`. */
export interface RiftDifficulty {
    name: string;
    /** What to know about it, whatever the level. */
    text: string;
    /** For the affixes of what monsters and chests drop there. */
    tierOdds: TierOdds;
}

/** Places for trying fights out, see `Rift.training`. */
export interface TrainingDef {
    /** What it sounds like, whatever its tileset does. Nothing, unless set. */
    ambience?: Ambience;
    /** One with this tileset, with nobody in it yet. The same each time. */
    build: (tileset: string) => { dungeon: Dungeon; props: Prop[]; pens: Pen[] };
    /** Who lives in a pen of a place that was built. `last` are those who lived there before, if anyone did. */
    rollPack: (
        rng: Rng,
        pen: Pen,
        rift: Pick<Rift, 'dungeon' | 'tileset' | 'level' | 'difficulty'>,
        players: number,
        last?: readonly PlacedMonster[],
    ) => PlacedMonster[];
}

export interface RiftDef {
    /**
     * `players` is how many there are, so that it can be harder for more of them. `level` is
     * how hard it was opened at, which decides who lives there and how strong they are. 1 if
     * missing. `difficulty` only decides how strong they are, and is the first if missing.
     */
    generate: (
        rng: Rng,
        players: number,
        level?: number,
        wish?: PlaceWish,
        difficulty?: string,
    ) => RiftPlan;
    /** An entity that stands in the town while the rift is open. */
    portal: Placement;
    /** Where players arrive in the town. */
    arrival: Vec2;
    /** The kind of entity that appears where the boss lived, once it is dead. */
    exit: string;
    /** What everyone is told once the boss of a rift with this tileset is dead. */
    getVictory?: (tileset: string | undefined) => string;
    /** Seconds that players inside have left when someone closes it. */
    closeDelay: number;
    /**
     * The highest level there is, and how many above the highest one completed can be opened, which is only the
     * next if missing. `completed` is the one that counts as completed from the start, such as for trying things
     * out. There is only one level if all of this is missing.
     */
    levels?: { highest: number; ahead?: number; completed?: number };
    /** What rifts can be opened at, at any level. The first is the usual one. Without them, all are alike. */
    difficulties?: Readonly<Record<string, RiftDifficulty>>;
    /** The buffs of everyone who lives in a rift of this level and difficulty, with this many players. */
    getCrowdBuffs?: (
        players: number,
        level: number,
        difficulty?: string,
    ) => Readonly<Record<BuffName, number>>;
    training?: TrainingDef;
}

type Difficulties = RiftDef['difficulties'];

/** The key of the usual difficulty, if there are any. */
const getUsualDifficulty = (difficulties: Difficulties = {}): string | undefined =>
    Object.keys(difficulties)[0];

/** The difficulty of a rift, with its key. Undefined if there are none. */
export function getDifficulty(
    { difficulties = {} }: Pick<RiftDef, 'difficulties'>,
    { difficulty }: Pick<Rift, 'difficulty'>,
): { key: string; def: RiftDifficulty } | undefined {
    const isKnown = difficulty !== undefined && Object.hasOwn(difficulties, difficulty);
    const key = isKnown ? difficulty : getUsualDifficulty(difficulties);
    const def = key === undefined ? undefined : difficulties[key];
    return key !== undefined && def ? { key, def } : undefined;
}

/** The name of the difficulty of a rift where it is worth saying. Undefined for the usual one. */
export function getSpecialDifficulty(
    def: Pick<RiftDef, 'difficulties'>,
    rift: Pick<Rift, 'difficulty'>,
): string | undefined {
    const found = getDifficulty(def, rift);
    return found?.key === getUsualDifficulty(def.difficulties) ? undefined : found?.def.name;
}

type RiftProgress = Pick<World, 'completedRiftLevel'>;

const getHighestRiftLevel = ({ rift }: Pick<Content, 'rift'>): number => rift?.levels?.highest ?? 1;

/** The highest level whose boss was beaten, or 0. */
export const getCompletedRiftLevel = (
    content: Pick<Content, 'rift'>,
    { completedRiftLevel = 0 }: RiftProgress,
): number =>
    Math.min(
        getHighestRiftLevel(content),
        Math.max(content.rift?.levels?.completed ?? 0, completedRiftLevel),
    );

/** The level after the highest completed one, if there is one, which is what shops go by. */
export const getNextRiftLevel = (content: Pick<Content, 'rift'>, world: RiftProgress): number =>
    Math.min(getHighestRiftLevel(content), getCompletedRiftLevel(content, world) + 1);

/** The highest level that rifts can be opened at now. */
export const getOpenRiftLevel = (content: Pick<Content, 'rift'>, world: RiftProgress): number =>
    Math.min(
        getHighestRiftLevel(content),
        getCompletedRiftLevel(content, world) + (content.rift?.levels?.ahead ?? 1),
    );

/** The level that someone is offered first: their own, or else the closest to it that is open. */
export const getOfferedRiftLevel = (
    content: Pick<Content, 'rift' | 'levels'>,
    world: RiftProgress,
    who: Pick<Actor, 'experience'>,
): number => Math.min(getLevel(content, who), getOpenRiftLevel(content, world));

/** What someone can choose from who is about to open a rift. */
export interface RiftChoice {
    /** The highest level that is open. */
    readonly open: number;
    /** See `getOfferedRiftLevel`. */
    readonly offered: number;
    /** Their own. */
    readonly level: number;
}

export const getRiftChoice = (
    content: Pick<Content, 'rift' | 'levels'>,
    world: RiftProgress,
    who: Pick<Actor, 'experience'>,
): RiftChoice => ({
    open: getOpenRiftLevel(content, world),
    offered: getOfferedRiftLevel(content, world, who),
    level: getLevel(content, who),
});

/** Where players are when there is nowhere else. */
export const HOME: Readonly<Vec2> = { x: 0, y: 0 };

/** Puts the monsters of one plan in the world, asleep, with ids of their own for their units. */
export function createMonsterPlacer(
    world: World,
    content: Content,
): (monster: PlacedMonster) => Actor {
    const unitIds = new Map<number, number>();
    return (monster) => {
        const { kind, position, unit } = monster;
        if (unit && !unitIds.has(unit.id)) unitIds.set(unit.id, world.nextId++);
        const actor = spawnActor(world, content, kind, position, {
            ...monster,
            ...(unit && { unit: { ...unit, id: unitIds.get(unit.id) ?? unit.id } }),
        });
        actor.asleep = true;
        return actor;
    };
}

/** What a player chose when using something, as in `EntityContext`. */
type UseWish = Partial<Pick<EntityContext, 'choice' | 'difficulty'>>;

/** What a rift is to be like besides its level. */
export interface OpeningWish extends Pick<PlaceWish, 'asked'> {
    /** One of the moods of its place, see `Rift.mood`. Any if missing, or if that place doesn't have it. */
    mood?: string | undefined;
    /** One of `RiftDef.difficulties`, which is the first if missing. */
    difficulty?: string | undefined;
}

export type Rifts = ReturnType<typeof createRifts>;

/** Opens and closes the rift, and moves players in and out of it. */
export function createRifts(
    content: Content,
    world: World,
    combat: Pick<Combat, 'forget' | 'heal'>,
    emit: (event: SimEvent) => void,
    removeActor: (id: number) => void,
    loot: Pick<Loot, 'drop'>,
    drops: Pick<MonsterDrops, 'give'>,
    groundFor: (world: World) => Ground,
    /** Ends whatever carries someone who is about to be somewhere else. */
    stopCarrying: (actor: Actor) => void,
    /** Called once each time a boss has died, when the next level is open. */
    onCompleted: () => void,
    stopSkills: (isMeant: (user: Actor) => boolean) => void,
) {
    /** What each player is standing in, by id, so a portal only takes those who walk into it. */
    const touching = new Map<number, number>();

    const listPlayers = () => world.actors.filter((actor) => isPlayer(content, actor));
    const isInRift = ({ position }: Actor) =>
        world.rift !== null && isInside(world.rift.dungeon, position);
    const insiders = () => listPlayers().filter(isInRift);

    /** Finds the boss and the portal of a rift that was saved before it knew them. */
    const completeRift = (rift: Rift): Rift => {
        const isBoss = (actor: Actor) =>
            isInRift(actor) && getActorDef(content, actor).title !== undefined;
        const boss = world.actors.find(isBoss);
        const portal = world.plainEntities.find(({ kind }) => kind === content.rift?.portal.kind);
        return {
            ...(boss && { boss: { id: boss.id, home: { ...boss.position } } }),
            ...(portal && { portal: portal.id }),
            ...rift,
        };
    };
    if (world.rift && !world.rift.training) world.rift = completeRift(world.rift);

    /** Entities that appear around players, or that players appear in, don't count as walked into. */
    const getUsedTo = (actor: Actor) => {
        const id = findTouched(content, world, actor)?.entity.id;
        if (id === undefined) touching.delete(actor.id);
        else touching.set(actor.id, id);
    };

    const tellUse = (actor: Actor, { kind, position }: Entity) =>
        emit({ type: 'use', actor: actor.id, kind, position: { ...position } });

    /** Takes along whoever rides on them. A rider who goes on their own gets off for it. */
    const travel = (actor: Actor, to: Vec2, isCarried = false) => {
        if (!isCarried && actor.ridesOn !== undefined) dismount(content, actor);
        for (const rider of findRiders(world.actors, actor)) travel(rider, to, true);
        const from = { ...actor.position };
        // Whatever was about to hit them is far away now.
        combat.forget(actor.id);
        stopCarrying(actor);
        letGo(actor);
        actor.position = { ...to };
        actor.velocity = { x: 0, y: 0 };
        getUsedTo(actor);
        if (isInRift(actor)) endRefunds(world, actor);
        emit({ type: 'travel', actor: actor.id, from, to: { ...to } });
    };

    /** What a rift remembers of its difficulty, which is nothing for the usual one. */
    const nameDifficulty = (difficulty: string | undefined) =>
        difficulty !== undefined &&
        difficulty !== getUsualDifficulty(content.rift?.difficulties) && { difficulty };

    const open = (
        level: number,
        {
            highest = getOpenRiftLevel(content, world),
            asked,
            mood: wished,
            difficulty,
        }: OpeningWish & { highest?: number | undefined } = {},
    ) => {
        if (getOpenRift(world) || !content.rift) return;
        if (!Number.isInteger(level) || level < 1 || level > highest) return;
        const { generate, portal, difficulties = {} } = content.rift;
        if (difficulty !== undefined && !Object.hasOwn(difficulties, difficulty)) return;
        // A place for training makes way.
        collapse();
        const seen = world.riftPlaces ?? [];
        const plan = generate(world.rng, listPlayers().length, level, { seen, asked }, difficulty);
        const { tileset } = plan;
        if (tileset !== undefined)
            world.riftPlaces = [...seen.filter((name) => name !== tileset), tileset];
        const moods = Object.keys(content.tilesets?.[tileset ?? '']?.moods ?? {});
        const mood =
            moods.find((one) => one === wished) ??
            moods[getRandomInt(world.rng, 0, moods.length - 1)];
        const place = createMonsterPlacer(world, content);
        plan.monsters.forEach(place);
        const end = plan.boss
            ? { boss: { id: place(plan.boss).id, home: { ...plan.boss.position } } }
            : { exit: { ...plan.exit } };
        for (const entity of plan.entities ?? []) spawnEntity(world, entity);
        if (end.exit) spawnEntity(world, { kind: content.rift.exit, position: { ...end.exit } });
        world.rift = {
            ...{ dungeon: plan.dungeon, props: plan.props, level, openedAt: world.tick },
            ...{ ...end, portal: spawnEntity(world, portal).id },
            ...(tileset !== undefined && { tileset }),
            ...(mood !== undefined && { mood }),
            ...nameDifficulty(difficulty),
        };
        listPlayers().forEach(getUsedTo);
        // Large ones, or those next to a wall, may not quite fit where they were put.
        const ground = groundFor(world);
        for (const one of world.actors)
            if (isInRift(one)) ground.confine(one, getRadius(content, one));
    };

    /** Closes the rift. Whoever is in it goes home, apart from those who `stay` for what comes in its place. */
    const collapse = (stay: readonly Actor[] = []) => {
        const { rift } = world;
        if (!rift) return;
        for (const actor of insiders())
            if (actor.ridesOn === undefined && !stay.includes(actor))
                travel(actor, content.rift?.arrival ?? HOME);
        for (const actor of world.actors)
            if (isInRift(actor) && !stay.includes(actor)) removeActor(actor.id);
        removeEntities(
            world,
            ({ id, position }) => id === rift.portal || isInside(rift.dungeon, position),
        );
        world.drops = world.drops.filter(({ position }) => !isInside(rift.dungeon, position));
        world.rift = null;
        if (!rift.training) world.riftsClosed = (world.riftsClosed ?? 0) + 1;
        world.returnTo = {};
    };

    const keep = () => {
        if (world.rift?.closesAt === undefined) return;
        const { openedAt, completedAt } = world.rift;
        world.rift = {
            ...getRiftBase(world.rift),
            openedAt,
            ...(completedAt !== undefined && { completedAt }),
        };
    };

    const close = () => {
        if (!world.rift || world.rift.training || world.rift.closesAt !== undefined) return;
        const delay = insiders().length > 0 ? toTicks(content.rift?.closeDelay ?? 0) : 0;
        world.rift = { ...world.rift, closesAt: world.tick + delay };
    };

    const enter = (actor: Actor) => {
        if (!world.rift || isInRift(actor)) return;
        const spot = world.returnTo[actor.id] ?? world.rift.dungeon.entrance;
        const going = [actor, ...findRiders(world.actors, actor)].map(({ id }) => `${id}`);
        world.returnTo = Object.fromEntries(
            Object.entries(world.returnTo).filter(([id]) => !going.includes(id)),
        );
        travel(actor, spot);
    };

    const goHome = (actor: Actor) => {
        if (!isInRift(actor)) return;
        const going = [actor, ...findRiders(world.actors, actor)];
        const { position } = actor;
        const spots = Object.fromEntries(going.map(({ id }) => [id, { ...position }]));
        world.returnTo = { ...world.returnTo, ...spots };
        travel(actor, content.rift?.arrival ?? HOME);
        for (const one of going) combat.heal(one, asItIs(getMaxHealth(content, one)));
    };

    const contextFor = (
        actor: Actor,
        entity: Entity,
        { choice, difficulty }: UseWish = {},
    ): EntityContext => ({
        entity,
        user: actor,
        rift: getOpenRift(world),
        choice,
        difficulty,
        dropItems: (items) =>
            loot.drop(items, entity.position, actor.id, {
                solid: content.entities?.[entity.kind]?.solid ?? 0,
            }),
        dropLoot: (rank) =>
            drops.give(rank, entity.position, {
                solid: content.entities?.[entity.kind]?.solid ?? 0,
            }),
        replaceWith(kind) {
            removeEntities(world, ({ id }) => id === entity.id);
            spawnEntity(world, { ...entity, kind });
        },
        openRift: (level = getOfferedRiftLevel(content, world, actor), difficulty) =>
            open(level, { difficulty }),
        closeRift: close,
        keepRift: keep,
        enterRift: () => enter(actor),
        goHome: () => goHome(actor),
    });

    const pens = createPens(content, world, {
        roll: (pen, last) =>
            (world.rift &&
                content.rift?.training?.rollPack(
                    world.rng,
                    pen,
                    world.rift,
                    listPlayers().length,
                    last,
                )) ??
            [],
        place(pack) {
            const ground = groundFor(world);
            for (const actor of pack.map(createMonsterPlacer(world, content)))
                ground.confine(actor, getRadius(content, actor));
        },
        radiusOf: (actor) => getRadius(content, actor),
        ...{ removeActor, stopSkills },
    });

    /**
     * Takes someone to the middle of a place for training, which opens in place of any other rift. If it is open but at
     * another level, only the packs change, and everyone there stays where they are.
     */
    const train = (
        actor: Actor,
        tileset: string,
        { level, difficulty }: { level: number; difficulty?: string | undefined },
    ) => {
        const { training } = content.rift ?? {};
        if (!training) return;
        const { rift: before } = world;
        const chosen = { level, ...nameDifficulty(difficulty) };
        const isSamePlace = before?.training !== undefined && before.tileset === tileset;
        const isSame =
            isSamePlace && before.level === level && before.difficulty === chosen.difficulty;
        const stays = isSamePlace && !isSame && isInRift(actor);
        if (!isSame) {
            const { pens: built, ...place } = training.build(tileset);
            const trainees = before?.training ? insiders() : [];
            if (!isSamePlace) collapse(trainees);
            world.rift = {
                ...{ ...place, ...chosen, tileset, openedAt: world.tick },
                training: { pens: built },
            };
            pens.fill();
            if (!isSamePlace)
                for (const one of trainees)
                    if (one !== actor && one.ridesOn === undefined)
                        travel(one, place.dungeon.entrance);
        }
        if (world.rift && !stays) travel(actor, world.rift.dungeon.entrance);
    };

    /** Whoever died in training is back in the middle at once, as if nothing had happened. */
    const reviveTrainees = () => {
        for (const actor of insiders()) {
            if (actor.health > 0) continue;
            refresh(actor, 'restoring');
            actor.respawnIn = 0;
            actor.health = getMaxHealth(content, actor);
            travel(actor, respawnPoint(actor));
        }
    };

    const respawnPoint = (actor: Actor): Vec2 => ({
        ...(world.rift && isInRift(actor) ? world.rift.dungeon.entrance : HOME),
    });

    return {
        goHome,
        enter,
        train,
        /** See `createPens`. */
        pens,
        /** Takes someone to any place at once. */
        travel,

        /**
         * Opens a rift at any level there is, whether or not it has been earned, in place of the one
         * that is open. Whoever is in that one goes home.
         */
        replace(level: number, wish: OpeningWish = {}): void {
            collapse();
            open(level, { ...wish, highest: content.rift?.levels?.highest });
        },

        /** Where the boss of the open rift lives, or lived, or where the way home is without one. */
        getEnd: (): Vec2 | undefined => world.rift?.boss?.home ?? world.rift?.exit,

        /** Uses what is in reach, see `findUsable`, in the way the player chose if they were asked. */
        /** With what has this id, or with whatever is closest. */
        interact(actor: Actor, what: number | true, wish: UseWish = {}): void {
            const found =
                what === true
                    ? findUsable(content, world, actor)
                    : findInReachById(content, world, actor, what);
            if (typeof found?.def.interact !== 'function') return;
            const { entity } = found;
            tellUse(actor, entity);
            found.def.interact(contextFor(actor, entity, wish));
        },

        /** Call after a player has moved. */
        touch(actor: Actor): void {
            const now = findTouched(content, world, actor);
            if (now?.entity.id === touching.get(actor.id)) return;
            if (!now) {
                touching.delete(actor.id);
                return;
            }
            const { entity, def } = now;
            // Their own shots may push them there, which is no wish to go.
            if (typeof def.touch === 'function' && (actor.pace?.still ?? 0) > 0) return;
            touching.set(actor.id, entity.id);
            if (typeof def.touch === 'function') def.touch(contextFor(actor, entity));
            else tellUse(actor, entity);
        },

        /** Where a dead player returns: the start of the rift they died in, or the town. */
        respawnPoint,

        /** Call once per tick, before the dead are removed. */
        update(): void {
            const { rift } = world;
            if (!rift) return;
            if (rift.training) {
                reviveTrainees();
                pens.update();
                return;
            }
            const { boss } = rift;
            const isBossDead = () =>
                world.actors.some(({ id, health }) => id === boss?.id && health <= 0);
            if (rift.completedAt === undefined && boss && isBossDead()) {
                if (content.rift)
                    spawnEntity(world, { kind: content.rift.exit, position: { ...boss.home } });
                world.rift = { ...rift, completedAt: world.tick };
                const { level = 1 } = rift;
                // One that a tool opened before its time doesn't count.
                if (level <= getOpenRiftLevel(content, world))
                    world.completedRiftLevel = Math.max(world.completedRiftLevel ?? 0, level);
                for (const actor of insiders()) {
                    getUsedTo(actor);
                    // Also gets the dead back up, so that nobody misses the end.
                    actor.health = getMaxHealth(content, actor);
                }
                onCompleted();
            }
            if (rift.closesAt === undefined) return;
            if (world.tick >= rift.closesAt || insiders().length === 0) collapse();
        },

        isInside: (actor: Actor): boolean => isInRift(actor),

        /** Call when a player leaves the game. */
        forget(actor: Actor): void {
            touching.delete(actor.id);
        },

        /** Call when a player appears somewhere, other than by walking. */
        arrive: getUsedTo,
    };
}
