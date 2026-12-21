import type { Placement, RoomDef } from '../sim/api.ts';
import type { actors } from './allActors.ts';
import type { entities } from './allEntities.ts';
import type { props } from './allProps.ts';

type Spot<Kind extends string> = readonly [kind: Kind, x: number, y: number];

// Players start in the middle, so that stays empty. North is up, which is towards -y.

const landmarks: readonly Spot<keyof typeof entities>[] = [
    ['riftstone', 0, -8],
    ['hugStatue', -8.5, -6],
    ['fancyChest', 6.5, -6],
    ['curioCabinet', 8.5, -8],
    ['outfitWardrobe', 6, 5.5],
];

const scenery: readonly Spot<keyof typeof props>[] = [
    ['lantern', -3, -8.5],
    ['lantern', 3, -8.5],

    ['mushrooms', -10.4, -5],
    ['mushrooms', -7, -8],

    ['bonfire', -8, 4.5],
    ['log', -8.2, 7],
    ['log', -5.6, 5.4],
    ['tent', -13, 2.5],
    ['tent', -12.5, 8.5],

    ['stall', 11.5, -1.5],
    ['crate', 13.8, 0],
    ['crate', 14.2, -1.6],
    ['crate', 9.4, 8.6],
    ['lantern', 9, 1.2],
    ['lantern', 4, 9],
    ['lantern', -3, 9.5],

    ['tree', -15.5, -11.5],
    ['tree', -12.5, -12.5],
    ['tree', -15.8, -7],
    ['tree', -6, -12.6],
    ['tree', 7.5, -12.4],
    ['tree', 11.5, -11],
    ['tree', 15.2, -12.4],
    ['tree', 15.6, -7.5],
    ['tree', 15.4, 6],
    ['tree', 13, 11.4],
    ['tree', 15.8, 12.6],
    ['tree', 7, 12.6],
    ['tree', -1, 12.8],
    ['tree', -8, 12.4],
    ['tree', -15.6, 12.4],
    ['mushrooms', 13.6, -9.6],
    ['mushrooms', 10.8, 11.6],
    ['mushrooms', -14.4, -9.6],
    ['mushrooms', -10.2, 11.2],
];

const place = ([kind, x, y]: Spot<string>): Placement => ({ kind, position: { x, y } });

const residents: readonly Spot<keyof typeof actors>[] = [['targetDummy', 9.6, -5]];

export const town = {
    width: 34,
    height: 28,
    props: scenery.map(place),
    entities: landmarks.map(place),
    // Everyone faces the middle.
    actors: residents.map((spot) => ({ ...place(spot), facing: Math.atan2(-spot[2], -spot[1]) })),
} satisfies RoomDef;
