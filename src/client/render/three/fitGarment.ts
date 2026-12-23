import type * as THREE from 'three/webgpu';
import type { ClothRow, ClothSpec } from './cloth.ts';
import type { PersonBuild, Ring } from './personBuild.ts';
import { getTorsoOutline } from './personBuild.ts';
import type { Garment, PersonPart } from './personShapes.ts';

// Garments are sewn for the usual build. For anyone else, every point of them moves out or in by as much
// as the body underneath does. That keeps them as thick as they were, where stretching would not.

/** The parts that a build changes, which share one outline. Limbs only move along with their joints. */
const TORSO: readonly PersonPart[] = ['hips', 'chest'];
const USUAL = getTorsoOutline({ size: 1, shoulders: 1, waist: 1, hips: 1, belly: 1 });

interface Reach {
    front: number;
    back: number;
    side: number;
}

/** How far the body reaches at a height. Below the widest of the hips, things hang straight down. */
function reachAt(rings: readonly Ring[], y: number): Reach {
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

function fitShape(shape: THREE.BufferGeometry, body: readonly Ring[]): THREE.BufferGeometry {
    // Others wear the same one.
    const fitted = shape.clone();
    const position = fitted.getAttribute('position');
    for (let index = 0; index < position.count; index++) {
        const [x, y, z] = [position.getX(index), position.getY(index), position.getZ(index)];
        const usual = reachAt(USUAL, y);
        const more = differenceAt(body, y);
        const [ahead, aside] = [x / (x > 0 ? usual.front : usual.back), z / usual.side];
        // 1 on the skin. What is inside of the body moves less, down to nothing in its middle.
        const away = Math.max(1, Math.hypot(ahead, aside));
        position.setX(index, x + (ahead / away) * (x > 0 ? more.front : more.back));
        position.setZ(index, z + (aside / away) * more.side);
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

const fitParts = (parts: NonNullable<Garment['add']>, body: readonly Ring[]) =>
    Object.fromEntries(
        Object.entries(parts).map(([part, shapes]) => [
            part,
            TORSO.includes(part as PersonPart)
                ? shapes.map((shape) => fitShape(shape, body))
                : shapes,
        ]),
    );

/** The same garment for someone of this build. */
export function fitGarment(garment: Garment, build: PersonBuild): Garment {
    const { add, shine, cloth } = garment;
    const body = getTorsoOutline(build);
    return {
        ...garment,
        ...(add && { add: fitParts(add, body) }),
        ...(shine && { shine: fitParts(shine, body) }),
        ...(cloth && {
            cloth: cloth.map((sheet): ClothSpec => ({
                ...sheet,
                rows: sheet.rows.map((row) => fitRow(row, body)),
            })),
        }),
    };
}
