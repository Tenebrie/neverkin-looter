import type { Seat } from './actorModels.ts';
import * as THREE from 'three/webgpu';
import type { ActorView } from '../renderer.ts';
import type { Cloth } from './cloth.ts';
import { createCloth } from './cloth.ts';
import { discardShape } from './discardObject.ts';
import { layOverThighs } from './seatedCloth.ts';
import { createTreads } from './treads.ts';
import { createTurning } from './turning.ts';
import type { Garment, Growth, PersonLook, PersonPart } from './personShapes.ts';
import { dressPerson, JOINTS } from './personShapes.ts';
import { mirrorShape, ramp } from './loftShapes.ts';
import { createSpring } from './spring.ts';
import type { Foot, Leg, LegBend, Stand } from './legs.ts';
import { createArmMover } from './arms.ts';
import { bendLeg, createFooting, mixBends, reachWithLeg, turnKnee } from './legs.ts';
import type { Held, WeaponHands, WeaponHandsOptions } from './weaponHands.ts';
import { createWeaponHands, STRETCH } from './weaponHands.ts';
import { createSpear } from './weaponShapes.ts';

type Pose = ActorView['pose'];

/** How far the legs swing when running, in radians, and how much ground two steps cover. */
const STRIDE = { angle: 0.8, slow: 1.3, fast: 3.1 };
/** The speed at which someone runs as fast as it looks. */
const RUNNING = 7.5;
/** How high the hips are over an ankle at the end of a straight leg, and when someone just stands. */
const ANKLE = JOINTS.hip - JOINTS.leg * 2;
const UPRIGHT = JOINTS.hip - 0.004;
/** The furthest that an ankle bends either way, in radians. */
const ANKLE_BEND = 0.9;
/** How soon the hips are as high as the feet allow, per second. A move is in a hurry. */
const HIPS = { standing: 14, withMove: 90 };
/** From the middle of a leg to behind it. */
const BEHIND_LEG = new THREE.Vector3(-0.05, 0.02, 0);
const UP = new THREE.Vector3(0, 1, 0);
/** Which part of what someone wears on hips and chest a tail may lie on, in metres from the hips. */
const BEHIND = { x: -0.03, low: -0.12, high: 0.24, aside: 0.13 };
const NOWHERE: Foot = { x: 0, z: 0, lift: 0 };
/** How much of a turn of the chest is in the waist. The rest is in the middle of the back. */
const SPINE = { waist: 0.4 };
/** How quickly someone turns to where they face, per second. */
const TURNING = 24;
/** Turned further than this, one walks backwards instead. */
const SIDEWAYS = 1.75;
/** Where hair grows from, on the head. */
export const HAIR_ROOT = [-0.1, 0.03, 0] as const;
/** Hats are made for a larger head. */
const HAT = { at: [-0.02, 0.115, 0], turn: 0.08, size: 0.6 } as const;

/** Where someone's hands and head are while nothing else is asked of them, for `PersonOptions.idle`. */
export interface AtRest {
    clock: number;
    step: number;
    /** From 0, standing, to 1, running. */
    pace: number;
    /** Where the hands go, as seen from the hips, turning with the chest. Moves and weapons go first. */
    left: THREE.Vector3;
    right: THREE.Vector3;
    /** How far the chest turns to the left, in radians. */
    turn: number;
    /** The same for where they look, seen from where they face. */
    look: number;
    /** How far the head is bent down, in radians. */
    bow: number;
}

/** What someone does right now, after every move had its say, for `PersonOptions.after`. */
export interface Doing {
    clock: number;
    step: number;
    pace: number;
    pose: Pose;
    /** Where the hands are, as seen from the hips, turning with the chest. */
    left: THREE.Vector3;
    right: THREE.Vector3;
    hands: WeaponHands;
}

/**
 * How they sit astride, in radians: how far the thighs go ahead and apart, how far the shins come together again, and
 * how far the knees bend. Past `turnsAt` from where their mount goes they turn around in the saddle, and back before
 * `turnsBackAt`. `leans` is how much of their mount's rearing they lean along with.
 */
const SEATED = {
    ...{ ahead: 0.62, apart: 0.95, close: 0.8, knee: 0.95 },
    ...{ turnsAt: 1.9, turnsBackAt: 1.25, leans: 0.6 },
};
const leanAxis = new THREE.Vector3();

