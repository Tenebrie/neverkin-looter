import * as THREE from 'three/webgpu';
import { abs, float, max, normalView, pow, uniform, uv } from 'three/tsl';
import type { DropView } from '../renderer.ts';
import { DROP_SECONDS } from '../renderer.ts';
import { easeOut } from './stage.ts';

const CLOTH = 0xd9c7a0;
/** How high things fly when they drop. */
const ARC_HEIGHT = 1.4;
/** A shaft of light shows where something landed, and fades over this long. */
const SHAFT_SECONDS = 2.5;

// A beam, for what is worth seeing from afar: it rises as the item lands, stands for a while, then
// sinks to a low glow that stays while the item lies there.
const BEAM_HEIGHT = 5.5;
const BEAM_RISE = 0.45;
const BEAM_STANDS = 3.5;
const BEAM_SINKS = 1.6;
/** How much of the beam stays, and how bright, once it has sunk. */
const BEAM_LOW = 0.2;
const BEAM_DIM = 0.4;

interface DropModel {
    group: THREE.Group;
    bundle: THREE.Group;
    shaft: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
    /** A beam and the pool of light it stands in. */
    beam?: { column: THREE.Mesh; pool: THREE.Mesh };
}

/** What a beam's material reads of each beam, see `userData`. */
interface BeamLook {
    color: THREE.Color;
}

/** How tall a beam stands, and how bright it is, so long after its item landed. */
export function getBeamShape(seconds: number): { height: number; brightness: number } {
    if (seconds < 0) return { height: 0, brightness: 0 };
    if (seconds < BEAM_RISE) return { height: easeOut(seconds / BEAM_RISE), brightness: 1 };
    const sinking = Math.min(1, Math.max(0, (seconds - BEAM_STANDS) / BEAM_SINKS));
    const eased = easeOut(sinking);
    return {
        height: 1 - (1 - BEAM_LOW) * eased,
        brightness: 1 - (1 - BEAM_DIM) * eased,
    };
}

/**
 * Light that adds to what is behind it, in each mesh's own colour, see `BeamLook`, so that every
 * beam shares one material and one shader.
 */
function createLightMaterial(opacity: THREE.Node<'float'>): THREE.MeshBasicNodeMaterial {
    const material = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });
    material.colorNode = uniform(new THREE.Color()).onObjectUpdate(
        ({ object }) => (object?.userData as BeamLook | undefined)?.color,
    );
    material.opacityNode = opacity;
    return material;
}

/** Bright at the bottom and down the middle, soft towards the top and the edges. */
const BEAM_OPACITY = pow(float(1).sub(uv().y), 1.1).mul(pow(abs(normalView.z), 1.3));
/** A round pool of light on the ground, brightest in the middle. */
const POOL_OPACITY = pow(max(float(1).sub(uv().sub(0.5).length().mul(2)), 0), 2);

/** Items on the ground: small bundles that arc out to where they land, then glint. */
export function createDropModels(scene: THREE.Scene, glow: THREE.Node<'vec3'>) {
    const cloth = new THREE.MeshStandardNodeMaterial({ color: CLOTH, roughness: 0.9 });
    cloth.emissiveNode = glow;
    const litCloth = new THREE.MeshStandardNodeMaterial({ color: CLOTH, roughness: 0.9 });
    litCloth.emissive.setHex(CLOTH);
    litCloth.emissiveIntensity = 0.75;
    const bundleShape = new THREE.SphereGeometry(0.2, 12, 8);
    const knotShape = new THREE.ConeGeometry(0.09, 0.16, 8);
    const shaftShape = new THREE.CylinderGeometry(0.05, 0.12, 2.2, 10, 1, true);
    shaftShape.translate(0, 1.1, 0);
    const beamShape = new THREE.CylinderGeometry(0.2, 0.42, BEAM_HEIGHT, 16, 1, true);
    beamShape.translate(0, BEAM_HEIGHT / 2, 0);
    const poolShape = new THREE.PlaneGeometry(1.8, 1.8);
    poolShape.rotateX(-Math.PI / 2);
    const beamMaterial = createLightMaterial(BEAM_OPACITY);
    const poolMaterial = createLightMaterial(POOL_OPACITY);
    const models = new Map<number, DropModel>();

    const create = (hasBeam: boolean): DropModel => {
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
        if (!hasBeam) return { group, bundle, shaft };
        const column = new THREE.Mesh(beamShape, beamMaterial);
        const pool = new THREE.Mesh(poolShape, poolMaterial);
        for (const mesh of [column, pool]) {
            mesh.userData = { color: new THREE.Color() } satisfies BeamLook;
            mesh.renderOrder = 5;
        }
        pool.position.y = 0.03;
        group.add(column, pool);
        return { group, bundle, shaft, beam: { column, pool } };
    };

    return {
        show(drops: readonly DropView[], clock: number): void {
            const unused = new Set(models.keys());
            for (const { id, position, from, age, color, hasBeam, isPointedAt = false } of drops) {
                unused.delete(id);
                let model = models.get(id);
                if (!model) {
                    model = create(hasBeam);
                    models.set(id, model);
                }
                const { group, bundle, shaft, beam } = model;
                const part = Math.min(1, age / DROP_SECONDS);
                const x = from.x + (position.x - from.x) * part;
                const z = from.y + (position.y - from.y) * part;
                // Up and down in an arc, then one small bounce.
                const settle = (age - DROP_SECONDS) / 0.25;
                const bounce = settle > 0 && settle < 1 ? Math.sin(settle * Math.PI) * 0.12 : 0;
                const height = 4 * ARC_HEIGHT * part * (1 - part) + bounce;
                group.position.set(x, height, z);
                for (const part of bundle.children)
                    if (part instanceof THREE.Mesh) part.material = isPointedAt ? litCloth : cloth;
                bundle.scale.setScalar(isPointedAt ? 1.2 : 1);
                bundle.rotation.y = part < 1 ? age * 9 : id * 1.7;
                bundle.rotation.z = part < 1 ? age * 6 : 0;
                // It glints now and then, so items aren't lost among the scenery.
                const fade = Math.max(0, 1 - age / SHAFT_SECONDS);
                const glint = 0.06 + 0.06 * Math.max(0, Math.sin(clock * 2.2 + id));
                shaft.material.color.setHex(color).multiplyScalar(Math.max(fade * 0.8, glint));
                shaft.visible = part >= 1 && !beam;
                if (beam) {
                    const { column, pool } = beam;
                    const { height: tall, brightness } = getBeamShape(age - DROP_SECONDS);
                    // It shimmers a little, so that it reads as light.
                    const shimmer = 1 + 0.08 * Math.sin(clock * 3.1 + id);
                    column.visible = pool.visible = tall > 0;
                    // Down at the ground, whatever the bundle does.
                    column.position.y = -height;
                    pool.position.y = 0.03 - height;
                    column.scale.set(1, Math.max(tall, 0.001), 1);
                    const lit = (mesh: THREE.Mesh, amount: number) =>
                        (mesh.userData as BeamLook).color.setHex(color).multiplyScalar(amount);
                    lit(column, 2.2 * brightness * shimmer);
                    lit(pool, 1.1 * Math.sqrt(brightness) * shimmer);
                }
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
