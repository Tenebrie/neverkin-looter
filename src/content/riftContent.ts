import type { DungeonPlan, DungeonRoom, Passage, PlacedObject, RiftDef, Rng } from '../sim/api.ts';
import { carveDungeon, isOpen, getNextFloat, getRandomInt } from '../sim/api.ts';
import type { actors } from './allActors.ts';
import type { objects } from './allObjects.ts';

type ObjectKind = keyof typeof objects;
type Monster = keyof typeof actors;

const place = <Kind extends string>(kind: Kind, x: number, y: number): PlacedObject => ({
    kind,
    position: { x, y },
});

type Spot = PlacedObject['position'];

const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** Monsters this close to the entrance would be upon players as they arrive. */
const PEACE = 15;

/** Groups of different sizes all over a room, some of only one. */
function populate(
    rng: Rng,
    { dungeon }: DungeonPlan,
    kind: Monster,
    sizes: readonly number[],
    { center, width, height }: DungeonRoom,
): PlacedObject[] {
    const within = (middle: Spot, x: number, y: number): Spot => ({
        x: middle.x + (getNextFloat(rng) - 0.5) * x,
        y: middle.y + (getNextFloat(rng) - 0.5) * y,
    });
    const taken: Spot[] = [];
    return sizes.flatMap((size) => {
        // Of a few random places, take the one furthest from the other groups.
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
        const spread = 1.5 + size;
        return Array.from({ length: size }, () => {
            const near = within(chosen, spread, spread);
            return { kind, position: isOpen(dungeon, near) ? near : chosen };
        });
    });
}

/** One or two who wandered off into a passage. */
function straggle(
    rng: Rng,
    { dungeon }: DungeonPlan,
    kind: Monster,
    { points }: Passage,
): PlacedObject[] {
    const spots = points.filter((point) => distance(point, dungeon.entrance) > PEACE);
    return Array.from({ length: getRandomInt(rng, 1, 2) }, () => {
        const spot = spots[getRandomInt(rng, 0, spots.length - 1)];
        const aside = () => (getNextFloat(rng) - 0.5) * 2;
        return spot ? [place(kind, spot.x + aside(), spot.y + aside())] : [];
    }).flat();
}

/** Two torches just inside a passage, one on each side. */
function signpost({ role, mouth, direction }: Passage): PlacedObject[] {
    const kind: ObjectKind = role === 'path' ? 'wayTorch' : 'sideTorch';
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
    { center, width, height }: DungeonRoom,
    pillars: readonly Spot[],
): PlacedObject[] {
    const decorations: PlacedObject[] = [];
    const inset = 2.6;
    for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
    ] as const) {
        const roll = getNextFloat(rng);
        if (roll < 0.25) continue;
        const spot = place<ObjectKind>(
            roll < 0.65 ? 'crystal' : 'rubble',
            center.x + x * (width / 2 - inset),
            center.y + y * (height / 2 - inset),
        );
        if (pillars.every((pillar) => distance(pillar, spot.position) > 2.5))
            decorations.push(spot);
    }
    return decorations;
}

export const rift: RiftDef = {
    portal: place<ObjectKind>('portal', 5.5, -8),
    arrival: { x: 5.5, y: -4.5 },
    exit: 'exitPortal' satisfies ObjectKind,
    closeDelay: 10,

    generate(rng) {
        const plan = carveDungeon(rng, {
            cell: 2,
            path: 7,
            branches: 3,
            room: [6, 9],
            end: 11,
        });
        const { dungeon, rooms, passages, pillars } = plan;
        const end = rooms.find(({ role }) => role === 'end') ?? { center: dungeon.entrance };
        const few = (low: number, high: number) => getRandomInt(rng, low, high);
        const inRooms = rooms.flatMap((room) => {
            if (room.role === 'path') {
                return populate(rng, plan, 'grunt', [few(3, 4), few(1, 3), few(1, 2), 1], room);
            }
            // Side rooms are optional, so make them worth a fight.
            return room.role === 'branch'
                ? populate(rng, plan, 'grunt', [few(4, 5), few(1, 2), 1], room)
                : [];
        });
        const monsters = [
            ...inRooms,
            ...passages.flatMap((passage) => straggle(rng, plan, 'grunt', passage)),
        ];
        return {
            dungeon,
            objects: [
                ...pillars.map(({ x, y }) => place<ObjectKind>('pillar', x, y)),
                ...passages.flatMap(signpost),
                ...rooms.flatMap((room) => decorate(rng, room, pillars)),
            ],
            monsters,
            boss: place<Monster>('unhugged', end.center.x, end.center.y),
        };
    },
};