export interface PersonOptions extends Pick<WeaponHandsOptions, 'isLeftBusy'> {
    /** Has the hands somewhere else than at the sides while they have nothing to do. */
    idle?: (now: AtRest) => void;
    /** Moves what belongs to this person alone, such as something that floats over a hand. */
    after?: (doing: Doing) => void;
    /** What they have in the right hand when it is empty, which `after` draws. */
    own?: Held;
}

/** The corners at the back of rigid shapes that are measured from the hips. */
function findBehind(shapes: readonly (THREE.BufferGeometry | undefined)[]): THREE.Vector3[] {
    return shapes.flatMap((shape) => {
        const position = shape?.getAttribute('position');
        if (!position) return [];
        const corners = Array.from({ length: position.count }, (_, index) =>
            new THREE.Vector3().fromBufferAttribute(position, index),
        ).filter(
            ({ x, y, z }) =>
                x < BEHIND.x && y > BEHIND.low && y < BEHIND.high && Math.abs(z) < BEHIND.aside,
        );
        // Faces share their corners.
        return [...new Map(corners.map((at) => [at.toArray().join(), at])).values()];
    });
}

/**
 * A person with legs that follow where they walk, and hands that go where they are told. `look`
 * brings their build, hair and own clothes, and `wear` dresses them in others.
 */
