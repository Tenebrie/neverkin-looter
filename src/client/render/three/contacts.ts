import * as THREE from 'three/webgpu';
import type { BodyShape } from './bodyShape.ts';

// Where attacks and bodies meet, for everything that shows it: hits, what flies, and the arms that strike. All of it
// follows from the shape of both bodies, so a new one brings nothing for it.

/** A body as it stands in the scene, as far as others can hit it. */
export interface Touchable {
    body: THREE.Object3D;
    /** How tall it is, in its own space. */
    height: number;
    shape: BodyShape;
}

/** How high the shoulder is that a weapon is swung from, as a part of a body's height. */
const SHOULDER = 0.68;
/** Marks lie this part of the way out to the surface, so that they are on a body that gets narrower there, and not before it. */
const DEPTH = 0.85;
/** How high up a person is hit, twice, for whom marks have their usual size, and how much that differs. */
const USUAL = 2;
const SIZES = { least: 0.65, most: 1.3 };
/** The steepest that anyone aims down or up, in radians. */
const STEEPEST = { down: 0.95, up: 0.6 };

/** Whoever stands closer than this is aimed at as if they stood here, in metres, or arms would point straight down. */
const CLOSEST = 0.4;

/** Tells where a hit is now, as it stays on whoever it hit. */
export type Contact = () => THREE.Vector3;

/** Where on that side of a body, for one of several hits: how far around it, in radians, and how far up, from -1 to 1. */
export interface Aside {
    turn: number;
    up: number;
}

/** How far apart several marks on one side of a body are at most. */
const SPREAD: Aside = { turn: 1, up: 0.75 };
/** The angle that the seeds of a sunflower turn by, so that no two are close however many there are. */
const GOLDEN = 2.4;

/** Where so many hits at once meet a body: evenly over the side that they come from. */
export const spreadMarks = (count: number, seed: number): Aside[] =>
    Array.from({ length: count }, (_, index) => {
        const out = Math.sqrt((index + 0.5) / count);
        const angle = seed + index * GOLDEN;
        return { turn: Math.cos(angle) * out * SPREAD.turn, up: Math.sin(angle) * out * SPREAD.up };
    });

export interface Contacts {
    /** Undefined if whoever was hit is gone. `facing` is which way the attack went. */
    touch(
        target: number,
        by: number | undefined,
        facing: number,
        aside?: Aside,
    ): Contact | undefined;
    /** How high above the ground an attack by someone meets someone else. */
    findLevel(target: number, by?: number): number | undefined;
    /** How large a mark on someone is, compared with one on a person. */
    findSize(target: number): number;
    /** How steeply someone aims down to meet someone else with their weapon, in radians. Below 0, up. */
    findSlope(by: number, target: number): number;
}

export function createContacts(find: (id: number) => Touchable | undefined): Contacts {
    const [turn, local, middle] = [
        new THREE.Quaternion(),
        new THREE.Vector3(),
        new THREE.Vector3(),
    ];

    /** How high something in a body's own space is in the world. */
    const toWorld = ({ body }: Touchable, height: number) =>
        body.position.y + height * body.scale.y;
    const findShoulder = (id: number | undefined) => {
        const one = id === undefined ? undefined : find(id);
        return one && toWorld(one, one.height * SHOULDER);
    };
    /** As close to the attacker's shoulder as the body of whoever is hit goes, in its own space. */
    const findOwnLevel = (met: Touchable, by: number | undefined) => {
        const { low, high } = met.shape;
        const from = findShoulder(by);
        if (from === undefined) return (low + high) / 2;
        const wanted = (from - toWorld(met, 0)) / met.body.scale.y;
        return Math.min(high, Math.max(low, wanted));
    };

    /** Where an attack comes from that goes towards `facing`, as a direction in a body's own space. */
    const findSide = ({ body }: Touchable, facing: number) => {
        local.set(-Math.cos(facing), 0, -Math.sin(facing));
        local.applyQuaternion(turn.copy(body.quaternion).invert());
        return Math.atan2(local.z, local.x);
    };

    return {
        touch(target, by, facing, { turn: around, up } = { turn: 0, up: 0 }) {
            const met = find(target);
            if (!met) return undefined;
            const { body } = met;
            const { low, high } = met.shape;
            const wanted = findOwnLevel(met, by) + (up * (high - low)) / 2;
            const level = Math.min(high, Math.max(low, wanted));
            const direction = findSide(met, facing) + around;
            const reach = met.shape.getReach(level, direction) * DEPTH;
            const own = new THREE.Vector3(
                Math.cos(direction) * reach,
                level,
                Math.sin(direction) * reach,
            );
            const at = new THREE.Vector3();
            return () => {
                const now = find(target);
                // Where they were last seen.
                if (now?.body !== body) return at;
                body.updateWorldMatrix(false, false);
                return at.copy(own).applyMatrix4(body.matrixWorld);
            };
        },

        findLevel(target, by) {
            const met = find(target);
            return met && toWorld(met, findOwnLevel(met, by));
        },

        findSize(target) {
            const met = find(target);
            if (!met) return 1;
            const { low, high } = met.shape;
            const size = Math.sqrt(((low + high) * met.body.scale.x) / USUAL);
            return Math.min(SIZES.most, Math.max(SIZES.least, size));
        },

        findSlope(by, target) {
            const [met, from, one] = [find(target), findShoulder(by), find(by)];
            if (!met || !one || from === undefined) return 0;
            const level = findOwnLevel(met, by);
            const down = from - toWorld(met, level);
            const away = middle.subVectors(met.body.position, one.body.position).setY(0).length();
            const side = findSide(met, Math.atan2(middle.z, middle.x));
            const reach = met.shape.getReach(level, side) * met.body.scale.x;
            const slope = Math.atan2(down, Math.max(CLOSEST, away - reach));
            return Math.max(-STEEPEST.up, Math.min(STEEPEST.down, slope));
        },
    };
}
