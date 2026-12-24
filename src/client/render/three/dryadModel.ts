import * as THREE from 'three/webgpu';
import { getBodyTurn } from './dashingBodies.ts';
import type { ActorView } from '../renderer.ts';
import { createSpring } from './spring.ts';
import type { CreateShape } from './actorModels.ts';
import type { Cloth } from './cloth.ts';
import { createCloth } from './cloth.ts';
import { DEER_BACK, DEER_WAIST } from './deerSurface.ts';
import { dressPart, getDeerCloth } from './dryadClothes.ts';
import type { DryadLook } from './dryadLooks.ts';
import { HAIR_ROOT, HER_LOOK, HIS_LOOK, THEIR_LOOK } from './dryadLooks.ts';
import { getDryadShapes } from './dryadShapes.ts';
import type { Garment, PersonPart } from './personShapes.ts';
import type { HeldWeapons } from './weaponHands.ts';
import { createWeaponHands } from './weaponHands.ts';
import { getHold } from './weaponMoves.ts';

type Place = readonly [number, number, number];
type Pose = NonNullable<ActorView['pose']>;

/** How far the legs swing, and how much ground a full stride covers. Steps aside are shorter. */
const STRIDE = { ahead: { angle: 0.75, length: 3.3 }, aside: { angle: 0.45, length: 2.2 } };
/** The length of an upper or a lower arm. */
const LIMB = 0.37;
const UP = new THREE.Vector3(0, 1, 0);
/** `grip` is where a hand holds the shaft. Without one, it slides. */
const ARMS: readonly { shoulder: THREE.Vector3; bend: THREE.Vector3; grip?: number }[] = [
    {
        shoulder: new THREE.Vector3(0, 0.58, 0.22),
        bend: new THREE.Vector3(-0.5, -0.5, 0.7).normalize(),
        grip: -0.4,
    },
    {
        shoulder: new THREE.Vector3(0, 0.58, -0.22),
        bend: new THREE.Vector3(0, -0.7, -0.7).normalize(),
    },
];
/** How far her hands push the spear out and pull it back, and how much her body helps. */
const JAB = { push: 0.5, pull: 0.2, turn: 0.22, lean: 0.06 };
const LUNGE = { push: 0.62, pull: 0.45, turn: 0.5, lean: 0.24 };

/** From -1 for drawn back to 1 for fully out. It is most of the way there when it hits. */
function getReach({ name, progress }: Pose): number {
    const atHit = 0.75;
    if (progress < 0) {
        const part = 1 + progress;
        if (name !== 'lunge') return part * atHit;
        return part < 0.6 ? -part / 0.6 : -1 + ((part - 0.6) / 0.4) * (1 + atHit);
    }
    if (progress < 0.1) return atHit + (progress / 0.1) * (1 - atHit);
    // It stays in whatever it hit for a moment.
    const back = Math.max(0, (progress - 0.35) / 0.65);
    return 1 - back * back * (3 - 2 * back);
}

/** Whether a pose is one of those that weapons bring, rather than her own ways with a spear. */
const isWeaponMove = (pose: Pose | undefined): boolean =>
    pose !== undefined &&
    pose.name !== 'jab' &&
    pose.name !== 'lunge' &&
    getHold('pole', pose.name, pose.progress) !== undefined;

/** How far she rears up for a throw. It is the highest right before. */
function getRear(pose: Pose | undefined): number {
    if (pose?.name !== 'toss') return 0;
    const { progress } = pose;
    const part = progress < 0 ? 1 + progress : Math.max(0, 1 - progress / 0.55);
    return 0.45 * part * part * (3 - 2 * part);
}

/** What her hind legs do in a kick: -1 is pulled up, and 1 is stretched out behind her. */
function getKick(pose: Pose | undefined): number {
    if (pose?.name !== 'kick') return 0;
    const { progress } = pose;
    if (progress >= 0) return Math.min(1, (1 - progress) / 0.6);
    const part = 1 + progress;
    return part < 0.7 ? -part / 0.7 : -1 + ((part - 0.7) / 0.3) * 2;
}

