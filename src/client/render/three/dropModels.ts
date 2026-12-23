import * as THREE from 'three/webgpu';
import {
    abs,
    atan,
    cos,
    diffuseColor,
    float,
    max,
    positionGeometry,
    sin,
    step,
    uniform,
    vec2,
    vec3,
} from 'three/tsl';
import type { DropShine, DropView } from '../renderer.ts';
import { DROP_SECONDS } from '../renderer.ts';
import { ramp } from './colorRamp.ts';
import { createGlowingMaterial, createLayer, four, rgb } from './instances.ts';
import { easeOut } from './stage.ts';

/** At most this many are drawn. The names of the others still show. */
const MOST = 256;
const CLOTH = 0xe2cfa6;
/** How high things fly when they drop. */
const ARC_HEIGHT = 1.4;

// The light over an item leaps up as it lands, stands for a while, then settles lower and stays as
// long as the item lies there.
const RISE = 0.4;
const STANDS = 2.2;
const SETTLES = 1.6;
/** What stays of its height and brightness, once it has settled. */
const LOW = 0.7;
const DIM = 0.85;

/** By how much something shines: how high its light stands, and how wide the one on the ground is. */
const SHINES: Readonly<Record<DropShine, { height: number; ground: number; strength: number }>> = {
    0: { height: 1, ground: 0, strength: 0.5 },
    1: { height: 1.7, ground: 0.75, strength: 0.75 },
    2: { height: 3.4, ground: 1.05, strength: 1 },
    3: { height: 4.8, ground: 1.35, strength: 1.25 },
};
/** Half the width of the rectangle that the light over an item is painted on. */
const HALF_WIDTH = 0.6;
/** A matrix that makes something too small to see. */
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);
const MOTES = 5;
const STRANDS = 3;

/** How tall its light stands, and how bright it is, so long after an item landed. */
export function getLightShape(seconds: number): { height: number; brightness: number } {
    if (seconds < 0) return { height: 0, brightness: 0 };
    if (seconds < RISE) return { height: easeOut(seconds / RISE), brightness: 1.5 };
    const settled = easeOut(Math.min(1, Math.max(0, (seconds - STANDS) / SETTLES)));
    const flash = 0.5 * Math.max(0, 1 - (seconds - RISE) / 0.5);
    return {
        height: 1 - (1 - LOW) * settled,
        brightness: 1 - (1 - DIM) * settled + flash,
    };
}

/** Faceted, as everything in the world is. */
function facet(shape: THREE.BufferGeometry): THREE.BufferGeometry {
    const flat = shape.index ? shape.toNonIndexed() : shape;
    flat.computeVertexNormals();
    return flat;
}

function join(shapes: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
    const joined = new THREE.BufferGeometry();
    for (const [name, size] of [
        ['position', 3],
        ['normal', 3],
    ] as const) {
        const values = shapes.flatMap((shape) => [...shape.getAttribute(name).array]);
        joined.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
    }
    return joined;
}

/** A parcel wrapped in a cloth, whose corners are tied on top. */
function createParcelShapes() {
    const parcel = facet(new THREE.IcosahedronGeometry(0.27, 1));
    const points = parcel.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
        const [x, y, z] = [points.getX(i), points.getY(i), points.getZ(i)];
        // Flat below, and drawn together towards the knot.
        const pinch = 1 - 0.35 * Math.max(0, y / 0.27) ** 2;
        points.setXYZ(i, x * pinch, Math.max(-0.14, y * 0.85) + 0.14, z * pinch * 0.92);
    }
    const ear = (side: number) => {
        const shape = new THREE.ConeGeometry(0.075, 0.27, 4);
        shape.scale(1, 1, 0.45);
        shape.translate(0, 0.13, 0);
        // Wide at the top, narrow at the knot.
        shape.rotateZ(Math.PI);
        shape.translate(0, 0.27, 0);
        shape.rotateZ(-side * 0.85);
        shape.translate(side * 0.02, 0.35, 0);
        return facet(shape);
    };
    const knot = facet(new THREE.OctahedronGeometry(0.075));
    knot.translate(0, 0.37, 0);
    const band = facet(new THREE.TorusGeometry(0.262, 0.022, 4, 9));
    band.scale(1, 0.85, 1);
    band.translate(0, 0.14, 0);
    parcel.computeVertexNormals();
    return { cloth: parcel, ribbon: join([ear(1), ear(-1), knot, band]) };
}

/**
 * The light over an item, on a rectangle that stands towards the camera: a soft shaft, strands that
 * wind around it, motes that float up, and a star that glints on the parcel now and then.
 */
