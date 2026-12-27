import * as THREE from 'three/webgpu';
import type { Vec2 } from '../../../sim/world.ts';

// How something that stands on the ground falls over, breaks as it lands, and lies there in pieces that can be kicked
// around. Only the motion: what it looks like is up to `fragileProps.ts`.

const GRAVITY = 14;
/** How far it leans once it breaks, in radians. It is lying nearly flat by then. */
const BREAKS_AT = 1.42;
/** How much of its fall is even from the start, as it was pushed. The rest gets faster and faster. */
const PUSHED = 0.35;
/** How sharply that picks up. */
const GATHERS = 3;
/** How much of its speed something keeps that hits the ground. */
const BOUNCE = 0.28;
/** How fast pieces slow down on the ground, and how fast they stop turning. */
const FRICTION = 4.5;
const SETTLING = 7;
/** Slower than this for as long as `REST`, a piece stays where it is until somebody kicks it. */
const STILL = 0.12;
const REST = 0.3;
/** How much faster than whoever walks into it a piece flies off. */
const KICK = 1.15;
/** How high above the ground feet reach. */
const FEET = 0.5;
/** The longest step at once, in seconds, so that nothing falls through the ground. */
const STEP = 1 / 60;

/** A piece of something that breaks: where its middle is as it stands there, and how far it reaches from that. */
export interface PieceShape {
    middle: Readonly<THREE.Vector3>;
    /** Half of its size along each axis. */
    half: Readonly<THREE.Vector3>;
}

export interface Piece extends PieceShape {
    at: THREE.Vector3;
    turned: THREE.Quaternion;
    velocity: THREE.Vector3;
    /** Around each axis, in radians per second. */
    spin: THREE.Vector3;
    /** For how long it has been still, in seconds. */
    rested: number;
}

/** Whoever walks through what lies there. */
export interface Walker {
    position: Vec2;
    velocity: Vec2;
    radius: number;
}

/** How far a point is from the closest wall, negative inside, see `distanceToWall`. */
export type ToWall = (x: number, z: number) => number;

interface Fall {
    /** The middle of its foot, on the ground. */
    foot: Readonly<Vec2>;
    /** Which way it falls, in radians. */
    heading: number;
    /** How hard it was pushed, in metres per second. */
    speed: number;
    /** After how many seconds it breaks. */
    lands: number;
}

const [turnBy, axis, lean, arm] = [
    new THREE.Quaternion(),
    new THREE.Vector3(),
    new THREE.Quaternion(),
    new THREE.Vector3(),
];
const [ownX, ownY, ownZ] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

/** How far a piece reaches down from its middle, the way it is turned. */
function getReachDown({ half, turned }: Piece): number {
    ownX.set(1, 0, 0).applyQuaternion(turned);
    ownY.set(0, 1, 0).applyQuaternion(turned);
    ownZ.set(0, 0, 1).applyQuaternion(turned);
    return (
        Math.abs(ownX.y) * half.x + Math.abs(ownY.y) * half.y + Math.abs(ownZ.y) * half.z || 0.01
    );
}

/** The side of a piece that is the thinnest, the way it is turned, pointing up. It comes to lie on that. */
function findFlatSide({ half }: Piece): THREE.Vector3 {
    const least = Math.min(half.x, half.y, half.z);
    const side = half.x === least ? ownX : half.y === least ? ownY : ownZ;
    return side.y < 0 ? side.negate() : side;
}

