import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { WeaponName } from '../../../sim/models.ts';
import type { Move } from '../../../sim/vfx.ts';
import type { ActorView } from '../renderer.ts';
import { ACTOR_MODEL_NAMES, createActorModel } from './actorModels.ts';
import { getClip, MOVE_NAMES } from './moves/allMoves.ts';
import type { Grip } from './moves/moveTypes.ts';
import { weaponModels } from './weaponShapes.ts';
import { dressActor } from './wornModels.ts';

// What every body with hands is tested for, with every move. It takes a while, above all for cloth, so slow bodies
// have a file of their own, called `<body>Moves.test.ts`, and these run at the same time.
// `otherBodyMoves.test.ts` tests everyone else.

const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });
/** About as long as most moves take when nobody hurries. */
const LASTS = { windup: 0.38, recovery: 0.36 };

/** `dress` is as in `ActorModel.sway`: 0 for a dancer without her petals, whose cloth takes long to move. */
function createBody(name: string, weapon?: WeaponName, dress = 1) {
    // Every name goes with the same few properties, apart from those of capsules.
    const source = { name, color: 0xffffff, height: 2 } as Parameters<typeof createActorModel>[0];
    const model = { ...createActorModel(source, 0.5, vec3(0)), worn: [], lit: [] };
    if (weapon)
        dressActor(model, [{ name: weapon, color: 0x808080, slot: 'mainHand' }], createMaterial);
    let clock = 0;
    const step = (seconds: number, pose?: ActorView['pose']) => {
        model.sway?.((clock += seconds), seconds, 0, pose, 1, {
            worn: dress,
            isChanged: false,
        });
        model.body.updateMatrixWorld(true);
    };
    return { ...model, step };
}
type Body = ReturnType<typeof createBody>;
/** How far anything may turn in 1/480 of a second, in radians. */
const MOST_TURNED = 0.5;

/** Everyone who has hands, also those that come later. */
export const BODIES = ACTOR_MODEL_NAMES.filter((name) => createBody(name).anchors?.mainHand);
/** One weapon for each way to hold them. */
const HELD = new Map<Grip, WeaponName>(
    (Object.keys(weaponModels) as WeaponName[]).map((name) => [weaponModels[name].grip, name]),
);

/** Everything that moves by itself, rather than being cloth, and where it is. */
function trackParts({ body, anchors }: Body) {
    const parts: THREE.Object3D[] = [];
    const held = [anchors?.mainHand, anchors?.offHand];
    const add = (one: THREE.Object3D) => {
        if (one instanceof THREE.Group) parts.push(one);
        // Weapons vanish as they are thrown, and are drawn as large as is left of them.
        if (!held.includes(one)) one.children.forEach(add);
    };
    add(body);
    const read = () =>
        parts.map((one) => new THREE.Vector3().setFromMatrixPosition(one.matrixWorld));
    let last = read();
    /** The furthest that any of them went since the last time. */
    return () => {
        const now = read();
        const most = Math.max(...now.map((at, index) => at.distanceTo(last[index] ?? at)));
        last = now;
        return most;
    };
}

/** Everything drawn on the body, and how it is turned. Returns the most any of it turned since the last time. */
function trackTurns({ body, anchors }: Body) {
    const parts: THREE.Object3D[] = [];
    const held = [anchors?.mainHand, anchors?.offHand];
    const add = (one: THREE.Object3D) => {
        if (held.includes(one)) return;
        if (one instanceof THREE.Mesh) parts.push(one);
        one.children.forEach(add);
    };
    add(body);
    const read = () => parts.map((one) => one.getWorldQuaternion(new THREE.Quaternion()));
    let last = read();
    return () => {
        const now = read();
        const most = Math.max(...now.map((turn, index) => turn.angleTo(last[index] ?? turn)));
        last = now;
        return most;
    };
}

