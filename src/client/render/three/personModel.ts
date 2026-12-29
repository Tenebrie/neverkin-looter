import type { Seat } from './actorModels.ts';
import * as THREE from 'three/webgpu';
import type { ActorView } from '../renderer.ts';
import type { Cloth } from './cloth.ts';
import { createCloth } from './cloth.ts';
import { discardShape } from './discardObject.ts';
import { layOverThighs } from './seatedCloth.ts';
import { createTreads } from './treads.ts';
import { createTurning } from './turning.ts';
import type {
    Garment,
    Growth,
    HatSeat,
    HeldHead,
    PersonLook,
    PersonPart,
    Posture,
} from './personShapes.ts';
import { dressPerson, JOINTS } from './personShapes.ts';
import { mirrorShape, ramp } from './loftShapes.ts';
import { createSpring } from './spring.ts';
import { findRest } from './freeHand.ts';
import type { Foot, Leg, LegBend, Stand } from './legs.ts';
import { createArmMover } from './arms.ts';
import { bendLeg, createFooting, mixBends, reachWithLeg, turnKnee } from './legs.ts';
import type { Held, WeaponHands, WeaponHandsOptions } from './weaponHands.ts';
import { createWeaponHands, STRETCH } from './weaponHands.ts';
import { createSpear } from './weaponShapes.ts';
import { createWalkingFeet, getStride } from './walkingFeet.ts';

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
const BEHIND_LEG = new THREE.Vector3(-0.065, 0.02, 0);
const UP = new THREE.Vector3(0, 1, 0);
const ASIDE = new THREE.Vector3(0, 0, 1);
/** How far a leg stretches at most that has to end exactly where a foot is, see `reachWithLeg`. */
const FIRM = 0.968;
/** How much lower the hips of someone are whose legs bend backwards when they walk, and when they run besides, and how far those go up and down. */
const LOW = { walk: 0.018, run: 0.04 };
const BOUNCE = 0.007;
/** When those are highest, as a part of a stride. */
const PEAKS = { walk: 0.56, run: 0.68 };
/** Faster than this, in metres a second, a move that has the legs carries someone along without steps. */
const CARRIED_FROM = 4.5;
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
const HAT: HatSeat = { at: [-0.02, 0.115, 0], turn: 0.08, size: 0.6, isDeep: false };
/**
 * How much of a posture that leans is left in a run and in the saddle, which lean by themselves, or for a move, and how
 * much of it is in the waist. The rest is in the middle of the back.
 */
const LEANING = { running: 0.4, seated: 0.5, withMove: 0.5, waist: 0.62 };
/** How far above the hips a hand rests behind the back, and up to which `pace` it does, as both arms swing in a run. */
const BEHIND_BACK = { up: 0.2, pace: 0.55 };
/**
 * How long after a move someone stands at ease again, in seconds, and how often a second they would swing on their way
 * there and back. A move is in a hurry. Who has to turn further than `turn`, in radians, needs both legs for that.
 * `within` is how close to its place the foot in front has to be, in metres.
 */
const EASE = { after: 0.7, into: 1.1, outOf: 3.2, turn: 1, within: 0.04 };
/** How much of it comes and goes as they shift their weight, and how far they rise with a breath, in metres. */
const SWAYS = { weight: 0.09, breath: 0.004 };

/** How far a head that stays level goes along with the ups and downs of the body, per second, and how far it stays behind. */
const STEADY = { rate: 5, most: 0.018 };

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

