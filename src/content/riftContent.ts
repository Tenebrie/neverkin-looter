import { TOWN_SCALE } from './townScale.ts';
import type {
    Cell,
    Dungeon,
    DungeonPlan,
    DungeonRoom,
    Passage,
    PlacedMonster,
    Placement,
    Prop,
    PropDef,
    RiftDef,
    RiftPlan,
    RoomPlan,
    Rng,
    TilesetDef,
} from '../sim/api.ts';
import {
    carveDungeon,
    carveRoom,
    createRng,
    getFacing,
    getNextFloat,
    getRandomInt,
    hasStraightWay,
    isOpen,
} from '../sim/api.ts';
import type { entities } from './allEntities.ts';
import type { PlaceName } from './allPlaces.ts';
import { places } from './allPlaces.ts';
import { props } from './allProps.ts';
import { BOSS_ALIGNMENTS } from './bossAlignments.ts';
import type { PlaceDef } from './definePlace.ts';
import { difficulties, getDifficultyBuff } from './difficulties.ts';
import { BOSS_MODIFIERS } from './eliteModifiers.ts';
import type { Pack, Unit } from './monsterPacks.ts';
import { createCrowd, createEasyPack, createMixedPack, createStragglers } from './monsterPacks.ts';
import { choosePlace } from './placeChoice.ts';
import { pick, shuffle } from './randomPicks.ts';
import type { Cast } from './riftCasts.ts';
import { isSwarm, leaveOutSwarm, rollCast } from './riftCasts.ts';
import { rollMagicPacks, rollSpecialPacks } from './specialPacks.ts';
import { countGoingEasy } from './warnedAttacks.ts';

type EntityKind = keyof typeof entities;
type SceneryDef = TilesetDef['props'];

/** As their files don't say more exactly what kind of place each is. */
const defs: Readonly<Record<PlaceName, PlaceDef>> = places;
const placeNames = Object.keys(places) as [PlaceName, ...PlaceName[]];
/** Those where a rift can be by chance. There is always one. */
const openPlaces = placeNames.filter((name) => defs[name].opens === 'byChance') as [
    PlaceName,
    ...PlaceName[],
];
const isPlaceName = (name: string | undefined): name is PlaceName =>
    name !== undefined && Object.hasOwn(places, name);

const place = <Kind extends string>(kind: Kind, x: number, y: number): Placement => ({
    kind,
    position: { x, y },
});

type Spot = Placement['position'];

const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** Monsters this close to the entrance would be upon players as they arrive. */
const PEACE = 15;

/** How far from a chest monsters stand at least, so that none stands in it. */
const AROUND_CHEST = 2;

/** The members of a unit, where they stand. */
type PlacedUnit = PlacedMonster[];

/** How large the bodies are that need a straight way back to the middle of their pack. */
const BODY = 0.5;
/** How wide the place of a pack is at most, however many they are. */
const WIDEST = 12;
/** How many places are tried for each monster, before it stands in the middle of its pack. */
const TRIES = 12;

/** How far everyone stands from the middle of what falls over at a touch, in metres. */
const CLEAR = 0.85;
const isFragile = (kind: string): boolean => {
    const all: Readonly<Record<string, PropDef>> = props;
    return all[kind]?.topples !== undefined;
};
/** How far from what it is taken for someone stands, at least and at most. Far enough for both to have room. */
const BESIDE = [1.2, 2.6] as const;

/** Where a pack goes. */
interface Camp {
    dungeon: Dungeon;
    spot: Spot;
    /** Some things to stay away from. */
    chests: readonly Spot[];
    /** What stands in the room. */
    props: readonly Prop[];
    /** See `Newcomer.standsAmong`. */
    newcomers: PlaceDef['monsters'];
}

/** What stands in reach of a camp that this kind is easily taken for. */
function listLookalikes(
    { dungeon, spot, props, newcomers }: Camp,
    kind: string | undefined,
): Prop[] {
    const { standsAmong = [] } = newcomers.flat().find((one) => one.kind === kind) ?? {};
    return props.filter(
        (prop) =>
            standsAmong.includes(prop.kind) &&
            distance(prop.position, spot) < WIDEST &&
            hasStraightWay(dungeon, spot, prop.position, BODY),
    );
}

