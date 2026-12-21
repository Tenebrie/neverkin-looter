import * as THREE from 'three/webgpu';
import type { DropView } from '../renderer.ts';
import { DROP_SECONDS } from '../renderer.ts';

const CLOTH = 0xd9c7a0;
/** How high things fly when they drop. */
const ARC_HEIGHT = 1.4;
/** A shaft of light shows where something landed, and fades over this long. */
const SHAFT_SECONDS = 2.5;

interface DropModel {
    group: THREE.Group;
    bundle: THREE.Group;
    shaft: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
}

/** Items on the ground: small bundles that arc out to where they land, then glint. */
export function createDropModels(scene: THREE.Scene, glow: THREE.Node<'vec3'>) {
    const cloth = new THREE.MeshStandardNodeMaterial({ color: CLOTH, roughness: 0.9 });
    cloth.emissiveNode = glow;
    const bundleShape = new THREE.SphereGeometry(0.2, 12, 8);
    const knotShape = new THREE.ConeGeometry(0.09, 0.16, 8);
    const shaftShape = new THREE.CylinderGeometry(0.05, 0.12, 2.2, 10, 1, true);
    shaftShape.translate(0, 1.1, 0);
    const models = new Map<number, DropModel>();

    const create = (): DropModel => {
        const group = new THREE.Group();
        const bundle = new THREE.Group();
        const body = new THREE.Mesh(bundleShape, cloth);
        body.scale.set(1, 0.7, 1);
        body.position.y = 0.14;
        const knot = new THREE.Mesh(knotShape, cloth);
        knot.position.y = 0.3;
        knot.rotation.x = Math.PI;
        for (const mesh of [body, knot]) mesh.castShadow = true;
        bundle.add(body, knot);
        const shaft = new THREE.Mesh(
            shaftShape,
            new THREE.MeshBasicMaterial({
                transparent: true,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            }),
        );
        group.add(bundle, shaft);
        scene.add(group);
        return { group, bundle, shaft };
    };

    return {
        show(drops: readonly DropView[], clock: number): void {
            const unused = new Set(models.keys());
            for (const { id, position, from, age, color } of drops) {
                unused.delete(id);
                let model = models.get(id);
                if (!model) {
                    model = create();
                    models.set(id, model);
                }
                const { group, bundle, shaft } = model;
                const part = Math.min(1, age / DROP_SECONDS);
                const x = from.x + (position.x - from.x) * part;
                const z = from.y + (position.y - from.y) * part;
                // Up and down in an arc, then one small bounce.
                const settle = (age - DROP_SECONDS) / 0.25;
                const bounce = settle > 0 && settle < 1 ? Math.sin(settle * Math.PI) * 0.12 : 0;
                const height = 4 * ARC_HEIGHT * part * (1 - part) + bounce;
                group.position.set(x, height, z);
                bundle.rotation.y = part < 1 ? age * 9 : id * 1.7;
                bundle.rotation.z = part < 1 ? age * 6 : 0;
                // It glints now and then, so items aren't lost among the scenery.
                const fade = Math.max(0, 1 - age / SHAFT_SECONDS);
                const glint = 0.06 + 0.06 * Math.max(0, Math.sin(clock * 2.2 + id));
                shaft.material.color.setHex(color).multiplyScalar(Math.max(fade * 0.8, glint));
                shaft.visible = part >= 1;
            }
            for (const id of unused) {
                const model = models.get(id);
                if (model) {
                    scene.remove(model.group);
                    model.shaft.material.dispose();
                }
                models.delete(id);
            }
        },
    };
}