export function createFall(shapes: readonly PieceShape[], { foot, heading, speed, lands }: Fall) {
    const pieces: Piece[] = shapes.map((shape) => ({
        ...shape,
        at: shape.middle.clone(),
        turned: new THREE.Quaternion(),
        velocity: new THREE.Vector3(),
        spin: new THREE.Vector3(),
        rested: 0,
    }));
    const ahead = new THREE.Vector3(Math.cos(heading), 0, Math.sin(heading));
    /** It turns around this, at its foot. */
    const hinge = new THREE.Vector3(ahead.z, 0, -ahead.x);
    const root = new THREE.Vector3(foot.x, 0, foot.y);
    const base = root.clone();
    let angle = 0;
    /** How fast it leans over, in radians per second. */
    let tilt = 0;
    let fallen = 0;
    /** How fast its foot slides along. */
    let slide = speed * 0.35;
    let isWhole = true;

    const layTilted = () => {
        lean.setFromAxisAngle(hinge, angle);
        for (const { at, turned, middle } of pieces) {
            at.copy(middle).sub(root).applyQuaternion(lean).add(base);
            turned.copy(lean);
        }
    };

    const shatter = () => {
        isWhole = false;
        for (const piece of pieces) {
            const { at, velocity, spin } = piece;
            arm.copy(at).sub(base);
            velocity
                .copy(hinge)
                .multiplyScalar(tilt)
                .cross(arm)
                .addScaledVector(ahead, slide + Math.random() * 0.8);
            // It bursts, and what came down the hardest flies the furthest.
            const force = Math.min(1.7, Math.abs(velocity.y) * 0.25) + 0.7;
            const away = Math.random() * Math.PI * 2;
            const burst = force * (0.4 + Math.random() * 1.5);
            velocity.y = force * (0.6 + Math.random() * 1.7);
            velocity.x = velocity.x * 0.6 + Math.cos(away) * burst;
            velocity.z = velocity.z * 0.6 + Math.sin(away) * burst;
            for (const way of ['x', 'y', 'z'] as const) spin[way] = (Math.random() - 0.5) * 20;
        }
    };

    const stepPiece = (piece: Piece, walkers: readonly Walker[], toWall: ToWall, dt: number) => {
        const { at, velocity, turned, spin, half } = piece;
        const size = Math.max(half.x, half.z, half.y * 0.6);
        for (const { position, velocity: pace, radius } of walkers) {
            const [x, z] = [at.x - position.x, at.z - position.y];
            const away = Math.hypot(x, z);
            const speed = Math.hypot(pace.x, pace.y);
            if (away > radius + size * 0.6 || at.y > FEET || speed < STILL * 4) continue;
            // It is pushed out of their way, and never pulled along.
            const [outX, outZ] = away > 0.01 ? [x / away, z / away] : [0, 1];
            const outwards = velocity.x * outX + velocity.z * outZ;
            const wanted = Math.max(0, pace.x * outX + pace.y * outZ) * KICK + 0.4;
            if (outwards >= wanted) continue;
            velocity.x += outX * (wanted - outwards);
            velocity.z += outZ * (wanted - outwards);
            if (velocity.y < 0.5) velocity.y = Math.min(2.4, wanted * (0.12 + Math.random() * 0.3));
            spin.set(outZ, (Math.random() - 0.5) * 1.5, -outX).multiplyScalar(wanted * 2.2);
            piece.rested = 0;
        }
        if (piece.rested >= REST) return false;

        velocity.y -= GRAVITY * dt;
        at.addScaledVector(velocity, dt);
        const speed = spin.length();
        if (speed > 1e-4) {
            turnBy.setFromAxisAngle(axis.copy(spin).divideScalar(speed), speed * dt);
            turned.premultiply(turnBy).normalize();
        }
        const down = getReachDown(piece);
        if (at.y <= down + 0.004) {
            at.y = down;
            if (velocity.y < 0) velocity.y = velocity.y < -0.7 ? -velocity.y * BOUNCE : 0;
            const slowed = Math.exp(-FRICTION * dt);
            velocity.x *= slowed;
            velocity.z *= slowed;
            spin.multiplyScalar(Math.exp(-SETTLING * dt));
            // It tips over onto its flat side, as nothing stays on an edge.
            const side = findFlatSide(piece);
            const off = Math.acos(Math.min(1, side.y));
            axis.set(-side.z, 0, side.x);
            if (off > 0.01 && axis.lengthSq() > 1e-8)
                turned
                    .premultiply(
                        turnBy.setFromAxisAngle(
                            axis.normalize(),
                            off * (1 - Math.exp(-SETTLING * dt)),
                        ),
                    )
                    .normalize();
            const isStill = velocity.lengthSq() < STILL ** 2 && spin.length() < 0.4 && off < 0.05;
            piece.rested = isStill ? piece.rested + dt : 0;
        }
        const room = toWall(at.x, at.z) - Math.min(size, 0.25);
        if (room < 0) {
            const reach = 0.05;
            axis.set(
                toWall(at.x + reach, at.z) - toWall(at.x - reach, at.z),
                0,
                toWall(at.x, at.z + reach) - toWall(at.x, at.z - reach),
            );
            if (axis.lengthSq() > 1e-8) {
                axis.normalize();
                at.addScaledVector(axis, -room);
                const inwards = velocity.dot(axis);
                if (inwards < 0) velocity.addScaledVector(axis, -inwards * 1.35);
            }
        }
        return true;
    };

    layTilted();
    return {
        pieces: pieces as readonly Readonly<Piece>[],
        get isWhole() {
            return isWhole;
        },
        /** Returns whether anything moved. */
        advance(seconds: number, walkers: readonly Walker[], toWall: ToWall): boolean {
            let hasMoved = false;
            for (let left = seconds; left > 1e-6; left -= STEP) {
                const dt = Math.min(left, STEP);
                if (isWhole) {
                    fallen = Math.min(lands, fallen + dt);
                    const part = fallen / lands;
                    const gathered = Math.sinh(GATHERS * part) / Math.sinh(GATHERS);
                    const next = BREAKS_AT * (PUSHED * part + (1 - PUSHED) * gathered);
                    tilt = (next - angle) / dt;
                    angle = next;
                    slide *= Math.exp(-3 * dt);
                    base.addScaledVector(ahead, slide * dt);
                    layTilted();
                    if (fallen >= lands) shatter();
                    hasMoved = true;
                } else
                    for (const piece of pieces)
                        hasMoved = stepPiece(piece, walkers, toWall, dt) || hasMoved;
            }
            return hasMoved;
        },
    };
}
export type FallingThing = ReturnType<typeof createFall>;
