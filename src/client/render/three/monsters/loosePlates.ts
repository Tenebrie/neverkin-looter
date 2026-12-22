import * as THREE from 'three/webgpu';
import type { Paint } from '../loftShapes.ts';
import { clamp, finishShape, smooth } from './dockRig.ts';
import type { Place } from './monsterShapes.ts';

// Plates that sit on a body, each on a bone of its own, and drop off it as it loses health.

/** A plate in its own space: around its middle, with its outside towards +y. */
export interface Plate {
    at: Place;
    turn: THREE.Quaternion;
    shape: THREE.BufferGeometry;
}

/** A point on a body, this far out from it. */
export type Surface = (across: number, along: number, out: number) => THREE.Vector3;

/**
 * Bends a plate around a surface: thick, chamfered at its edges, riveted at its corners, and closed
 * behind, as it can be seen from there once it has dropped.
 */
export function createPlate(
    surface: Surface,
    [across, acrossEnd]: readonly [number, number],
    [along, alongEnd]: readonly [number, number],
    {
        thick = 0.09,
        steps = 3,
        paint,
        rivet,
    }: { thick?: number; steps?: number; paint: Paint; rivet: Paint },
): Plate {
    const rows = 2;
    const inset = 0.07;
    const point = (column: number, row: number, out: number, chamfer: number) => {
        const part = (index: number, count: number) =>
            chamfer + (index / count) * (1 - chamfer * 2);
        return surface(
            across + (acrossEnd - across) * part(column, steps),
            along + (alongEnd - along) * part(row, rows),
            out,
        );
    };
    const middle = point(steps / 2, 1, thick / 2, 0);
    const out = point(steps / 2, 1, 1, 0)
        .sub(point(steps / 2, 1, 0, 0))
        .normalize();
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), out);
    const back = turn.clone().invert();
    const toPlate = (at: THREE.Vector3) => at.sub(middle).applyQuaternion(back);

    const points: number[] = [];
    const normals: number[] = [];
    const addFace = (corners: readonly THREE.Vector3[], away: THREE.Vector3) => {
        const [a, b, c, d] = corners as [
            THREE.Vector3,
            THREE.Vector3,
            THREE.Vector3,
            THREE.Vector3,
        ];
        const normal = new THREE.Vector3()
            .crossVectors(
                new THREE.Vector3().subVectors(c, a),
                new THREE.Vector3().subVectors(d, b),
            )
            .normalize();
        const isOut = normal.dot(away) > 0;
        if (!isOut) normal.negate();
        for (const corner of isOut ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) {
            points.push(...corner.toArray());
            normals.push(...normal.toArray());
        }
    };
    const up = new THREE.Vector3(0, 1, 0);
    const down = new THREE.Vector3(0, -1, 0);
    const cell = (column: number, row: number, height: number, chamfer: number) =>
        [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
        ].map(([dx = 0, dy = 0]) => toPlate(point(column + dx, row + dy, height, chamfer)));
    for (let column = 0; column < steps; column++)
        for (let row = 0; row < rows; row++) addFace(cell(column, row, thick, inset), up);
    // One face is enough behind.
    addFace(
        [
            [0, 0],
            [steps, 0],
            [steps, rows],
            [0, rows],
        ].map(([column = 0, row = 0]) => toPlate(point(column, row, 0, 0))),
        down,
    );
    const edge = [
        ...Array.from({ length: steps }, (_, index) => [index, 0]),
        ...Array.from({ length: rows }, (_, index) => [steps, index]),
        ...Array.from({ length: steps }, (_, index) => [steps - index, rows]),
        ...Array.from({ length: rows }, (_, index) => [0, rows - index]),
    ] as [number, number][];
    edge.forEach(([column, row], index) => {
        const [nextColumn, nextRow] = edge[(index + 1) % edge.length] ?? [column, row];
        const face = [
            toPlate(point(column, row, 0, 0)),
            toPlate(point(nextColumn, nextRow, 0, 0)),
            toPlate(point(nextColumn, nextRow, thick, inset)),
            toPlate(point(column, row, thick, inset)),
        ];
        const away = face.reduce((sum, corner) => sum.add(corner), new THREE.Vector3()).setY(0.01);
        addFace(face, away);
    });
    const createShape = (positions: number[], directions: number[]) => {
        const shape = new THREE.BufferGeometry();
        shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        shape.setAttribute('normal', new THREE.Float32BufferAttribute(directions, 3));
        return shape;
    };
    const sheet = finishShape(createShape(points, normals), paint, 0, 0.07);

    // Rivets, as small pyramids, big enough to be seen from the game's camera.
    const heads: number[] = [];
    const looks: number[] = [];
    for (const [column, row] of [
        [0.35, 0.28],
        [steps - 0.35, 0.28],
        [0.35, rows - 0.28],
        [steps - 0.35, rows - 0.28],
    ] as const) {
        const foot = toPlate(point(column, row, thick * 0.9, inset));
        const tip = toPlate(point(column, row, thick + 0.045, inset));
        const corners = [0, 1, 2, 3].map((corner) => {
            const angle = (corner / 4) * Math.PI * 2;
            return foot
                .clone()
                .add(new THREE.Vector3(Math.cos(angle) * 0.045, 0, Math.sin(angle) * 0.045));
        });
        corners.forEach((corner, index) => {
            const next = corners[(index + 1) % 4] ?? corner;
            const normal = new THREE.Vector3().crossVectors(
                new THREE.Vector3().subVectors(tip, next),
                new THREE.Vector3().subVectors(corner, next),
            );
            const isOut = normal.y > 0;
            normal.normalize().multiplyScalar(isOut ? 1 : -1);
            for (const one of isOut ? [next, tip, corner] : [corner, tip, next]) {
                heads.push(...one.toArray());
                looks.push(...normal.toArray());
            }
        });
    }
    const rivets = finishShape(createShape(heads, looks), rivet);
    return { at: middle.toArray(), turn, shape: mergeAll(sheet, rivets) };
}

