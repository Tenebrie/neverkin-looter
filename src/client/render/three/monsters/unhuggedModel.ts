import * as THREE from 'three/webgpu';
import type { ActorView, PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import { ramp } from '../loftShapes.ts';
import { createSpring } from '../spring.ts';
import type { Three } from './boneSkin.ts';
import { aimBone, createBoneSkin, createPaintedMaterial, curveArm } from './boneSkin.ts';
import { slantBone } from './plantedLegs.ts';
import { createStepping } from './steppingFeet.ts';
import { UNHUGGED_FRAME as FRAME, createUnhuggedShapes } from './unhuggedShapes.ts';

/** Where an arm is, for the one at +z. The other mirrors it. */
interface ArmPose {
    hand: Three;
    /** Which way its slack goes. */
    pole: Three;
    /** Which way its fingers point, and its palm looks. */
    point: Three;
    palm: Three;
    /** How long it is now, as it is soft. */
    length: number;
}

/** Around itself, with its hands where nobody else's are. */
const HOLD: ArmPose = {
    hand: [0.25, 1.25, -1.24],
    pole: [1, -0.12, 0],
    point: [-0.95, 0.12, 0.2],
    palm: [0, 0, 1],
    length: 3.9,
};
/** Dragging behind it. */
const DRAG: ArmPose = {
    hand: [-1.75, 0.3, 1.9],
    pole: [-0.1, -0.2, 1],
    point: [-1, -0.05, 0.2],
    palm: [0, 1, 0],
    length: 3.1,
};
/** Held out to whoever is there. */
const REACH: ArmPose = {
    hand: [2.75, 1.55, 0.85],
    pole: [0, -1, 0.5],
    point: [1, 0.2, 0],
    palm: [0, 0.75, -0.6],
    length: 3,
};
const OPEN: ArmPose = {
    hand: [0.55, 2.65, 3.05],
    pole: [0, -1, 0],
    point: [0.2, 0.45, 0.9],
    palm: [1, 0.25, 0],
    length: 3.1,
};
/** Halfway shut, so that its arms sweep around rather than through. */
const SWEEP: ArmPose = {
    hand: [2.9, 1.5, 2.1],
    pole: [0, -0.3, 1],
    point: [0.8, 0, -0.5],
    palm: [-0.5, 0, -0.9],
    length: 3.3,
};
/** Its hands behind the back of whoever stands before it. */
const SHUT: ArmPose = {
    hand: [2.95, 1.05, -0.25],
    pole: [0.35, -0.1, 1],
    point: [-0.25, 0, -1],
    palm: [-1, 0, 0.25],
    length: 3.7,
};
const COVER: ArmPose = {
    hand: [1.36, 2.35, 0.62],
    pole: [0.35, -0.7, 1],
    point: [-0.1, 0.9, -0.4],
    palm: [-1, 0, -0.1],
    length: 2.8,
};
const RAISED: ArmPose = {
    hand: [1.5, 3.3, 1.7],
    pole: [0, 0.1, 1],
    point: [0.2, 1, 0],
    palm: [1, -0.2, 0],
    length: 3,
};
const POUND: ArmPose = {
    hand: [2.1, 0.3, 1.35],
    pole: [0.2, 0.6, 1],
    point: [1, -0.05, 0.1],
    palm: [0, -1, 0],
    length: 3,
};

type Changing<Pose> = {
    -readonly [Name in keyof Pose]: Pose[Name] extends Three
        ? [number, number, number]
        : Pose[Name];
};

const copyPose = ({ hand, pole, point, palm, length }: ArmPose): Changing<ArmPose> => ({
    hand: [...hand],
    pole: [...pole],
    point: [...point],
    palm: [...palm],
    length,
});

function setBlend(out: [number, number, number], a: Three, b: Three, part: number): void {
    out[0] = a[0] + (b[0] - a[0]) * part;
    out[1] = a[1] + (b[1] - a[1]) * part;
    out[2] = a[2] + (b[2] - a[2]) * part;
}

/** Makes `out` what is between the two, of which it may be one. In every frame, so nothing is made anew. */
function setMix(out: Changing<ArmPose>, one: ArmPose, other: ArmPose, part: number): void {
    setBlend(out.hand, one.hand, other.hand, part);
    setBlend(out.pole, one.pole, other.pole, part);
    setBlend(out.point, one.point, other.point, part);
    setBlend(out.palm, one.palm, other.palm, part);
    out.length = one.length + (other.length - one.length) * part;
}

/** What the rest of it does, each from 0 to 1 unless it says otherwise. */
interface Mood {
    /** Leaning back, or forward below 0. */
    lean: number;
    /** Its face up, or down below 0. */
    chin: number;
    /** Its brows and ears up. */
    hope: number;
    wail: number;
    /** Low and wide, or tall below 0. */
    squash: number;
    shake: number;
}
const CALM: Mood = { lean: 0, chin: 0, hope: 0, wail: 0, squash: 0, shake: 0 };
const MOODS = Object.keys(CALM) as (keyof Mood)[];

/** How far its hem reaches below its hips. */
const HEM = 0.022;
/** It trudges. */
const PACE = { stride: 1.6, carries: 0.62, lift: 0.2 };
/** How often the ground bursts after its sobs, see `eruption.ts`: it beats the ground each time. */
const SOBS = 3;

/** What it does in the middle of a skill, if it is. Then `arm`, which rests so far, and `mood` become that. */
function act(pose: ActorView['pose'], arm: Changing<ArmPose>, mood: Mood): boolean {
    if (pose?.name === 'embrace') {
        const { progress } = pose;
        if (progress < 0) {
            const open = ramp(progress, -1, -0.6);
            const shut = ramp(progress, -0.1, 0.02);
            setMix(arm, arm, OPEN, open);
            setMix(arm, arm, SWEEP, shut);
            mood.lean = open * (1 - 2 * shut);
            mood.chin = open * (1 - shut);
            mood.hope = open;
            mood.wail = 0;
            mood.squash = -0.6 * open;
            mood.shake = 0.35 * open;
            return true;
        }
        // Around whoever is there. Then it looks, and there is nobody.
        const shut = ramp(progress, 0, 0.09);
        const sad = ramp(progress, 0.3, 0.6);
        const lower = ramp(progress, 0.55, 1);
        setMix(arm, SWEEP, SHUT, shut);
        setMix(arm, arm, HOLD, lower);
        mood.lean = -shut * (1 - lower);
        mood.chin = -0.8 * shut * (1 - lower * 0.5);
        mood.hope = 1 - sad;
        mood.wail = 0;
        mood.squash = shut * (1 - sad);
        mood.shake = 0;
        return true;
    }
    if (pose?.name === 'erupt') {
        const { progress } = pose;
        if (progress < 0) {
            // Its hands before its eyes, and a deep breath.
            const hide = ramp(progress, -1, -0.6);
            const breath = ramp(progress, -0.5, 0);
            setMix(arm, arm, COVER, hide);
            mood.lean = -0.7 * hide + breath;
            mood.chin = -0.6 * hide;
            mood.hope = 0;
            mood.wail = 0;
            mood.squash = 0.5 * hide - breath;
            mood.shake = hide;
            return true;
        }
        const beat = (progress * SOBS) % 1;
        const up = ramp(beat, 0.08, 0.45) * (1 - ramp(beat, 0.8, 0.97));
        const first = ramp(progress, 0, 0.06);
        const ended = progress >= 0.99;
        setMix(arm, POUND, RAISED, ended ? 0 : up);
        setMix(arm, COVER, arm, first);
        mood.lean = ended ? -0.8 : up * 1.5 - 0.8;
        mood.chin = first;
        mood.hope = 0;
        mood.wail = first * (0.7 + 0.3 * up);
        mood.squash = (1 - up) * 0.8 - 0.3;
        mood.shake = 0.7;
        return true;
    }
    return false;
}

const vector = ([x, y, z]: Three, side: number, out: THREE.Vector3) => out.set(x, y, z * side);

/**
 * The end of every rift. It holds itself when it stands, drags one arm and holds out the other when
 * it walks, and wants to hug everyone at once.
 */
export const createUnhugged: CreateShape<PlainActorModel> = (model, _radius, createMaterial) => {
    const body = new THREE.Group();
    const figure = new THREE.Group();
    figure.scale.setScalar(model.height / FRAME.height);
    body.add(figure);
    const { material, beat } = createPaintedMaterial(createMaterial);
    const { joint, bend, fasten, draw } = createBoneSkin(figure, material);
    const shapes = createUnhuggedShapes(model.color);
    const mirror = ([x, y, z]: Three, side: number): Three => [x, y, z * side];

    const hips = joint();
    const chest = joint([0, FRAME.waist, 0], hips);
    const head = joint([FRAME.neck[0], FRAME.neck[1] - FRAME.waist, 0], chest);
    const eyes = [1, -1].map((side) => joint(mirror(FRAME.eye, side), head));
    const brows = [1, -1].map((side) => joint(mirror(FRAME.brow, side), head));
    const ears = [1, -1].map((side) => joint(mirror(FRAME.ear, side), head));
    const frown = joint(FRAME.mouth, head);
    const mouth = joint(FRAME.mouth, head);
    const feet = [1, -1].map((side) => joint(mirror(FRAME.foot, side)));
    const part = FRAME.arm / (FRAME.armJoints - 1);
    const arms = [1, -1].map((side) => ({
        side,
        // Straight along x for now, as its shape is.
        bones: Array.from({ length: FRAME.armJoints }, (_, index) => joint([index * part, 0, 0])),
        hand: joint([FRAME.arm, 0, 0]),
        /** Around itself, one arm a little above the other. */
        holding: {
            ...HOLD,
            hand: [HOLD.hand[0], HOLD.hand[1] + side * 0.2, HOLD.hand[2]] as const,
        },
        /** Where it is as it walks. */
        away: copyPose(side > 0 ? REACH : DRAG),
        /** Where it should be, and where it is now, on its way there. */
        wanted: copyPose(HOLD),
        now: copyPose(HOLD),
    }));
    const drops = Array.from({ length: 12 }, () => joint());
    // For whoever looks for its feet, see `measureMoves.ts`.
    hips.name = 'hem';
    for (const drop of drops) drop.name = 'tear';

    const sleeves = arms.flatMap(({ bones, hand, side }) => [
        bend(shapes.limb.clone(), ({ x }) => {
            const at = Math.min(Math.max(x / part, 0), FRAME.armJoints - 1.001);
            const [one, other] = [bones[Math.floor(at)], bones[Math.floor(at) + 1]];
            return [one ?? hand, other ?? hand, at % 1];
        }),
        fasten(shapes.hand(side), hand),
    ]);
    const ringed = arms[1]?.bones[4];
    draw(
        [
            {
                castsShadow: true,
                parts: [
                    ...shapes.body.map((shape) =>
                        bend(shape, ({ y }) => [hips, chest, ramp(y, FRAME.waist, FRAME.chest)]),
                    ),
                    fasten(shapes.head, head),
                    ...ears.map((ear, index) => fasten(shapes.ear(index === 0 ? 1 : -1), ear)),
                    ...feet.map((foot) => fasten(shapes.foot.clone(), foot)),
                    ...sleeves,
                    ...(ringed ? [fasten(shapes.lifeRing, ringed)] : []),
                ],
            },
            {
                castsShadow: false,
                parts: [
                    ...eyes.map((eye, index) => fasten(shapes.eye(index === 0 ? 1 : -1), eye)),
                    ...brows.map((brow, index) => fasten(shapes.brow(index === 0 ? 1 : -1), brow)),
                    fasten(shapes.frown, frown),
                    fasten(shapes.wail, mouth),
                    ...drops.map((drop) => fasten(shapes.drop(), drop)),
                ],
            },
        ],
        new THREE.Box3(new THREE.Vector3(-1.2, 0, -1.4), new THREE.Vector3(1.3, 3.3, 1.4)),
        6,
    );

    const { feet: steps, update: stepOn } = createStepping(
        body,
        [1, -1].map((side) => ({
            ...{ x: FRAME.foot[0], z: FRAME.foot[2] * side, offset: side > 0 ? 0 : 0.5 },
        })),
        PACE,
    );
    const hipsY = hips.position.y;
    const jelly = createSpring(1.9, 0.22, 0.35);
    const flop = createSpring(1.5, 0.25, 0.8);
    const seed = Math.random() * 20;
    const shoulder = new THREE.Vector3();
    const [hand, pole, point, palm] = Array.from({ length: 4 }, () => new THREE.Vector3()) as [
        THREE.Vector3,
        THREE.Vector3,
        THREE.Vector3,
        THREE.Vector3,
    ];
    const source = new THREE.Vector3();
    const toFigure = new THREE.Matrix4();
    const mood = { ...CALM };
    const wantedMood = { ...CALM };
    let last: { x: number; z: number } | undefined;
    let walking = 0;
    let heart = 0;
    return {
        body,
        materials: [material],
        sway(clock, step, flash, pose, health = 1) {
            const { x, z } = body.position;
            const speed = last && step > 0 ? Math.hypot(x - last.x, z - last.z) / step : 0;
            last = { x, z };
            if (step <= 0) return;
            // Further than anyone can run means that it was put somewhere else.
            const moving = speed > 0.3 && speed < 40 ? speed : 0;
            walking += (Math.min(1, moving / 2) - walking) * (1 - Math.exp(-step * 6));
            const { phase: stride } = stepOn(step, figure.scale.x);
            const time = clock + seed;
            const breath = Math.sin(time * 1.5);

            // A slow, sad heart, that beats faster the less is left of it.
            heart += step * (1 + 1.6 * (1 - health));
            const thump = heart % 1;
            beat.value = 0.35 + Math.exp(-thump * 7) + 0.7 * Math.exp(-(((thump + 0.78) % 1) * 7));

            let isActing = false;
            for (const { side, holding, away, wanted } of arms) {
                const isReaching = side > 0;
                const swing = Math.sin(stride + (isReaching ? 0 : 1)) * 0.3;
                const { hand: far } = isReaching ? REACH : DRAG;
                const grasp = isReaching ? Math.sin(time * 3.1) * 0.15 : 0;
                away.hand[0] = far[0] + swing;
                away.hand[1] = far[1] + grasp;
                away.hand[2] = far[2] + swing * 0.3;
                setMix(wanted, holding, away, walking);
                isActing = act(pose, wanted, wantedMood);
            }
            const soon = 1 - Math.exp(-step * (isActing ? 32 : 6));
            const towards = isActing ? wantedMood : CALM;
            for (const name of MOODS) mood[name] += (towards[name] - mood[name]) * soon;
            const { lean, chin, hope, wail, squash, shake } = mood;
            const shiver =
                Math.sin(clock * 47) * 0.02 * shake + Math.sin(clock * 40) * flash * 0.05;

            // It waddles from foot to foot, and all of it wobbles after every step and every hit.
            const waddle = Math.sin(stride);
            const soft = jelly.update(
                squash * 0.09,
                flash * 14 + Math.abs(waddle) * walking * 5 - walking * 2.5,
                step,
            );
            const tall = 1 - soft + breath * 0.012;
            hips.scale.set(1 + soft * 0.6, tall, 1 + soft * 0.6);
            hips.rotation.set(waddle * 0.07 * walking, shiver, 0);
            hips.position.y = hipsY + HEM * tall;
            hips.position.z = waddle * 0.06 * walking;
            // Its hem lies on the floor all around, whichever way it rocks.
            slantBone(hips);
            // Standing, it rocks itself.
            const rock = Math.sin(time * 0.9) * (1 - walking);
            chest.rotation.set(
                waddle * 0.06 * walking + rock * 0.06,
                shiver * 2 - waddle * 0.08 * walking,
                lean * 0.24 - 0.1 * walking,
            );
            head.rotation.set(
                -rock * 0.1 + Math.sin(time * 0.6) * 0.06,
                Math.sin(time * 0.43) * 0.14 * (1 - shake),
                0.16 + chin * 0.3 + walking * 0.12 - lean * 0.08 + shiver,
            );
            feet.forEach((foot, index) => {
                const { x: ahead, z: aside, lift, yaw } = steps[index]!;
                foot.position.set(ahead, FRAME.foot[1] + lift, aside);
                foot.rotation.set(0, yaw, lift);
            });

            // Its face.
            const isBlinking = (time * 0.31) % 1 < 0.035;
            for (const eye of eyes) eye.scale.y = isBlinking ? 0.12 : 1 + hope * 0.14 - wail * 0.6;
            brows.forEach((brow, index) => {
                const side = index === 0 ? 1 : -1;
                brow.position.y = FRAME.brow[1] + hope * 0.09 - wail * 0.05;
                brow.rotation.x = side * (0.22 + wail * 0.25 - hope * 0.1);
            });
            const flopped = flop.update(hope * 0.75 - wail * 0.3, waddle * walking * 9, step);
            ears.forEach((ear, index) => {
                const side = index === 0 ? 1 : -1;
                ear.rotation.x = side * (0.75 - flopped * 1.2);
            });
            frown.scale.setScalar(Math.max(0.001, 1 - wail * 3));
            frown.position.z = Math.sin(clock * 21) * 0.008 * (1 + shake);
            mouth.scale.setScalar(Math.max(0.001, wail * (1 + 0.12 * Math.sin(clock * 23))));

            // Its arms start at its shoulders, wherever those are now.
            figure.updateWorldMatrix(true, true);
            toFigure.copy(figure.matrixWorld).invert().multiply(chest.matrixWorld);
            arms.forEach((arm) => {
                const { side, bones, now } = arm;
                setMix(now, now, arm.wanted, soon);
                vector(FRAME.shoulder, side, shoulder).y -= FRAME.waist;
                shoulder.applyMatrix4(toFigure);
                vector(now.hand, side, hand);
                hand.y += shiver + breath * 0.02;
                vector(now.pole, side, pole);
                curveArm(bones, now.length, shoulder, hand, pole);
                arm.hand.position.copy(hand);
                vector(now.point, side, point);
                aimBone(arm.hand, point, vector(now.palm, side, palm).negate());
            });

            // Tears in two fountains when it sobs, and one that rolls down when it doesn't.
            toFigure.copy(figure.matrixWorld).invert().multiply(head.matrixWorld);
            drops.forEach((drop, index) => {
                const side = index % 2 === 0 ? 1 : -1;
                vector(FRAME.eye, side, source).applyMatrix4(toFigure);
                if (wail > 0.05) {
                    const fallen = (clock * 1.25 + index / drops.length) % 1;
                    const [out, up] = [fallen * 1.5, fallen * (2.7 - 5.6 * fallen)];
                    drop.position.set(
                        source.x + out * 0.75,
                        Math.max(0.05, source.y + up * 1.1),
                        source.z + side * (0.1 + out),
                    );
                    drop.scale.setScalar(Math.min(1, wail) * (0.8 + fallen));
                    return;
                }
                const rolled = (time * 0.22 + (side > 0 ? 0 : 0.5)) % 1;
                const isRolling = index < 2 && rolled < 0.5;
                drop.position.set(
                    source.x + 0.06 + 0.04 * Math.sin(rolled * 6),
                    source.y - 0.2 - rolled * rolled * 2.2,
                    source.z + side * 0.06,
                );
                drop.scale.setScalar(isRolling ? Math.min(0.9, rolled * 6) + 0.001 : 0.001);
            });
        },
    };
};