export function createPerson(
    look: PersonLook,
    material: THREE.Material,
    { idle, after, own, isLeftBusy = false }: PersonOptions = {},
) {
    const { build, anatomy } = look;
    const crouch = anatomy?.crouch ?? 0;
    /** From the middle to where either leg hangs. */
    const hipWidth = 0.085 * build.hips + (anatomy?.apart ?? 0);
    const standingHeight = UPRIGHT - crouch;
    /** How far a knee is bent for that, in radians. */
    const crouched = 2 * Math.acos(1 - crouch / (JOINTS.leg * 2));
    /** How a leg bends while it swings ahead. One that bends backwards would stick out far behind if it bent as much. */
    const swing = anatomy ? { ahead: 0.6, knee: 0.8 } : { ahead: 0.35, knee: 1.45 };
    /** For what shines by itself, such as an ember. */
    const bright = new THREE.MeshBasicNodeMaterial({ vertexColors: true });
    const EMPTY = new THREE.BufferGeometry();
    EMPTY.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
    const meshes: {
        part: PersonPart;
        mesh: THREE.Mesh;
        shine: THREE.Mesh;
        isMirrored: boolean;
    }[] = [];
    const body = new THREE.Group();
    const figure = new THREE.Group();
    figure.scale.setScalar(build.size);
    body.add(figure);
    const group = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
        const made = new THREE.Group();
        made.position.set(x, y, z);
        parent.add(made);
        return made;
    };
    const add = (parent: THREE.Object3D, part: PersonPart, isMirrored = false) => {
        const mesh = new THREE.Mesh(EMPTY, material);
        const shine = new THREE.Mesh(EMPTY, bright);
        shine.userData['castsShadow'] = false;
        mesh.add(shine);
        parent.add(mesh);
        meshes.push({ part, mesh, shine, isMirrored });
        return mesh;
    };

    const hips = group(figure, 0, JOINTS.hip);
    // The hips turn to where someone walks, and the rest of them keeps looking ahead.
    const pelvis = group(hips);
    add(pelvis, 'hips');
    const legs = [-1, 1].map((side) => {
        const thigh = group(pelvis, 0, 0, side * hipWidth);
        const shin = group(thigh, 0, -JOINTS.leg);
        add(thigh, 'thigh', side < 0);
        add(shin, 'shin', side < 0);
        const ankle = group(shin, 0, -JOINTS.leg);
        add(group(ankle, 0, JOINTS.leg), 'foot', side < 0);
        const leg: Leg = { thigh, shin, upper: JOINTS.leg, lower: JOINTS.leg };
        return { ...leg, ankle, side, phase: side < 0 ? 0 : 0.5 };
    });
    let cloths: readonly Cloth[] = [];
    /** Along both legs, as seen from the pelvis, for cloth to lie on. */
    const alongLegs = Array.from({ length: 14 }, () => new THREE.Vector3());

    const wear = (garments: readonly Garment[]) => {
        const { parts, shine, cloth } = dressPerson(look, garments);
        for (const { part, mesh, shine: shining, isMirrored } of meshes) {
            for (const [one, shape] of [
                [mesh, parts[part]],
                [shining, shine[part]],
            ] as const) {
                if (one.geometry !== EMPTY) discardShape(one.geometry);
                // Both arms are alike, the left leg mirrors the right one, and each lets go of its own.
                const own = shape?.clone();
                one.geometry = (isMirrored && own ? mirrorShape(own) : own) ?? EMPTY;
                one.visible = shape !== undefined || one === mesh;
            }
        }
        for (const cloth of cloths) cloth.remove();
        cloths = cloth.map((spec) => createCloth(spec, material));
        for (const { mesh } of cloths) pelvis.add(mesh);
        if (!anatomy) return;
        worn = [
            ...findBehind([parts.hips, parts.chest]),
            ...cloths.flatMap(({ points }) => points),
        ];
        growth.clothes = [...worn, ...drapedBehind, ...heels];
    };
    /** What hangs from the hips besides their clothes, and the same as seen from the pelvis, see `addDrape`. */
    const draped: (readonly THREE.Vector3[])[] = [];
    let drapedBehind: THREE.Vector3[] = [];
    let worn: readonly THREE.Vector3[] = [];
    /** Behind both legs, which come up to a tail in a run. */
    const heels = alongLegs.map((at) => at.clone());
    const growth: Growth = {
        ...{ clock: 0, step: 0, pace: 0, ahead: 0, aside: 0, rise: 0 },
        clothes: [],
    };

    const spine = group(hips);
    const midBack = group(spine, 0, JOINTS.midBack);
    /** Above the bend of the back, in the space of the hips. */
    const chest = group(midBack, 0, -JOINTS.midBack);
    add(chest, 'chest');
    const head = group(chest, 0, JOINTS.head + (anatomy?.neck ?? 0));
    const face = group(head);
    add(face, 'head');
    const crest = group(face);
    add(crest, 'crest');
    const hair = group(face, ...HAIR_ROOT);
    const [loose, tucked] = [group(hair), group(hair)];
    add(loose, 'hair');
    add(tucked, 'tuckedHair');
    tucked.visible = false;
    const hat = group(head, ...HAT.at);
    hat.rotation.z = HAT.turn;
    hat.scale.setScalar(HAT.size);

    const arms = [-1, 1].map((side) => ({
        side,
        shoulder: new THREE.Vector3(0, JOINTS.shoulder, side * 0.2 * build.shoulders),
        upper: add(chest, 'upperArm'),
        lower: add(chest, 'lowerArm'),
        hand: new THREE.Vector3(),
    }));
    const moveArm = createArmMover({ length: JOINTS.arm, ...STRETCH });

    /** How far they lean back from running and speeding up, which weapons make up for. */
    let swayed = 0;
    const weapons = createWeaponHands(chest, {
        getTip: () => swayed,
        isLeftBusy,
        ...(own && { own }),
        createSpear: () => {
            const { body: shape } = createSpear({ name: 'spear', color: 0x6fca4f });
            const spear = new THREE.Mesh(shape, material);
            spear.castShadow = spear.receiveShadow = true;
            return spear;
        },
    });
    const { stance } = weapons;
    let last: { x: number; z: number } | undefined;
    let stride = 0;
    let pace = 0;
    let breath = 0;
    /** Where the hips point, seen from where someone looks, positive to their left. */
    let heading = 0;
    /** -1 while walking backwards. */
    let way = 1;
    const turning = createTurning(body);
    const velocity = new THREE.Vector2();
    const speedUp = new THREE.Vector2();
    const previous = new THREE.Vector2();
    const moved = new THREE.Vector2();
    const [going, change] = [
        { forward: 0, right: 0 },
        { forward: 0, right: 0 },
    ];
    const springs = {
        lean: createSpring(2.4, 0.9, 0.5),
        tilt: createSpring(2.4, 0.9, 0.4),
        chestLean: createSpring(3, 0.8, 0.4),
        nod: createSpring(2.8, 0.45, 0.25),
        hair: createSpring(1.9, 0.25, 0.9),
        hairAside: createSpring(1.7, 0.25, 0.6),
    };
    const resting: AtRest = {
        ...{ clock: 0, step: 0, pace: 0, turn: 0, look: 0, bow: 0 },
        ...{ left: new THREE.Vector3(), right: new THREE.Vector3() },
    };
    const doing: Doing = {
        ...{ clock: 0, step: 0, pace: 0, pose: undefined, hands: weapons },
        left: arms[0]?.hand ?? new THREE.Vector3(),
        right: arms[1]?.hand ?? new THREE.Vector3(),
    };
    /** Where the feet belong: a little apart, and not quite side by side. */
    const spots = legs.map(({ side }) => ({
        x: side * 0.045,
        z: side * (hipWidth + 0.07),
        lift: 0,
    }));
    const footing = createFooting(spots);
    const treads = createTreads(spots.length);
    const ankle = new THREE.Vector3();
    const stand: Stand = { x: 0, z: 0, turn: 0, size: build.size };
    /** Where the feet should be, which a move may change. */
    const targets = spots.map((spot) => ({ ...spot, isLoose: false }));
    const standing: LegBend = { aside: 0, ahead: 0, knee: 0 };
    const running: LegBend = { aside: 0, ahead: 0, knee: 0 };
    const raised: LegBend = { aside: 0, ahead: 0, knee: 0 };
    const seenFrom = (turn: number, { x: a, y: b }: THREE.Vector2, out: typeof going) => {
        out.forward = a * Math.cos(turn) - b * Math.sin(turn);
        out.right = a * Math.sin(turn) + b * Math.cos(turn);
    };

    /** How one leg runs: bent while it swings ahead, and straight while it carries them. */
    const run = ({ side, phase }: (typeof legs)[number]) => {
        const angle = (stride + phase) * Math.PI * 2;
        const lifted = Math.max(0, Math.cos(angle)) * pace;
        running.aside = -side * 0.09 * (1 - pace);
        running.ahead =
            Math.sin(angle) * STRIDE.angle * pace + 0.04 + lifted * swing.ahead + crouched / 2;
        running.knee = 0.06 + 0.14 * pace + lifted * swing.knee + crouched;
        return (
            Math.cos(running.ahead) * JOINTS.leg +
            Math.cos(running.ahead - running.knee) * JOINTS.leg
        );
    };

    /** How high the feet allow the hips to be, followed twice so that they neither jump nor jerk. */
    let [softened, eased] = [standingHeight, standingHeight];
    /** Where each leg goes, as of the last frame. */
    const places = legs.map((leg) => ({ leg, x: 0, z: 0, lift: 0, raise: 0, knee: 0, up: 0 }));
    /**
     * Bends both legs: under them while they stand, running while they run, and as a move says in
     * between. Returns how high the hips are for it.
     */
    const moveLegs = (facing: number, step: number, sideways: number): number => {
        // A move has the legs while they stand, and some keep them while they get carried along.
        const free = pace * (1 - Math.min(1, Math.max(0, stance.legs)));
        Object.assign(stand, { x: body.position.x, z: body.position.z, turn: facing });
        const isPlanted = pace < 0.12;

        let lowest = 0;
        for (const leg of legs) lowest = Math.max(lowest, run(leg));
        // Whichever foot is lower carries them, with a moment in the air when running.
        const inAir = Math.abs(Math.sin(stride * Math.PI * 2)) * 0.07 * pace * pace;
        const whenRunning = lowest + ANKLE + inAir;

        for (const [index, place] of places.entries()) {
            const [spot, target] = [spots[index], targets[index]];
            if (!spot || !target) continue;
            const { side } = place.leg;
            place.raise = side < 0 ? stance.raiseLeft : stance.raiseRight;
            place.knee = side < 0 ? stance.kneeLeft : stance.kneeRight;
            place.up = ramp(Math.abs(place.raise) + Math.abs(place.knee) * 0.5, 0, 0.5);
            // The foot ahead does most of a step.
            const ahead = side * stance.step;
            target.x = spot.x + ahead * (ahead > 0 ? 0.6 : 0.4);
            target.isLoose = !isPlanted || place.up > 0.01 || stance.rise > 0.01;
        }
        footing.update(stand, step, targets, turning.coming);

        /** As high as both feet allow that are on the ground. */
        let most = standingHeight;
        for (const [index, place] of places.entries()) {
            const { side } = place.leg;
            const foot = footing.feet[index] ?? NOWHERE;
            place.lift = foot.lift;
            place.x = foot.x - stance.shift - Math.sin(pelvis.rotation.y) * side * hipWidth;
            place.z = foot.z - sideways - Math.cos(pelvis.rotation.y) * side * hipWidth;
            const away = Math.min(0.7, Math.hypot(place.x, place.z));
            const reach = JOINTS.leg * 2 * 0.985;
            const high = Math.sqrt(reach * reach - away * away) + ANKLE + place.lift;
            most = Math.min(most, high + (standingHeight - high) * place.up);
        }
        // Feet that step let go of them and catch them again all at once, and hips are too heavy for that.
        const isMoving = weapons.mover.playing !== undefined || !isPlanted;
        const settling = 1 - Math.exp(-step * (isMoving ? HIPS.withMove : HIPS.standing));
        softened += (most - softened) * settling;
        eased += (softened - eased) * settling;
        const whenStanding = eased - stance.sink;
        const height = whenStanding + (whenRunning - stance.sink * 0.3 - whenStanding) * free;

        for (const [index, { leg, x, z, lift, raise, knee, up }] of places.entries()) {
            // Seen from the pelvis, which is turned.
            const [cos, sin] = [Math.cos(pelvis.rotation.y), Math.sin(pelvis.rotation.y)];
            const down = Math.min(-0.2, ANKLE + lift - whenStanding);
            reachWithLeg(leg, x * cos - z * sin, down, x * sin + z * cos, standing);
            raised.aside = -leg.side * 0.06;
            raised.ahead = raise;
            raised.knee = knee;
            mixBends(standing, raised, up);
            run(leg);
            mixBends(standing, running, free);
            if (anatomy) turnKnee(standing);
            bendLeg(leg, standing);
            // Soles lie flat on the ground, and hang as they come off it.
            const inStride = Math.max(0, Math.cos((stride + leg.phase) * Math.PI * 2)) * free;
            const flat = (1 - Math.min(1, inStride * 1.5)) * (1 - up);
            // How high the gait lifts a foot is only in the bend of the knee.
            const inAir = Math.max(lift, inStride * 0.4, up * 0.4, stance.rise);
            treads.update(index, inAir * build.size);
            const tilt = leg.thigh.rotation.z + leg.shin.rotation.z;
            const level = Math.max(-ANKLE_BEND, Math.min(ANKLE_BEND, -tilt));
            leg.ankle.rotation.set(-leg.thigh.rotation.x * flat, 0, level * flat);
        }
        // Where the feet are at the end of a run is where they stay.
        if (!isPlanted) {
            for (const [index, { thigh, shin }] of legs.entries()) {
                ankle.set(0, -JOINTS.leg, 0).applyEuler(shin.rotation);
                ankle.y -= JOINTS.leg;
                ankle.applyEuler(thigh.rotation).applyEuler(pelvis.rotation);
                const side = index === 0 ? -1 : 1;
                const at = { x: ankle.x, z: ankle.z + side * hipWidth, lift: 0 };
                footing.put(index, at, stand);
            }
        }
        return height;
    };

    let seat: Seat | undefined;
    /** How far they have turned around in the saddle, from 0 to 1, to use skills behind their mount. */
    let around = 0;
    let isBackwards = false;
    const sit = (given: Seat | undefined) => {
        seat = given;
        if (!seat) {
            around = 0;
            isBackwards = false;
            hips.quaternion.identity();
            for (const { shin } of legs) shin.rotation.x = 0;
            return;
        }
        body.position.copy(seat.at);
        body.position.y -= JOINTS.hip * build.size;
    };
    /** Astride, with the hips to where the seat points and the rest of them to where they aim. */
    const moveSeated = ({ turn, pitch }: Seat, facing: number, step: number): number => {
        const off = Math.atan2(Math.sin(turn - facing), Math.cos(turn - facing));
        if (Math.abs(off) > SEATED.turnsAt) isBackwards = true;
        else if (Math.abs(off) < SEATED.turnsBackAt) isBackwards = false;
        around += Math.max(-step * 4, Math.min(step * 4, Number(isBackwards) - around));
        const eased = around * around * (3 - 2 * around);
        pelvis.rotation.y = off + eased * Math.PI * (off > 0 ? -1 : 1);
        // They lean along as their mount rears up, but less.
        hips.quaternion.setFromAxisAngle(
            leanAxis.set(Math.sin(off), 0, Math.cos(off)),
            pitch * SEATED.leans,
        );
        const raise = Math.sin(eased * Math.PI);
        for (const [index, { thigh, shin, ankle: foot, side }] of legs.entries()) {
            thigh.rotation.set(-side * SEATED.apart, 0, SEATED.ahead + raise * 0.7);
            shin.rotation.set(side * SEATED.close, 0, -SEATED.knee);
            foot.rotation.set(0, 0, SEATED.knee - SEATED.ahead);
            const spot = spots[index];
            if (spot) footing.put(index, spot, stand);
            treads.update(index, 1);
        }
        return JOINTS.hip;
    };

    const sway = (clock: number, step: number, flash: number, pose: Pose) => {
        const { x, z } = body.position;
        const [dx, dz] = [x - (last?.x ?? x), z - (last?.z ?? z)];
        last = { x, z };
        if (step <= 0) return;
        const distance = Math.hypot(dx, dz);
        const speed = distance / step;
        // Further than anyone can run means that they were put somewhere else.
        const isCarried = speed > 0.5 && speed < 60;
        const isWalking = isCarried && !seat;
        // In time for a hit, if there is one coming.
        const facing = turning.update(
            step,
            Math.max(TURNING, weapons.mover.playing ? weapons.mover.fade : 0),
            !isWalking && pace < 0.12 && !weapons.mover.playing,
        );
        const soften = 1 - Math.exp(-step * 12);
        pace += ((isWalking ? Math.min(1, speed / RUNNING) : 0) - pace) * soften;

        // Which way they go, seen from where they look, and how they speed up.
        previous.copy(velocity);
        velocity.lerp(isCarried ? moved.set(dx / step, dz / step) : moved.set(0, 0), soften);
        speedUp.lerp(previous.subVectors(velocity, previous).divideScalar(step), soften);
        seenFrom(facing, velocity, going);
        seenFrom(facing, speedUp, change);
        if (isWalking) {
            const angle = Math.atan2(-going.right, going.forward);
            // Only well past sideways, so that they don't flip back and forth.
            if (Math.abs(angle) > SIDEWAYS) way = -1;
            else if (Math.abs(angle) < Math.PI - SIDEWAYS) way = 1;
            const turned = way > 0 ? angle : angle - Math.sign(angle) * Math.PI;
            heading += (turned - heading) * soften;
            const length = STRIDE.slow + (STRIDE.fast - STRIDE.slow) * pace;
            stride = (stride + (way * distance) / (length * build.size) + 1) % 1;
        } else heading *= 1 - soften * 0.5;

        const rest = 1 - pace;
        const shift = (Math.sin(clock * 0.37) + Math.sin(clock * 0.23 + 1.3) * 0.6) * rest;
        breath += step * (1.9 + 2.2 * pace);
        const air = Math.sin(breath) * (1 + pace);

        // Hands swing against the legs, unless they have something better to do.
        Object.assign(resting, { clock, step, pace, turn: heading * 0.25, look: 0, bow: 0 });
        const armSwing = Math.sin(stride * Math.PI * 2) * pace;
        for (const { side } of arms)
            (side < 0 ? resting.left : resting.right).set(
                0.08 + 0.06 * pace + armSwing * side * 0.26,
                -0.05 + 0.2 * pace + Math.sin(clock * 1.1 + side) * 0.006,
                side * (0.29 - 0.05 * pace) * build.shoulders,
            );
        idle?.(resting);
        weapons.update(pose, step, resting.right, resting.left, -facing);

        // The hips start, and the chest goes on. Running, the legs go where they run to instead.
        const runs = pace * (1 - stance.legs);
        pelvis.rotation.y = heading * (1 - stance.legs) + stance.hips * (1 - 0.7 * runs);
        Object.assign(stand, { x, z, turn: facing });
        const height = seat
            ? moveSeated(seat, facing, step)
            : moveLegs(facing, step, shift * 0.012);
        const lift = (height - hips.position.y) / step;
        const stands = seat ? 0 : 1 - runs;
        hips.position.set(stance.shift * stands, height, shift * 0.012 * stands);
        const spun = seat ? 0 : stance.spin * Math.PI * 2;
        // With a leg far behind them, all of them leans, on the foot that they stand on.
        const tipped =
            (seat ? 0 : stance.lean) *
            Math.min(1, Math.max(0, -stance.raiseLeft, -stance.raiseRight));
        const bent = stance.lean - tipped;
        figure.rotation.set(0, turning.left + spun, -tipped, 'YXZ');
        figure.position.y = seat ? 0 : stance.rise * build.size;

        // They lean into speeding up and turning. The hips start it, and the chest follows.
        const ahead =
            Math.max(-1, Math.min(1, going.forward / RUNNING)) *
            (1 - stance.legs) *
            (seat ? 0.4 : 1);
        const lean = springs.lean.update(-0.17 * ahead - change.forward * 0.003, 0, step);
        const tilt = springs.tilt.update((going.right / RUNNING) * 0.13 + shift * 0.02, 0, step);
        const chestLean = springs.chestLean.update(lean * 0.5, 0, step);
        swayed = lean + chestLean;
        const nod = springs.nod.update(0, Math.max(-6, Math.min(6, lift)) * 1.2, step);
        spine.rotation.x = tilt;
        spine.rotation.y = turning.twist * SPINE.waist;
        spine.rotation.z = lean + flash * 0.2 - bent * 0.5;
        const twist = Math.sin(stride * Math.PI * 2) * 0.16 * pace * way * (1 - stance.legs);

        const turn = resting.turn + stance.turn + twist;
        midBack.rotation.set(
            tilt * 0.4,
            turn + turning.twist * (1 - SPINE.waist),
            chestLean + air * 0.01 - bent * 0.5,
        );
        weapons.stick(step);
        for (const arm of arms) {
            arm.hand.copy(arm.side < 0 ? weapons.left : weapons.right);
            arm.hand.y += air * 0.004;
            moveArm(arm, arm.hand);
        }
        // Arms end where they can reach.
        weapons.place(doing.right, doing.left);
        Object.assign(doing, { clock, step, pace, pose });
        after?.(doing);
        // The head keeps looking where they aim, and in a spin it stays there as long as it can.
        head.rotation.y = resting.look - turn - Math.sin(spun) * 1.1 + turning.look;
        head.rotation.z =
            stance.lean * 0.75 -
            resting.bow -
            stance.bow -
            (lean + chestLean) * 0.7 +
            nod +
            air * 0.008;
        head.rotation.x = -tilt * 0.8;

        hair.rotation.z = springs.hair.update(
            -0.36 * Math.max(0, ahead) + 0.08 + stance.lean * 0.5,
            springs.nod.velocity * 14 - change.forward * 0.6,
            step,
        );
        hair.rotation.x = springs.hairAside.update(-tilt, change.right * 0.5, step);

        // Seven points on each leg: four down to the knee, and three below it.
        legs.forEach(({ thigh, shin }, leg) => {
            thigh.updateMatrix();
            shin.updateMatrix();
            for (let index = 0; index < 7; index++) {
                const at = alongLegs[leg * 7 + index];
                if (!at) continue;
                const isLower = index > 3;
                const down = isLower ? (index - 3) / 3 : (index + 0.5) / 4;
                at.set(0, -JOINTS.leg * down, 0);
                if (isLower) at.applyMatrix4(shin.matrix);
                at.applyMatrix4(thigh.matrix);
            }
        });
        for (const cloth of cloths)
            if (seat) cloth.update(clock, step, [], (point) => layOverThighs(point, legs));
            else cloth.update(clock, step, alongLegs);
        if (!moveGrowth) return;
        let index = 0;
        for (const points of draped)
            for (const point of points)
                drapedBehind[index++]?.copy(point).applyAxisAngle(UP, -pelvis.rotation.y);
        for (const [leg, at] of alongLegs.entries()) heels[leg]?.copy(at).add(BEHIND_LEG);
        Object.assign(growth, { clock, step, pace, rise: stance.rise });
        Object.assign(growth, { ahead: going.forward, aside: going.right });
        moveGrowth(growth);
    };
    const moveGrowth = anatomy?.grow({ chest, pelvis }, material);
    // Once every part is there.
    wear([]);
    const anchors = { head: hat, ...weapons.places };
    return {
        body,
        figure,
        hips,
        legs,
        stance,
        chest,
        headParts: { all: face, crest, ...(look.hair.tuckedHair && { tail: { loose, tucked } }) },
        sway,
        sit,
        wear,
        /** Has a tail or wings stay outside of something else that hangs from the hips, whose points these are. */
        addDrape(points: readonly THREE.Vector3[]) {
            if (!anatomy) return;
            draped.push(points);
            drapedBehind = draped.flat().map((point) => point.clone());
            growth.clothes = [...worn, ...drapedBehind, ...heels];
        },
        getSweep: () => weapons.mover.getSweep(),
        getFeetDown: () => treads.down,
        hold: weapons.hold,
        anchors,
    };
}