function createShaftMaterial(clock: THREE.Node<'float'>): THREE.MeshBasicNodeMaterial {
    const place = four('place');
    const look = four('look');
    const shine = four('shine');
    const [height, amount, seed] = [look.x, look.y, look.z];
    const material = createGlowingMaterial();
    material.positionNode = place.xyz.add(
        vec3(positionGeometry.x.mul(2 * HALF_WIDTH), positionGeometry.y.add(0.5).mul(height), 0),
    );
    const x = positionGeometry.x.mul(2 * HALF_WIDTH);
    const up = positionGeometry.y.add(0.5);
    const y = up.mul(height);
    const fade = up
        .oneMinus()
        .max(0)
        .pow(1)
        .mul(ramp(0, 0.12, y));

    // Narrower towards the top, with streaks that flow up it.
    const core = ramp(up.mul(-0.1).add(0.36), 0, x.abs());
    const flow = sin(y.mul(5).sub(clock.mul(3.2)).add(seed))
        .mul(0.18)
        .add(0.82);
    let light: THREE.Node<'float'> = core
        .max(0)
        .pow(2)
        .mul(fade)
        .mul(flow)
        .mul(ramp(0.5, 3, amount).mul(1.1).add(0.15));

    for (let strand = 0; strand < STRANDS; strand++) {
        const turn = y
            .mul(2.6)
            .sub(clock.mul(2.1))
            .add(seed)
            .add((strand / STRANDS) * Math.PI * 2);
        const reach = up.mul(-0.2).add(0.36);
        const line = ramp(0.075, 0, x.sub(sin(turn).mul(reach)).abs());
        // Brighter where it passes in front.
        const near = cos(turn).mul(0.4).add(0.6);
        const isThere = step(strand === 2 ? 2.5 : 1.5, amount);
        light = light.add(line.mul(near).mul(fade).mul(isThere).mul(2));
    }

    for (let mote = 0; mote < MOTES; mote++) {
        const own = seed.add(mote * 2.4);
        const rise = clock
            .mul(0.16 + (mote % 3) * 0.05)
            .add(own.mul(0.37))
            .fract();
        const aside = sin(own.add(clock.mul(0.8)).add(rise.mul(3))).mul(0.42);
        // Diamonds, and as the camera looks down, less tall on screen than here.
        const away = abs(x.sub(aside)).add(abs(y.sub(rise.mul(height))).mul(0.6));
        const isThere = step(mote < 3 ? 0.5 : 1.5, amount);
        light = light.add(
            ramp(0.08, 0.03, away)
                .mul(sin(rise.mul(Math.PI)))
                .mul(isThere)
                .mul(1.5),
        );
    }

    // The glint, for a moment every few seconds.
    const wink = clock.mul(0.27).add(seed.mul(0.61)).fract();
    const glint = sin(ramp(0, 0.12, wink).mul(Math.PI)).max(0);
    const star = vec2(x.sub(0.1), y.sub(0.42).mul(0.6));
    const reach = glint.mul(0.26).add(0.001);
    const rays = max(
        ramp(0.022, 0, abs(star.y)).mul(ramp(reach, 0, abs(star.x))),
        ramp(0.022, 0, abs(star.x)).mul(ramp(reach, 0, abs(star.y))),
    );
    // White at its hottest, in its own colour around that.
    const white = rays.mul(glint).mul(2.2);
    material.colorNode = shine.xyz.mul(light).add(shine.w.mul(white));
    return material;
}

/** The light around an item on the ground: a soft pool, and for the best a ring that turns. */
function createPoolMaterial(clock: THREE.Node<'float'>): THREE.MeshBasicNodeMaterial {
    const place = four('place');
    const look = four('look');
    const shine = four('shine');
    const [size, amount, seed] = [look.x, look.y, look.z];
    const material = createGlowingMaterial();
    material.positionNode = place.xyz.add(
        vec3(positionGeometry.x, 0, positionGeometry.y).mul(size.mul(2)),
    );
    const spot = positionGeometry.xy.mul(2);
    const away = spot.length();
    const pool = ramp(1, 0, away).max(0).pow(2).mul(0.5);
    const angle = atan(spot.y, spot.x);
    const ring = (radius: number, arcs: number, speed: number) =>
        ramp(0.05, 0.015, away.sub(radius).abs()).mul(
            ramp(-0.1, 0.25, sin(angle.mul(arcs).add(clock.mul(speed)).add(seed))),
        );
    const rings = ring(0.72, 3, 1.1)
        .mul(step(1.5, amount))
        .add(ring(0.88, 5, -0.8).mul(step(2.5, amount)));
    material.colorNode = shine.xyz.mul(pool.add(rings.mul(0.8)));
    return material;
}

