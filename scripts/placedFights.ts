import type { Content } from '../src/sim/api.ts';
import type { EntityDef, Prop, PropDef } from '../src/sim/entities.ts';
import { getScale, getTurn } from '../src/sim/entities.ts';
import { turnBy } from '../src/sim/rectangles.ts';
import { readPaintedMesh } from './glbMesh.ts';
import type { PaintedMesh, SurfaceFight } from './surfaceFights.ts';
import { findSurfaceFights } from './surfaceFights.ts';

// Finds where models flicker that stand next to each other in a room, as each of them may be fine alone: a stain on a deck
// can lie at the same height as the paint of what stands on it.

type Box = readonly { from: number; to: number }[];

interface PlacedModel {
    kind: string;
    mesh: PaintedMesh;
    box: Box;
}

export interface PlacedFight extends SurfaceFight {
    kinds: readonly [string, string];
}

/** How far around each other's outlines to look, in metres. */
const MARGIN = 0.01;

const measureBox = (positions: ArrayLike<number>, start = 0, end = positions.length): Box =>
    [0, 1, 2].map((axis) => {
        let [from, to] = [Infinity, -Infinity];
        for (let at = start + axis; at < end; at += 3) {
            const value = positions[at] ?? 0;
            from = Math.min(from, value);
            to = Math.max(to, value);
        }
        return { from, to };
    });

const doMeet = (one: Box, other: Box) =>
    one.every(({ from, to }, axis) => {
        const across = other[axis];
        return across && from - MARGIN < across.to && to + MARGIN > across.from;
    });

/** A model where it stands in the room. Undefined for those that don't come from a file. */
function placeModel(
    def: Pick<PropDef | EntityDef, 'model'> | undefined,
    placed: Prop,
): PlacedModel | undefined {
    const model = def?.model;
    if (model?.name !== 'file') return undefined;
    const { positions, colors } = readPaintedMesh(`public/models/${model.file}.glb`);
    const scale = getScale({ model }, placed);
    const turn = getTurn({ model }, placed);
    const moved: number[] = [];
    for (let at = 0; at < positions.length; at += 3) {
        const [x = 0, y = 0, z = 0] = [0, 1, 2].map((axis) => (positions[at + axis] ?? 0) * scale);
        const spot = turnBy({ x, y: z }, turn);
        moved.push(placed.position.x + spot.x, y, placed.position.y + spot.y);
    }
    return { kind: placed.kind, mesh: { positions: moved, colors }, box: measureBox(moved) };
}

/** The triangles of both that are where the two meet, and whose they are. */
function joinWhereTheyMeet(models: readonly [PlacedModel, PlacedModel]): PaintedMesh {
    const [positions, colors, owners]: [number[], number[], number[]] = [[], [], []];
    for (const [owner, { mesh }] of models.entries()) {
        const other = models[owner === 0 ? 1 : 0].box;
        for (let at = 0; at < mesh.positions.length; at += 9) {
            if (!doMeet(measureBox(mesh.positions, at, at + 9), other)) continue;
            for (let part = 0; part < 9; part++) positions.push(mesh.positions[at + part] ?? 0);
            for (let part = 0; part < 3; part++) colors.push(mesh.colors[at / 3 + part] ?? 0);
            owners.push(owner);
        }
    }
    return { positions, colors, owners };
}

/** Where two models of the room that the game starts in flicker against each other, the largest first. */
export function findPlacedFights({
    room,
    props,
    entities,
}: Pick<Content, 'room' | 'props' | 'entities'>): PlacedFight[] {
    const models = [
        ...(room.props ?? []).flatMap((one) => placeModel(props?.[one.kind], one) ?? []),
        ...(room.entities ?? []).flatMap((one) => placeModel(entities?.[one.kind], one) ?? []),
    ];
    return models
        .flatMap((one, index) =>
            models
                .slice(index + 1)
                .filter((other) => doMeet(one.box, other.box))
                .flatMap((other) =>
                    findSurfaceFights(joinWhereTheyMeet([one, other])).map((fight) => ({
                        ...fight,
                        kinds: [one.kind, other.kind] as const,
                    })),
                ),
        )
        .sort((a, b) => b.area - a.area);
}
