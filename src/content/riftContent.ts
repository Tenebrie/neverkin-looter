import { TOWN_SCALE } from './townScale.ts';
import type {
    DungeonPlan,
    DungeonRoom,
    Passage,
    PlacedMonster,
    Placement,
    Prop,
    RiftDef,
    Rng,
} from '../sim/api.ts';
import { carveDungeon, isOpen, getNextFloat, getRandomInt } from '../sim/api.ts';
import type { entities } from './allEntities.ts';
import type { props } from './allProps.ts';
import type { tilesets } from './allTilesets.ts';
import { BOSS_ALIGNMENTS } from './bossAlignments.ts';
import { BOSS_MODIFIERS } from './eliteModifiers.ts';
import { drownedHarbour } from './tilesets/drownedHarbour.ts';
import type { Pack, Unit } from './monsterPacks.ts';
import { createCrowd, createEasyPack, createMixedPack, createStragglers } from './monsterPacks.ts';
import { pick, shuffle } from './randomPicks.ts';
import type { Cast, Monster } from './riftCasts.ts';
import { rollCast } from './riftCasts.ts';
import { rollMagicPacks, rollSpecialPacks } from './specialPacks.ts';

type EntityKind = keyof typeof entities;
type PropKind = keyof typeof props;

/** The memory that rifts are of, for now all of them. */
const TILESET = 'drownedHarbour' satisfies keyof typeof tilesets;
const memory = drownedHarbour.props;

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

/** Spreads packs all over a room, and around the chest in its middle if it has one. */
function populate(
    rng: Rng,
    { dungeon }: DungeonPlan,
    packs: readonly Pack[],
    { role, center, width, height }: DungeonRoom,
): PlacedUnit[] {
    const within = (middle: Spot, x: number, y: number): Spot => ({
        x: middle.x + (getNextFloat(rng) - 0.5) * x,
        y: middle.y + (getNextFloat(rng) - 0.5) * y,
    });
    const hasChest = role === 'branch';
    const isFree = (spot: Spot) =>
        isOpen(dungeon, spot) && !(hasChest && distance(spot, center) < AROUND_CHEST);
    const taken: Spot[] = [];
    return packs.flatMap((pack) => {
        // Of a few random places, take the one furthest from the other packs.
        let best = -1;
        let chosen = hasChest ? { x: center.x, y: center.y + AROUND_CHEST } : center;
        for (let i = 0; i < 6; i++) {
            const spot = within(center, width - 3, height - 3);
            const gap = Math.min(Infinity, ...taken.map((other) => distance(other, spot)));
            if (!isFree(spot) || gap <= best) continue;
            best = gap;
            chosen = spot;
        }
        taken.push(chosen);
        const spread = 1.5 + pack.flat().length;
        return pack.map((unit) =>
            unit.map((monster) => {
                const near = within(chosen, spread, spread);
                return { ...monster, position: isFree(near) ? near : chosen };
            }),
        );
    });
}

/**
 * Who of this cast lives in every room. A few of them hold something special, spread
 * over the whole way, and the more often a rare the deeper the rift.
 */
function settle(rng: Rng, plan: DungeonPlan, cast: Cast, level: number): PlacedUnit[] {
    const [first, ...path] = plan.rooms.filter(({ role }) => role === 'path');
    const branches = plan.rooms.filter(({ role }) => role === 'branch');
    const [special = [], otherSpecial = [], sideSpecial = []] = rollSpecialPacks(rng, cast, level);
    // Three on the way, and one in every second side room.
    const magicPlaces = 3 + Math.floor(branches.length / 2);
    const magic = rollMagicPacks(rng, cast, level, magicPlaces);
    const takeMagic = (): Pack => magic.pop() ?? [];
    const packs = new Map<DungeonRoom, Pack[]>();
    const add = (room: DungeonRoom | undefined, ...added: Pack[]) => {
        if (room) packs.set(room, [...(packs.get(room) ?? []), ...added]);
    };
    // Something easy to begin with.
    add(first, createEasyPack(rng, cast), createEasyPack(rng, cast));

    // Round rooms are arenas, so their owners come first.
    const isArena = ({ shape }: DungeonRoom) => Number(shape === 'round');
    const order = shuffle(rng, path).sort((a, b) => isArena(b) - isArena(a));
    for (const [index, room] of order.entries()) {
        if (index < 2) add(room, index === 0 ? special : otherSpecial, createEasyPack(rng, cast));
        else if (index < 5) add(room, takeMagic(), createMixedPack(rng, cast));
        else if (index === 5)
            add(room, createCrowd(rng, cast), createCrowd(rng, cast), createEasyPack(rng, cast));
        else add(room, createMixedPack(rng, cast), createMixedPack(rng, cast));
    }
    // Side rooms are optional, so make them worth a fight.
    for (const [index, room] of shuffle(rng, branches).entries()) {
        if (index === 0) add(room, sideSpecial, createMixedPack(rng, cast));
        else
            add(
                room,
                index % 2 === 1 ? takeMagic() : createMixedPack(rng, cast),
                createEasyPack(rng, cast),
            );
    }
    return [...packs].flatMap(([room, living]) => populate(rng, plan, living, room));
}