function mergeAll(...shapes: THREE.BufferGeometry[]): THREE.BufferGeometry {
    const merged = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color', 'shine']) {
        const attributes = shapes.map((shape) => shape.getAttribute(name));
        merged.setAttribute(
            name,
            new THREE.Float32BufferAttribute(
                attributes.flatMap(({ array }) => Array.from(array)),
                attributes[0]?.itemSize ?? 3,
            ),
        );
    }
    return merged;
}

/** How long a plate lies on the ground, and how long it takes to sink away. */
const LIES = 5;
const SINKS = 1.2;
const GRAVITY = 15;
/** How much health must come back before a plate does, so that it doesn't flicker at the edge. */
const REGROWS = 0.04;

/** A bone with a plate on it, and the health below which it drops. */
export interface LoosePlate {
    bone: THREE.Bone;
    falls: number;
}

/**
 * Drops plates off a body as its health falls below theirs. They tumble to the ground where the
 * body was then, lie there for a while and sink. If the health comes back, so do they.
 */
export function createLoosePlates(
    body: THREE.Object3D,
    plates: readonly LoosePlate[],
): (step: number, health: number, rattle: number, clock: number) => void {
    const flat = new THREE.Quaternion();
    const matrix = new THREE.Matrix4();
    const toBody = new THREE.Matrix4();
    const turned = new THREE.Quaternion();
    const shown = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const list = plates.map(({ bone, falls }) => ({
        bone,
        falls,
        parent: bone.parent ?? body,
        rest: { at: bone.position.clone(), turn: bone.quaternion.clone() },
        state: 'worn',
        /** Where it is in the world once it has dropped, not on the body, which walks on. */
        at: new THREE.Vector3(),
        turn: new THREE.Quaternion(),
        size: new THREE.Vector3(),
        speed: new THREE.Vector3(),
        axis: new THREE.Vector3(),
        time: 0,
        /** How much of it has grown back. */
        grown: 1,
    }));
    let isNew = true;
    /** Until the next one may drop, so that a heavy hit sends them off one after another. */
    let pause = 0;
    return (step, health, rattle, clock) => {
        pause -= step;
        body.updateMatrix();
        toBody.copy(body.matrix).invert();
        list.forEach((plate, index) => {
            const { bone, falls, parent, rest } = plate;
            const isOff = health <= falls;
            if (plate.state === 'worn' && isOff && isNew) {
                // Lost before anyone saw it.
                plate.state = 'gone';
            } else if (plate.state === 'worn' && isOff && pause <= 0) {
                pause = 0.07;
                body.updateMatrixWorld(true);
                bone.matrixWorld.decompose(plate.at, plate.turn, plate.size);
                body.add(bone);
                bone.matrixAutoUpdate = false;
                plate.state = 'falling';
                plate.time = 0;
                plate.speed.subVectors(plate.at, body.position).setY(0).normalize();
                plate.axis.set(plate.speed.z, 0.3, -plate.speed.x).normalize();
                plate.speed.multiplyScalar(1.8 + Math.random()).setY(2.6 + Math.random());
            } else if (plate.state !== 'worn' && health > falls + REGROWS) {
                parent.add(bone);
                bone.matrixAutoUpdate = true;
                plate.state = 'worn';
                plate.grown = 0;
            }

            if (plate.state === 'worn') {
                plate.grown = Math.min(1, plate.grown + step * 3);
                bone.scale.setScalar(Math.max(0.001, smooth(plate.grown)));
                bone.position.copy(rest.at);
                bone.quaternion.copy(rest.turn);
                // It shakes on its rivets, the next one to go the most.
                const loose = clamp(1 - (health - falls) / 0.2);
                bone.rotateX(Math.sin(clock * 43 + index * 2) * rattle * (0.05 + 0.1 * loose));
                bone.rotateZ(Math.sin(clock * 37 + index) * rattle * 0.05 + loose * 0.12);
                return;
            }
            plate.time += step;
            if (plate.state === 'falling') {
                plate.speed.y -= GRAVITY * step;
                plate.at.addScaledVector(plate.speed, step);
                turned.setFromAxisAngle(plate.axis, step * 6);
                plate.turn.premultiply(turned);
                if (plate.at.y < 0.12 && plate.speed.y < 0) {
                    plate.at.y = 0.12;
                    plate.state = 'lying';
                    plate.time = 0;
                }
            } else if (plate.state === 'lying') {
                // One small hop, sliding on, and then flat with its outside up.
                const slide = Math.exp(-plate.time * 6) * step;
                plate.at.x += plate.speed.x * slide;
                plate.at.z += plate.speed.z * slide;
                const hop = clamp(plate.time / 0.25);
                const sunk = smooth(clamp((plate.time - LIES) / SINKS));
                plate.at.y = 0.12 + Math.sin(hop * Math.PI) * 0.16 - sunk * 0.4;
                shown.copy(up).applyQuaternion(plate.turn);
                flat.setFromUnitVectors(shown, up).multiply(plate.turn);
                plate.turn.slerp(flat, 1 - Math.exp(-step * 14));
                if (plate.time > LIES + SINKS) plate.state = 'gone';
            }
            if (plate.state === 'gone') matrix.makeScale(0, 0, 0);
            else matrix.compose(plate.at, plate.turn, plate.size).premultiply(toBody);
            if (plate.state === 'gone' && bone.parent !== body) {
                body.add(bone);
                bone.matrixAutoUpdate = false;
            }
            bone.matrix.copy(matrix);
            bone.matrixWorldNeedsUpdate = true;
        });
        isNew = false;
    };
}
