import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { createActorModel, placeBody } from './actorModels.ts';

// Whether legs stay as legs can be, however someone turns: feet that point about where the hips do, are within reach and
// on their own side, and stand still on the ground. For a bird, a human and a deer.

const STEP = 1 / 60;
/** Nobody turns their mouse around faster than this, in radians per second. */
const FASTEST = 25;
const BODIES = ['birdWarden', 'witch', 'dryad'] as const;
type BodyName = (typeof BODIES)[number];

interface Moment {
    facing: number;
    speed?: number;
    way?: number;
}
/** Always the same, though it looks random. */
const scatter = (seed: number) => {
    const hash = Math.sin(seed * 127.1) * 43758.5453;
    return hash - Math.floor(hash);
};
/** Turning on the spot, no faster than someone would to look around, and faster than any feet could follow. */
const WAYS: Record<string, (time: number) => Moment> = {
    'turning left': (time) => ({ facing: -time * 2 }),
    'turning right': (time) => ({ facing: time * 2 }),
    'turning a little now and then': (time) => ({ facing: Math.floor(time / 0.7) * 0.7 }),
    'turning around': (time) => ({ facing: Math.floor(time / 1) * Math.PI }),
    'half turns to and fro': (time) => ({ facing: Math.floor(time / 0.35) % 2 ? 3 : 0 }),
    'turning around before having turned': (time) => ({
        facing: Math.floor(time / 0.1) % 2 ? 2.6 : 0,
    }),
    'spun around': (time) => ({ facing: time * 14 }),
    'turning at random': (time) => ({ facing: scatter(Math.floor(time / 0.25)) * 6 }),
    'running straight on': () => ({ facing: 0, speed: 7 }),
    'turning in a run': (time) => ({ facing: Math.floor(time / 0.4) * 1.4, speed: 7 }),
    'running in circles': (time) => ({ facing: time * 2.5, speed: 7 }),
    'walking in circles': (time) => ({ facing: time * 1.5, speed: 2.5 }),
    'going sideways and turning': (time) => ({
        ...{ facing: Math.sin(time * 4) * 1.5, speed: 6, way: 1.2 },
    }),
    'running about at random': (time) => ({
        facing: scatter(Math.floor(time / 0.3)) * 6,
        speed: 7 * scatter(Math.floor(time / 0.5) + 50),
        way: scatter(Math.floor(time / 0.6) + 90) * 6,
    }),
};

interface FootSeen {
    low: number;
    at: THREE.Vector3;
    /** Turned against the hips, in radians, and how far it turned over the ground since the last frame. */
    askew: number;
    turned: number;
    slid: number;
    /** From under its hip, and how much further out than the foot next to it, in metres. */
    far: number;
    apart: number;
}

const flat = ({ x, z }: THREE.Vector3) => Math.hypot(x, z);

function track(name: BodyName, way: string): FootSeen[][] {
    const source = { name, color: 0xffffff, height: name === 'dryad' ? 3.1 : 2 };
    const model = createActorModel(source, 0.5, vec3(0));
    const feet: THREE.Object3D[] = [];
    model.body.traverse((one) => {
        if (one.name === 'foot') feet.push(one);
    });
    expect(feet).toHaveLength(name === 'dryad' ? 4 : 2);
    const act = WAYS[way];
    if (!act) throw new Error(`Nobody moves by ${way}`);
    const position = { x: 0, y: 0 };
    const before = feet.map(() => ({ at: new THREE.Vector3(), yaw: 0 }));
    const frames: FootSeen[][] = [];
    let facing = 0;
    for (let time = -1; time < 4; time += STEP) {
        const { facing: wanted, speed = 0, way: going = wanted } = act(Math.max(0, time));
        facing += Math.min(FASTEST * STEP, Math.max(-FASTEST * STEP, wanted - facing));
        position.x += time > 0 ? Math.cos(going) * speed * STEP : 0;
        position.y += time > 0 ? Math.sin(going) * speed * STEP : 0;
        placeBody(model, position, facing, 0.5, undefined);
        model.sway?.(time + 1, STEP, 0, undefined, 1, { worn: 0, isChanged: false });
        model.body.updateMatrixWorld(true);
        const seen = feet.map((foot, index): FootSeen => {
            const hip = foot.parent?.parent;
            const hips = hip?.parent;
            if (!hip || !hips) throw new Error('A leg needs hips');
            const at = foot.getWorldPosition(new THREE.Vector3());
            const ahead = new THREE.Vector3(1, 0, 0).transformDirection(foot.matrixWorld);
            const forward = new THREE.Vector3(1, 0, 0).transformDirection(hips.matrixWorld);
            const yaw = Math.atan2(-ahead.z, ahead.x);
            const askew = yaw - Math.atan2(-forward.z, forward.x);
            const right = new THREE.Vector3(-forward.z, 0, forward.x).normalize();
            const side = Math.sign(hip.position.z);
            const beside = feet[index % 2 ? index - 1 : index + 1] ?? foot;
            const last = before[index] ?? { at, yaw };
            const own = {
                ...{ low: at.y, at },
                askew: Math.abs(Math.atan2(Math.sin(askew), Math.cos(askew))),
                turned: Math.abs(Math.atan2(Math.sin(yaw - last.yaw), Math.cos(yaw - last.yaw))),
                slid: flat(at.clone().sub(last.at)),
                far: flat(at.clone().sub(hip.getWorldPosition(new THREE.Vector3()))),
                apart:
                    at.clone().sub(beside.getWorldPosition(new THREE.Vector3())).dot(right) * side,
            };
            before[index] = { at, yaw };
            return own;
        });
        if (time > 0) frames.push(seen);
    }
    return frames;
}