/** Puts a pack around a spot, where nothing is between it and that, so that no corner splits it. */
function gather(rng: Rng, pack: Pack, camp: Camp): PlacedUnit[] {
    const { dungeon, spot, chests } = camp;
    // One can stand where these are, but would knock them over.
    const fragile = camp.props.filter(({ kind }) => isFragile(kind));
    const spread = Math.min(WIDEST, 1.5 + pack.flat().length);
    const aside = () => (getNextFloat(rng) - 0.5) * spread;
    const besides = ({ x, y }: Spot): Spot => {
        const [angle, away] = [getNextFloat(rng) * Math.PI * 2, getNextFloat(rng)];
        const far = BESIDE[0] + (BESIDE[1] - BESIDE[0]) * away;
        return { x: x + Math.cos(angle) * far, y: y + Math.sin(angle) * far };
    };
    /** Those who stand beside something, which keep apart so that each looks like one more of it. */
    const beside: Spot[] = [];
    const findPlace = (lookalike?: Prop): Spot => {
        for (let i = 0; i < TRIES; i++) {
            const near = lookalike
                ? besides(lookalike.position)
                : { x: spot.x + aside(), y: spot.y + aside() };
            const isAway = chests.every((chest) => distance(near, chest) >= AROUND_CHEST);
            const isFree =
                fragile.every(({ position }) => distance(near, position) >= CLEAR) &&
                (!lookalike || beside.every((one) => distance(near, one) >= BESIDE[0]));
            if (!isAway || !isFree || !hasStraightWay(dungeon, spot, near, BODY)) continue;
            if (lookalike) beside.push(near);
            return near;
        }
        // Where there is no room beside it, somewhere else around the spot.
        return lookalike ? findPlace() : spot;
    };
    return pack.map((unit) => {
        const [first, ...others] = listLookalikes(camp, unit[0]?.kind);
        // The whole unit beside the same one, so that it wakes together.
        const lookalike = first && pick(rng, [first, ...others]);
        const { turn } = lookalike ?? {};
        return unit.map((monster) => ({
            ...monster,
            position: findPlace(lookalike),
            ...(turn !== undefined && { facing: getFacing(turn) }),
        }));
    });
}

/** The packs of a room, the most important one first. */
type Fight = readonly Pack[];

/** What everyone in a rift has to know to find their place. */
interface Setting {
    dungeon: Dungeon;
    chests: ReadonlyMap<DungeonRoom, Spot[]>;
    newcomers: PlaceDef['monsters'];
}

/** Where the packs of a room are. The first one has the main place, and the others any. */
function populate(
    rng: Rng,
    { dungeon, chests, newcomers }: Setting,
    fight: Fight,
    room: DungeonRoom,
): PlacedUnit[] {
    const { groups, props } = room;
    const [main, ...others] = groups;
    if (!main) return [];
    const spots = [main, ...shuffle(rng, others)];
    return fight.flatMap((pack, index) =>
        gather(rng, pack, {
            ...{ dungeon, spot: spots[index % spots.length] ?? main },
            ...{ props, newcomers, chests: chests.get(room) ?? [] },
        }),
    );
}

/** Who lives in a rift, before anyone has a place. */
interface Dwellers {
    /** Of the first room of the way, of the others in any order, and of the side rooms in any order. */
    first: Fight;
    path: Fight[];
    branches: Fight[];
}

/**
 * The level from which on swarms are anywhere, and two at once in one of the rooms. Below, they are only in that room and in
 * some of the special packs. The user found the first rifts far too crowded on 2026-12-27.
 */
const SWARMS_ANYWHERE_FROM = 4;

/**
 * Who of this cast lives in this many rooms. A few of them hold something special, spread
 * over the whole way, and the more often a rare the deeper the rift. Only the first pack of a room can be a swarm, but
 * for the room that is about them.
 */
