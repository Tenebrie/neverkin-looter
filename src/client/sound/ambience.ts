import type { Content } from '../../sim/content.ts';
import { isInside } from '../../sim/dungeon.ts';
import { toLocal, toOutline } from '../../sim/rectangles.ts';
import type { Hum } from '../../sim/ambiences.ts';
import type { Placement, Prop } from '../../sim/entities.ts';
import type { Rift } from '../../sim/rift.ts';
import type { Vec2 } from '../../sim/world.ts';
import type { Surroundings } from './ambienceLayers.ts';
import { AMBIENCE_LAYERS, mixAmbience, mixHums } from './ambienceLayers.ts';

/** Water is heard from this far away, in world units. The middle of town is about as far from it. */
const EARSHOT = 10;
/** It is looked for in this many directions, and what the closest of them find counts. */
const DIRECTIONS = 16;
const CLOSEST = 5;
/** How far apart the places are where it is looked for. Gaps between planks are narrower. */
const STEP = 0.75;
/** Changes are slow, so it is enough to look again after this many seconds. */
const LOOK_AGAIN = 0.2;

type Place =
    | (Pick<Rift, 'dungeon' | 'tileset' | 'boss' | 'exit' | 'training'> &
          Partial<Pick<Rift, 'props'>>)
    | null;

/** Tells how close the water is to a place in town, from 0 out of earshot to about 1 at an edge. */
export function createWaterFinder(room: Content['room']): (place: Readonly<Vec2>) => number {
    const decks = (room.decks ?? []).map((deck) => toOutline(deck));
    if (decks.length === 0) return () => 0;
    const isWater = (place: Vec2) =>
        decks.every((deck) => {
            const { x, y } = toLocal(deck, place);
            return Math.abs(x) > deck.halfWidth || Math.abs(y) > deck.halfDepth;
        });
    const findDistance = ({ x, y }: Readonly<Vec2>, angle: number) => {
        const [toX, toY] = [Math.cos(angle), Math.sin(angle)];
        for (let distance = STEP; distance < EARSHOT; distance += STEP)
            if (isWater({ x: x + toX * distance, y: y + toY * distance })) return distance - STEP;
        return EARSHOT;
    };
    return (place) => {
        const distances = Array.from({ length: DIRECTIONS }, (_, index) =>
            findDistance(place, (index / DIRECTIONS) * 2 * Math.PI),
        );
        // Several, so that a single narrow gap doesn't sound like the open sea.
        const closest = distances.sort((a, b) => a - b).slice(0, CLOSEST);
        const average = closest.reduce((sum, distance) => sum + distance, 0) / CLOSEST;
        return 1 - average / EARSHOT;
    };
}

/** How far someone got from a rift's entrance to its end, from 0 to 1. */
export function getDepth(
    { dungeon, boss, exit }: NonNullable<Place>,
    place: Readonly<Vec2>,
): number {
    const end = boss?.home ?? exit;
    if (!end) return 0;
    const { x, y } = end;
    const whole = Math.hypot(dungeon.entrance.x - x, dungeon.entrance.y - y);
    const left = Math.hypot(place.x - x, place.y - y);
    return whole === 0 ? 1 : Math.min(1, Math.max(0, 1 - left / whole));
}

/** Decides what is heard of the place itself, and hands it to whoever plays loops. */
export function createAmbience(
    {
        room,
        tilesets = {},
        props = {},
        entities = {},
        rift: rules,
    }: Pick<Content, 'room' | 'tilesets' | 'props' | 'entities' | 'rift'>,
    setLoops: (loops: ReadonlyMap<string, number>) => void,
) {
    const findWater = createWaterFinder(room);
    const listHums = (
        placed: readonly (Prop | Placement)[] = [],
        defs: Readonly<Record<string, { hum?: Hum } | undefined>>,
    ) =>
        placed.flatMap(({ kind, position }) => {
            const hum = defs[kind]?.hum;
            return hum ? [{ hum, position }] : [];
        });
    const inTown = [...listHums(room.props, props), ...listHums(room.entities, entities)];
    const nameAmbience = ({ training, tileset }: NonNullable<Place>) =>
        training
            ? rules?.training?.ambience
            : tilesets[tileset ?? Object.keys(tilesets)[0] ?? '']?.ambience;
    let lookedAt = -Infinity;
    return {
        /** Call once per frame, with where we are. `time` is in seconds. */
        update(rift: Place, place: Readonly<Vec2>, time: number): void {
            if (Math.abs(time - lookedAt) < LOOK_AGAIN) return;
            lookedAt = time;
            const inRift = rift && isInside(rift.dungeon, place) ? rift : null;
            const name = inRift ? nameAmbience(inRift) : room.ambience;
            const water = inRift ? 0 : findWater(place);
            const depth = inRift ? getDepth(inRift, place) : 0;
            const around: Surroundings = { water, inland: 1 - water, depth };
            const hums = inRift ? listHums(inRift.props, props) : inTown;
            const distances = hums.map(
                ({ hum, position }) =>
                    [hum, Math.hypot(position.x - place.x, position.y - place.y)] as const,
            );
            setLoops(
                new Map([
                    ...(name ? mixAmbience(AMBIENCE_LAYERS[name], around, time) : []),
                    ...mixHums(distances),
                ]),
            );
        },
        /** Fades everything out until the next `update`. */
        rest(): void {
            lookedAt = -Infinity;
            setLoops(new Map());
        },
    };
}
