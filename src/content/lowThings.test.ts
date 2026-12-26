import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { PropDef } from '../sim/entities.ts';
import { getScale } from '../sim/entities.ts';
import { createGround } from '../sim/ground.ts';
import { findLanding } from '../sim/landing.ts';
import type { Vec2 } from '../sim/world.ts';
import { places } from './allPlaces.ts';
import type { PlaceDef } from './definePlace.ts';
import { content } from './gameContent.ts';

/** Whatever is taller than this, in metres, is taller than a person. */
const PERSON = 2;
/** From how many directions each is tried. */
const ROUNDS = 24;
/** As large as the largest body that leaps. */
const RADIUS = 0.6;
const LEAP = 6;

/**
 * Taller than a person, but posts that one gets past, and that were never in the way of attacks either. A mark on them
 * would stop shots as well.
 */
const POSTS = ['mooringPost', 'lampPost', 'rainBarrel'];

/** How high a prop reaches, by the corners of its meshes. Undefined for those that have no file. */
function measureHeight(def: PropDef): number | undefined {
    const { model } = def;
    if (model?.name !== 'file') return undefined;
    const file = readFileSync(`public/models/${model.file}.glb`);
    const json = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))) as {
        meshes: { primitives: { attributes: { POSITION: number } }[] }[];
        accessors: { max: number[] }[];
    };
    const tops = json.meshes.flatMap(({ primitives }) =>
        primitives.map(({ attributes }) => json.accessors[attributes.POSITION]?.max[1] ?? 0),
    );
    return Math.max(...tops) * getScale(def, {});
}

const props: Readonly<Record<string, PropDef>> = content.props;
const pieces = Object.entries<PlaceDef>(places).flatMap(([place, { pieces: list }]) =>
    list.map((one) => ({ place, ...one })),
);

it('marks whatever is taller than a person as tall, and nothing else', () => {
    const inRooms = new Set(
        pieces.flatMap(({ piece }) => (piece.ground === 'water' ? [] : [piece.prop])),
    );
    for (const [name, def] of Object.entries(props)) {
        const height = measureHeight(def);
        if (height === undefined || POSTS.includes(name)) continue;
        if (def.solid === undefined && !inRooms.has(name)) continue;
        expect(def.isTall === true, `${name}, ${height.toFixed(2)} m high`).toBe(height > PERSON);
        // Only what is solid can be in the way.
        if (def.isTall) expect(def.solid, name).toBeDefined();
    }
});

it.each(pieces)('of $place, $name is leapt over if it is low, and never landed in', (one) => {
    const { piece, columns, rows } = one;
    const margin = 6;
    const [width, depth] = [columns + margin * 2, rows + margin * 2];
    const isWater = piece.ground === 'water';
    const at = (column: number, row: number) => {
        if (column === 0 || row === 0 || column === width - 1 || row === depth - 1) return '#';
        const isIn =
            column >= margin && column < margin + columns && row >= margin && row < margin + rows;
        if (!isIn || piece.fills === 'spot') return '.';
        return isWater ? ',' : 'x';
    };
    const lines = Array.from({ length: depth }, (_, row) =>
        Array.from({ length: width }, (_value, column) => at(column, row)).join(''),
    );
    const origin = { x: 1000, y: 1000 };
    const middle = { x: origin.x + width, y: origin.y + depth };
    const cells = piece.fills === 'cell' ? columns * rows : 1;
    const placed = Array.from({ length: cells }, (_, index) => ({
        kind: piece.prop,
        position:
            piece.fills === 'cell'
                ? {
                      x: origin.x + (margin + (index % columns) + 0.5) * 2,
                      y: origin.y + (margin + Math.floor(index / columns) + 0.5) * 2,
                  }
                : middle,
    }));
    const dungeon = { origin, cell: 2, rows: lines, entrance: { x: 1003, y: 1003 } };
    const ground = createGround(content, { rift: { dungeon, props: placed }, plainEntities: [] });
    const hasRoom = (position: Vec2) => {
        const body = { position: { ...position }, velocity: { x: 0, y: 0 } };
        ground.confine(body, RADIUS);
        return Math.hypot(body.position.x - position.x, body.position.y - position.y) < 0.02;
    };
    const stops = isWater || props[piece.prop]?.isTall === true;
    // From right in front of each side, to right behind it.
    const [halfWidth, halfDepth] = piece.fills === 'spot' ? [0.3, 0.3] : [columns, rows];
    for (const [half, x, y] of [
        [halfWidth, 1, 0],
        [halfWidth, -1, 0],
        [halfDepth, 0, 1],
        [halfDepth, 0, -1],
    ] as const) {
        const away = half + RADIUS + 0.02;
        const from = { x: middle.x - x * away, y: middle.y - y * away };
        const landed = findLanding(ground, from, Math.atan2(y, x), LEAP, RADIUS);
        const past = (landed.x - middle.x) * x + (landed.y - middle.y) * y;
        const aside = Math.abs((landed.x - middle.x) * y) + Math.abs((landed.y - middle.y) * x);
        expect(hasRoom(landed)).toBe(true);
        // Far longer than a leap, such as a row of trolleys, one is still on this side of it.
        if (stops || half * 2 + RADIUS * 2 > LEAP + 2.6) expect(past < 0 || aside > 0.5).toBe(true);
        else expect(past).toBeGreaterThanOrEqual(half);
    }
    // And from anywhere around it, in any direction, nobody gets stuck.
    for (let round = 0; round < ROUNDS; round++) {
        const angle = (round / ROUNDS) * Math.PI * 2;
        for (const far of [3, 4.5, 6]) {
            const from = {
                x: middle.x + Math.cos(angle) * far,
                y: middle.y + Math.sin(angle) * far,
            };
            if (!hasRoom(from)) continue;
            for (const turn of [-0.5, 0, 0.5])
                expect(
                    hasRoom(findLanding(ground, from, angle + Math.PI + turn, LEAP, RADIUS)),
                ).toBe(true);
        }
    }
});