/**
 * How her tail sits, turned up from straight back, and how its flicks go: each lasts `flick`
 * seconds, and the next comes `gap` to `gap + spread` seconds later.
 */
const TAIL = { turn: 1.1, flick: 0.45, gap: 2.5, spread: 4 };

/** From 0 to 1, scattered, the same for the same number. */
function scatter(seed: number): number {
    const hash = Math.sin(seed * 12.9898) * 43758.5453;
    return hash - Math.floor(hash);
}

const HIP = 0.98;
/** Where her upper body joins the deer, as seen from the deer. */
const WAIST = DEER_WAIST;
/** Where her spine bends, above her waist. */
const MID_BACK = 0.27;
/** Everything below is in the proportions of a person, and she is larger than that. */
const SIZE = 1.28;

/** When each leg swings, as a part of the stride: front left and right, then hind left and right. */
const LEGS = [
    { x: 0.12, z: -0.15, phase: 0 },
    { x: 0.12, z: 0.15, phase: 0.12 },
    { x: -0.78, z: -0.16, phase: 0.55 },
    { x: -0.78, z: 0.16, phase: 0.67 },
];

/**
 * A person's upper body on that of a deer, with a spear. The legs follow where they walk. What is said
 * of her here goes for all of them, and `look` is what differs.
 */
