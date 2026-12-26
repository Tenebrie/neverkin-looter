import * as THREE from 'three/webgpu';
import {
    abs,
    cameraProjectionMatrix,
    cameraViewMatrix,
    float,
    floor,
    fract,
    hash,
    instanceIndex,
    max,
    mix,
    mx_fractal_noise_float,
    normalize,
    positionGeometry,
    positionLocal,
    rotate,
    select,
    sin,
    sqrt,
    uniform,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Four } from './instances.ts';
import { createGlowingMaterial, createInstances, createSheerMaterial, four } from './instances.ts';
import { ramp } from './colorRamp.ts';

/**
 * `flames` are scraps of fire, `arcs` short bolts and `beads` dark drops, of which looks make what flies about. `shards`
 * are pieces of something solid that broke, and never of light.
 */
export type ParticleKind = 'smoke' | 'sparks' | 'flames' | 'arcs' | 'beads' | 'shards';

export interface Particle {
    position: readonly [number, number, number];
    velocity: readonly [number, number, number];
    /** Seconds. */
    life: number;
    size: number;
    /** Linear, and brighter than 1 to glow. */
    color: Four;
    /** How quickly it slows down. */
    drag?: number;
    /** Pulls down, and makes it bounce off the floor. Negative makes it rise. */
    gravity?: number;
    /** Seconds of its path to draw at once, as a streak. */
    stretch?: number;
    /** How far it wanders off its path, in units per second. */
    swirl?: number;
    /** Seconds until it appears. */
    delay?: number;
}

/** Part of the speed kept when bouncing off the floor. */
const BOUNCE = 0.35;

/**
 * Particles whose whole path is worked out in the shader, from how they started. They cost nothing
 * on the CPU after that, so there can be many thousands.
 */
