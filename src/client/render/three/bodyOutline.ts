import * as THREE from 'three/webgpu';
import {
    cameraProjectionMatrix,
    modelViewMatrix,
    positionLocal,
    uniform,
    vec2,
    vec4,
} from 'three/tsl';

/** How wide it is, in pixels of the page. */
const WIDTH = 2.5;
/** How far behind the body it is drawn, so that it only shows around it, in world units. */
const BEHIND = 0.35;
/** How many times the body is drawn, each moved another way. */
const WAYS = 8;

/**
 * An outline around one body: the body again in one colour, moved a little on screen in every
 * direction and drawn behind it. The copies hang on the parts that they copy, so they move with them.
 */
export function createBodyOutline(color: number) {
    let shownColor = color;
    /** The size of a pixel of the page, where the window is 2 wide and high. */
    const pixel = uniform(new THREE.Vector2());
    const materials = Array.from({ length: WAYS }, (_, index) => {
        const angle = (index / WAYS) * Math.PI * 2;
        const material = new THREE.MeshBasicNodeMaterial({ color });
        const seen = modelViewMatrix.mul(vec4(positionLocal, 1));
        const placed = cameraProjectionMatrix.mul(seen);
        // Only its depth, as moving it back would also move it on screen.
        const behind = cameraProjectionMatrix.mul(seen.sub(vec4(0, 0, BEHIND, 0)));
        const depth = behind.z.div(behind.w).mul(placed.w);
        const by = vec2(Math.cos(angle) * WIDTH, Math.sin(angle) * WIDTH).mul(pixel);
        material.vertexNode = vec4(placed.xy.add(by.mul(placed.w)), depth, placed.w);
        return material;
    });
    let around: THREE.Object3D | undefined;
    let copies: THREE.Mesh[] = [];

    const clear = () => {
        for (const copy of copies) copy.removeFromParent();
        copies = [];
        around = undefined;
    };
    return {
        /** Moves it to this body, or takes it away. */
        show(body: THREE.Object3D | undefined, tint = color): void {
            if (tint !== shownColor) for (const material of materials) material.color.setHex(tint);
            shownColor = tint;
            pixel.value.set(2 / window.innerWidth, 2 / window.innerHeight);
            if (body === around) return;
            clear();
            if (!body) return;
            around = body;
            const parts: THREE.Mesh[] = [];
            body.traverseVisible((child) => {
                if (!(child instanceof THREE.Mesh)) return;
                const part = child as THREE.Mesh<
                    THREE.BufferGeometry,
                    THREE.Material | THREE.Material[]
                >;
                // Light, such as the column of the conduit, hides nothing, so its copies would fill it.
                if ([part.material].flat().every(({ depthWrite }) => depthWrite)) parts.push(part);
            });
            for (const part of parts)
                for (const material of materials) {
                    const copy =
                        part instanceof THREE.SkinnedMesh
                            ? new THREE.SkinnedMesh(part.geometry, material)
                            : new THREE.Mesh(part.geometry, material);
                    if (copy instanceof THREE.SkinnedMesh && part instanceof THREE.SkinnedMesh)
                        copy.bind(part.skeleton, part.bindMatrix);
                    copy.frustumCulled = false;
                    part.add(copy);
                    copies.push(copy);
                }
        },
        /** Call before this body is thrown away or changes, as the copies would go with it. */
        forget(body: THREE.Object3D): void {
            if (body === around) clear();
        },
    };
}