/**
 * Items on the ground: parcels tied with a ribbon in the colour of their rarity, which arc out to
 * where they land. The better one is, the more light stands over it. All of them are drawn at once.
 */
export function createDropModels(scene: THREE.Scene, glow: THREE.Node<'vec3'>) {
    const clock = uniform(0);
    const shapes = createParcelShapes();
    const createParcels = (shape: THREE.BufferGeometry, ownLight: number) => {
        const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.85 });
        // A little of its own, so that it is never lost in the dark.
        material.emissiveNode = glow.mul(float(1 - ownLight)).add(diffuseColor.rgb.mul(ownLight));
        const mesh = new THREE.InstancedMesh(shape, material, MOST);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        // One that is too small to see, so that its shader is ready before anything drops.
        mesh.count = 1;
        mesh.setMatrixAt(0, NOWHERE);
        mesh.setColorAt(0, new THREE.Color());
        scene.add(mesh);
        return mesh;
    };
    const cloths = createParcels(shapes.cloth, 0.06);
    const ribbons = createParcels(shapes.ribbon, 0.45);
    const names = ['place', 'look', 'shine'];
    const plane = new THREE.PlaneGeometry(1, 1);
    const shafts = createLayer(scene, plane, createShaftMaterial(clock), names, MOST);
    const pools = createLayer(scene, plane, createPoolMaterial(clock), names, MOST);
    pools.mesh.renderOrder = 4;
    shafts.mesh.renderOrder = 5;

    /** How many it showed last, so that the last one goes away too. */
    let shown = 0;
    const holder = new THREE.Object3D();
    const paint = new THREE.Color();
    return {
        show(drops: readonly DropView[], now: number): void {
            clock.value = now;
            const count = Math.min(MOST, drops.length);
            for (const [index, drop] of drops.slice(0, count).entries()) {
                const { id, position, from, age, color, shine, isPointedAt = false } = drop;
                const part = Math.min(1, age / DROP_SECONDS);
                const x = from.x + (position.x - from.x) * part;
                const z = from.y + (position.y - from.y) * part;
                // Up and down in an arc, then one small bounce, and it squashes a little.
                const settle = (age - DROP_SECONDS) / 0.25;
                const bounce = settle > 0 && settle < 1 ? Math.sin(settle * Math.PI) : 0;
                const height = 4 * ARC_HEIGHT * part * (1 - part) + bounce * 0.12;
                holder.position.set(x, height, z);
                // Its knot more or less towards the camera, so that the ribbon can be seen.
                const turn = ((id * 1.7) % 1.6) - 0.8;
                holder.rotation.set(0, part < 1 ? age * 9 : turn, part < 1 ? age * 6 : 0);
                const size = isPointedAt ? 1.3 : 1.1;
                holder.scale.set(size, size * (1 + bounce * 0.15), size);
                holder.updateMatrix();
                const lit = isPointedAt ? 1.7 : 1;
                for (const [mesh, hex] of [
                    [cloths, CLOTH],
                    [ribbons, color],
                ] as const) {
                    mesh.setMatrixAt(index, holder.matrix);
                    mesh.setColorAt(index, paint.setHex(hex).multiplyScalar(lit));
                }

                const { height: tall, brightness } = getLightShape(age - DROP_SECONDS);
                if (tall <= 0) continue;
                const { height: full, ground, strength } = SHINES[shine];
                const seed = (id * 2.39) % 50;
                const bright = strength * brightness * (isPointedAt ? 1.3 : 1);
                shafts.add(
                    [position.x, 0.02, position.y, 0],
                    [full * tall, shine, seed, 0],
                    rgb(color, 1.5 * bright, brightness),
                );
                if (ground > 0)
                    pools.add(
                        [position.x, 0.04, position.y, 0],
                        [ground * (0.7 + 0.3 * tall), shine, seed, 0],
                        rgb(color, bright),
                    );
            }
            for (const mesh of [cloths, ribbons]) {
                if (count === 0) mesh.setMatrixAt(0, NOWHERE);
                if (count > 0 || shown > 0) {
                    mesh.instanceMatrix.needsUpdate = true;
                    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
                }
                mesh.count = Math.max(1, count);
            }
            shown = count;
            shafts.flush();
            pools.flush();
        },
    };
}
