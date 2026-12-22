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
import type { Monster, Pack } from './monsterPacks.ts';
import {
    createEasyPack,
    createMagicPack,
    createMixedPack,
    createRarePack,
    createSwarm,
    shuffle,
    SWARM_LEVEL,
} from './monsterPacks.ts';

type EntityKind = keyof typeof entities;
type PropKind = keyof typeof props;

const place = <Kind extends string>(kind: Kind, x: number, y: number): Placement => ({
    kind,
    position: { x, y },
});

type Spot = Placement['position'];

const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** Monsters this close to the entrance would be upon players as they arrive. */
const PEACE = 15;

/** Spreads packs all over a room. */
function populate(
    rng: Rng,
    { dungeon }: DungeonPlan,
    packs: readonly Pack[],
    { center, width, height }: DungeonRoom,
): PlacedMonster[] {
    const within = (middle: Spot, x: number, y: number): Spot => ({
        x: middle.x + (getNextFloat(rng) - 0.5) * x,
        y: middle.y + (getNextFloat(rng) - 0.5) * y,
    });
    const taken: Spot[] = [];
    return packs.flatMap((pack) => {
        // Of a few random places, take the one furthest from the other packs.
        let best = -1;
        let chosen = center;
        for (let i = 0; i < 6; i++) {
            const spot = within(center, width - 3, height - 3);
            const gap = Math.min(Infinity, ...taken.map((other) => distance(other, spot)));
            if (!isOpen(dungeon, spot) || gap <= best) continue;
            best = gap;
            chosen = spot;
        }
        taken.push(chosen);
        const spread = 1.5 + pack.length;
        return pack.map((monster) => {
            const near = within(chosen, spread, spread);
            return { ...monster, position: isOpen(dungeon, near) ? near : chosen };
        });
    });
}

/**
 * Who lives in every room, for a rift of this level. A few of them hold something special, spread
 * over the whole way.
 */
function settle(rng: Rng, plan: DungeonPlan, level: number): PlacedMonster[] {
    const [first, ...path] = plan.rooms.filter(({ role }) => role === 'path');
    const branches = plan.rooms.filter(({ role }) => role === 'branch');
    const packs = new Map<DungeonRoom, Pack[]>();
    const add = (room: DungeonRoom | undefined, ...added: Pack[]) => {
        if (room) packs.set(room, [...(packs.get(room) ?? []), ...added]);
    };
    // Something easy to begin with.
    add(first, createEasyPack(rng, level), createEasyPack(rng, level));

    // Round rooms are arenas, so their owners come first.
    const isArena = ({ shape }: DungeonRoom) => Number(shape === 'round');
    const order = shuffle(rng, path).sort((a, b) => isArena(b) - isArena(a));
    for (const [index, room] of order.entries()) {
        if (index < 2) add(room, createRarePack(rng, level), createEasyPack(rng, level));
        else if (index < 5) add(room, createMagicPack(rng, level), createMixedPack(rng, level));
        else if (index === 5)
            add(room, createSwarm(rng, level), createSwarm(rng, level), createEasyPack(rng, level));
        else add(room, createMixedPack(rng, level), createMixedPack(rng, level));
    }
    // Side rooms are optional, so make them worth a fight.
    for (const [index, room] of shuffle(rng, branches).entries()) {
        if (index === 0) add(room, createRarePack(rng, level), createMixedPack(rng, level));
        else
            add(
                room,
                index % 2 === 1 ? createMagicPack(rng, level) : createMixedPack(rng, level),
                createEasyPack(rng, level),
            );
    }
    return [...packs].flatMap(([room, living]) => populate(rng, plan, living, room));
}

/** One or two who wandered off into a passage. */
function straggle(
    rng: Rng,
    { dungeon }: DungeonPlan,
    kind: Monster,
    { points }: Passage,
): PlacedMonster[] {
    const spots = points.filter((point) => distance(point, dungeon.entrance) > PEACE);
    return Array.from({ length: getRandomInt(rng, 1, 2) }, () => {
        const spot = spots[getRandomInt(rng, 0, spots.length - 1)];
        const aside = () => (getNextFloat(rng) - 0.5) * 2;
        return spot ? [place(kind, spot.x + aside(), spot.y + aside())] : [];
    }).flat();
}

/** Two torches just inside a passage, one on each side. */
function signpost({ role, mouth, direction }: Passage): Prop[] {
    const kind: PropKind = role === 'path' ? 'wayTorch' : 'sideTorch';
    return [-1.65, 1.65].map((side) =>
        place(
            kind,
            mouth.x + direction.x * 0.8 - direction.y * side,
            mouth.y + direction.y * 0.8 + direction.x * side,
        ),
    );
}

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
        const spot = place<PropKind>(
            roll < 0.65 ? 'crystal' : 'rubble',
            center.x + x * (width / 2 - inset),
            center.y + y * (height / 2 - inset),
        );
        const isFree = pillars.every((pillar) => distance(pillar, spot.position) > 2.5);
        if (isFree && isOpen(dungeon, spot.position)) decorations.push(spot);
    }
    return decorations;
}

export const rift = {
    portal: place<EntityKind>('portal', 5.5, -8),
    arrival: { x: 5.5, y: -4.5 },
    exit: 'exitPortal' satisfies EntityKind,
    closeDelay: 10,
    // `npm run dev -- --rift-level 3` has them all open from the start.
    levels: { highest: 3 },
    victory: 'The Unhugged has finally been hugged',

    generate(rng, players, level = 1) {
        const plan = carveDungeon(rng, {
            cell: 2,
            path: 10,
            branches: getRandomInt(rng, 3, 6),
            room: [6, 9],
            end: 11,
            shapes: ['box', 'box', 'round', 'hall'],
        });
        const { dungeon, rooms, passages, pillars } = plan;
        const straggler: Monster = level < SWARM_LEVEL ? 'runt' : 'swarmRat';
        const end = rooms.find(({ role }) => role === 'end') ?? { center: dungeon.entrance };
        const monsters: PlacedMonster[] = [
            ...settle(rng, plan, level),
            ...passages.flatMap((passage) => straggle(rng, plan, straggler, passage)),
        ];
        // More players have more to do, and it stays the same fight. Deeper rifts are stronger.
        const crowd = { crowded: players - 1, riftborn: level - 1 };
        return {
            dungeon,
            props: [
                ...pillars.map(({ x, y }) => place<PropKind>('pillar', x, y)),
                ...passages.flatMap(signpost),
                ...rooms.flatMap((room) => decorate(rng, plan, room)),
            ],
            monsters: monsters.map((monster) => ({
                ...monster,
                buffs: { ...monster.buffs, ...crowd },
            })),
            boss: { ...place<Monster>('unhugged', end.center.x, end.center.y), buffs: crowd },
        };
    },
} satisfies RiftDef;
