import * as THREE from 'three/webgpu';
import {
    cameraPosition,
    mix,
    normalGeometry,
    normalize,
    positionGeometry,
    uniform,
} from 'three/tsl';
import { discardShape } from './discardObject.ts';
import { createGlowingMaterial } from './instances.ts';

/** Between two ghosts, in world units. */
const SPACING = 0.7;
const SECONDS = 0.32;
/** Ghosts there can be at once, for everyone together. */
const MOST = 24;

interface Ghost {
    mesh: THREE.Mesh<THREE.BufferGeometry>;
    fade: { value: number };
    color: { value: THREE.Color };
    start: number;
}

/** What someone moving fast leaves behind: their own body, clothes and all, as it was, fading. */
export function createBodyGhosts(scene: THREE.Scene) {
    const ghosts: Ghost[] = [];
    /** Where each left its last one, by actor. */
    const last = new Map<number, { x: number; z: number }>();
    const point = new THREE.Vector3();
    const normals = new THREE.Matrix3();

    const createGhost = (): Ghost => {
        const fade = uniform(0);
        const color = uniform(new THREE.Color());
        const material = createGlowingMaterial();
        material.side = THREE.FrontSide;
        const rim = normalGeometry
            .dot(normalize(cameraPosition.sub(positionGeometry)))
            .clamp(0, 1)
            .oneMinus();
        material.colorNode = mix(color, color.add(0.6), rim.mul(0.5));
        material.opacityNode = rim.max(0).pow(1.5).mul(0.7).add(0.14).mul(fade);
        const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
        mesh.frustumCulled = false;
        mesh.renderOrder = 5;
        scene.add(mesh);
        const ghost = { mesh, fade, color, start: -Infinity };
        ghosts.push(ghost);
        return ghost;
    };

    /** Room for this many corners, kept for the next one that uses this ghost. */
    const makeRoom = ({ mesh }: Ghost, corners: number) => {
        const known = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
        if (known && known.count >= corners) return;
        discardShape(mesh.geometry);
        mesh.geometry = new THREE.BufferGeometry();
        for (const name of ['position', 'normal'])
            mesh.geometry.setAttribute(
                name,
                new THREE.BufferAttribute(new Float32Array(Math.ceil(corners * 1.2) * 3), 3),
            );
    };

    const [one, two, three] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    /** Turns the corners of every triangle between these two the way that it faces. */
    const faceFlat = (
        position: THREE.BufferAttribute,
        normal: THREE.BufferAttribute,
        from: number,
        to: number,
    ) => {
        for (let at = from; at + 2 < to; at += 3) {
            one.fromBufferAttribute(position, at);
            two.fromBufferAttribute(position, at + 1).sub(one);
            three.fromBufferAttribute(position, at + 2).sub(one);
            two.cross(three).normalize();
            for (let corner = at; corner < at + 3; corner++)
                normal.setXYZ(corner, two.x, two.y, two.z);
        }
    };

    /** Writes the whole body, as it stands, into one shape. */
    const cast = (ghost: Ghost, body: THREE.Object3D) => {
        const parts: THREE.Mesh[] = [];
        body.updateMatrixWorld(true);
        body.traverseVisible((child) => {
            if (child instanceof THREE.Mesh && !(child instanceof THREE.SkinnedMesh))
                parts.push(child as THREE.Mesh);
        });
        const countOf = ({ geometry }: THREE.Mesh) =>
            geometry.index?.count ?? geometry.getAttribute('position').count;
        const corners = parts.reduce((sum, part) => sum + countOf(part), 0);
        makeRoom(ghost, corners);
        const { geometry } = ghost.mesh;
        const position = geometry.getAttribute('position') as THREE.BufferAttribute;
        const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
        let at = 0;
        for (const part of parts) {
            const { index } = part.geometry;
            const from = part.geometry.getAttribute('position');
            // Missing on what always glows, such as the stars on a gown.
            const facing = part.geometry.getAttribute('normal') as
                THREE.BufferAttribute | undefined;
            normals.getNormalMatrix(part.matrixWorld);
            for (let corner = 0; corner < countOf(part); corner++, at++) {
                const source = index ? index.getX(corner) : corner;
                point.fromBufferAttribute(from, source).applyMatrix4(part.matrixWorld);
                position.setXYZ(at, point.x, point.y, point.z);
                if (!facing) continue;
                point.fromBufferAttribute(facing, source).applyMatrix3(normals).normalize();
                normal.setXYZ(at, point.x, point.y, point.z);
            }
            if (!facing) faceFlat(position, normal, at - countOf(part), at);
        }
        geometry.setDrawRange(0, corners);
        position.needsUpdate = true;
        normal.needsUpdate = true;
    };

    return {
        /** Call every frame for whoever leaves ghosts, once their body stands where it should. */
        follow(id: number, body: THREE.Object3D, hex: number, clock: number): void {
            const { x, z } = body.position;
            const before = last.get(id);
            if (before && Math.hypot(x - before.x, z - before.z) < SPACING) return;
            last.set(id, { x, z });
            const ghost =
                ghosts.find(({ start }) => clock - start >= SECONDS) ??
                (ghosts.length < MOST ? createGhost() : undefined);
            if (!ghost) return;
            cast(ghost, body);
            ghost.start = clock;
            ghost.color.value.setHex(hex);
        },
        /** Call for whoever doesn't, so that the next time begins with a ghost where they start. */
        forget: (id: number) => last.delete(id),
        /** Call once per frame. */
        advance(clock: number): void {
            for (const { mesh, fade, start } of ghosts) {
                const age = (clock - start) / SECONDS;
                mesh.visible = age < 1;
                fade.value = Math.max(0, 1 - age) ** 1.5;
            }
        },
    };
}
