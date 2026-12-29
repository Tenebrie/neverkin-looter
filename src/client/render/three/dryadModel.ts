import * as THREE from 'three/webgpu';
import { createSpring } from './spring.ts';
import type { CreateShape } from './actorModels.ts';
import type { Cloth } from './cloth.ts';
import { createCloth } from './cloth.ts';
import { discardObject, discardShape } from './discardObject.ts';
import { DEER_BACK, DEER_WAIST, getWaistHold } from './deerSurface.ts';
import { dressPart, getDeerCloth } from './dryadClothes.ts';
import type { DryadLook } from './dryadLooks.ts';
import { HAIR_ROOT, HER_LOOK, HIS_LOOK, THEIR_LOOK } from './dryadLooks.ts';
import { getDryadShapes } from './dryadShapes.ts';
import type { Garment, PersonPart } from './personShapes.ts';
import { createFloatingCards } from './floatingCards.ts';
import { findRest } from './freeHand.ts';
import { createArmMover } from './arms.ts';
import type { FootLimits, Leg, LegBend, Stand } from './legs.ts';
import { bendLeg, createFooting, mixBends, reachWithLeg } from './legs.ts';
import type { HoofPlace } from './deerGait.ts';
import { bendBack, getRun, getStrideLength, moveBody, placeHoof, SETS_OFF } from './deerGait.ts';
import type { StridePlace } from './striding.ts';
import { createStriding } from './striding.ts';
import { createTreads } from './treads.ts';
import { ramp } from './loftShapes.ts';
import type { Stance } from './moves/mover.ts';
import { getDrumBeat } from './moves/mover.ts';
import { createTurning } from './turning.ts';
import { createWeaponHands, STRETCH } from './weaponHands.ts';
import { createSpear } from './weaponShapes.ts';

type Place = readonly [number, number, number];

/** How fast hooves get anywhere at most, compared with her body, in world units per second, by how fast she goes. */
const HOOF_SPEED = { least: 8, perSpeed: 1.3 };
/** How much of the bend of her back is left when cloth lies on it, which would fold more than it can. */
const BEND_UNDER_CLOTH = 0.35;
/** The length of an upper or a lower arm. */
const LIMB = 0.37;
/** Where her head is, as seen from her waist. */
const HEAD: Place = [0, 0.9, 0];
const UP = new THREE.Vector3(0, 1, 0);
/** Where her right arm and her left one begin. */
const SHOULDERS = [new THREE.Vector3(0, 0.58, 0.22), new THREE.Vector3(0, 0.58, -0.22)];
/**
 * How her tail sits, turned up from straight back, and how its flicks go: each lasts `flick`
 * seconds, and the next comes `gap` to `gap + spread` seconds later.
 */
const TAIL_ROOT = [-0.96, 1.24, 0] as const;
const TAIL = { turn: 1.1, flick: 0.45, gap: 2.5, spread: 4 };

/** From 0 to 1, scattered, the same for the same number. */
function scatter(seed: number): number {
    const hash = Math.sin(seed * 12.9898) * 43758.5453;
    return hash - Math.floor(hash);
}

/** How high her legs begin, how long their upper part is, and the lower part of front and hind ones. */
const HIP = 0.98;
const THIGH = 0.46;
const SHINS = { front: 0.5215, hind: 0.531 };
/** What keeps cloth off a leg: points down its thigh to the knee, and down its shin. */
const LEG_POINTS = [
    ...[0.2, 0.33, THIGH].map((down) => ({ down, isShin: false })),
    ...[0.2, 0.4].map((down) => ({ down, isShin: true })),
];
/** How quickly she turns to where she faces, per second. There is more of her to turn than of a person. */
const TURNING = 17;
/**
 * Lowering herself, she only bends her front legs. This is how far she tips for it, in radians, and how
 * much more so the deeper she goes, as a small dip would hardly show on her and a deep one is a kneel.
 */
const KNEEL = { least: 0.8, deeper: 1.6, most: 0.5 };
/** How much of that her upper body makes up for, so that she stays upright. */
const BACK_UP = 0.6;
/** Where her upper body joins the deer, as seen from the deer. */
const WAIST = DEER_WAIST;
/** How far above her waist a hand rests behind her back, over that of the deer, and up to which `pace` it does. */
const BEHIND_BACK = { up: 0.2, pace: 0.45 };
/** How much of a turn of her chest is in her waist. The rest is in the middle of her back. */
const SPINE = { waist: 0.4 };
/** Where her spine bends, above her waist. */
const MID_BACK = 0.27;
/** Everything below is in the proportions of a person, and she is larger than that. */
const SIZE = 1.28;

