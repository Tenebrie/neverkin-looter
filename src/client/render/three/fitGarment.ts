import * as THREE from 'three/webgpu';
import type { ClothRow, ClothSpec } from './cloth.ts';
import type { PersonBuild, Ring } from './personBuild.ts';
import { getTorsoOutline } from './personBuild.ts';
import type { Garment, PersonPart } from './personShapes.ts';

// Garments are sewn for the usual build. For anyone else, every point of them moves out or in by as much
// as the body underneath does. That keeps them as thick as they were, where stretching would not.

/** The parts that a build changes, which share one outline. Limbs only move along with their joints. */
const TORSO: readonly PersonPart[] = ['hips', 'chest'];
/** The outline of the usual build. */
export const USUAL = getTorsoOutline({ size: 1, shoulders: 1, waist: 1, hips: 1, belly: 1 });

export interface Reach {
    front: number;
    back: number;
    side: number;
}

/** How far the body reaches at a height. Below the widest of the hips, things hang straight down. */
export function reachAt(rings: readonly Ring[], y: number): Reach {
    const above = rings.findIndex(([height]) => height >= y);
    const next = rings[above === -1 ? rings.length - 1 : above];
    const last = above > 0 ? rings[above - 1] : next;
    if (!next || !last) throw new Error('A body needs an outline');
    const part = next === last ? 0 : (y - last[0]) / (next[0] - last[0]);
    const mix = (index: 2 | 3 | 4) => last[index] + (next[index] - last[index]) * part;
    return { front: mix(2), back: mix(3), side: mix(4) };
}

/** How much further than the usual body this one reaches at a height. */
function differenceAt(body: readonly Ring[], y: number): Reach {
    const [own, usual] = [reachAt(body, y), reachAt(USUAL, y)];
    return {
        front: own.front - usual.front,
        back: own.back - usual.back,
        side: own.side - usual.side,
    };
}

/**
 * Moves a point as far out or in as this build does to the usual one. What is on the skin stays on the
 * skin, and what is over it stays as far away.
 */
export function createFit(build: PersonBuild): (point: THREE.Vector3) => THREE.Vector3 {
    const body = getTorsoOutline(build);
    return (point) => {
        const { x, y, z } = point;
        const usual = reachAt(USUAL, y);
        const more = differenceAt(body, y);
        const [ahead, aside] = [x / (x > 0 ? usual.front : usual.back), z / usual.side];
        // 1 on the skin. What is inside of the body moves less, down to nothing in its middle.
        const away = Math.max(1, Math.hypot(ahead, aside));
        point.x = x + (ahead / away) * (x > 0 ? more.front : more.back);
        point.z = z + (aside / away) * more.side;
        return point;
    };
}

function fitShape(
    shape: THREE.BufferGeometry,
    fit: ReturnType<typeof createFit>,
): THREE.BufferGeometry {
    // Others wear the same one.
    const fitted = shape.clone();
    const position = fitted.getAttribute('position');
    const point = new THREE.Vector3();
    for (let index = 0; index < position.count; index++) {
        const { x, y, z } = fit(point.fromBufferAttribute(position, index));
        position.setXYZ(index, x, y, z);
    }
    return fitted;
}

function fitRow(row: ClothRow, body: readonly Ring[]): ClothRow {
    const more = differenceAt(body, row.y);
    return {
        y: row.y,
        front: row.front + more.front,
        back: row.back + more.back,
        side: row.side + more.side,
    };
}

const fitParts = (parts: NonNullable<Garment['add']>, fit: ReturnType<typeof createFit>) =>
    Object.fromEntries(
        Object.entries(parts).map(([part, shapes]) => [
            part,
            TORSO.includes(part as PersonPart)
                ? shapes.map((shape) => fitShape(shape, fit))
                : shapes,
        ]),
    );

/** The same garment for someone of this build. */
export function fitGarment(garment: Garment, build: PersonBuild): Garment {
    const { add, shine, cloth, cape } = garment;
    const body = getTorsoOutline(build);
    const fit = createFit(build);
    const fitAll = (shapes: readonly THREE.BufferGeometry[]) =>
        shapes.map((shape) => fitShape(shape, fit));
    return {
        ...garment,
        ...(add && { add: fitParts(add, fit) }),
        ...(shine && { shine: fitParts(shine, fit) }),
        ...(cape && {
            cape: {
                add: fitAll(cape.add),
                ...(cape.shine && { shine: fitAll(cape.shine) }),
                ...(cape.instead && { instead: fitAll(cape.instead) }),
            },
        }),
        ...(cloth && {
            cloth: cloth.map((sheet): ClothSpec => ({
                ...sheet,
                rows: sheet.rows.map((row) => fitRow(row, body)),
            })),
        }),
    };
}
