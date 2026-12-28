import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { createActorModel, placeBody } from './actorModels.ts';

// Whether the feet of the bird people stand on the ground: flat, at its height, and without sliding.

const STEP = 1 / 60;
const LASTS = { windup: 0.38, recovery: 0.36 };

/** What someone does at a moment: how fast they go, in world units a second, which way, and what they face. */
interface Moment {
    speed?: number;
    /** Which way they go, in radians. */
    way?: number;
    facing?: number;
    move?: 'slash' | 'overhead';
}

/** What a foot does in a frame, in metres and radians. */
interface FootMoment {
    /** How high its lowest point is. */
    low: number;
    tipped: number;
    /** How far it went over the ground, and how far it turned. */
    slid: number;
    turned: number;
    isDown: boolean;
}

function track(name: 'birdDancer' | 'birdHexdealer' | 'birdWarden', at: (time: number) => Moment) {
    const model = createActorModel({ name, color: 0xffffff, height: 2 }, 0.5, vec3(0));
    const feet: THREE.Object3D[] = [];
    model.body.traverse((one) => {
        if (one.name === 'foot') feet.push(one);
    });
    expect(feet).toHaveLength(2);
    const soles = feet.map((foot) => {
        const position = (foot.children[0] as THREE.Mesh).geometry.getAttribute('position');
        const corners = Array.from({ length: position.count }, (_, index) =>
            new THREE.Vector3().fromBufferAttribute(position, index),
        );
        const lowest = Math.min(...corners.map(({ y }) => y));
        return corners.filter(({ y }) => y < lowest + 0.08);
    });
    const before = feet.map(() => ({ at: new THREE.Vector3(), way: new THREE.Vector3() }));
    const position = { x: 0, y: 0 };
    const frames: FootMoment[][] = [];
    const corner = new THREE.Vector3();
    for (let time = 0; time < 4; time += STEP) {
        const { speed = 0, way = 0, facing = 0, move } = at(time);
        position.x += Math.cos(way) * speed * STEP;
        position.y += Math.sin(way) * speed * STEP;
        const since = (time % (LASTS.windup + LASTS.recovery)) - LASTS.windup;
        const progress = since / (since < 0 ? LASTS.windup : LASTS.recovery);
        const pose = move && { name: move, progress, lasts: LASTS };
        placeBody(model, position, facing, 0.5, pose);
        model.sway?.(time, STEP, 0, pose, 1, { worn: 0, isChanged: false });
        model.body.updateMatrixWorld(true);
        frames.push(
            feet.map((foot, index) => {
                const mesh = foot.children[0] ?? foot;
                const heights = (soles[index] ?? []).map(
                    (one) => corner.copy(one).applyMatrix4(mesh.matrixWorld).y,
                );
                const now = new THREE.Vector3(0, -0.43, 0).applyMatrix4(mesh.matrixWorld);
                const ahead = new THREE.Vector3(1, 0, 0).transformDirection(mesh.matrixWorld);
                const up = new THREE.Vector3(0, 1, 0).transformDirection(mesh.matrixWorld);
                const last = before[index] ?? { at: now, way: ahead };
                const slid = Math.hypot(now.x - last.at.x, now.z - last.at.z);
                const turned = ahead.angleTo(last.way);
                last.at.copy(now);
                last.way.copy(ahead);
                const isDown = model.getFeetDown?.()[index] ?? false;
                const tipped = Math.acos(Math.min(1, up.y));
                return { low: Math.min(...heights), tipped, slid, turned, isDown };
            }),
        );
    }
    return frames.slice(30);
}

const isPlanted = ({ low, tipped, slid, turned }: FootMoment) =>
    Math.abs(low) < 0.015 && tipped < 0.03 && slid < 0.003 && turned < 0.01;

const HALF = Math.PI / 2;
const WAYS: Record<string, { at: (time: number) => Moment; carried: number }> = {
    // `carried` is how much of the time a foot has to stand on the ground at least.
    standing: { at: () => ({}), carried: 1 },
    'standing and striking': { at: () => ({ move: 'slash' }), carried: 0.95 },
    creeping: { at: () => ({ speed: 0.8 }), carried: 0.97 },
    walking: { at: () => ({ speed: 2 }), carried: 0.97 },
    'walking and striking': { at: () => ({ speed: 2.5, move: 'overhead' }), carried: 0.9 },
    'going at half speed': { at: () => ({ speed: 4 }), carried: 0.8 },
    running: { at: () => ({ speed: 7 }), carried: 0.55 },
    'running aside': { at: () => ({ speed: 7, way: HALF }), carried: 0.55 },
    'running backwards': { at: () => ({ speed: 7, way: Math.PI }), carried: 0.55 },
    'walking backwards': { at: () => ({ speed: 2, way: 2.6 }), carried: 0.95 },
    'turning on the spot': { at: (time) => ({ facing: time * 2.5 }), carried: 0.9 },
    'turning back and forth': {
        at: (time) => ({ facing: Math.floor(time / 0.5) % 2 ? Math.PI : 0 }),
        carried: 0.85,
    },
    'running in circles': {
        at: (time) => ({ speed: 7, way: time * 3, facing: time * 3 }),
        carried: 0.5,
    },
    'running and stopping': {
        at: (time) => ({ speed: time % 1.2 < 0.6 ? 7 : 0 }),
        carried: 0.6,
    },
};

describe.each(['birdDancer', 'birdHexdealer', 'birdWarden'] as const)('%s', (name) => {
    it.each(Object.keys(WAYS))('stands on her feet while %s', (way) => {
        const { at, carried } = WAYS[way] ?? { at: () => ({}), carried: 1 };
        const frames = track(name, at);
        const carrying = frames.filter((feet) => feet.some(isPlanted)).length / frames.length;
        const lowest = Math.min(...frames.flat().map(({ low }) => low));
        const downs = frames.flat().filter(({ low }) => low < 0.012);
        const tipped = downs.filter((foot) => foot.tipped > 0.06).length / downs.length;
        expect(carrying).toBeGreaterThanOrEqual(carried);
        expect(lowest).toBeGreaterThan(-0.015);
        expect(tipped).toBeLessThan(0.05);
    });
});
