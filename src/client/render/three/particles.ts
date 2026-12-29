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
import {
    createFour,
    createGlowingMaterial,
    createInstances,
    createSheerMaterial,
    four,
    setFour,
} from './instances.ts';
import { ramp } from './colorRamp.ts';

/**
 * `flames` are scraps of fire, `arcs` short bolts, `beads` dark drops, `leaves` what they are called, `wisps` small lights
 * with a tail of mist, `dew` clear drops with light in them, `pulses` rings of pressed air, `stars` small, round and soft, as
 * through mist, which melt away, `twinkles` stars that stay for longer and twinkle, and `bubbles` air in water. Looks make what
 * flies about of them. `shards` are pieces of something solid that broke, and never of light.
 */
export type ParticleKind =
    | 'smoke'
    | 'sparks'
    | 'flames'
    | 'arcs'
    | 'beads'
    | 'leaves'
    | 'wisps'
    | 'dew'
    | 'pulses'
    | 'stars'
    | 'twinkles'
    | 'bubbles'
    | 'shards';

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

    // Folded along its middle, and it turns over as it goes. Light comes through from behind.
    const leafMaterial = createSheerMaterial();
    const unfolded = ramp(0, 0.16, aged);
    const leafAt = positionGeometry.xy.mul(2);
    const fold = abs(leafAt.x).mul(ramp(1.5, 0.25, unfolded));
    const bent = leafAt.y.mul(leafAt.y).mul(-0.18);
    const flutter = sin(age.mul(6).add(random.mul(30)));
    const turned = vec3(
        random.mul(19).add(age.mul(1.6)).add(flutter.mul(0.55)),
        random.mul(37).add(age.mul(2.2)),
        random.mul(53).add(flutter.mul(0.8)),
    );
    const leafSize = select(alive, tint.w.mul(unfolded.mul(0.85).add(0.15)), 0);
    leafMaterial.positionNode = rotate(vec3(leafAt.x.mul(0.62), leafAt.y, fold.add(bent)), turned)
        .mul(leafSize)
        .add(positionAt(age));
    const leafSide = select(centre.x.greaterThan(0), float(1), float(-1));
    const leafNormal = rotate(vec3(leafSide.mul(-0.5), centre.y.mul(0.5), 0.8), turned);
    const facingLight = leafNormal.dot(vec3(0.3, 0.86, 0.42));
    const toBase = centre.y.mul(0.5).add(0.5);
    // Widest below its middle, with a point.
    const leafWidth = toBase.max(0).pow(0.55).mul(toBase.oneMinus().max(0).pow(0.8)).mul(1.75);
    const fromEdge = leafWidth.sub(abs(centre.x));
    const sideVeins = abs(fract(toBase.mul(5).sub(abs(centre.x).mul(1.6))).sub(0.5));
    const veins = max(ramp(0.09, 0.02, abs(centre.x)), ramp(0.12, 0.03, sideVeins).mul(0.45));
    // It dries from the edge inwards, and glows once more where it does.
    const gone = ramp(0.55, 1, aged).mul(1.15);
    const dry = fromEdge
        .mul(1.1)
        .add(
            hash(
                random.mul(77).add(floor(centre.x.mul(5)).add(floor(centre.y.mul(6)).mul(13))),
            ).mul(0.28),
        );
    const leaf = ramp(0, 0.09, fromEdge).mul(ramp(gone.sub(0.02), gone.add(0.05), dry.add(0.03)));
    const withering = ramp(gone.add(0.24), gone.add(0.02), dry).mul(ramp(0.5, 0.65, aged));
    const lightOnLeaf = max(facingLight, 0)
        .mul(0.85)
        .add(max(facingLight.negate(), 0).mul(0.6))
        .add(0.16);
    const shiny = facingLight.max(0).pow(9).mul(0.5);
    leafMaterial.colorNode = tint.xyz
        .mul(lightOnLeaf)
        .mul(veins.mul(0.45).add(0.8))
        .add(shiny)
        .add(tint.xyz.add(vec3(0.5, 0.35, 0.1)).mul(withering.mul(0.9)))
        .mul(leaf);
    leafMaterial.opacityNode = leaf;

    // A bright head, and mist that is drawn out behind it.
    const wispMaterial = createGlowingMaterial();
    wispMaterial.vertexNode = streak(tint.w.mul(ramp(0, 0.2, aged)).mul(aged.mul(0.6).add(0.8)));
    const toHead = uv().x;
    const wavy = sin(toHead.mul(7).sub(age.mul(9)).add(random.mul(40)))
        .mul(toHead.oneMinus())
        .mul(0.32);
    const fromWisp = centre.y.sub(wavy).div(toHead.mul(0.42).add(0.1));
    const tail = fromWisp
        .mul(fromWisp)
        .mul(-2)
        .exp()
        .mul(toHead.max(0).pow(1.8))
        .mul(ramp(1, 0.8, toHead));
    const head = ramp(0.3, 0, centre.sub(vec2(0.62, 0)).length())
        .max(0)
        .pow(2);
    wispMaterial.colorNode = tint.xyz.mul(tail.mul(0.7).add(head.mul(1.5)));
    wispMaterial.opacityNode = ramp(1, 0.4, aged).mul(ramp(1, 0.7, abs(centre.y)));

    // Clear, brightest at its rim and where the light leaves it. In the end it opens into a ring.
    const dewMaterial = createSheerMaterial();
    const opens = ramp(0.78, 1, aged);
    dewMaterial.vertexNode = streak(tint.w.mul(ramp(0, 0.12, aged)).mul(opens.mul(0.9).add(1)));
    const intoDrop = centre.length().oneMinus();
    const drop = ramp(0, 0.14, intoDrop);
    const dropRim = ramp(0.4, 0.05, intoDrop).mul(drop);
    const caught = ramp(1, 0, centre.sub(vec2(0.1, -0.45)).length());
    const spot = ramp(0.26, 0.08, centre.sub(vec2(-0.3, 0.38)).length());
    const full = ramp(0.6, 0, opens);
    dewMaterial.colorNode = tint.xyz
        .mul(dropRim.mul(0.4).add(caught.mul(1.15)).add(0.12))
        .add(spot.mul(1.1))
        .mul(drop)
        .mul(full)
        .add(
            tint.xyz
                .mul(ramp(0.2, 0.05, intoDrop).mul(drop))
                .mul(opens.oneMinus())
                .mul(ramp(0, 0.4, opens)),
        );
    dewMaterial.opacityNode = drop.mul(dropRim.mul(0.3).add(0.32)).mul(full);

    // Hardly there but for its rim, which is lit from above and thinner below. It swells as it rises, and thins out.
    const bubbleMaterial = createSheerMaterial();
    bubbleMaterial.vertexNode = streak(
        tint.w.mul(ramp(0, 0.18, aged)).mul(aged.mul(0.35).add(0.85)),
    );
    const intoBubble = centre.length().oneMinus();
    const bubble = ramp(0, 0.12, intoBubble);
    const skin = ramp(0.42, 0.06, intoBubble).max(0).pow(1.6).mul(bubble);
    const lightAt = centre.y.mul(0.45).add(0.6);
    const shineAt = ramp(0.3, 0.06, centre.sub(vec2(-0.32, 0.4)).length());
    const thins = ramp(1, 0.72, aged);
    bubbleMaterial.colorNode = tint.xyz
        .mul(skin.mul(lightAt).mul(0.95).add(0.05))
        .add(shineAt.mul(0.8))
        .mul(bubble)
        .mul(thins);
    bubbleMaterial.opacityNode = bubble.mul(skin.mul(0.35).add(0.1)).mul(thins);

    // Light in front, dark behind it, so that it shows on any ground.
    const pulseMaterial = createSheerMaterial();
    const sprung = aged.oneMinus().max(0).pow(2.5).oneMinus();
    pulseMaterial.vertexNode = streak(tint.w.mul(sprung.mul(0.85).add(0.15)));
    const fromFront = centre.length().sub(0.78);
    const front = ramp(0.22, 0, abs(fromFront)).max(0).pow(2);
    const hollow = ramp(-0.5, -0.05, fromFront).mul(ramp(0.05, -0.05, fromFront));
    const pressed = aged.oneMinus().max(0).pow(1.3);
    pulseMaterial.colorNode = tint.xyz.mul(front.mul(0.6).add(hollow.mul(0.1))).mul(pressed);
    pulseMaterial.opacityNode = hollow.mul(0.4).add(front.mul(0.15)).mul(pressed);

    // A soft point of light with a halo, as seen through mist. It melts away: it widens as it pales.
    const starMaterial = createSheerMaterial();
    const shines = ramp(0, 0.12, aged).mul(ramp(1, 0.3, aged));
    starMaterial.vertexNode = streak(tint.w.mul(aged.mul(0.5).add(0.85)));
    const star = paintSoftStar(centre.length(), tint.xyz);
    starMaterial.colorNode = star.color.mul(shines);
    starMaterial.opacityNode = star.opacity.mul(shines);

    // The same, but one that shines for a while, brighter and paler again, each in its own time.
    const twinkleMaterial = createSheerMaterial();
    const lives = ramp(0, 0.16, aged).mul(ramp(1, 0.5, aged));
    const twinkle = sin(age.mul(random.mul(2).add(3)).add(random.mul(50)))
        .mul(0.22)
        .add(0.95);
    twinkleMaterial.vertexNode = streak(tint.w.mul(lives.mul(0.35).add(0.65)));
    const mote = paintSoftStar(centre.length(), tint.xyz);
    twinkleMaterial.colorNode = mote.color.mul(1.5).mul(twinkle).mul(lives);
    twinkleMaterial.opacityNode = mote.opacity.mul(lives);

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
    const leafShape = new THREE.PlaneGeometry(1, 1, 2, 3);
    const pools = {
        smoke: createPool(createInstances(scene, quad, smokeMaterial, names, 1024)),
        sparks: createPool(createInstances(scene, quad, sparkMaterial, names, 16384)),
        shards: createPool(createInstances(scene, createChip(), shardMaterial, names, 1024)),
        flames: createPool(createInstances(scene, quad, flameMaterial, names, 512)),
        arcs: createPool(createInstances(scene, quad, arcMaterial, names, 256)),
        beads: createPool(createInstances(scene, quad, beadMaterial, names, 512)),
        leaves: createPool(createInstances(scene, leafShape, leafMaterial, names, 512)),
        wisps: createPool(createInstances(scene, quad, wispMaterial, names, 256)),
        dew: createPool(createInstances(scene, quad, dewMaterial, names, 256)),
        pulses: createPool(createInstances(scene, quad, pulseMaterial, names, 256)),
        stars: createPool(createInstances(scene, quad, starMaterial, names, 1024)),
        twinkles: createPool(createInstances(scene, quad, twinkleMaterial, names, 512)),
        bubbles: createPool(createInstances(scene, quad, bubbleMaterial, names, 1024)),
    };
    pools.smoke.mesh.renderOrder = 4;
    for (const { mesh } of [pools.flames, pools.beads, pools.leaves]) mesh.renderOrder = 5;
    const { sparks, arcs, wisps, dew, pulses, stars, twinkles, bubbles } = pools;
    for (const { mesh } of [sparks, arcs, wisps, dew, pulses, stars, twinkles, bubbles])
        mesh.renderOrder = 6;

    return {
        emit(kind: ParticleKind, particle: Particle): void {
            pools[kind].emit(particle, clock.value);
        },
        advance(now: number): void {
            clock.value = now;
            for (const pool of Object.values(pools)) pool.flush(now);
        },
    };
}