/** How many of the passages have someone in them, from 0 to 1. */
const STRAGGLING = 0.5;

/** A unit that wandered off into a passage. */
function straggle(rng: Rng, { dungeon }: DungeonPlan, unit: Unit, { points }: Passage): PlacedUnit {
    const spots = points.filter((point) => distance(point, dungeon.entrance) > PEACE);
    const spot = spots[getRandomInt(rng, 0, spots.length - 1)];
    if (!spot) return [];
    const aside = () => (getNextFloat(rng) - 0.5) * 2;
    return unit.map((monster) => ({
        ...monster,
        position: { x: spot.x + aside(), y: spot.y + aside() },
    }));
}

/** Two lamps just inside a passage, one on each side, facing whoever comes. */
function signpost({ role, mouth, direction }: Passage): Prop[] {
    const kind: PropKind = role === 'path' ? memory.wayLamp : memory.sideLamp;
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
const buildPillars = ({ rooms, pillars }: DungeonPlan): Prop[] =>
    rooms
        .map(({ center, width, height }) =>
            pillars.filter(
                ({ x, y }) =>
                    Math.abs(x - center.x) < width / 2 && Math.abs(y - center.y) < height / 2,
            ),
        )
        .filter((inside) => inside.length > 0)
        .flatMap((inside, room) =>
            inside.map(({ x, y }, index) => ({
                ...place<PropKind>(
                    memory.pillars[room % memory.pillars.length] ?? memory.pillars[0],
                    x,
                    y,
                ),
                turn: (index % 4) * (Math.PI / 2),
            })),
        );

/** From where a roll says that a corner has something other than a growth. */
const CLUTTERED = 0.65;

/** Puts something in most corners, unless a pillar is already there. */
function decorate(
    rng: Rng,
    { dungeon, pillars }: DungeonPlan,
    { shape, center, width, height }: DungeonRoom,
): Prop[] {
    const decorations: Prop[] = [];
    const inset = shape === 'round' ? 5 : 2.6;
    for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
    ] as const) {
        const roll = getNextFloat(rng);
        if (roll < 0.25) continue;
        const { growth, corners } = memory;
        const pick = Math.floor(((roll - CLUTTERED) / (1 - CLUTTERED)) * corners.length);
        const spot = {
            ...place<PropKind>(
                corners[pick] ?? growth,
                center.x + x * (width / 2 - inset),
                center.y + y * (height / 2 - inset),
            ),
            // Towards the camera, and a little into the room.
            turn: -x * 0.4,
        };
        const isFree = pillars.every((pillar) => distance(pillar, spot.position) > 2.5);
        if (isFree && isOpen(dungeon, spot.position)) decorations.push(spot);
    }
    return decorations;
}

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

export const rift = {
    // In the `riftGate` of the town.
    portal: place<EntityKind>('portal', 3.9 * TOWN_SCALE, -8 * TOWN_SCALE),
    arrival: { x: 3.9 * TOWN_SCALE, y: -5.2 * TOWN_SCALE },
    exit: 'exitPortal' satisfies EntityKind,
    closeDelay: 10,
    // `npm run dev -- --rift-level 3` has them all open from the start.
    levels: { highest: 10 },
    victory: 'The Unhugged has finally been hugged',
    getCrowdBuffs,

    generate(rng, players, level = 1) {
        const plan = carveDungeon(rng, {
            cell: 2,
            path: 10,
            branches: getRandomInt(rng, 3, 6),
            room: [6, 9],
            end: 11,
            shapes: ['box', 'box', 'round', 'hall'],
        });
        const { dungeon, rooms, passages } = plan;
        const end = rooms.find(({ role }) => role === 'end') ?? { center: dungeon.entrance };
        const cast = rollCast(rng, level);
        const units: PlacedUnit[] = [
            ...settle(rng, plan, cast, level),
            ...passages
                .filter(() => getNextFloat(rng) < STRAGGLING)
                .map((passage) => straggle(rng, plan, createStragglers(rng, cast), passage)),
        ];
        const crowd = getCrowdBuffs(players, level);
        return {
            dungeon,
            tileset: TILESET,
            props: [
                ...buildPillars(plan),
                ...passages.flatMap(signpost),
                ...rooms.flatMap((room) => decorate(rng, plan, room)),
            ],
            monsters: units.flatMap((unit, id) =>
                unit.map((monster) => ({
                    ...monster,
                    buffs: { ...monster.buffs, ...crowd },
                    unit: { id, size: unit.length },
                })),
            ),
            entities: rooms
                .filter(({ role }) => role === 'branch')
                .map(({ center }) => place<EntityKind>('sideChest', center.x, center.y)),
            boss: {
                ...place<Monster>('unhugged', end.center.x, end.center.y),
                buffs: { ...rollBossBuffs(rng), ...crowd },
            },
        };
    },
} satisfies RiftDef;
