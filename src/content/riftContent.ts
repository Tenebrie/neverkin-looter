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
    getNextFloat,
    getRandomInt,
    hasStraightWay,
    isOpen,
} from '../sim/api.ts';
import type { entities } from './allEntities.ts';
import type { PlaceName } from './allPlaces.ts';
import { places } from './allPlaces.ts';
import { BOSS_ALIGNMENTS } from './bossAlignments.ts';
import type { PlaceDef } from './definePlace.ts';
import { BOSS_MODIFIERS } from './eliteModifiers.ts';
import type { Pack, Unit } from './monsterPacks.ts';
import { createCrowd, createEasyPack, createMixedPack, createStragglers } from './monsterPacks.ts';
import { choosePlace } from './placeChoice.ts';
import { pick, shuffle } from './randomPicks.ts';
import type { Cast } from './riftCasts.ts';
import { rollCast } from './riftCasts.ts';
import { rollMagicPacks, rollSpecialPacks } from './specialPacks.ts';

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

/** Puts a pack around a spot, where nothing is between it and that, so that no corner splits it. */
function gather(
    rng: Rng,
    dungeon: Dungeon,
    pack: Pack,
    spot: Spot,
    /** Something to stay away from. */
    chest: Spot | undefined,
): PlacedUnit[] {
    const spread = Math.min(WIDEST, 1.5 + pack.flat().length);
    const aside = () => (getNextFloat(rng) - 0.5) * spread;
    const findPlace = (): Spot => {
        for (let i = 0; i < TRIES; i++) {
            const near = { x: spot.x + aside(), y: spot.y + aside() };
            const isAway = !chest || distance(near, chest) >= AROUND_CHEST;
            if (isAway && hasStraightWay(dungeon, spot, near, BODY)) return near;
        }
        return spot;
    };
    return pack.map((unit) => unit.map((monster) => ({ ...monster, position: findPlace() })));
}

/** The packs of a room, the most important one first. */
type Fight = readonly Pack[];