/** An upper arm that hangs straight down from a shoulder. */
const hangDown = (arm: THREE.BufferGeometry, { x, y, z }: Readonly<THREE.Vector3>) =>
    arm
        .clone()
        .rotateX(Math.PI)
        .translate(x, y - JOINTS.arm / 2, z);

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
    const posture = anatomy?.posture;
    const crouch = posture?.crouch ?? 0;
    /** From the middle to where either leg hangs. */
    const hipWidth = 0.085 * build.hips + (posture?.apart ?? 0);
    /** How far the hips are behind the feet of someone who stands. */
    const back = posture?.back ?? 0;
    const standingHeight = UPRIGHT - crouch;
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
        [thigh.name, shin.name] = ['thigh', 'shin'];
        add(thigh, 'thigh', side < 0);
        add(shin, 'shin', side < 0);
        const ankle = group(shin, 0, -JOINTS.leg);
        ankle.name = 'foot';
        add(group(ankle, 0, JOINTS.leg), 'foot', side < 0);
        const moveToes = anatomy?.growFoot(ankle, material);
        const leg: Leg = { thigh, shin, upper: JOINTS.leg, lower: JOINTS.leg };
        return { ...leg, ankle, moveToes, side, phase: side < 0 ? 0 : 0.5 };
    });
    let cloths: readonly Cloth[] = [];
    /** Along both legs, as seen from the pelvis, for cloth to lie on. */
    const alongLegs = Array.from({ length: 14 }, () => new THREE.Vector3());

    let wearing: readonly Garment[] = [];
    /** Where a hand lies behind the back, over what they wear, in the space of the chest. */
    let handRest = new THREE.Vector3();
    const wear = (garments: readonly Garment[]) => {
        wearing = garments;
        const { parts, shine, cloth } = dressPerson(look, garments, draped.flat());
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
        handRest = findRest(
            posture?.handBehind ?? BEHIND_BACK.up,
            [parts.chest, parts.hips],
            cloth,
        );
        for (const { mesh } of cloths) pelvis.add(mesh);
        if (!anatomy) return;
        worn = [
            ...findBehind([parts.hips, parts.chest]),
            ...cloths.flatMap(({ points }) => points),
        ];
        growth.clothes = [...worn, ...drapedBehind, ...heels];
        const listOf = (part: PersonPart) => [parts[part] ?? [], shine[part] ?? []].flat();
        growth.torso = [
            ...listOf('chest'),
            ...arms.flatMap(({ side, shoulder }) =>
                [...listOf('upperArm'), ...listOf(side < 0 ? 'leftUpperArm' : 'rightUpperArm')].map(
                    (shape) => hangDown(shape, shoulder),
                ),
            ),
        ];
    };
    /** What hangs from the hips besides their clothes, and the same as seen from the pelvis, see `addDrape`. */
    const draped: (readonly THREE.Vector3[])[] = [];
    let drapedBehind: THREE.Vector3[] = [];
    let worn: readonly THREE.Vector3[] = [];
    /** Behind both legs, which come up to a tail in a run. */
    const heels = alongLegs.map((at) => at.clone());
    /** What pushes cloth out. A leg that bends backwards does so on both of its sides. */
    const pushing = posture ? [...alongLegs, ...heels] : alongLegs;
    const growth: Growth = {
        ...{ clock: 0, step: 0, pace: 0, ahead: 0, aside: 0, rise: 0 },
        ...{ flash: 0, isActing: false, clothes: [], torso: [] },
        elbows: [new THREE.Vector3(), new THREE.Vector3()],
    };

    const spine = group(hips);
    const midBack = group(spine, 0, JOINTS.midBack);
    /** Above the bend of the back, in the space of the hips. */
    const chest = group(midBack, 0, -JOINTS.midBack);
    add(chest, 'chest').name = 'chest';
    /**
     * What stays upright on a chest that leans because of a posture, so that hands and heads do the same as those of a
     * human: a group that turns around a point of the chest. For everyone else, that is the chest itself.
     */
    const levels: { place: THREE.Group; pivot: THREE.Vector3; isHead: boolean }[] = [];
    const createLevel = (pivot: THREE.Vector3, isHead: boolean): THREE.Group => {
        if (!posture) return chest;
        const place = group(chest);
        levels.push({ place, pivot, isHead });
        return place;
    };
    const headAt = anatomy
        ? new THREE.Vector3(anatomy.head.ahead, anatomy.head.up, 0)
        : new THREE.Vector3(0, JOINTS.head, 0);
    const head = group(createLevel(headAt, true), ...headAt.toArray());
    /** Where hands are, from the hips up. */
    const handSpace = createLevel(new THREE.Vector3(0, JOINTS.shoulder, 0), false);
    const face = group(head);
    add(face, 'head');
    const crest = group(face);
    add(crest, 'crest');
    const hair = group(face, ...HAIR_ROOT);
    const [loose, tucked] = [group(hair), group(hair)];
    add(loose, 'hair');
    add(tucked, 'tuckedHair');
    tucked.visible = false;
    const hatSeat = anatomy?.hat ?? HAT;
    const hat = group(head, ...hatSeat.at);
    hat.rotation.z = hatSeat.turn;
    hat.scale.setScalar(hatSeat.size);

    const gaze = anatomy?.createGaze();

    const arms = [-1, 1].map((side) => ({
        side,
        shoulder: new THREE.Vector3(0, JOINTS.shoulder, side * 0.2 * build.shoulders),
        upper: add(handSpace, 'upperArm'),
        lower: add(handSpace, 'lowerArm'),
        hand: new THREE.Vector3(),
    }));
    for (const { side, upper, lower } of arms) {
        upper.name = lower.name = 'arm';
        add(upper, side < 0 ? 'leftUpperArm' : 'rightUpperArm');
        add(lower, side < 0 ? 'leftLowerArm' : 'rightLowerArm');
    }
    const moveArm = createArmMover({ length: JOINTS.arm, ...STRETCH });
    const toHands = new THREE.Matrix4();

    /** How far they lean back from running and speeding up, which weapons make up for. */
    let swayed = 0;
    const weapons = createWeaponHands(handSpace, {
        getTip: () => swayed,
        findBack(out) {
            out.copy(handRest);
            if (handSpace !== chest) {
                handSpace.updateMatrix();
                out.applyMatrix4(toHands.copy(handSpace.matrix).invert());
            }
            return !seat && pace < BEHIND_BACK.pace;
        },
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
    /** What `gaze` goes by. */
    const held: HeldHead = {
        ...{ step: 0, facing: 0, pace: 0, stride: 0, isActing: false, size: build.size },
        ...{ velocity, from: body.position },
    };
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
    const targets = spots.map((spot) => ({
        ...{ ...spot, isLoose: false, roll: 0 },
        within: undefined as number | undefined,
    }));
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
        running.ahead = Math.sin(angle) * STRIDE.angle * pace + 0.04 + lifted * 0.35;
        running.knee = 0.06 + 0.14 * pace + lifted * 1.45;
        return (
            Math.cos(running.ahead) * JOINTS.leg +
            Math.cos(running.ahead - running.knee) * JOINTS.leg
        );
    };

    /** How high the feet allow the hips to be, followed twice so that they neither jump nor jerk. */
    let [softened, eased] = [standingHeight, standingHeight];
    /** Where each leg goes, as of the last frame. */
    const places = legs.map((leg) => ({
        ...{ leg, x: 0, z: 0, lift: 0, raise: 0, knee: 0, up: 0 },
        /** The same from the hip of legs that bend backwards. */
        at: new THREE.Vector3(),
    }));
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
        footing.update(stand, step, targets, { coming: turning.coming });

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
            // It stays on the ground as it is while the body turns over it.
            const askew = (footing.feet[index]?.yaw ?? 0) * flat * (1 - free);
            if (askew !== 0) leg.ankle.quaternion.multiply(soleTurn.setFromAxisAngle(UP, askew));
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

    const atEase = posture?.atEase;
    /**
     * How much someone stands at ease, from 0 to 1, and the same as their weight shifts a little. Whether they should,
     * and how long that has to wait after what they did last. How far a breath lifts them, in metres.
     */
    const ease = { amount: 0, weight: 0, isWanted: false, isNew: true, wait: 0, rises: 0 };
    const easing = { into: createSpring(EASE.into, 1), outOf: createSpring(EASE.outOf, 1) };
    const relax = (step: number, isBusy: boolean, shift: number, air: number) => {
        if (!atEase) return;
        ease.wait = isBusy ? EASE.after : Math.max(0, ease.wait - step);
        ease.isWanted = ease.wait === 0;
        const wanted = Number(ease.isWanted);
        const { into, outOf } = easing;
        const [spring, other] = ease.isWanted ? [into, outOf] : [outOf, into];
        // In the saddle there is nothing to come back from.
        if (ease.isNew || seat) Object.assign(spring, { value: wanted, velocity: 0 });
        if (ease.isNew) heights.value = -atEase.lower * wanted;
        ease.isNew = false;
        ease.amount = Math.min(1, Math.max(0, spring.update(wanted, 0, step)));
        // Whichever has it next goes on from there.
        other.value = spring.value;
        other.velocity = spring.velocity;
        ease.weight = ease.amount * (1 + SWAYS.weight * shift);
        ease.rises = ease.amount * SWAYS.breath * air;
    };

    const walking = posture && createWalkingFeet(spots, hipWidth, posture.foot);
    const [soleTurn, legTurn, hipTurn] = [
        new THREE.Quaternion(),
        new THREE.Quaternion(),
        new THREE.Quaternion(),
    ];
    /** How far the middle of the hips is ahead of the body, in someone who stands so much, from 0 in a run to 1. */
    const getHipsAhead = (stands: number) => (stance.shift - back) * stands;
    /** How far their hips are from where they are at rest, which changes softly whatever they start or stop. */
    const heights = createSpring(1.6, 1);
    /** And how far those go up and down with every step, which begins and ends as softly. */
    const bounces = { walk: createSpring(1.6, 1), run: createSpring(1.6, 1) };
    /** How high hips can be over a foot that rests there. */
    const getHighest = ({ x }: { x: number }, ahead: number) => {
        const whole = JOINTS.leg * 2 * FIRM;
        return Math.sqrt(Math.max(0.1, whole * whole - (x - ahead) ** 2)) + ANKLE;
    };
    /**
     * The same as `moveLegs` for legs that bend backwards, and feet that are too large to hide how they stand. Those come
     * first: they are put down where legs reach them, and roll up or leave the ground before those can't any more.
     */
    const walk = (facing: number, step: number, sideways: number, stands: number): number => {
        if (!walking) return standingHeight;
        Object.assign(stand, { x: body.position.x, z: body.position.z, turn: facing });
        const speed = velocity.length();
        // Rolled over or in the air, or thrown further than legs could carry them, they have no ground under them.
        const isInAir =
            stance.rise > 0.01 ||
            Math.abs(body.rotation.x) + Math.abs(body.rotation.z) > 0.01 ||
            (stance.legs > 0.5 && speed > CARRIED_FROM);
        for (const [index, place] of places.entries()) {
            const [spot, target] = [spots[index], targets[index]];
            if (!spot || !target) continue;
            const { side } = place.leg;
            place.raise = side < 0 ? stance.raiseLeft : stance.raiseRight;
            place.knee = side < 0 ? stance.kneeLeft : stance.kneeRight;
            place.up = ramp(Math.abs(place.raise) + Math.abs(place.knee) * 0.5, 0, 0.5);
            const isResting = atEase !== undefined && side !== atEase.carries;
            const ahead = side * stance.step;
            // A foot steps there at once, and the body follows.
            const isAside = isResting && ease.isWanted;
            const [x, z] = isAside ? [atEase.free.ahead, side * atEase.free.out] : [spot.x, spot.z];
            target.within = isAside ? EASE.within : undefined;
            target.x = x + ahead * (ahead > 0 ? 0.6 : 0.4);
            target.z = z;
            target.isLoose = isInAir || place.up > 0.01;
            // Flat again for as long as they turn, as either foot has to carry them then.
            const isOnToes = isResting && turning.coming === 0;
            target.roll = isOnToes ? atEase.free.heel * ease.amount : 0;
        }
        const ahead = getHipsAhead(stands);
        // A curve of its own, which the feet have to come along with, or else every step would pull them down.
        const run = ramp(speed, 1.5, 6.5);
        const deep = Math.min(...targets.map((target) => getHighest(target, ahead)));
        const usual = Math.min(
            standingHeight -
                LOW.walk * ramp(pace, 0, 0.3) -
                LOW.run * run -
                (atEase?.lower ?? 0) * ease.amount,
            deep,
        );
        // Highest in the middle of a step, and in a run while both feet are off the ground.
        const going = ramp(pace, 0, 0.35);
        const [walked, ran] = [BOUNCE * (1 - run) * going, BOUNCE * run * going];
        const swing = (peak: number) => Math.cos((stride - peak) * Math.PI * 4);
        const bounce =
            bounces.walk.update(walked, 0, step) * swing(PEAKS.walk) +
            bounces.run.update(ran, 0, step) * swing(PEAKS.run);
        const base = heights.update(usual - standingHeight, 0, step) + standingHeight;
        const sunk = stance.sink * (1 - 0.7 * (1 - stands));
        const height = Math.max(0.35, base + bounce - sunk) + ease.rises;
        const down = height - ANKLE;
        const whole = JOINTS.leg * 2 * FIRM;
        walking.update({
            ...{ stand, step, velocity, phase: stride - 0.25, heading: pelvis.rotation.y },
            ...{ coming: turning.coming, places: targets, ahead },
            reach: Math.sqrt(Math.max(0.01, whole * whole - down * down)),
        });
        hipTurn.copy(hips.quaternion).multiply(pelvis.quaternion);
        const fromHips = legTurn.copy(hipTurn).invert();
        for (const [index, place] of places.entries()) {
            const foot = walking.feet[index];
            if (!foot) continue;
            place.lift = foot.lift;
            place.at
                .set(foot.x - ahead, ANKLE + foot.lift - height, foot.z - sideways * stands)
                .applyQuaternion(fromHips);
            place.at.z -= place.leg.side * hipWidth;
        }
        for (const [index, { leg, at, lift, raise, knee, up }] of places.entries()) {
            const foot = walking.feet[index];
            if (!foot) continue;
            reachWithLeg(leg, at.x, Math.min(-0.2, at.y), at.z, standing);
            Object.assign(raised, { aside: -leg.side * 0.06, ahead: raise, knee });
            mixBends(standing, raised, up);
            turnKnee(standing);
            bendLeg(leg, standing);
            // A heel that is up at ease is no step.
            const resting = targets[index]?.roll ?? 0;
            treads.update(index, Math.max(lift - resting, up * 0.4, stance.rise) * build.size);
            // Level in the world, however the leg above it is turned.
            const flat = 1 - up;
            const droop = leg.moveToes?.(foot) ?? 0;
            soleTurn
                .setFromAxisAngle(UP, foot.yaw)
                .multiply(legTurn.setFromAxisAngle(ASIDE, -droop));
            legTurn
                .copy(hipTurn)
                .multiply(leg.thigh.quaternion)
                .multiply(leg.shin.quaternion)
                .invert();
            leg.ankle.quaternion.identity().slerp(legTurn.multiply(soleTurn), flat);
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

    const [upright, leaning] = [new THREE.Quaternion(), new THREE.Quaternion()];
    const across = new THREE.Vector3();
    /** How high the hips are to a head that is slow to follow them. */
    let steadied = standingHeight;
    /** Leans the chest from the hips, once it is where that of a human would be, and keeps level what should be. */
    const leanInto = ({ lean, atEase }: Posture, bent: number, step: number) => {
        upright.copy(spine.quaternion).multiply(midBack.quaternion);
        const share = (seat ? LEANING.seated : 1) * (1 - (1 - LEANING.running) * pace);
        const whole = Math.max(0, lean * share - Math.max(0, bent) * LEANING.withMove);
        spine.rotation.z -= whole * LEANING.waist;
        midBack.rotation.z -= whole * (1 - LEANING.waist);
        const { carries, proud, hips: tilt, shoulders } = atEase;
        midBack.rotation.z += proud * ease.weight;
        // Half of the way back from how the hips are tilted is in the waist.
        const rolled = (carries * (tilt + shoulders) * ease.weight) / 2;
        spine.rotation.x += rolled;
        midBack.rotation.x += rolled;
        leaning.copy(spine.quaternion).multiply(midBack.quaternion);
        if (!seat) leaning.premultiply(hips.quaternion);
        leaning.invert().multiply(upright);
        // Hands are level, and at ease arms begin as high as the shoulders are, one of which is lower.
        for (const { shoulder } of arms) {
            across.set(0, 0, shoulder.z).applyQuaternion(upright.copy(leaning).invert());
            shoulder.y = JOINTS.shoulder + across.y * ease.amount;
        }
        steadied += (hips.position.y - steadied) * (1 - Math.exp(-step * STEADY.rate));
        const behind = steadied - hips.position.y;
        for (const { place, pivot, isHead } of levels) {
            place.quaternion.copy(leaning);
            place.position.copy(pivot).applyQuaternion(leaning).negate().add(pivot);
            if (isHead) place.position.y += STEADY.most * Math.tanh(behind / STEADY.most);
        }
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
            const strides = walking
                ? distance / getStride(Math.max(speed, velocity.length()), build.size)
                : (way * distance) / (length * build.size);
            stride = (stride + strides + 1) % 1;
        } else heading *= 1 - soften * 0.5;

        const rest = 1 - pace;
        const shift = (Math.sin(clock * 0.37) + Math.sin(clock * 0.23 + 1.3) * 0.6) * rest;
        breath += step * (1.9 + 2.2 * pace);
        const air = Math.sin(breath) * (1 + pace);

        // Hands swing against the legs, unless they have something better to do.
        Object.assign(resting, { clock, step, pace, turn: heading * 0.25, look: 0, bow: 0 });
        const swing = Math.sin(stride * Math.PI * 2) * pace * (posture?.swing ?? 1);
        for (const { side } of arms)
            (side < 0 ? resting.left : resting.right).set(
                0.08 + 0.06 * pace + (swing * side + pace * (1 - (posture?.swing ?? 1))) * 0.26,
                -0.05 + 0.2 * pace + Math.sin(clock * 1.1 + side) * 0.006,
                side * (0.29 - 0.05 * pace) * build.shoulders,
            );
        idle?.(resting);
        weapons.update(pose, step, resting.right, resting.left, -facing);

        relax(
            step,
            seat !== undefined ||
                pace > 0.12 ||
                Math.abs(turning.coming) > EASE.turn ||
                weapons.mover.playing !== undefined ||
                stance.rise > 0.01,
            shift,
            air,
        );
        const over = shift * 0.012 + (atEase ? atEase.carries * atEase.over * ease.weight : 0);
        if (atEase && !seat) hips.rotation.x = -atEase.carries * atEase.hips * ease.weight;
        // The hips start, and the chest goes on. Running, the legs go where they run to instead.
        const runs = pace * (1 - stance.legs);
        pelvis.rotation.y = heading * (1 - stance.legs) + stance.hips * (1 - 0.7 * runs);
        Object.assign(stand, { x, z, turn: facing });
        const stands = seat ? 0 : 1 - runs;
        const height = seat
            ? moveSeated(seat, facing, step)
            : (walking ? walk : moveLegs)(facing, step, over, stands);
        const lift = (height - hips.position.y) / step;
        hips.position.set(getHipsAhead(stands), height, over * stands);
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
        if (posture) leanInto(posture, bent, step);
        weapons.stick(step);
        weapons.rest();
        for (const arm of arms) {
            arm.hand.copy(arm.side < 0 ? weapons.left : weapons.right);
            arm.hand.y += air * 0.004;
            moveArm(arm, arm.hand);
        }
        // An upper arm is drawn around its middle.
        for (const { side, shoulder, upper } of arms)
            growth.elbows[side < 0 ? 0 : 1].copy(upper.position).multiplyScalar(2).sub(shoulder);
        if (posture) {
            handSpace.updateMatrix();
            for (const elbow of growth.elbows) elbow.applyMatrix4(handSpace.matrix);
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
        const isActing = pose !== undefined;
        if (gaze) {
            head.position.copy(headAt);
            Object.assign(held, { step, pace, stride, isActing });
            held.facing = facing + spun + spine.rotation.y + midBack.rotation.y;
            gaze(head, held);
        }

        hair.rotation.z = springs.hair.update(
            -0.36 * Math.max(0, ahead) + 0.08 + stance.lean * 0.5,
            springs.nod.velocity * 14 - change.forward * 0.6,
            step,
        );
        hair.rotation.x = springs.hairAside.update(-tilt, change.right * 0.5, step);

        // Seven points on each leg: four down to the knee, which cloth lies on in a stride, and three below it.
        legs.forEach(({ thigh, shin }, leg) => {
            thigh.updateMatrix();
            shin.updateMatrix();
            for (let index = 0; index < 7; index++) {
                const at = alongLegs[leg * 7 + index];
                if (!at) continue;
                const isLower = index > 3;
                const down = isLower ? (index - 3) / 3 : (index + 1) / 4;
                at.set(0, -JOINTS.leg * down, 0);
                if (isLower) at.applyMatrix4(shin.matrix);
                at.applyMatrix4(thigh.matrix);
            }
        });
        // What bends backwards has its heels in the middle of what is behind them.
        for (const [leg, at] of alongLegs.entries()) heels[leg]?.copy(at).add(BEHIND_LEG);
        for (const cloth of cloths)
            if (seat) cloth.update(clock, step, [], (point) => layOverThighs(point, legs));
            else cloth.update(clock, step, pushing);
        Object.assign(growth, { clock, step, pace, flash, isActing, rise: stance.rise });
        Object.assign(growth, { ahead: going.forward, aside: going.right });
        if (draped.length === 0) settle();
    };
    /** Moves what lies over clothes, once those are where they are in this frame. */
    const settle = () => {
        let index = 0;
        // By index, as `for ... of` makes an object for each step in Firefox, and these are all points of the clothes.
        for (const points of draped)
            for (let which = 0; which < points.length; which++) {
                const point = points[which];
                if (point)
                    drapedBehind[index++]?.copy(point).applyAxisAngle(UP, -pelvis.rotation.y);
            }
        moveGrowth?.(growth);
    };
    const moveGrowth = anatomy?.grow({ chest, pelvis, head, crest }, material);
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
        handSpace,
        headParts: {
            ...{ all: face, crest, isDeep: hatSeat.isDeep },
            ...(look.hair.tuckedHair && { tail: { loose, tucked } }),
        },
        sway,
        sit,
        wear,
        /**
         * Has a tail or wings stay outside of something else that hangs from the hips, whose points these are. Whoever
         * moves that calls `settle` after it in every frame.
         */
        addDrape(points: readonly THREE.Vector3[]) {
            if (!anatomy) return;
            draped.push(points);
            drapedBehind = draped.flat().map((point) => point.clone());
            // It covers something as well.
            wear(wearing);
        },
        settle,
        getSweep: weapons.mover.getSweep,
        aim: weapons.mover.aim,
        feet: legs.map(({ ankle }) => ({ joint: ankle, down: 0 })),
        getFeetDown: () => treads.down,
        hold: weapons.hold,
        anchors,
    };
}