const createDryadOf =
    (look: DryadLook): CreateShape =>
    (model, _radius, createMaterial) => {
        const body = new THREE.Group();
        const deer = new THREE.Group();
        const upper = new THREE.Group();
        deer.position.x = 0.2;
        upper.position.copy(WAIST).add(deer.position);
        const figure = new THREE.Group();
        figure.scale.setScalar(SIZE);
        /** Lifts her front legs off the ground, while she stands on the others. */
        const rearUp = (angle: number) => {
            const hooves = -0.58 * SIZE;
            figure.rotation.z = angle;
            figure.position.set(hooves * (1 - Math.cos(angle)), -hooves * Math.sin(angle), 0);
        };
        figure.add(deer, upper);
        body.add(figure);

        // One material for all of her: her colours are painted on her shapes, see `dryadShapes.ts`.
        const painted = createMaterial(0xffffff);
        painted.vertexColors = true;
        const shapes = getDryadShapes(look, {
            leaf: model.color,
            legs: LEGS,
            waist: WAIST,
            limb: LIMB,
        });
        const add = (
            parent: THREE.Object3D,
            geometry: THREE.BufferGeometry,
            at: Place = [0, 0, 0],
            turn: Place = [0, 0, 0],
        ) => {
            const mesh = new THREE.Mesh(geometry.clone(), painted);
            mesh.position.set(...at);
            mesh.rotation.set(...turn);
            parent.add(mesh);
            return mesh;
        };

        /** Her parts that clothes go on, bare. */
        const dressable: {
            part: PersonPart;
            mesh: THREE.Mesh;
            own?: THREE.BufferGeometry;
            place?: string;
        }[] = [];

        // The deer. Slender in the middle, strong at both ends.
        add(deer, shapes.deer);
        const tail = add(deer, shapes.tail, [-0.96, 1.24, 0], [0, 0, TAIL.turn]);
        const legs = shapes.legs.map(({ x, z, phase, thighShape, shinShape }) => {
            const thigh = new THREE.Group();
            const shin = new THREE.Group();
            const isHind = x < 0;
            thigh.position.set(x, HIP, z);
            shin.position.y = -0.46;
            thigh.add(shin);
            deer.add(thigh);
            add(thigh, thighShape);
            dressable.push({
                part: 'hoof',
                mesh: add(shin, shinShape),
                own: shinShape,
                place: isHind ? 'hindHooves' : 'frontHooves',
            });
            return { thigh, shin, phase, isHind };
        });

        // The woman. Bark for armour, leaves for hair.
        dressable.push({ part: 'hips', mesh: add(upper, shapes.waist), own: shapes.waist });
        // Her spine bends at the middle of her back, so that her chest moves on its own. Everything
        // above it keeps its place as seen from her waist.
        const chest = new THREE.Group();
        chest.position.y = MID_BACK;
        upper.add(chest);
        const aboveWaist = new THREE.Group();
        aboveWaist.position.y = -MID_BACK;
        chest.add(aboveWaist);
        dressable.push({ part: 'chest', mesh: add(aboveWaist, shapes.chest), own: shapes.chest });
        const head = new THREE.Group();
        head.position.y = 0.9;
        aboveWaist.add(head);
        // A hat rests on her hair, between the antlers. Hats are made for a larger head.
        const hatPlace = new THREE.Group();
        hatPlace.position.set(-0.03, 0.2, 0);
        hatPlace.scale.setScalar(0.62);
        head.add(hatPlace);
        const back = new THREE.Group();
        back.position.copy(DEER_BACK);
        deer.add(back);
        add(head, shapes.head);
        // It swings from the back of her head: swept back when she runs, and hanging when she stands.
        const hair = new THREE.Group();
        hair.position.set(...HAIR_ROOT);
        head.add(hair);
        add(hair, shapes.hair);

        // Both hands on the spear, which points where she aims.
        const spear = new THREE.Group();
        spear.position.set(0.35, 0.3, 0.26);
        spear.rotation.z = 0.06;
        aboveWaist.add(spear);
        add(spear, shapes.spear);
        const createLimb = (part: 'upperArm' | 'lowerArm') => {
            const mesh = add(aboveWaist, shapes[part]);
            dressable.push({ part, mesh, own: shapes[part] });
            return mesh;
        };
        const createArm = () => [createLimb('upperArm'), createLimb('lowerArm')] as const;
        const arms = ARMS.map(({ shoulder, ...arm }) => ({
            ...arm,
            shoulder: shoulder.clone().setZ(shoulder.z * look.build.shoulders),
            limbs: createArm(),
        }));
        const [hand, elbow, along] = [
            new THREE.Vector3(),
            new THREE.Vector3(),
            new THREE.Vector3(),
        ];
        const stretch = (limb: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3) => {
            along.subVectors(to, from);
            limb.position.lerpVectors(from, to, 0.5);
            limb.scale.y = along.length() / LIMB;
            limb.quaternion.setFromUnitVectors(UP, along.normalize());
        };
        /** Moves the spear, and both arms along with it. `reach` is from -1, drawn back, to 1. */
        const holdSpear = (reach: number, isLunge: boolean, side: number) => {
            const { push, pull, turn, lean } = isLunge ? LUNGE : JAB;
            const isHigh = isLunge ? 0 : side * Math.abs(reach);
            upper.rotation.y = turn * reach;
            head.rotation.y = -upper.rotation.y;
            spear.position.set(
                0.35 + reach * (reach > 0 ? push : pull),
                0.3 + isHigh * 0.09,
                0.26 - Math.max(0, reach) * 0.1,
            );
            // Her shoulders turn, but the point stays on the target.
            spear.rotation.set(
                0,
                -upper.rotation.y,
                0.06 - isHigh * 0.07 + lean * Math.max(0, reach),
            );
            spear.scale.setScalar(1);
            moveArms(0.6 + 0.15 * reach);
        };
        /** Raises the spear over her shoulder and throws it. Then a new one grows in her hands. */
        const tossSpear = (progress: number, rear: number) => {
            const raised = progress < 0 ? Math.min(1, (1 + progress) * 1.3) : 0;
            const followed = progress < 0 ? 0 : Math.max(0, 1 - progress / 0.5);
            upper.rotation.y = -0.45 * raised + 0.5 * followed;
            head.rotation.y = -upper.rotation.y;
            spear.position.set(
                0.35 - 0.4 * raised + 0.3 * followed,
                0.3 + 0.55 * raised + 0.2 * followed,
                0.26 + 0.06 * raised,
            );
            spear.rotation.set(0, -upper.rotation.y, 0.06 - rear * 0.6);
            const grown = Math.min(1, Math.max(0, (progress - 0.3) / 0.5));
            spear.scale.setScalar(progress < 0 ? 1 : Math.max(0.001, grown));
            moveArms(0.6);
        };
        /** Puts both hands where the spear is. `front` is how far ahead of her the first one is. */
        const moveArms = (front: number) => {
            for (const arm of arms) {
                // The front hand guides the shaft as it slides through, and the other one pushes.
                const at = arm.grip ?? front - spear.position.x;
                hand.set(at, 0, 0).applyEuler(spear.rotation).add(spear.position);
                moveArm(arm);
            }
        };
        /** Bends an arm so that it ends in `hand`, or as far that way as it reaches. */
        const moveArm = ({ shoulder, bend, limbs }: (typeof arms)[number]) => {
            along.subVectors(hand, shoulder).clampLength(0.1, LIMB * 1.98);
            hand.addVectors(shoulder, along);
            const half = shoulder.distanceTo(hand) / 2;
            const out = Math.sqrt(Math.max(0.001, LIMB ** 2 - half ** 2));
            elbow.lerpVectors(shoulder, hand, 0.5).addScaledVector(bend, out);
            stretch(limbs[0], shoulder, elbow);
            stretch(limbs[1], elbow, hand);
        };
        holdSpear(0, false, 1);

        // Any other weapon, which she holds as people do.
        const weapons = createWeaponHands(aboveWaist, { shoulder: 0.58, arm: LIMB * 2 });
        /** Whether it is a spear, or anything held like one, which she has a way of her own with. */
        let hasSpear = false;
        const ends = [new THREE.Vector3(), new THREE.Vector3()] as const;
        const hold = (held: HeldWeapons) => {
            weapons.hold(held);
            hasSpear = held.main?.grip === 'pole';
        };
        /** Puts her hands where her weapons are, or else to her sides. Returns how far she leans. */
        const holdWeapons = (
            pose: ActorView['pose'],
            clock: number,
            step: number,
            pace: number,
        ) => {
            const stance = weapons.update(pose, step);
            upper.rotation.y = stance.turn;
            head.rotation.y = -stance.turn;
            arms.forEach((arm, index) => {
                const isRight = index === 0;
                const side = isRight ? 1 : -1;
                const swing = Math.sin(stride * Math.PI * 2) * pace * side * 0.14;
                hand.set(
                    0.1 + 0.08 * pace + swing,
                    0.02 + 0.16 * pace + Math.sin(clock * 1.1 + side) * 0.006,
                    side * 0.36 * look.build.shoulders,
                );
                const wanted = isRight ? stance.right : stance.left;
                if (wanted) hand.lerp(wanted, isRight ? 1 : stance.both || 1);
                moveArm(arm);
                ends[index]?.copy(hand);
            });
            weapons.place(...ends);
            return stance.lean;
        };

        // What she wears. It is cut for people, and `dryadClothes.ts` fits it to her.
        const bright = new THREE.MeshBasicNodeMaterial({ vertexColors: true });
        let extras: THREE.Mesh[] = [];
        let cloths: readonly Cloth[] = [];
        const alongLegs = legs.flatMap(() => [0, 1, 2, 3].map(() => new THREE.Vector3()));
        const wear = (garments: readonly Garment[]) => {
            for (const mesh of [...extras, ...cloths.map((cloth) => cloth.mesh)]) {
                mesh.removeFromParent();
                mesh.geometry.dispose();
            }
            extras = [];
            const addExtra = (
                parent: THREE.Object3D,
                shape: THREE.BufferGeometry | undefined,
                material: THREE.Material,
            ) => {
                if (!shape) return;
                const mesh = new THREE.Mesh(shape, material);
                if (material === bright) mesh.userData['castsShadow'] = false;
                parent.add(mesh);
                extras.push(mesh);
            };
            for (const { part, mesh, own, place } of dressable) {
                const dressed = dressPart(part, own, garments, look.build, place);
                if (!dressed) continue;
                mesh.geometry.dispose();
                mesh.geometry = dressed.shape;
                addExtra(mesh, dressed.shine, bright);
            }
            const load = dressPart('beastBack', undefined, garments, look.build);
            addExtra(back, load?.shape, painted);
            addExtra(back, load?.shine, bright);
            cloths = getDeerCloth(garments).map((spec) => createCloth(spec, painted));
            for (const { mesh } of cloths) deer.add(mesh);
        };

        let reach = 0;
        let isLunge = false;
        /** Jabs go high and low in turns. */
        let side = -1;
        let lastProgress = 1;
        /** When her tail last flicked, and when it will next. */
        const flick = { at: -Infinity, next: 1.5, count: 0 };
        let last: { x: number; z: number } | undefined;
        let stride = 0;
        /** Where she is going, seen from where she looks. Together at most 1, at full speed. */
        let ahead = 0;
        let aside = 0;
        /** How she carries herself: her body is soft, and moves a moment after the deer does. */
        const motion = {
            /** Her velocity on the ground, smoothed, and how fast it changes. */
            velocity: new THREE.Vector2(),
            speedUp: new THREE.Vector2(),
            /** How fast her withers rise and fall. */
            rise: 0,
            lastWithers: 0,
            /**
             * How she leans from the waist, in radians: into where she speeds up, and into turns. She
             * does it herself, so it never swings past where she wants to be.
             */
            lean: createSpring(2, 1, 0.4),
            tilt: createSpring(2, 1, 0.3),
            /** Her chest follows her waist a moment later, which bends her back. */
            chestLean: createSpring(2.8, 1, 0.4),
            chestTilt: createSpring(2.8, 1, 0.3),
            /** Her head is carried along, and nods a little behind every move. */
            nod: createSpring(2.6, 0.45, 0.25),
            /** How much her spine gives way under the bounce. */
            give: createSpring(3.2, 0.35, 0.05),
            /** Hair swinging up and down, and to the sides. */
            hair: createSpring(1.9, 0.22, 0.9),
            hairAside: createSpring(1.7, 0.25, 0.6),
            /** Out of breath after running, slowly calming down. */
            winded: 0,
            breath: 0,
        };
        return {
            body,
            materials: [painted],
            anchors: { head: hatPlace, back, ...weapons.places },
            hold,
            wear,
            sway(clock, step, flash, pose) {
                const { x, z } = body.position;
                const [dx, dz] = [x - (last?.x ?? x), z - (last?.z ?? z)];
                last = { x, z };
                if (step <= 0) return;
                const distance = Math.hypot(dx, dz);
                const speed = distance / step;
                // Further than anyone can run means that she was put somewhere else.
                const isWalking = speed > 0.5 && speed < 60;
                const soften = 1 - Math.exp(-step * 12);
                const direction = Math.atan2(dz, dx) + getBodyTurn(body);
                const effort = isWalking ? Math.min(1, speed / 6) : 0;
                ahead += (Math.cos(direction) * effort - ahead) * soften;
                aside += (Math.sin(direction) * effort - aside) * soften;
                const pace = Math.min(1, Math.hypot(ahead, aside));
                if (isWalking) {
                    const part = Math.abs(Math.sin(direction));
                    const length = STRIDE.ahead.length * (1 - part) + STRIDE.aside.length * part;
                    stride = (stride + distance / length) % 1;
                }
                // How the deer speeds up, slows down and turns, as she feels it: forward and to her right.
                const settle = 1 - Math.exp(-step * 14);
                const previous = motion.velocity.clone();
                if (isWalking)
                    motion.velocity.lerp(new THREE.Vector2(dx / step, dz / step), settle);
                else motion.velocity.multiplyScalar(1 - settle);
                const change = motion.velocity.clone().sub(previous).divideScalar(step);
                motion.speedUp.lerp(change, settle);
                const facing = getBodyTurn(body);
                const forward =
                    motion.speedUp.x * Math.cos(facing) - motion.speedUp.y * Math.sin(facing);
                const rightward =
                    motion.speedUp.x * Math.sin(facing) + motion.speedUp.y * Math.cos(facing);

                // She steps aside rather than turning, and turns a little more when she also goes ahead.
                deer.rotation.y = -aside * (0.25 + 0.45 * ahead);
                deer.rotation.x = aside * 0.1;
                const bounce = Math.sin(stride * Math.PI * 2);
                deer.position.y = bounce * 0.05 * pace;
                deer.rotation.z = bounce * 0.05 * ahead;

                const rear = getRear(pose);
                rearUp(rear);
                const kick = getKick(pose);
                for (const { thigh, shin, phase, isHind } of legs) {
                    const angle = (stride + phase) * Math.PI * 2;
                    const swing = Math.sin(angle);
                    // Bent while it swings to where she is going, and straight while it carries her.
                    const lifted = Math.max(0, Math.cos(angle)) * pace;
                    const bend = isHind ? 0.3 + lifted * 0.9 : lifted * 1.2;
                    thigh.rotation.x = -swing * STRIDE.aside.angle * aside;
                    // Stepping aside, the knee comes up, or else the hoof would only fold backwards.
                    const knee = lifted * 0.6 * Math.abs(aside);
                    thigh.rotation.z =
                        swing * STRIDE.ahead.angle * ahead + knee + (isHind ? 0.16 : 0);
                    shin.rotation.z = -bend;
                    if (!isHind) {
                        thigh.rotation.z += rear * 2.4;
                        shin.rotation.z -= rear * 3.2;
                    } else if (kick !== 0) {
                        const [hip, hock] = kick > 0 ? [-1.5, 0] : [0.5, -1.5];
                        const part = Math.abs(kick);
                        thigh.rotation.z += (hip - thigh.rotation.z) * part;
                        shin.rotation.z += (hock - shin.rotation.z) * part;
                    }
                }
                // Running leaves her breathing deeper and faster for a while.
                motion.winded +=
                    (pace - motion.winded) *
                    (1 - Math.exp(-step * (pace > motion.winded ? 0.8 : 0.3)));
                motion.breath += step * (2.2 + 2.4 * motion.winded);
                const breath = Math.sin(motion.breath) * (1 + 1.6 * motion.winded);
                // Standing, she shifts her weight now and then.
                const rest = 1 - pace;
                const shift = (Math.sin(clock * 0.37) + Math.sin(clock * 0.23 + 1.3) * 0.6) * rest;

                // The waist sits on the withers, wherever the deer's bounce and sway take them. Her
                // spine takes up some of the bounce, a moment late.
                deer.updateMatrix();
                upper.position.copy(WAIST).applyMatrix4(deer.matrix);
                const rise = (upper.position.y - motion.lastWithers) / step;
                const lift = Math.max(-40, Math.min(40, (rise - motion.rise) / step));
                motion.lastWithers = upper.position.y;
                motion.rise = rise;
                const give = motion.give.update(0, -lift * 0.3, step);
                upper.position.y += give + breath * 0.006;
                // She leans into speeding up and turning, as a runner does, and stops by straightening
                // up. Her waist starts it, and her chest takes it further a moment later.
                const lean = motion.lean.update(
                    -0.07 * pace - Math.max(0, forward) * 0.004 + shift * 0.015,
                    0,
                    step,
                );
                // Sideways, she leans towards where she steps, and straightens up as she slows.
                const sideways =
                    motion.velocity.x * Math.sin(facing) + motion.velocity.y * Math.cos(facing);
                const tilt = motion.tilt.update(sideways * 0.02 + shift * 0.025, 0, step);
                const chestLean = motion.chestLean.update(lean * 0.8, 0, step);
                const chestTilt = motion.chestTilt.update(tilt * 0.8, 0, step);
                upper.rotation.x = deer.rotation.x * 0.6 + tilt;
                chest.rotation.x = chestTilt;
                // Only her head is pushed around by the motion, and catches up again.
                const nod = motion.nod.update(0, lift * 0.2, step);
                if (pose?.name === 'jab' || pose?.name === 'lunge') {
                    if (pose.progress < lastProgress) side = -side;
                    lastProgress = pose.progress;
                    isLunge = pose.name === 'lunge';
                    reach = getReach(pose);
                } else {
                    lastProgress = 1;
                    reach *= Math.exp(-step * 18);
                }
                const isTossing = pose?.name === 'toss';
                const isOwnWay = isTossing || (hasSpear && !isWeaponMove(pose));
                spear.visible = isOwnWay;
                weapons.places.mainHand.visible = !isOwnWay;
                weapons.places.offHand.visible = !isTossing;
                let spearLean = (isLunge ? LUNGE : JAB).lean * Math.max(0, reach);
                if (isTossing) tossSpear(pose.progress, rear);
                else if (isOwnWay) holdSpear(reach, isLunge, side);
                else spearLean = holdWeapons(pose, clock, step, pace);
                upper.rotation.z = lean + flash * 0.2 - spearLean - rear * 0.4;
                chest.rotation.z = chestLean + breath * 0.012;
                // Her shoulders turn a little with each stride, against her hips.
                const twist = Math.sin((stride + 0.15) * Math.PI * 2) * 0.06 * pace;
                chest.rotation.y = twist;
                // Her head keeps steadier than her body, so that she can see where she goes.
                head.rotation.y -= twist * 0.8;
                head.rotation.z =
                    breath * 0.01 + 0.06 * pace - (lean + chestLean) * 0.5 + nod + give * 1.5;
                head.rotation.x = -(tilt + chestTilt) * 0.5 - deer.rotation.x * 0.4;
                // Her hair is swept back by running, and swings behind every move of her head.
                const swing = motion.hair.update(
                    0.55 * (1 - pace) - 0.25 * pace,
                    lift * 0.9 - forward * 0.6 + motion.nod.velocity * 20,
                    step,
                );
                hair.rotation.z = swing;
                hair.rotation.x = motion.hairAside.update(-tilt * 0.8, rightward * 0.5, step);
                // Her tail is never quite still: it sways, rises as she runs, and flicks now and then, at
                // times that never quite repeat.
                if (clock >= flick.next || clock < flick.at) {
                    flick.at = clock;
                    flick.count++;
                    flick.next = clock + TAIL.gap + TAIL.spread * scatter(flick.count);
                }
                const since = Math.min(1, (clock - flick.at) / TAIL.flick);
                const wag = Math.sin(since * Math.PI * 4) * (1 - since);
                tail.rotation.x =
                    Math.sin(clock * 1.3) * 0.1 + Math.sin(clock * 0.47 + 1) * 0.06 + wag * 0.55;
                tail.rotation.z =
                    TAIL.turn + Math.sin(clock * 0.9) * 0.05 - 0.3 * pace - 0.35 * (1 - since);

                if (cloths.length === 0) return;
                legs.forEach(({ thigh, shin }, leg) => {
                    thigh.updateMatrix();
                    shin.updateMatrix();
                    for (let index = 0; index < 4; index++) {
                        const at = alongLegs[leg * 4 + index]?.set(0, -0.23 * (index % 2) - 0.1, 0);
                        if (index > 1) at?.applyMatrix4(shin.matrix);
                        at?.applyMatrix4(thigh.matrix);
                    }
                });
                for (const cloth of cloths) cloth.update(clock, step, alongLegs);
            },
        };
    };

export const createDryad = createDryadOf(HER_LOOK);
export const createDryadMan = createDryadOf(HIS_LOOK);
export const createDryadEnby = createDryadOf(THEIR_LOOK);