function rollDwellers(
    rng: Rng,
    cast: Cast,
    level: number,
    rooms: { path: number; branches: number },
): Dwellers {
    const [special = [], otherSpecial = [], sideSpecial = []] = rollSpecialPacks(rng, cast, level);
    // Three on the way, and one in every second side room.
    const magicPlaces = 3 + Math.floor(rooms.branches / 2);
    const calm = leaveOutSwarm(cast);
    const usual = level < SWARMS_ANYWHERE_FROM ? calm : cast;
    const magic = rollMagicPacks(rng, usual, level, magicPlaces);
    const takeMagic = (): Pack => magic.pop() ?? [];
    // Something easy to begin with.
    const first = [createEasyPack(rng, calm), createEasyPack(rng, calm)];
    const path = Array.from({ length: rooms.path - 1 }, (_, index): Fight => {
        if (index < 2) return [index === 0 ? special : otherSpecial, createEasyPack(rng, calm)];
        if (index < 5) return [takeMagic(), createMixedPack(rng, calm)];
        if (index === 5)
            return [createCrowd(rng, cast), createCrowd(rng, usual), createEasyPack(rng, calm)];
        return [createMixedPack(rng, usual), createMixedPack(rng, calm)];
    });
    // Side rooms are optional, so make them worth a fight.
    const branches = Array.from({ length: rooms.branches }, (_, index): Fight => {
        if (index === 0) return [sideSpecial, createMixedPack(rng, calm)];
        return [
            index % 2 === 1 ? takeMagic() : createMixedPack(rng, usual),
            createEasyPack(rng, calm),
        ];
    });
    return { first, path, branches };
}

const hasSwarm = (fight: Fight): boolean =>
    fight.some((pack) => pack.some(([leader]) => leader && isSwarm(leader.kind)));

/** Gives everyone a place. Those who would live in a quiet room join others, so that nobody is missing. */
function settle(rng: Rng, plan: DungeonPlan, dwellers: Dwellers, setting: Setting): PlacedUnit[] {
    const listRooms = (wanted: DungeonRoom['role']) =>
        plan.rooms.filter(({ role, groups }) => role === wanted && groups.length > 0);
    const [firstRoom, ...others] = listRooms('path');
    const path = shuffle(rng, others.length > 0 || !firstRoom ? others : [firstRoom]);
    const branches = shuffle(rng, listRooms('branch'));
    const fights = new Map<DungeonRoom, Pack[]>();
    const add = (room: DungeonRoom | undefined, fight: Fight) => {
        if (room) fights.set(room, [...(fights.get(room) ?? []), ...fight]);
    };
    const count = (room: DungeonRoom) => fights.get(room)?.flat(2).length ?? 0;
    const countSwarms = (room: DungeonRoom) =>
        fights.get(room)?.filter((pack) => hasSwarm([pack])).length ?? 0;
    /** Each goes where the fewest are by then, those with a swarm first, and apart from each other. */
    const share = (list: readonly Fight[], getRooms: () => readonly DungeonRoom[]) => {
        for (const fight of list.toSorted((a, b) => Number(hasSwarm(b)) - Number(hasSwarm(a)))) {
            const [emptiest] = getRooms().toSorted(
                (a, b) =>
                    (hasSwarm(fight) ? countSwarms(a) - countSwarms(b) : 0) || count(a) - count(b),
            );
            add(emptiest, fight);
        }
    };
    add(firstRoom, dwellers.first);
    share(dwellers.path, () => path);
    // There may be fewer side rooms with a place for a fight than fights. The others are on the way then.
    share(dwellers.branches, () => {
        const free = branches.filter((room) => !fights.has(room));
        return free.length > 0 ? free : [...path, ...branches];
    });
    return [...fights].flatMap(([room, fight]) => populate(rng, setting, fight, room));
}

/** How many of the passages have someone in them, from 0 to 1. */
const STRAGGLING = 0.5;

/** A unit that wandered off into this passage, or the first one after it that is far enough from the entrance. */
function straggle(
    rng: Rng,
    entrance: Spot,
    unit: Unit,
    passages: readonly Passage[],
    index: number,
): PlacedUnit {
    const [spots] = [...passages.slice(index), ...passages.slice(0, index)]
        .map(({ points }) => points.filter((point) => distance(point, entrance) > PEACE))
        .filter(({ length }) => length > 0);
    const spot = spots?.[getRandomInt(rng, 0, spots.length - 1)];
    if (!spot) return [];
    const aside = () => (getNextFloat(rng) - 0.5) * 2;
    return unit.map((monster) => ({
        ...monster,
        position: { x: spot.x + aside(), y: spot.y + aside() },
    }));
}