/** Where her front and hind hooves stand, from the middle of her. */
const HOOVES = { front: 0.32 * SIZE, hind: -0.58 * SIZE };
/** How far up she is on her hind legs halfway through a turn, at least, so that the others swing around freely. */
const SPIN_REAR = 0.2;
/** How far she gets down on her legs as she lowers herself, and on her hind ones as she rears up, in metres. */
const CROUCH = { bySink: 0.35, byRear: 0.22, most: 0.15 };
/** How much lower than on straight legs she stands, as legs never get quite straight and she would hover. */
const RELAXED = 0.025;
/** How a front leg strikes out, see `Carriage.paw`. */
const PAW = { ahead: 1.2, knee: 0.08 };
/** How both of them do in turn, see `Carriage.drum`: around how far ahead, how far they go up and down, and how far their knees bend. */
const DRUM = { ahead: 1.3, up: 0.16, knee: 1.25 };

/**
 * How her hind hooves stand while she boxes: how far ahead and back, and how much further apart than usual. And how far
 * ahead of a moving body they are put, in seconds.
 */
const FOOTWORK = { ahead: 0.12, back: 0.1, wide: 1.35, lead: 0.16 };

/** Where a Hexdealer's left hand is, under their cards, as seen from the waist. */
const PALM = { x: 0.34, y: 0.28, z: -0.27 };

/** What she tips around in the air, ahead of the middle of `body`, and from how high up. */
const MIDDLE = -0.1;
const LEVEL_AT = 0.65;
/** How high up all of her hooves are off the ground, in metres before `SIZE`. */
const OFF_AT = 0.1;
/** The part of her stride at which she comes down, just before her front hooves do. */
const LANDS_AT = 0.46;
/** How her front legs are bent in a leap: as she goes up, and as she comes down. She turns from one to the other as her front does. */
const FOLDED = { ahead: 0.85, knee: 1.9 };
const REACHING = { ahead: 0.5, knee: 0.15 };
const REACHES = { from: -0.14, to: 0.2 };
/** Further than this from where she stands, as she gathers herself or flies, in metres, her stride no longer bounces her. */
const LEAPS_AT = 0.07;
/** How soon it stops to and begins again, per second. */
const CALMS = 18;

/** Standing still for longer than this is a stop, in seconds. */
const PAUSE = 0.03;
/** How quickly her hooves go from the order of a walk to that of a run, per second. */
const REORDER = 2.5;

/** How far a hoof may be from where it belongs: her legs are long, and hooves look the same however they are turned. */
const HOOF_LIMITS: FootLimits = { turn: Infinity, ball: 0, away: 0.3, apart: 0.04 };

/** Where her legs are, and when each lands, see `deerGait.ts`: front left and right, then hind left and right. */
const LEGS = [
    { x: 0.12, z: -0.15, lands: { run: 0.5, walk: 0.25 } },
    { x: 0.12, z: 0.15, lands: { run: 0.61, walk: 0.75 } },
    { x: -0.78, z: -0.16, lands: { run: 0, walk: 0 } },
    { x: -0.78, z: 0.16, lands: { run: 0.1, walk: 0.5 } },
];

/**
 * A person's upper body on that of a deer, with a spear. The legs follow where they walk. What is said
 * of her here goes for all of them, and `look` is what differs.
 */
