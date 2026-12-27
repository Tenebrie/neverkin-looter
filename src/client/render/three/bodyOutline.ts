import * as THREE from 'three/webgpu';
import { cameraProjectionMatrix, modelViewMatrix, positionLocal, uniform, vec4 } from 'three/tsl';
import { borrowShape, discardObject } from './discardObject.ts';

/** How wide it is, in pixels of the page. */
const WIDTH = 2.5;
/** How far behind the body it is drawn, so that it only shows around it, in world units. */
const BEHIND = 0.35;
/** How many times the body is drawn, each moved another way. */
const WAYS = 8;

/** Which way each of them is moved. */
const ways = Array.from({ length: WAYS }, (_, index) => {
    const angle = (index / WAYS) * Math.PI * 2;
    return new THREE.Vector2(Math.cos(angle) * WIDTH, Math.sin(angle) * WIDTH);
});

type Part = THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;

function listParts(body: THREE.Object3D): Part[] {
    const parts: Part[] = [];
    body.traverseVisible((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const part = child as Part;
        // Light, such as the column of the conduit, hides nothing, so its copies would fill it.
        if ([part.material].flat().every(({ depthWrite }) => depthWrite)) parts.push(part);
    });
    return parts;
}

/** The same for all parts that three.js can draw with one shader. */
function getKind(part: Part): string {
    const attributes = Object.entries(part.geometry.attributes)
        .map(([name, { itemSize, normalized }]) => `${name} ${itemSize} ${normalized}`)
        .sort();
    const bones = part instanceof THREE.SkinnedMesh ? part.skeleton.bones.length : 0;
    return `${attributes.join()} ${bones}`;
}

/**
 * An outline around one body: the body again in one colour, moved a little on screen in every
 * direction and drawn behind it. The copies hang on the parts that they copy, so they move with them.
 */
export function createBodyOutline(color: number) {
    let shownColor = color;
    /** The size of a pixel of the page, where the window is 2 wide and high. */
    const pixel = uniform(new THREE.Vector2());
    // One material for all ways, so that there is only one shader to prepare.
    const way = uniform(new THREE.Vector2()).onObjectUpdate(
        ({ object }) => object?.userData['way'] as THREE.Vector2,
    );
    const material = new THREE.MeshBasicNodeMaterial({ color });
    const seen = modelViewMatrix.mul(vec4(positionLocal, 1));
    const placed = cameraProjectionMatrix.mul(seen);
    // Only its depth, as moving it back would also move it on screen.
    const behind = cameraProjectionMatrix.mul(seen.sub(vec4(0, 0, BEHIND, 0)));
    const depth = behind.z.div(behind.w).mul(placed.w);
    material.vertexNode = vec4(placed.xy.add(way.mul(pixel).mul(placed.w)), depth, placed.w);
    let around: THREE.Object3D | undefined;
    let copies: THREE.Mesh[] = [];

    const addCopy = (part: Part, by: THREE.Vector2 | undefined): THREE.Mesh => {
        const copy = borrowShape(
            part instanceof THREE.SkinnedMesh
                ? new THREE.SkinnedMesh(part.geometry, material)
                : new THREE.Mesh(part.geometry, material),
        );
        if (copy instanceof THREE.SkinnedMesh && part instanceof THREE.SkinnedMesh)
            copy.bind(part.skeleton, part.bindMatrix);
        copy.frustumCulled = false;
        copy.userData['way'] = by;
        part.add(copy);
        return copy;
    };
    const clear = () => {
        for (const copy of copies) discardObject(copy);
        copies = [];
        around = undefined;
    };
    return {
        /**
         * Keeps the shader for everything like these bodies, which have to stay around and be drawn once. Without that,
         * it would be prepared anew each time.
         */
        prepare(bodies: THREE.Object3D): void {
            const kinds = new Map(listParts(bodies).map((part) => [getKind(part), part]));
            for (const part of kinds.values()) addCopy(part, ways[0]);
        },
        /** Moves it to this body, or takes it away. */
        show(body: THREE.Object3D | undefined, tint = color): void {
            if (tint !== shownColor) material.color.setHex(tint);
            shownColor = tint;
            pixel.value.set(2 / window.innerWidth, 2 / window.innerHeight);
            if (body === around) return;
            clear();
            if (!body) return;
            around = body;
            copies = listParts(body).flatMap((part) => ways.map((by) => addCopy(part, by)));
        },
        /** Call before this body is thrown away or changes, as the copies would go with it. */
        forget(body: THREE.Object3D): void {
            if (body === around) clear();
        },
    };
}