/** Two lamps just inside a passage, one on each side, facing whoever comes. A loop is for those who find it. */
function signpost({ role, mouth, direction }: Passage, scenery: SceneryDef): Prop[] {
    if (role === 'loop') return [];
    const kind = role === 'path' ? scenery.wayLamp : scenery.sideLamp;
    // Subtracted, because -0 would arrive as 0 at the clients.
    return [-1.65, 1.65].map((side) => ({
        ...place(
            kind,
            mouth.x + direction.x * 0.8 - direction.y * side,
            mouth.y + direction.y * 0.8 + direction.x * side,
        ),
        turn: Math.atan2(0 - direction.x, 0 - direction.y),
    }));
}

/** Every room has pillars of one kind, each turned another way. */
const buildPillars = ({ rooms }: DungeonPlan, { pillars: kinds }: SceneryDef): Prop[] =>
    rooms
        .filter(({ pillars }) => pillars.length > 0)
        .flatMap(({ pillars }, room) =>
            pillars.map(({ x, y }, index) => ({
                ...place(kinds[room % kinds.length] ?? kinds[0], x, y),
                turn: (index % 4) * (Math.PI / 2),
            })),
        );

/** From where a roll says that clutter is something other than a growth. */
const CLUTTERED = 0.65;

/** Puts something wherever a room was drawn with clutter, and in most corners of a rolled one. */
const decorate = (
    rng: Rng,
    dungeon: Dungeon,
    { clutter, from }: DungeonRoom,
    { growth, corners }: SceneryDef,
): Prop[] =>
    clutter.flatMap(({ x, y }) => {
        const roll = getNextFloat(rng);
        const isDrawn = typeof from !== 'string';
        if (roll < 0.25 && !isDrawn) return [];
        const pick = Math.floor(((roll - CLUTTERED) / (1 - CLUTTERED)) * corners.length);
        // Towards the camera, and a little into the room where there is a wall on one side.
        const isFree = (side: number) => isOpen(dungeon, { x: x + side * dungeon.cell, y });
        const turn = isFree(-1) === isFree(1) ? 0 : isFree(-1) ? -0.4 : 0.4;
        return [{ ...place(corners[pick] ?? growth, x, y), turn }];
    });

/** How many modifiers a boss has, besides its alignment. */
const BOSS_MODIFIER_COUNT = 2;

/** What makes the boss of this rift different from the last one: a type of damage, and modifiers. */
function rollBossBuffs(
    rng: Rng,
    { bossNever = [] }: Pick<PlaceDef, 'bossNever'>,
): Record<string, number> {
    const alignment = pick(rng, BOSS_ALIGNMENTS);
    const fitting = BOSS_MODIFIERS.filter((name) => !bossNever.includes(name));
    const modifiers = shuffle(rng, fitting).slice(0, BOSS_MODIFIER_COUNT);
    return Object.fromEntries([alignment, ...modifiers].map((name) => [name, 1]));
}

/** More players have more to do, and it stays the same fight. Deeper and harder rifts are stronger. */
const getCrowdBuffs = (players: number, level: number, difficulty?: string) => ({
    crowded: players - 1,
    riftborn: level - 1,
    goingEasy: countGoingEasy(level),
    ...getDifficultyBuff(level, difficulty),
});

/** One each, so that redrawing a room changes neither who lives there nor what else there is. */
const splitRng = (rng: Rng): Rng => createRng(Math.floor(getNextFloat(rng) * 2 ** 32));

/** The length of a cell's side. */
const CELL = 2;

/** Everything that stands around in a rift. */
const furnish = (rng: Rng, plan: DungeonPlan, scenery: SceneryDef): Prop[] => [
    ...buildPillars(plan, scenery),
    ...plan.rooms.flatMap(({ props }) => props),
    ...plan.passages.flatMap((passage) => signpost(passage, scenery)),
    ...plan.rooms.flatMap((room) => decorate(rng, plan.dungeon, room, scenery)),
];

