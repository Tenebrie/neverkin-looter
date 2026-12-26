import * as THREE from 'three/webgpu';
import type { ActorView, PlainActorModel, Pose } from '../../src/client/render/renderer.ts';
import type { CreateShape } from '../../src/client/render/three/actorModels.ts';

/** What a test asks of a monster's model: what it is made of, and how much room it takes as it moves. */
export function describeModel(
    createShape: CreateShape<PlainActorModel>,
    model: PlainActorModel,
    radius: number,
) {
    const create = () =>
        createShape(model, radius, (color) => new THREE.MeshStandardNodeMaterial({ color }));
    return {
        count: () => {
            const { body, materials } = create();
            const meshes: THREE.Mesh[] = [];
            body.traverse((child) => {
                if (child instanceof THREE.Mesh) meshes.push(child as THREE.Mesh);
            });
            return {
                triangles: meshes.reduce(
                    (sum, { geometry }) => sum + geometry.getAttribute('position').count / 3,
                    0,
                ),
                meshes: meshes.length,
                materials: new Set([...materials, ...meshes.map(({ material }) => material)]).size,
            };
        },
        /** The box around it, as its bones bend it, after so many seconds in this pose. */
        measure: (
            pose?: { name: Pose; progress: number },
            { state, seconds = 0.2 }: { state?: ActorView['state']; seconds?: number } = {},
        ): THREE.Box3 => {
            const { body, sway } = create();
            for (let frame = 0; frame < seconds * 60; frame++)
                sway?.(frame / 60, 1 / 60, 0, pose, 1, undefined, state);
            body.updateMatrixWorld(true);
            return new THREE.Box3().setFromObject(body, true);
        },
    };
}
