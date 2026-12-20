import type { DungeonRoom, PlacedObject, RiftDef, Rng } from '../sim/api.ts';
import { carveDungeon, nextFloat, randomInt } from '../sim/api.ts';
import type { actors } from './actors.ts';
import type { objects } from './objects.ts';

type ObjectKind = keyof typeof objects;
type Monster = keyof typeof actors;

const place = <Kind extends string>(kind: Kind, x: number, y: number): PlacedObject => ({
  kind,
  position: { x, y },
});

/** A group standing close together, somewhere in the room but away from its walls. */
function pack(rng: Rng, kind: Monster, size: number, room: DungeonRoom): PlacedObject[] {
  const away = 3.5;
  const x = room.center.x + (nextFloat(rng) - 0.5) * (room.width - away * 2);
  const y = room.center.y + (nextFloat(rng) - 0.5) * (room.height - away * 2);
  return Array.from({ length: size }, () =>
    place(kind, x + (nextFloat(rng) - 0.5) * 3, y + (nextFloat(rng) - 0.5) * 3),
  );
}

const isApart = (a: PlacedObject['position'], b: PlacedObject['position']) =>
  Math.hypot(a.x - b.x, a.y - b.y) > 2.5;

/** Puts something in most corners, unless a pillar is already there. */
function decorate(
  rng: Rng,
  { center, width, height }: DungeonRoom,
  pillars: readonly PlacedObject['position'][],
): PlacedObject[] {
  const decorations: PlacedObject[] = [];
  const inset = 2.6;
  for (const [x, y] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    const roll = nextFloat(rng);
    if (roll < 0.25) continue;
    const kind: ObjectKind = roll < 0.5 ? 'brazier' : roll < 0.8 ? 'crystal' : 'rubble';
    const spot = place(
      kind,
      center.x + x * (width / 2 - inset),
      center.y + y * (height / 2 - inset),
    );
    if (pillars.every((pillar) => isApart(pillar, spot.position))) decorations.push(spot);
  }
  return decorations;
}

export const rift: RiftDef = {
  portal: place<ObjectKind>('portal', 5.5, -8),
  arrival: { x: 5.5, y: -4.5 },
  exit: 'exitPortal' satisfies ObjectKind,
  closeDelay: 10,

  generate(rng) {
    const { dungeon, rooms, pillars } = carveDungeon(rng, {
      cell: 2,
      path: 7,
      branches: 3,
      room: [6, 9],
      end: 11,
    });
    const end = rooms.find(({ role }) => role === 'end') ?? { center: dungeon.entrance };
    const monsters = rooms.flatMap((room) => {
      if (room.role === 'path') {
        return [
          ...pack(rng, 'grunt', randomInt(rng, 3, 5), room),
          ...pack(rng, 'grunt', randomInt(rng, 3, 5), room),
        ];
      }
      // Side rooms are optional, so make them worth a fight.
      return room.role === 'branch' ? pack(rng, 'grunt', randomInt(rng, 6, 8), room) : [];
    });
    return {
      dungeon,
      objects: [
        ...pillars.map(({ x, y }) => place<ObjectKind>('pillar', x, y)),
        ...rooms.flatMap((room) => decorate(rng, room, pillars)),
      ],
      monsters,
      boss: place<Monster>('unhugged', end.center.x, end.center.y),
    };
  },
};