/** What those who have something to stand on stand on. */
const placeStands = (units: readonly PlacedUnit[], newcomers: PlaceDef['monsters']): Prop[] =>
    units.flat().flatMap(({ kind, position }) => {
        const { standsOn } = newcomers.flat().find((one) => one.kind === kind) ?? {};
        return standsOn ? [{ kind: standsOn, position: { ...position } }] : [];
    });

/** Everyone in these units, who know each other from now on. */
const joinUnits = (
    units: readonly PlacedUnit[],
    crowd: Readonly<Record<string, number>>,
): PlacedMonster[] =>
    units.flatMap((unit, id) =>
        unit.map((monster) => ({
            ...monster,
            buffs: { ...monster.buffs, ...crowd },
            unit: { id, size: unit.length },
        })),
    );

/** From where a room is drawn with a chest to the others in it, in the order in which they are filled. */
const CHEST_SPOTS: readonly Spot[] = [
    { x: 0, y: 0 },
    { x: -2.2, y: 0 },
    { x: 2.2, y: 0 },
    { x: 0, y: -2.2 },
    { x: 0, y: 2.2 },
];

/** Those that are there for a chest, unlike those with something else to find. */
const listChestRooms = ({ rooms }: DungeonPlan) =>
    rooms.flatMap((room) => {
        const { role, purpose } = room;
        return role === 'branch' && purpose ? [{ room, purpose }] : [];
    });

/** The chests of every side room that has any, so many in all. */
function shareChests(plan: DungeonPlan, count: number): ReadonlyMap<DungeonRoom, Spot[]> {
    const chestRooms = listChestRooms(plan);
    return new Map(
        chestRooms.map(({ room, purpose }, index) => {
            const own = Math.ceil((count - index) / chestRooms.length);
            const spots = CHEST_SPOTS.map(({ x, y }) => ({ x: purpose.x + x, y: purpose.y + y }))
                .filter((spot) => hasStraightWay(plan.dungeon, purpose, spot, BODY))
                .slice(0, Math.max(1, own));
            return [room, spots];
        }),
    );
}

const placeChests = (chests: ReadonlyMap<DungeonRoom, Spot[]>): Placement[] =>
    [...chests.values()].flat().map(({ x, y }) => place<EntityKind>('sideChest', x, y));

/** A rift in this place. `players`, `level` and `difficulty` are as in `RiftDef.generate`. */
export function generateRift(
    rng: Rng,
    { tileset, rooms: choices, layout: sizes, monsters: newcomers, boss, bossNever = [] }: PlaceDef,
    players: number,
    level: number,
    difficulty?: string,
): RiftPlan {
    const [layout, monsters, decoration] = [splitRng(rng), splitRng(rng), splitRng(rng)];
    const scenery = tileset.props;
    const plan = carveDungeon(layout, {
        cell: CELL,
        path: sizes.path,
        branches: getRandomInt(layout, ...sizes.branches),
        room: sizes.room,
        end: sizes.end,
        rooms: choices,
        loops: sizes.loops,
        players,
    });
    const { dungeon, rooms, passages } = plan;
    const end = rooms.find(({ role }) => role === 'end')?.purpose ?? dungeon.entrance;
    const sides = sizes.sides ? getRandomInt(layout, ...sizes.sides) : listChestRooms(plan).length;
    const chests = shareChests(plan, sides);
    const map = {
        dungeon,
        props: furnish(decoration, plan, scenery),
        entities: placeChests(chests),
    };

    // First who there is, and only then where, as that takes as many rolls as the rooms need.
    const cast = rollCast(monsters, newcomers, level);
    const bossBuffs = rollBossBuffs(monsters, { bossNever });
    const dwellers = rollDwellers(monsters, cast, level, {
        path: sizes.fights,
        // One that is there for something else than a chest has no fight either.
        branches: sides,
    });
    // One to each room. Those beside another don't count, so that no drawing changes who is there.
    const ways = passages.slice(0, rooms.length - 1);
    const stragglers = ways.flatMap((_, index) =>
        getNextFloat(monsters) < STRAGGLING
            ? [{ index, unit: createStragglers(monsters, cast) }]
            : [],
    );
    const units: PlacedUnit[] = [
        ...settle(monsters, plan, dwellers, { dungeon, chests, newcomers }),
        ...stragglers.map(({ index, unit }) =>
            straggle(monsters, dungeon.entrance, unit, ways, index),
        ),
    ];
    const crowd = getCrowdBuffs(players, level, difficulty);
    return {
        ...map,
        props: [...map.props, ...placeStands(units, newcomers)],
        monsters: joinUnits(units, crowd),
        ...(boss === undefined
            ? { exit: { ...end } }
            : { boss: { ...place(boss, end.x, end.y), buffs: { ...bossBuffs, ...crowd } } }),
    };
}