/** A star without spikes or a hard middle, by how far something is from its middle, from 0 to 1. */
export function paintSoftStar(away: THREE.Node<'float'>, color: THREE.Node<'vec3'>) {
    const core = away.mul(away).mul(-20).exp();
    const halo = ramp(1, 0, away).max(0).pow(2.5);
    return {
        color: mix(color, vec3(1.1, 1.08, 1.05), core.mul(0.55)).mul(
            core.mul(0.62).add(halo.mul(0.2)),
        ),
        // It hides a little of what is behind it, so that it is also there on a bright floor.
        opacity: core.mul(0.35).add(halo.mul(0.22)),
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
    /** When the last of them will be gone. */
    let goneAt = -Infinity;
    const written = createFour();

    return {
        mesh,
        emit(particle: Particle, now: number): void {
            const { position, velocity, life, size, color } = particle;
            const { drag = 0, gravity = 0, stretch = 0, swirl = 0, delay = 0 } = particle;
            // In the order of `names` above.
            const [x, y, z] = position;
            instances.writeGroup(0, next, setFour(written, x, y, z, now + delay));
            const [vx, vy, vz] = velocity;
            instances.writeGroup(1, next, setFour(written, vx, vy, vz, life));
            instances.writeGroup(2, next, setFour(written, color[0], color[1], color[2], size));
            instances.writeGroup(3, next, setFour(written, drag, gravity, stretch, swirl));
            next = (next + 1) % capacity;
            added++;
            goneAt = Math.max(goneAt, now + delay + life);
        },
        flush(now: number): void {
            // All or none. Those not in use are skipped in the shader.
            instances.show(now < goneAt ? capacity : 0);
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