/** What legs allow, in metres and radians, and how far a foot is from its hip in a run. */
const LIMITS: Record<BodyName, { askew: number; far: number; running: number }> = {
    // She stands with her weight on one leg, and the other one ahead.
    birdWarden: { askew: 0.82, far: 0.42, running: 0.56 },
    witch: { askew: 0.98, far: 0.3, running: 0.68 },
    // Hooves look the same however they are turned, and go far ahead and back in a gallop.
    dryad: { askew: Infinity, far: 0.42, running: 1.02 },
};
/** Where feet can keep up, so that nothing ever drags them over the ground. */
const ORDINARY = [
    ...['turning left', 'turning right', 'turning a little now and then'],
    ...['running straight on', 'running in circles', 'walking in circles'],
];
/** Further than this in a frame, in metres and radians, and a foot moves on the ground. */
const MOVES = { slid: 0.004, turned: 0.01 };

describe.each(BODIES)('%s', (name) => {
    const start = track(name, 'turning a little now and then')[0] ?? [];
    /** How high an ankle is over the ground while its foot stands. */
    const rest = Math.min(...start.map(({ low }) => low));
    const limits = LIMITS[name];
    it.each(Object.keys(WAYS))('keeps legs as they can be while %s', (way) => {
        const frames = track(name, way);
        const all = frames.flat();
        const isRunning = /run|walk|going/.test(way);
        expect(Math.max(...all.map(({ askew }) => askew))).toBeLessThan(limits.askew);
        const furthest = isRunning ? limits.running : limits.far;
        expect(Math.max(...all.map(({ far }) => far))).toBeLessThan(furthest);
        // In a run one may just get past the other in the air, as the hips turn to where she goes.
        const closest = isRunning ? -0.04 : 0.04;
        expect(Math.min(...all.map(({ apart }) => apart))).toBeGreaterThan(closest);
        // However quickly they turn, one foot is on the ground.
        if (!isRunning)
            for (const feet of frames)
                expect(Math.min(...feet.map(({ low }) => low))).toBeLessThan(rest + 0.03);
    });

    // The legs of humans run by themselves, without feet that know of the ground.
    const canStand = ORDINARY.filter((way) => name !== 'witch' || way.startsWith('turning'));
    it.each(canStand)('never moves a foot on the ground while %s', (way) => {
        const frames = track(name, way);
        for (const [index, feet] of frames.slice(1).entries())
            for (const [at, foot] of feet.entries()) {
                const last = frames[index]?.[at];
                if (!last || Math.max(foot.low, last.low) > rest + 0.004) continue;
                expect(foot.slid).toBeLessThan(MOVES.slid);
                if (name !== 'dryad') expect(foot.turned).toBeLessThan(MOVES.turned);
            }
    });

    it('drags the foot that carries only as far as its limits take when it is spun around', () => {
        const frames = track(name, 'spun around');
        for (const foot of frames.slice(1).flat())
            if (foot.low < rest + 0.004)
                expect(foot.slid).toBeLessThan(FASTEST * STEP * limits.far);
    });
});