/** The rooms of a usual rift, of which one is tried out. */
const USUAL_ROOMS = { path: 9, branches: 4 };

/** One room of a rift, without a boss that ends it. */
export type RiftRoom = Pick<RiftPlan, 'dungeon' | 'props' | 'monsters' | 'entities'>;

/**
 * One room as it would be in a rift of this place, for the rift workshop, with its doors shut. Who is there is what
 * one of the rooms of a whole rift would have. `at` and `space` are as in `carveRoom`. Undefined if nobody could stand there.
 */
export function generateRoom(
    rng: Rng,
    { tileset, monsters: newcomers, boss, bossNever = [] }: PlaceDef,
    { plan: drawn, at, space }: { plan: RoomPlan; at: Cell; space: number },
    level: number,
): RiftRoom | undefined {
    const [monsters, decoration] = [splitRng(rng), splitRng(rng)];
    const plan = carveRoom(drawn, at, { cell: CELL, space });
    const [room] = plan?.rooms ?? [];
    if (!plan || !room) return undefined;
    const { dungeon } = plan;
    const chests = shareChests(plan, 1);
    const map = {
        dungeon,
        props: furnish(decoration, plan, tileset.props),
        entities: placeChests(chests),
    };
    const cast = rollCast(monsters, newcomers, level);
    const bossBuffs = rollBossBuffs(monsters, { bossNever });
    const { first, path, branches } = rollDwellers(monsters, cast, level, USUAL_ROOMS);
    const fights = room.role === 'branch' ? branches : [first, ...path];
    // However many spots the room has, the same fight is in it.
    const fight = shuffle(monsters, fights)[0] ?? first;
    const crowd = getCrowdBuffs(1, level);
    const { purpose } = room;
    const units = populate(monsters, { dungeon, chests, newcomers }, fight, room);
    return {
        ...map,
        props: [...map.props, ...placeStands(units, newcomers)],
        monsters: [
            ...joinUnits(units, crowd),
            ...(room.role === 'end' && purpose && boss !== undefined
                ? [{ ...place(boss, purpose.x, purpose.y), buffs: { ...bossBuffs, ...crowd } }]
                : []),
        ],
    };
}

/** The same in a place by its name. Undefined for one that isn't there. */
export const generateRoomIn = (
    rng: Rng,
    name: string,
    drawn: Parameters<typeof generateRoom>[2],
    level: number,
): RiftRoom | undefined =>
    isPlaceName(name) ? generateRoom(rng, places[name], drawn, level) : undefined;

export const rift = {
    // In the `riftGate` of the town.
    portal: place<EntityKind>('portal', 3.9 * TOWN_SCALE, -8 * TOWN_SCALE),
    arrival: { x: 3.9 * TOWN_SCALE, y: -5.2 * TOWN_SCALE },
    exit: 'exitPortal' satisfies EntityKind,
    closeDelay: 10,
    // `npm run dev -- --rift-level 3` has them all open from the start.
    levels: { highest: 10 },
    getVictory: (tileset) =>
        (isPlaceName(tileset) ? defs[tileset].victory : undefined) ??
        // From before there were several.
        defs[openPlaces[0]].victory ??
        '',
    difficulties,
    getCrowdBuffs,

    generate(rng, players, level = 1, { seen, asked } = { seen: [] }, difficulty?: string) {
        const chosen = choosePlace(rng, openPlaces, seen);
        const tileset = isPlaceName(asked) ? asked : chosen;
        return { ...generateRift(rng, places[tileset], players, level, difficulty), tileset };
    },
} satisfies RiftDef;