/** Where the packs of a room are. The first one has the main place, and the others any. */
function populate(
    rng: Rng,
    dungeon: Dungeon,
    fight: Fight,
    { role, groups, purpose }: DungeonRoom,
): PlacedUnit[] {
    const [main, ...others] = groups;
    if (!main) return [];
    const spots = [main, ...shuffle(rng, others)];
    const chest = role === 'branch' ? purpose : undefined;
    return fight.flatMap((pack, index) =>
        gather(rng, dungeon, pack, spots[index % spots.length] ?? main, chest),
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
 * Who of this cast lives in this many rooms. A few of them hold something special, spread
 * over the whole way, and the more often a rare the deeper the rift.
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
    const magic = rollMagicPacks(rng, cast, level, magicPlaces);
    const takeMagic = (): Pack => magic.pop() ?? [];
    // Something easy to begin with.
    const first = [createEasyPack(rng, cast), createEasyPack(rng, cast)];
    const path = Array.from({ length: rooms.path - 1 }, (_, index): Fight => {
        if (index < 2) return [index === 0 ? special : otherSpecial, createEasyPack(rng, cast)];
        if (index < 5) return [takeMagic(), createMixedPack(rng, cast)];
        if (index === 5)
            return [createCrowd(rng, cast), createCrowd(rng, cast), createEasyPack(rng, cast)];
        return [createMixedPack(rng, cast), createMixedPack(rng, cast)];
    });
    // Side rooms are optional, so make them worth a fight.
    const branches = Array.from({ length: rooms.branches }, (_, index): Fight => {
        if (index === 0) return [sideSpecial, createMixedPack(rng, cast)];
        return [
            index % 2 === 1 ? takeMagic() : createMixedPack(rng, cast),
            createEasyPack(rng, cast),
        ];
    });
    return { first, path, branches };
}

/** Gives everyone a place. Those who would live in a quiet room join others, so that nobody is missing. */
function settle(rng: Rng, plan: DungeonPlan, dwellers: Dwellers): PlacedUnit[] {
    const listRooms = (wanted: DungeonRoom['role']) =>
        plan.rooms.filter(({ role, groups }) => role === wanted && groups.length > 0);
    const [firstRoom, ...others] = listRooms('path');
    const path = shuffle(rng, others.length > 0 || !firstRoom ? others : [firstRoom]);
    const branches = shuffle(rng, listRooms('branch'));
    const fights = new Map<DungeonRoom, Pack[]>();
    const add = (room: DungeonRoom | undefined, fight: Fight) => {
        if (room) fights.set(room, [...(fights.get(room) ?? []), ...fight]);
    };
    const share = (rooms: readonly DungeonRoom[], list: readonly Fight[]) => {
        for (const [index, fight] of list.entries()) add(rooms[index % rooms.length], fight);
    };
    add(firstRoom, dwellers.first);
    share(path, dwellers.path);
    share(branches.length > 0 ? branches : path, dwellers.branches);
    return [...fights].flatMap(([room, fight]) => populate(rng, plan.dungeon, fight, room));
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
function rollBossBuffs(rng: Rng): Record<string, number> {
    const alignment = pick(rng, BOSS_ALIGNMENTS);
    const modifiers = shuffle(rng, BOSS_MODIFIERS).slice(0, BOSS_MODIFIER_COUNT);
    return Object.fromEntries([alignment, ...modifiers].map((name) => [name, 1]));
}

/** More players have more to do, and it stays the same fight. Deeper rifts are stronger. */
const getCrowdBuffs = (players: number, level: number) => ({
    crowded: players - 1,
    riftborn: level - 1,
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

const placeChests = ({ rooms }: DungeonPlan): Placement[] =>
    rooms.flatMap(({ role, purpose }) =>
        role === 'branch' && purpose ? [place<EntityKind>('sideChest', purpose.x, purpose.y)] : [],
    );

/** A rift in this place. `players` and `level` are as in `RiftDef.generate`. */
export function generateRift(
    rng: Rng,
    { tileset, rooms: choices, layout: sizes, ...residents }: PlaceDef,
    players: number,
    level: number,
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
    const map = {
        dungeon,
        props: furnish(decoration, plan, scenery),
        entities: placeChests(plan),
    };
    if (residents.monsters === 'none') return { ...map, monsters: [], exit: { ...end } };
    const { monsters: newcomers, boss } = residents;

    // First who there is, and only then where, as that takes as many rolls as the rooms need.
    const cast = rollCast(monsters, newcomers, level);
    const bossBuffs = rollBossBuffs(monsters);
    const dwellers = rollDwellers(monsters, cast, level, {
        path: sizes.fights,
        // One that is there for something else than a chest has no fight either.
        branches: rooms.filter(({ role, purpose }) => role === 'branch' && purpose).length,
    });
    // One to each room. Those beside another don't count, so that no drawing changes who is there.
    const ways = passages.slice(0, rooms.length - 1);
    const stragglers = ways.flatMap((_, index) =>
        getNextFloat(monsters) < STRAGGLING
            ? [{ index, unit: createStragglers(monsters, cast) }]
            : [],
    );
    const units: PlacedUnit[] = [
        ...settle(monsters, plan, dwellers),
        ...stragglers.map(({ index, unit }) =>
            straggle(monsters, dungeon.entrance, unit, ways, index),
        ),
    ];
    const crowd = getCrowdBuffs(players, level);
    return {
        ...map,
        monsters: joinUnits(units, crowd),
        boss: { ...place(boss, end.x, end.y), buffs: { ...bossBuffs, ...crowd } },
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
    { tileset, ...residents }: PlaceDef,
    { plan: drawn, at, space }: { plan: RoomPlan; at: Cell; space: number },
    level: number,
): RiftRoom | undefined {
    const [monsters, decoration] = [splitRng(rng), splitRng(rng)];
    const plan = carveRoom(drawn, at, { cell: CELL, space });
    const [room] = plan?.rooms ?? [];
    if (!plan || !room) return undefined;
    const map = {
        dungeon: plan.dungeon,
        props: furnish(decoration, plan, tileset.props),
        entities: placeChests(plan),
    };
    if (residents.monsters === 'none') return { ...map, monsters: [] };
    const { monsters: newcomers, boss } = residents;
    const cast = rollCast(monsters, newcomers, level);
    const bossBuffs = rollBossBuffs(monsters);
    const { first, path, branches } = rollDwellers(monsters, cast, level, USUAL_ROOMS);
    const fights = room.role === 'branch' ? branches : [first, ...path];
    // However many spots the room has, the same fight is in it.
    const fight = shuffle(monsters, fights)[0] ?? first;
    const crowd = getCrowdBuffs(1, level);
    const { purpose } = room;
    return {
        ...map,
        monsters: [
            ...joinUnits(populate(monsters, plan.dungeon, fight, room), crowd),
            ...(room.role === 'end' && purpose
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
    getCrowdBuffs,

    generate(rng, players, level = 1, { seen, asked } = { seen: [] }) {
        const chosen = choosePlace(rng, openPlaces, seen);
        const tileset = isPlaceName(asked) ? asked : chosen;
        return { ...generateRift(rng, places[tileset], players, level), tileset };
    },
} satisfies RiftDef;
