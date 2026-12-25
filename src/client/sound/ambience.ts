import type { Content } from '../../sim/content.ts';
import { isInside } from '../../sim/dungeon.ts';
import { toLocal, toOutline } from '../../sim/rectangles.ts';
import type { Rift } from '../../sim/rift.ts';
import type { Vec2 } from '../../sim/world.ts';
import type { Surroundings } from './ambienceLayers.ts';
import { AMBIENCE_LAYERS, mixAmbience } from './ambienceLayers.ts';

/** The sea is looked for this far away, in world units, in this many directions. */
const RINGS = [1, 2, 3.5, 5, 7];
const DIRECTIONS = 12;
/** The share of what is around someone at an edge that is water. There is no more of it, as nobody walks on it. */
const ALL_WATER = 0.3;
/** Changes are slow, so it is enough to look again after this many seconds. */
const LOOK_AGAIN = 0.2;

type Place = Pick<Rift, 'dungeon' | 'tileset' | 'boss'> | null;

/** Tells how much water is around a place in town, from 0 to 1. What is closer counts more. */
export function createWaterFinder(room: Content['room']): (place: Readonly<Vec2>) => number {
    const decks = (room.decks ?? []).map((deck) => toOutline(deck));
    if (decks.length === 0) return () => 0;
    const isWater = (place: Vec2) =>
        decks.every((deck) => {
            const { x, y } = toLocal(deck, place);
            return Math.abs(x) > deck.halfWidth || Math.abs(y) > deck.halfDepth;
        });
    return ({ x, y }) => {
        let [water, all] = [0, 0];
        for (const distance of RINGS)
            for (let index = 0; index < DIRECTIONS; index++) {
                const angle = (index / DIRECTIONS) * 2 * Math.PI;
                const [toX, toY] = [Math.cos(angle) * distance, Math.sin(angle) * distance];
                all += 1 / distance;
                if (isWater({ x: x + toX, y: y + toY })) water += 1 / distance;
            }
        return Math.min(1, water / all / ALL_WATER);
    };
}

/** How far someone got from a rift's entrance to its boss, from 0 to 1. */
export function getDepth({ dungeon, boss }: NonNullable<Place>, place: Readonly<Vec2>): number {
    if (!boss) return 0;
    const { x, y } = boss.home;
    const whole = Math.hypot(dungeon.entrance.x - x, dungeon.entrance.y - y);
    const left = Math.hypot(place.x - x, place.y - y);
    return whole === 0 ? 1 : Math.min(1, Math.max(0, 1 - left / whole));
}

/** Decides what is heard of the place itself, and hands it to whoever plays loops. */
export function createAmbience(
    { room, tilesets = {} }: Pick<Content, 'room' | 'tilesets'>,
    setLoops: (loops: ReadonlyMap<string, number>) => void,
) {
    const findWater = createWaterFinder(room);
    let lookedAt = -Infinity;
    return {
        /** Call once per frame, with where we are. `time` is in seconds. */
        update(rift: Place, place: Readonly<Vec2>, time: number): void {
            if (Math.abs(time - lookedAt) < LOOK_AGAIN) return;
            lookedAt = time;
            const inRift = rift && isInside(rift.dungeon, place) ? rift : null;
            const name = inRift
                ? tilesets[inRift.tileset ?? Object.keys(tilesets)[0] ?? '']?.ambience
                : room.ambience;
            const water = inRift ? 0 : findWater(place);
            const depth = inRift ? getDepth(inRift, place) : 0;
            const around: Surroundings = { water, inland: 1 - water, depth };
            setLoops(name ? mixAmbience(AMBIENCE_LAYERS[name], around, time) : new Map());
        },
        /** Fades everything out until the next `update`. */
        rest(): void {
            lookedAt = -Infinity;
            setLoops(new Map());
        },
    };
}