export const createDryadOf =
    (look: DryadLook, { hasCards = false } = {}): CreateShape =>
    (model, _radius, createMaterial) => {
        const body = new THREE.Group();
        const deer = new THREE.Group();
        const upper = new THREE.Group();
        deer.position.x = 0.2;
        upper.position.copy(WAIST).add(deer.position);
        const figure = new THREE.Group();
        figure.scale.setScalar(SIZE);
        /** Lifts her front legs off the ground, while she stands on the others, or the other way around. */
        const rearUp = (angle: number, rise: number) => {
            // Around the hooves that are on the ground, or around her middle in the air.
            const isUp = ramp(rise, 0, LEVEL_AT);
            const hooves = (angle > 0 ? HOOVES.hind : HOOVES.front) * (1 - isUp) + MIDDLE * isUp;
            figure.rotation.z = angle;
            figure.position.set(hooves * (1 - Math.cos(angle)), rise - hooves * Math.sin(angle), 0);
        };
        figure.add(deer, upper);
        // Turns with all of her in it, while the body already faces where she aims.
        const turned = new THREE.Group();
        turned.add(figure);
        body.add(turned);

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
        const trunk = add(deer, shapes.deer);
        const tail = add(deer, shapes.tail, [...TAIL_ROOT], [0, 0, TAIL.turn]);
        /** How far her back is bent, see `bendBack`. */
        let bend = 0;
        const bentAt = { x: 0, y: 0 };
        /** What she carries on her back, which bends along, and how it is while she stands straight. */
        let loads: { mesh: THREE.Mesh; flat: THREE.BufferAttribute }[] = [];
        const bendLoad = ({ mesh, flat }: (typeof loads)[number]) => {
            const position = mesh.geometry.getAttribute('position');
            for (let index = 0; index < flat.count; index++) {
                bentAt.x = flat.getX(index) + DEER_BACK.x;
                bentAt.y = flat.getY(index) + DEER_BACK.y;
                bendBack(bentAt, bend);
                position.setXY(index, bentAt.x - DEER_BACK.x, bentAt.y - DEER_BACK.y);
            }
            position.needsUpdate = true;
        };
        const bendTo = (wanted: number) => {
            if (Math.abs(wanted - bend) < 1e-4) return;
            bend = wanted;
            const flat = shapes.deer.getAttribute('position');
            const position = trunk.geometry.getAttribute('position');
            for (let index = 0; index < flat.count; index++) {
                bentAt.x = flat.getX(index);
                bentAt.y = flat.getY(index);
                bendBack(bentAt, bend);
                position.setXY(index, bentAt.x, bentAt.y);
            }
            position.needsUpdate = true;
            for (const { thigh, x } of legs) {
                [bentAt.x, bentAt.y] = [x, HIP];
                bendBack(bentAt, bend);
                thigh.position.x = bentAt.x;
                thigh.position.y = bentAt.y;
            }
            for (const load of loads) bendLoad(load);
            [bentAt.x, bentAt.y] = [TAIL_ROOT[0], TAIL_ROOT[1]];
            bendBack(bentAt, bend);
            tail.position.x = bentAt.x;
            tail.position.y = bentAt.y;
        };
        const legs = shapes.legs.map(({ x, z, lands, thighShape, shinShape }) => {
            const thigh = new THREE.Group();
            const shin = new THREE.Group();
            const isHind = x < 0;
            thigh.position.set(x, HIP, z);
            shin.position.y = -THIGH;
            thigh.add(shin);
            deer.add(thigh);
            // Where the hoof stands.
            const end = new THREE.Group();
            end.name = 'foot';
            end.position.y = -SHINS[isHind ? 'hind' : 'front'];
            shin.add(end);
            add(thigh, thighShape);
            dressable.push({
                part: 'hoof',
                mesh: add(shin, shinShape),
                own: shinShape,
                place: isHind ? 'hindHooves' : 'frontHooves',
            });
            const leg: Leg = { thigh, shin, upper: THIGH, lower: SHINS[isHind ? 'hind' : 'front'] };
            return { ...leg, x, z, lands, isHind };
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
        const chestMesh = add(aboveWaist, shapes.chest);
        chestMesh.name = 'chest';
        dressable.push({ part: 'chest', mesh: chestMesh, own: shapes.chest });
        const head = new THREE.Group();
        head.position.set(...(look.beast?.headAt ?? HEAD));
        aboveWaist.add(head);
        // A hat rests on her hair, between the antlers. Hats are made for a larger head.
        const hatPlace = new THREE.Group();
        hatPlace.position.set(-0.03, 0.2, 0);
        hatPlace.scale.setScalar(0.62);
        head.add(hatPlace);
        const back = new THREE.Group();
        back.position.copy(DEER_BACK);
        deer.add(back);
        // Without her antlers, which come through any hat.
        const face = new THREE.Group();
        head.add(face);
        add(face, shapes.head);
        if (shapes.antlers) add(head, shapes.antlers);
        // It swings from the back of her head: swept back when she runs, and hanging when she stands.
        const hair = new THREE.Group();
        hair.position.set(...HAIR_ROOT);
        face.add(hair);
        if (shapes.hair) add(hair, shapes.hair);

        const createLimb = (part: 'upperArm' | 'lowerArm') => {
            const mesh = add(aboveWaist, shapes[part]);
            dressable.push({ part, mesh, own: shapes[part] });
            return mesh;
        };
        // An animal has none, and holds nothing.
        const arms = (look.beast ? [] : SHOULDERS).map((shoulder) => ({
            shoulder: shoulder.clone().setZ(shoulder.z * look.build.shoulders),
            upper: createLimb('upperArm'),
            lower: createLimb('lowerArm'),
        }));
        /** What only one of them wears goes there. */
        const sidesOfArms = arms.flatMap(({ upper, lower }, index) => {
            const isRight = index === 0;
            return [
                { part: isRight ? 'rightUpperArm' : 'leftUpperArm', mesh: upper },
                { part: isRight ? 'rightLowerArm' : 'leftLowerArm', mesh: lower },
            ] as const;
        });
        const hand = new THREE.Vector3();
        const moveArm = createArmMover({ length: LIMB, ...STRETCH });

        /** How far she is up on her hind legs. A turn is on those as well, unless she kicks out behind her. */
        const getRearing = ({ rear, spin }: Readonly<Stance>) => {
            const turned = Math.sin(spin * Math.PI) ** 2;
            return rear + Math.max(0, SPIN_REAR - Math.abs(rear)) * turned * ramp(rear, -0.1, 0);
        };
        /** How far she tips forward to lower herself, which running leaves little room for. */
        const getKneeling = ({ sink }: Readonly<Stance>) => {
            const deep = KNEEL.least + sink * KNEEL.deeper;
            return Math.min(KNEEL.most, sink * deep * (1 - pace * 0.7));
        };
        /** How far she leans back from running and speeding up, which weapons make up for. */
        let swayed = 0;
        /** Where a hand lies behind her back, over what she wears. */
        let handRest = findRest(BEHIND_BACK.up, [shapes.chest, shapes.waist], []);
        // Weapons and moves are the same as for people, on longer arms.
        const hands = createWeaponHands(aboveWaist, {
            reach: { shoulder: 0.58, wide: 0.44, arm: LIMB * 2 },
            findBack(out) {
                out.copy(handRest);
                return pace < BEHIND_BACK.pace;
            },
            mostTurns: 1,
            legs: 4,
            isLeftBusy: hasCards,
            getTip: (now) => getRearing(now) * 0.6 + getKneeling(now) * BACK_UP + swayed,
            createSpear: () => {
                const { body: shape } = createSpear({ name: 'spear', color: model.color });
                const spear = add(new THREE.Group(), shape);
                spear.castShadow = spear.receiveShadow = true;
                return spear;
            },
        });
        const { stance } = hands;
        const cards = hasCards ? createFloatingCards(createMaterial) : undefined;
        if (cards) aboveWaist.add(cards.object);
        const [idleRight, idleLeft] = [new THREE.Vector3(), new THREE.Vector3()];
        const ends = [new THREE.Vector3(), new THREE.Vector3()] as const;
        /** Puts her hands where her weapons are, or else to her sides. */
        const holdWeapons = () => {
            for (const [index, arm] of arms.entries()) {
                hand.copy(index === 0 ? hands.right : hands.left);
                moveArm(arm, hand);
                ends[index]?.copy(hand);
            }
            hands.place(...ends);
        };

        // Her hooves, which stay where they are while she stands.
        const spots = legs.map(({ x, z }) => ({ x: x + deer.position.x, z }));
        const footing = createFooting(spots, HOOF_LIMITS);
        const striding = createStriding(spots.length);
        const treads = createTreads(spots.length);
        /** Since she last moved, in seconds. */
        let still = Infinity;
        const strides: StridePlace = { x: 0, z: 0, lift: 0, swing: undefined };
        const stand: Stand = { x: 0, z: 0, turn: 0, size: SIZE };
        const turning = createTurning(body);
        const going = { x: 0, z: 0 };
        /** Where her hooves should be, which a move may change. */
        const targets = spots.map((spot) => ({ ...spot, isLoose: false }));
        const [hoof, runningTo, toDeer] = [
            new THREE.Vector3(),
            new THREE.Vector3(),
            new THREE.Matrix4(),
        ];
        /** The same, but from the ground, for hooves that stay on it while the rest of her rears up. */
        const fromGround = new THREE.Matrix4();
        const [bent, other]: [LegBend, LegBend] = [
            { aside: 0, ahead: 0, knee: 0 },
            { aside: 0, ahead: 0, knee: 0 },
        ];
        /**
         * How far a hoof steps for a move: the front one on the side of the weapon goes first, and the hind
         * one across from it along with it, as in a trot.
         */
        const getStep = (isHind: boolean, z: number) => {
            const ahead = Math.sign(z) * stance.step;
            if (isHind) return stance.shift * 0.5 - ahead * (ahead < 0 ? 0.32 : 0.24);
            return ahead > 0 ? ahead * 0.55 : ahead * 0.2;
        };

        // What she wears. It is cut for people, and `dryadClothes.ts` fits it to her.
        const bright = new THREE.MeshBasicNodeMaterial({ vertexColors: true });
        let extras: THREE.Mesh[] = [];
        let cloths: readonly Cloth[] = [];
        /** How her waist is tipped against the deer, and where it is, as seen from it. */
        const tipped = { turn: new THREE.Quaternion(), at: WAIST.clone() };
        const [deerTurn, upright, held] = [
            new THREE.Quaternion(),
            new THREE.Vector3(),
            new THREE.Vector3(),
        ];
        const tipWaist = () => {
            tipped.at.copy(upper.position).applyMatrix4(toDeer);
            deerTurn.copy(deer.quaternion).invert().multiply(upper.quaternion);
            // As she turns around, cloth slides over her rather than twisting along.
            tipped.turn.setFromUnitVectors(UP, upright.copy(UP).applyQuaternion(deerTurn));
        };
        /** Cloth lies on her back as it is bent, and around her waist wherever that goes. */
        const followBody = (point: THREE.Vector3) => {
            const hold = getWaistHold(point);
            if (hold > 0) held.copy(point).sub(WAIST).applyQuaternion(tipped.turn).add(tipped.at);
            bendBack(point, bend);
            if (hold > 0) point.lerp(held, hold);
        };
        const alongLegs = legs.flatMap(() => LEG_POINTS.map(() => new THREE.Vector3()));
        const ownClothes = look.beast ? [] : (look.clothes ?? []);
        const wear = (worn: readonly Garment[]) => {
            const isFree = ({ slot }: Garment) => !worn.some((one) => one.slot === slot);
            const garments = [...worn, ...ownClothes.filter(isFree)];
            for (const cloth of cloths) cloth.remove();
            for (const mesh of extras) discardObject(mesh);
            extras = [];
            const addExtra = (
                parent: THREE.Object3D,
                shape: THREE.BufferGeometry | undefined,
                material: THREE.Material,
            ) => {
                if (!shape) return undefined;
                const mesh = new THREE.Mesh(shape, material);
                if (material === bright) mesh.userData['castsShadow'] = false;
                parent.add(mesh);
                extras.push(mesh);
                return mesh;
            };
            for (const { part, mesh, own, place } of dressable) {
                const dressed = dressPart(part, own, garments, look.build, place);
                if (!dressed) continue;
                discardShape(mesh.geometry);
                mesh.geometry = dressed.shape;
                addExtra(mesh, dressed.shine, bright);
            }
            for (const { part, mesh } of sidesOfArms) {
                const one = dressPart(part, undefined, garments, look.build);
                addExtra(mesh, one?.shape, painted);
                addExtra(mesh, one?.shine, bright);
            }
            // Both are measured from her waist.
            const torso = dressable.filter(({ part }) => part === 'chest' || part === 'hips');
            handRest = findRest(
                BEHIND_BACK.up,
                torso.map(({ mesh }) => mesh.geometry),
                [],
            );
            const load = dressPart('beastBack', undefined, garments, look.build);
            loads = [
                addExtra(back, load?.shape, painted),
                addExtra(back, load?.shine, bright),
            ].flatMap((mesh) => {
                const flat = mesh?.geometry.getAttribute('position').clone();
                return mesh && flat instanceof THREE.BufferAttribute ? [{ mesh, flat }] : [];
            });
            for (const one of loads) bendLoad(one);
            cloths = getDeerCloth(garments).map((spec) => createCloth(spec, painted));
            for (const { mesh } of cloths) deer.add(mesh);
        };

        /** When her tail last flicked, and when it will next. */
        const flick = { at: -Infinity, next: 1.5, count: 0 };
        let last: { x: number; z: number } | undefined;
        let stride = 0;
        /** Whose turn it is among her hooves, see `placeHoof`. She sets off as if to run. */
        let order = 1;
        /** How much ground the current one covers. */
        let length = getStrideLength(0, 0);
        /** Where each hoof was last, as seen from the deer. */
        const hooves = legs.map(({ x, z }) => new THREE.Vector3(x, 0, z));
        const gait: HoofPlace = { along: 0, lift: 0, swing: undefined };
        /** Where she is going, seen from where she looks. Together at most 1, at full speed. */
        let ahead = 0;
        let aside = 0;
        /** How fast that is, whichever way. */
        let pace = 0;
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
            /** How much her stride moves the rest of her, from 0 in the air to 1. */
            bounces: 1,
            /** Whether she has been off the ground in the leap that goes on. */
            hasFlown: false,
            breath: 0,
        };
        return {
            body,
            materials: [painted, ...(cards?.materials ?? [])],
            anchors: { head: hatPlace, back, ...(!look.beast && hands.places) },
            headParts: { all: face },
            getSweep: hands.mover.getSweep,
            aim: hands.mover.aim,
            feet: legs.map(({ shin, lower, isHind }) => ({
                joint: shin,
                down: lower,
                slot: isHind ? 'hindHooves' : 'frontHooves',
            })),
            getFeetDown: () => treads.down,
            hold: hands.hold,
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
                const quick = Math.max(TURNING, hands.mover.playing ? hands.mover.fade : 0);
                const isStanding = !isWalking && pace < 0.12 && !hands.mover.playing;
                const facing = turning.update(step, quick, isStanding);
                const direction = Math.atan2(dz, dx) + facing;
                const effort = isWalking ? Math.min(1, speed / 6) : 0;
                ahead += (Math.cos(direction) * effort - ahead) * soften;
                aside += (Math.sin(direction) * effort - aside) * soften;
                pace = Math.min(1, Math.hypot(ahead, aside));
                if (isWalking) {
                    if (still > PAUSE) [stride, order] = [SETS_OFF, 1];
                    const part = Math.abs(Math.sin(direction));
                    length = getStrideLength(getRun(pace), part);
                    stride = (stride + distance / length) % 1;
                }
                still = isWalking ? 0 : still + step;
                const run = getRun(pace);
                if (isWalking) order += (run - order) * (1 - Math.exp(-step * REORDER));
                // How the deer speeds up, slows down and turns, as she feels it: forward and to her right.
                const settle = 1 - Math.exp(-step * 14);
                const previous = motion.velocity.clone();
                if (isWalking)
                    motion.velocity.lerp(new THREE.Vector2(dx / step, dz / step), settle);
                else motion.velocity.multiplyScalar(1 - settle);
                const change = motion.velocity.clone().sub(previous).divideScalar(step);
                motion.speedUp.lerp(change, settle);
                const forward =
                    motion.speedUp.x * Math.cos(facing) - motion.speedUp.y * Math.sin(facing);
                const rightward =
                    motion.speedUp.x * Math.sin(facing) + motion.speedUp.y * Math.cos(facing);

                const swing = Math.sin(stride * Math.PI * 2) * pace;
                for (const [side, idle] of [
                    [1, idleRight],
                    [-1, idleLeft],
                ] as const)
                    idle.set(
                        0.1 + 0.08 * pace + swing * side * 0.14,
                        0.02 + 0.16 * pace + Math.sin(clock * 1.1 + side) * 0.006,
                        side * 0.36 * look.build.shoulders,
                    );
                if (cards) {
                    // The open palm that they float over, see `PALM`.
                    cards.palm.set(PALM.x - pace * 0.03, PALM.y + 0.1 * pace, PALM.z);
                    idleLeft.copy(cards.palm);
                }
                hands.update(pose, step, idleRight, idleLeft, -facing);
                // Nothing bounces her while she is in the air, however fast she goes.
                const isLeaping = Math.abs(stance.rise) > LEAPS_AT;
                motion.bounces +=
                    (Number(!isLeaping) - motion.bounces) * (1 - Math.exp(-step * CALMS));
                const onGround = motion.bounces;
                const isFlying = stance.rise > OFF_AT;
                if (isFlying) motion.hasFlown = true;
                else if (!isLeaping) motion.hasFlown = false;
                /** She pushes off from hooves that stand still, rather than running on. */
                const isPushing = isLeaping && !motion.hasFlown;
                // Her front hooves are the next to land, and from there she runs on.
                if (isFlying) stride = LANDS_AT;
                const motionOfBody = moveBody(stride, pace, run);
                bendTo(motionOfBody.bend * onGround * (cloths.length > 0 ? BEND_UNDER_CLOTH : 1));
                const rear = getRearing(stance);
                const spun = stance.spin * Math.PI * 2;
                turned.rotation.y = turning.left + spun;
                // Around the hooves that she stands on, which stay where they are.
                const onFront = ramp(-rear, 0, 0.15);
                const pivot = HOOVES.hind + (HOOVES.front - HOOVES.hind) * onFront;
                turned.position
                    .set(pivot * (1 - Math.cos(spun)), 0, pivot * Math.sin(spun))
                    .applyAxisAngle(UP, turning.left);
                rearUp(rear, stance.rise * SIZE);

                // She steps aside rather than turning, and turns a little more when she also goes ahead.
                deer.rotation.y = -aside * (0.25 + 0.45 * ahead) + stance.hips * 0.12 * (1 - pace);
                deer.rotation.x = aside * 0.1;
                // Down in front, around her hips, which stay where they are.
                const kneeling = getKneeling(stance);
                deer.rotation.z = motionOfBody.tip * ahead * onGround - kneeling;
                deer.position.set(
                    0.2 - 0.78 * (1 - Math.cos(kneeling)) - HIP * Math.sin(kneeling),
                    motionOfBody.rise * onGround +
                        HIP * (1 - Math.cos(kneeling)) -
                        0.78 * Math.sin(kneeling),
                    0,
                );
                deer.position.x += stance.shift * 0.5 * (1 - pace);
                // Her weight goes onto her legs, which bend for it.
                const weight = stance.sink * CROUCH.bySink + Math.max(0, rear) * CROUCH.byRear;
                const relaxed = RELAXED * (1 - ramp(Math.abs(rear), 0, 0.1));
                deer.position.y -=
                    Math.min(CROUCH.most, relaxed + Math.max(0, weight)) * (1 - pace);
                deer.updateMatrix();
                toDeer.copy(deer.matrix).invert();
                figure.updateMatrix();
                fromGround.multiplyMatrices(figure.matrix, deer.matrix).invert();

                Object.assign(stand, { x, z, turn: facing });
                // A hiccup of a frame or two isn't a stop.
                const isPlanted = still > PAUSE;
                /** On her hind legs she steps rather than runs. */
                const isBoxing = stance.drum > 0.5;
                const stepsOf = (isHind: boolean, side: number) => {
                    if (!isBoxing || !isHind) return getStep(isHind, side);
                    // One ahead of the other, and there they stay until she moves or turns.
                    return side > 0 ? FOOTWORK.ahead : -FOOTWORK.back;
                };
                for (const [index, { isHind, z: side }] of legs.entries()) {
                    const [spot, target] = [spots[index], targets[index]];
                    if (!spot || !target) continue;
                    target.x = spot.x + stepsOf(isHind, side);
                    target.z = spot.z * (isBoxing && isHind ? FOOTWORK.wide : 1);
                    const isRaised = isHind ? rear < -0.01 : rear > 0.01;
                    const isStepping = isPlanted || (isBoxing && isHind);
                    target.isLoose = !isStepping || isRaised || stance.rise > 0.01;
                }
                going.x = isBoxing ? motion.velocity.x * FOOTWORK.lead : 0;
                going.z = isBoxing ? motion.velocity.y * FOOTWORK.lead : 0;
                footing.update(stand, step, targets, { coming: turning.coming, going });
                /** Her hind legs do what a move says once her haunches are up, or all of her, as far as it says. */
                const hindRaise = stance.raiseLeft + stance.raiseRight;
                const hindKnee = stance.kneeLeft + stance.kneeRight;
                const kicking =
                    Math.max(ramp(-rear, 0, 0.06), ramp(stance.rise, 0, 0.3)) *
                    ramp(Math.abs(hindRaise) + Math.abs(hindKnee) * 0.5, 0, 0.5);
                const rearing = ramp(rear, 0, 0.12);
                for (const [index, leg] of legs.entries()) {
                    const { lands, isHind } = leg;
                    const at = footing.feet[index];
                    if (!at) continue;
                    hoof.set(at.x, at.lift, at.z);
                    let lifted = 0;
                    const isGrounded = targets[index]?.isLoose === false;
                    if (isGrounded) {
                        hoof.multiplyScalar(SIZE).applyMatrix4(fromGround);
                        striding.release(index);
                    } else {
                        // In the air, it goes along with her, but a run is on the ground.
                        hoof.applyMatrix4(toDeer);
                        placeHoof(stride, lands, { run, order, length, size: SIZE, isHind }, gait);
                        const spot = spots[index] ?? { x: 0, z: 0 };
                        const along = gait.along / Math.max(0.01, pace);
                        strides.x = spot.x + ahead * along;
                        strides.z = spot.z + aside * along;
                        strides.lift = isPushing ? 0 : gait.lift;
                        strides.swing = isPushing ? undefined : gait.swing;
                        if (isPushing) [strides.x, strides.z] = [spot.x, spot.z];
                        // They come along through the air, and begin where they are once she is down.
                        if (isFlying) striding.release(index);
                        const {
                            x: toX,
                            z: toZ,
                            lift,
                        } = striding.update(...([index, strides, at, stand, step] as const));
                        runningTo.set(toX, lift, toZ).multiplyScalar(SIZE).applyMatrix4(fromGround);
                        lifted = lift;
                        hoof.lerp(runningTo, isPlanted ? 0 : 1 - ramp(stance.rise, 0, OFF_AT));
                    }
                    // However suddenly she starts, stops or turns around.
                    const furthest = (HOOF_SPEED.least + HOOF_SPEED.perSpeed * speed) * step;
                    const last = hooves[index] ?? hoof;
                    hoof.sub(last).clampLength(0, furthest / SIZE);
                    hoof.copy(last.add(hoof));
                    // Nor does it cross the one next to it, but goes around while that one stands, or whichever is later.
                    const beside = hooves[index % 2 ? index - 1 : index + 1] ?? hoof;
                    const room = (hoof.z - beside.z) * Math.sign(leg.z);
                    if (room < HOOF_LIMITS.apart && (index % 2 === 1 || hoof.y > beside.y))
                        hoof.z = beside.z + HOOF_LIMITS.apart * Math.sign(leg.z);
                    hoof.sub(leg.thigh.position);
                    reachWithLeg(leg, hoof.x, hoof.y, hoof.z, bent);
                    if (isHind) {
                        Object.assign(other, { aside: 0, ahead: hindRaise });
                        other.knee = hindKnee;
                        mixBends(bent, other, kicking);
                    } else {
                        // The one that would step ahead is pulled up higher.
                        const higher = leg.z > 0 ? 1.1 : 0.9;
                        Object.assign(other, { aside: 0, ahead: rear * 2.4 * higher });
                        other.knee = rear * 3.2 * higher;
                        mixBends(bent, other, rearing);
                        // In the air they are folded under her on the way up, and reach for the ground after that.
                        const reaching = 1 - ramp(rear, REACHES.from, REACHES.to);
                        other.ahead = FOLDED.ahead + (REACHING.ahead - FOLDED.ahead) * reaching;
                        other.knee =
                            (FOLDED.knee + (REACHING.knee - FOLDED.knee) * reaching) * higher;
                        mixBends(bent, other, ramp(stance.rise, OFF_AT, 0.45));
                        // Straight out from the shoulder, while the other one stays tucked in.
                        const pawing = Math.max(0, stance.paw * Math.sign(leg.z)) * rearing;
                        Object.assign(other, { aside: 0, ahead: PAW.ahead, knee: PAW.knee });
                        mixBends(bent, other, pawing);
                        const { out, up } = getDrumBeat(clock, leg.z);
                        Object.assign(other, { aside: 0, ahead: DRUM.ahead + DRUM.up * up });
                        other.knee = DRUM.knee * (1 - out) + PAW.knee * out;
                        mixBends(bent, other, stance.drum * rearing);
                    }
                    bendLeg(leg, bent);
                    hoof.set(0, -leg.lower, 0).applyEuler(leg.shin.rotation);
                    hoof.y -= THIGH;
                    hoof.applyEuler(leg.thigh.rotation).add(leg.thigh.position);
                    hoof.applyMatrix4(deer.matrix);
                    // Where her hooves are at the end of a run is where they stay.
                    if (!isPlanted && !isGrounded)
                        footing.put(index, { x: hoof.x, z: hoof.z, lift: lifted }, stand);
                    treads.update(index, hoof.applyMatrix4(figure.matrix).y);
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
                swayed = lean + chestLean;
                const chestTilt = motion.chestTilt.update(tilt * 0.8, 0, step);
                upper.rotation.x = deer.rotation.x * 0.6 + tilt;
                chest.rotation.x = chestTilt;
                // Only her head is pushed around by the motion, and catches up again.
                const nod = motion.nod.update(0, lift * 0.2, step);
                upper.rotation.y = stance.turn + turning.twist * SPINE.waist;
                upper.rotation.z =
                    lean +
                    flash * 0.2 -
                    stance.lean * (1 - kicking * 0.8) +
                    kneeling * BACK_UP -
                    rear * 0.4;
                chest.rotation.z = chestLean + breath * 0.012;
                // Her shoulders turn a little with each stride, against her hips.
                const twist = Math.sin((stride + 0.15) * Math.PI * 2) * 0.06 * pace;
                chest.rotation.y = twist + turning.twist * (1 - SPINE.waist);
                hands.stick(step);
                hands.rest();
                holdWeapons();
                cards?.update({ clock, step, pose, left: hands.left, hands });
                // Her head keeps steadier than her body, so that she can see where she goes.
                head.rotation.y = -stance.turn - twist * 0.8 - Math.sin(spun) * 0.8 + turning.look;
                head.rotation.z =
                    stance.lean * 0.7 -
                    stance.bow -
                    rear * 0.3 +
                    breath * 0.01 +
                    0.06 * pace -
                    (lean + chestLean) * 0.5 +
                    nod +
                    give * 1.5;
                head.rotation.x = -(tilt + chestTilt) * 0.5 - deer.rotation.x * 0.4;
                // Her hair is swept back by running, and swings behind every move of her head.
                hair.rotation.z = motion.hair.update(
                    0.55 * (1 - pace) - 0.25 * pace,
                    lift * 0.9 - forward * 0.6 + motion.nod.velocity * 20,
                    step,
                );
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
                    LEG_POINTS.forEach(({ down, isShin }, index) => {
                        const at = alongLegs[leg * LEG_POINTS.length + index]?.set(0, -down, 0);
                        if (isShin) at?.applyMatrix4(shin.matrix);
                        at?.applyMatrix4(thigh.matrix);
                    });
                });
                tipWaist();
                for (const cloth of cloths) cloth.update(clock, step, alongLegs, followBody);
            },
        };
    };

export const createDryad = createDryadOf(HER_LOOK);
export const createDryadMan = createDryadOf(HIS_LOOK);
export const createDryadEnby = createDryadOf(THEIR_LOOK);