export function createParticles(scene: THREE.Scene) {
    const clock = uniform(0);

    const start = four('start');
    const motion = four('motion');
    const tint = four('tint');
    const traits = four('traits');
    const age = clock.sub(start.w);
    const aged = age.div(max(motion.w, 0.001)).clamp(0, 1);
    const alive = age.greaterThanEqual(0).and(age.lessThan(motion.w));
    const random = hash(instanceIndex);

    const positionAt = (time: THREE.Node<'float'>) => {
        const drag = max(traits.x, 0.001);
        const gravity = traits.y;
        const travelled = float(1).sub(time.mul(drag).negate().exp()).div(drag);
        const free = start.xyz.add(motion.xyz.mul(travelled));

        // Falling: a parabola, then one smaller hop, then rest.
        const pull = max(gravity, 0.001);
        const landsAt = motion.y
            .add(sqrt(max(motion.y.mul(motion.y).add(pull.mul(start.y).mul(2)), 0)))
            .div(pull);
        const falling = start.y.add(motion.y.mul(time)).sub(pull.mul(time).mul(time).mul(0.5));
        const since = time.sub(landsAt);
        const hop = pull.mul(landsAt).sub(motion.y).mul(BOUNCE);
        const hopping = max(hop.mul(since).sub(pull.mul(since).mul(since).mul(0.5)), 0);
        const rising = free.y.sub(gravity.mul(time).mul(time).mul(0.5));
        const height = select(
            gravity.greaterThan(0.01),
            select(since.lessThan(0), falling, hopping).add(0.05),
            rising,
        );

        const phase = random.mul(40);
        const wander = vec3(
            sin(phase.add(time.mul(5))),
            sin(phase.mul(1.7).add(time.mul(4))).mul(0.5),
            sin(phase.mul(2.3).add(time.mul(6))),
        ).mul(traits.w.mul(time));
        return vec3(free.x, height, free.z).add(wander);
    };

    /** A quad that faces the camera and covers the path of the last `stretch` seconds, turned by `lean`. */
    const streak = (size: THREE.Node<'float'>, lean: THREE.Node<'float'> = float(0)) => {
        const head = cameraViewMatrix.mul(vec4(positionAt(age), 1)).xyz;
        const tail = cameraViewMatrix.mul(vec4(positionAt(max(age.sub(traits.z), 0)), 1)).xyz;
        const path = head.xy.sub(tail.xy);
        const way = select(path.length().greaterThan(0.0001), normalize(path), vec2(1, 0));
        const along = rotate(way, lean);
        const corner = positionGeometry.xy.mul(2);
        const place = mix(tail, head, corner.x.mul(0.5).add(0.5));
        const offset = along
            .mul(corner.x)
            .add(vec2(along.y.negate(), along.x).mul(corner.y))
            .mul(size);
        // Anything behind the camera isn't drawn.
        const point = select(alive, place.add(vec3(offset, 0)), vec3(0, 0, 10));
        return cameraProjectionMatrix.mul(vec4(point, 1));
    };

    const sparkMaterial = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });
    sparkMaterial.vertexNode = streak(tint.w.mul(aged.oneMinus().max(0).pow(0.6)));
    const centre = uv().mul(2).sub(1);
    const glow = ramp(1, 0, centre.length()).max(0).pow(2);
    // Saturated colours stay bright longest, so white-hot sparks cool down to their own colour.
    const strongest = max(tint.x, max(tint.y, max(tint.z, 0.001)));
    const cooled = tint.xyz
        .div(strongest)
        .max(0)
        .pow(vec3(aged.mul(2.5).add(1)))
        .mul(strongest);
    sparkMaterial.colorNode = cooled.mul(glow).mul(aged.oneMinus());

    const smokeMaterial = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    smokeMaterial.vertexNode = streak(tint.w.mul(aged.max(0).pow(0.4).mul(0.75).add(0.35)));
    const billow = mx_fractal_noise_float(
        vec3(centre.mul(1.6).add(random.mul(50)), aged.mul(1.5).add(random.mul(9))),
        3,
    );
    const puff = ramp(1, 0.25, centre.length().add(billow.mul(0.6)));
    const lit = centre.y.mul(0.35).add(0.8).add(billow.mul(0.5));
    smokeMaterial.colorNode = tint.xyz.mul(lit);
    smokeMaterial.opacityNode = puff
        .mul(aged.oneMinus().max(0).pow(1.5))
        .mul(ramp(0, 0.08, aged))
        .mul(0.7);

    // Torn at the edges, darker as it cools, and eaten up from there.
    const flameMaterial = createSheerMaterial();
    flameMaterial.vertexNode = streak(tint.w.mul(ramp(0, 0.12, aged)).mul(aged.mul(0.5).add(0.8)));
    const tears = mx_fractal_noise_float(
        vec3(centre.mul(vec2(1.3, 1.9)).add(random.mul(60)), random.mul(20).add(age.mul(3.5))),
        2,
    );
    const heat = centre.length().mul(-0.8).add(0.75).add(tears.mul(0.95)).sub(aged.mul(0.9));
    const flame = ramp(0.02, 0.16, heat).mul(ramp(1, 0.8, centre.length()));
    const cool = tint.xyz.mul(vec3(0.5, 0.14, 0.05));
    flameMaterial.colorNode = mix(cool, tint.xyz, ramp(0.06, 0.5, heat)).mul(flame);
    flameMaterial.opacityNode = flame.mul(0.5);

    // Another shape several times a second, as it leaps.
    const arcMaterial = createGlowingMaterial();
    const leap = random.mul(90).add(floor(age.mul(24)).mul(7.3));
    const corner = centre.x.mul(3);
    const pick = (index: THREE.Node<'float'>) =>
        fract(sin(floor(index).add(leap).mul(127.1)).mul(4375.85)).sub(0.5);
    const lean = random.sub(0.5).mul(6.28);
    arcMaterial.vertexNode = streak(tint.w, lean);
    const away = abs(centre.y.sub(mix(pick(corner), pick(corner.add(1)), fract(corner))));
    const bolt = ramp(0.09, 0.03, away).add(ramp(0.4, 0, away).max(0).pow(2).mul(0.3));
    arcMaterial.colorNode = tint.xyz.mul(bolt);
    arcMaterial.opacityNode = ramp(1, 0.7, abs(centre.x)).mul(aged.oneMinus());

    // Dark, with a little light on one side.
    const beadMaterial = createSheerMaterial();
    beadMaterial.vertexNode = streak(tint.w.mul(ramp(1, 0.6, aged)));
    const round = ramp(1, 0.45, centre.length());
    const glint = ramp(0.5, 0, centre.sub(vec2(0.25, 0.3)).length());
    const wet = round.mul(ramp(1, 0.7, aged));
    beadMaterial.colorNode = tint.xyz.mul(glint.mul(1.6).add(0.3)).mul(wet);
    beadMaterial.opacityNode = wet.mul(0.85);

    const shardMaterial = new THREE.MeshStandardNodeMaterial({ roughness: 0.8, flatShading: true });
    const tumble = vec3(random.mul(6), random.mul(11), random.mul(17)).add(
        vec3(7, 5, 9).mul(aged.oneMinus().max(0).pow(2).oneMinus().mul(random.add(0.4))),
    );
    // No two have the same shape, and they shrink to nothing in the end.
    const other = fract(random.mul(17.3));
    const place = positionLocal.x.mul(43.7).add(positionLocal.y.mul(71.3)).add(random.mul(97));
    const jagged = fract(sin(place).mul(437.5)).mul(0.95).add(0.35);
    const shape = vec3(
        jagged.mul(random.mul(0.7).add(0.7)),
        jagged.mul(other.mul(0.9).add(0.45)),
        1,
    );
    const shardSize = select(alive, tint.w.mul(ramp(1, 0.65, aged)), 0);
    shardMaterial.positionNode = rotate(positionLocal.mul(shape), tumble)
        .mul(shardSize)
        .add(positionAt(age));
    shardMaterial.colorNode = tint.xyz.mul(fract(random.mul(31.7)).mul(0.45).add(0.3));
    // Lit up a little by whatever broke it.
    shardMaterial.emissiveNode = tint.xyz.mul(aged.mul(6).negate().exp()).mul(0.6);

    const names = ['start', 'motion', 'tint', 'traits'];
    const quad = new THREE.PlaneGeometry(1, 1);
    const pools = {
        smoke: createPool(createInstances(scene, quad, smokeMaterial, names, 1024)),
        sparks: createPool(createInstances(scene, quad, sparkMaterial, names, 16384)),
        shards: createPool(createInstances(scene, createChip(), shardMaterial, names, 1024)),
        flames: createPool(createInstances(scene, quad, flameMaterial, names, 512)),
        arcs: createPool(createInstances(scene, quad, arcMaterial, names, 256)),
        beads: createPool(createInstances(scene, quad, beadMaterial, names, 512)),
    };
    pools.smoke.mesh.renderOrder = 4;
    for (const { mesh } of [pools.flames, pools.beads]) mesh.renderOrder = 5;
    for (const { mesh } of [pools.sparks, pools.arcs]) mesh.renderOrder = 6;

    return {
        emit(kind: ParticleKind, particle: Particle): void {
            pools[kind].emit(particle, clock.value);
        },
        advance(now: number): void {
            clock.value = now;
            for (const pool of Object.values(pools)) pool.flush();
        },
    };
}