/** Does a move, and returns the furthest that anything went in a frame, and the most it turned. */
function perform(body: Body, name: Move, step: number) {
    const [measure, measureTurn] = [trackParts(body), trackTurns(body)];
    let [most, turned] = [0, 0];
    for (let time = 0; time < LASTS.windup + LASTS.recovery; time += step) {
        const since = time - LASTS.windup;
        const progress = since / (since < 0 ? LASTS.windup : LASTS.recovery);
        body.step(step, { name, progress, lasts: LASTS });
        most = Math.max(most, measure());
        turned = Math.max(turned, measureTurn());
    }
    for (let time = 0; time < 0.3; time += step) {
        body.step(step);
        most = Math.max(most, measure());
        turned = Math.max(turned, measureTurn());
    }
    return { most, turned };
}

/** Tests every move on these bodies. */
export const testMovesOf = (bodies: readonly (typeof ACTOR_MODEL_NAMES)[number][]) =>
    describe.each(bodies)('%s', (name) => {
        if (!BODIES.includes(name)) throw new Error(`Nobody with hands is called ${name}`);
        it.each(MOVE_NAMES)('does %s without a jump', (move) => {
            const grip = [...HELD.keys()].find((one) => getClip(move, one)) ?? 'fist';
            const [long, short] = [1 / 120, 1 / 480].map((step) => {
                // Only the body is measured, and not its cloth.
                const body = createBody(name, HELD.get(grip), 0);
                for (let frame = 0; frame < 30; frame++) body.step(1 / 60);
                return perform(body, move, step);
            });
            // In a quarter of the time, a movement comes about a quarter as far, and a jump just as far.
            if (!long || !short) throw new Error('Not done');
            expect(long.most).toBeGreaterThan(0.005);
            expect(short.most).toBeLessThan(long.most * 0.45);
            // Such as an arm that flips around itself.
            expect(short.turned).toBeLessThan(MOST_TURNED);
        });

        it('holds every weapon, moves it, and comes back to rest with its feet on the ground', () => {
            for (const [grip, weapon] of HELD) {
                const body = createBody(name, weapon);
                const place = body.anchors?.mainHand;
                if (!place) throw new Error('No hands');
                expect(place.children, weapon).toHaveLength(1);
                for (let frame = 0; frame < 60; frame++) body.step(1 / 60);
                const where = () => new THREE.Vector3().setFromMatrixPosition(place.matrixWorld);
                const before = where();
                const move = getClip('overhead', grip) ? 'overhead' : 'powerShot';
                for (let at = -1; at < -0.4; at += 0.1)
                    body.step(1 / 60, { name: move, progress: at });
                expect(where().distanceTo(before), `${weapon} moves`).toBeGreaterThan(0.1);
                for (let frame = 0; frame < 120; frame++) body.step(1 / 60);
                expect(where().distanceTo(before), `${weapon} rests`).toBeLessThan(0.07);
                const { min } = new THREE.Box3().setFromObject(body.body);
                expect(Math.abs(min.y)).toBeLessThan(0.1);
            }
        });

        it('stands on the ground rather than over it', () => {
            const body = createBody(name);
            for (let frame = 0; frame < 60; frame++) body.step(1 / 60);
            const { min } = new THREE.Box3().setFromObject(body.body, true);
            expect(min.y).toBeLessThan(0.008);
        });

        it('survives frames of any length in the middle of a move', () => {
            const body = createBody(name);
            for (const step of [0, 1e-7, 0.016, 4, 0, 1e-4, 0.3])
                for (const progress of [-1, -0.2, 0, 0.6])
                    body.step(step, { name: 'wideLash', progress });
            body.body.traverse(({ matrixWorld }) => {
                for (const value of matrixWorld.elements) expect(value).not.toBeNaN();
            });
        });

        it('turns after where it faces, and starts and stops without a jump', () => {
            const body = createBody(name);
            for (let frame = 0; frame < 60; frame++) body.step(1 / 60);
            const measure = trackParts(body);
            const step = 1 / 240;
            let most = 0;
            for (let frame = 0; frame < 480; frame++) {
                // Around at once, off at full speed, and stopping dead.
                if (frame === 60) body.body.rotation.y += 2.4;
                const speed = frame > 200 && frame < 340 ? 6 : 0;
                body.body.position.x += speed * step;
                body.step(step);
                most = Math.max(most, measure());
            }
            expect(most).toBeLessThan(0.16);
        });
    });