/** A flat, crooked chip, about 1 in radius. */
function createChip(): THREE.BufferGeometry {
    const outline = [
        [-0.9, -0.35],
        [-0.15, -0.8],
        [0.85, -0.45],
        [0.6, 0.4],
        [-0.35, 0.75],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const chip = new THREE.ExtrudeGeometry(new THREE.Shape(outline), {
        depth: 0.2,
        bevelEnabled: false,
    });
    return chip.center();
}

/** Overwrites the oldest particles once it is full. */
function createPool(instances: ReturnType<typeof createInstances>) {
    const { capacity, mesh } = instances;
    let next = 0;
    let added = 0;
    // Draw everything. Those not in use are skipped in the shader.
    instances.show(capacity);

    return {
        mesh,
        emit(particle: Particle, now: number): void {
            const { position, velocity, life, size, color } = particle;
            const { drag = 0, gravity = 0, stretch = 0, swirl = 0, delay = 0 } = particle;
            instances.write(next, [
                [...position, now + delay],
                [...velocity, life],
                [color[0], color[1], color[2], size],
                [drag, gravity, stretch, swirl],
            ]);
            next = (next + 1) % capacity;
            added++;
        },
        flush(): void {
            if (added === 0) return;
            if (added >= capacity) {
                instances.upload(0, capacity);
            } else {
                const first = (next - added + capacity) % capacity;
                const untilEnd = Math.min(added, capacity - first);
                instances.upload(first, untilEnd);
                if (added > untilEnd) instances.upload(0, added - untilEnd);
            }
            added = 0;
        },
    };
}

export type Particles = ReturnType<typeof createParticles>;
