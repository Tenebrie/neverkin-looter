import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { ActorModel } from '../renderer.ts';
import { createDryad } from './dryadModel.ts';
import { MOVE_NAMES } from './moves/allMoves.ts';

const MODEL: ActorModel = { name: 'dryad', color: 0x6fca4f, height: 3.1 };
const STEP = 1 / 60;
const SHINS = [0.5215, 0.5215, 0.531, 0.531];

/** Her body, and where the ends of her four legs are in the world. */
function setup() {
    const { body, sway } = createDryad(
        MODEL,
        0.6,
        (color) => new THREE.MeshStandardNodeMaterial({ color }),
    );
    const shins: THREE.Object3D[] = [];
    // Each leg is a group with another in it, 0.46 below, which nothing else is.
    body.traverse((child) => {
        if (Math.abs(child.position.y + 0.46) < 1e-9 && child.type === 'Group') shins.push(child);
    });
    if (shins.length !== 4) throw new Error(`Found ${shins.length} legs`);
    let clock = 0;
    const go = (
        vx: number,
        vz: number,
        step = STEP,
        pose?: Parameters<NonNullable<typeof sway>>[3],
    ) => {
        body.position.x += vx * step;
        body.position.z += vz * step;
        clock += step;
        sway?.(clock, step, 0, pose);
        body.updateMatrixWorld(true);
        return shins.map((shin, index) =>
            new THREE.Vector3(0, -(SHINS[index] ?? 0), 0).applyMatrix4(shin.matrixWorld),
        );
    };
    return { body, go };
}
const isFine = (hooves: readonly THREE.Vector3[]) =>
    hooves.every(({ x, y, z }) => Number.isFinite(x + y + z));

/** How far hooves near the ground slide, as a share of how far she goes. */
function measureSlide(speed: number, sideways = false) {
    const { go } = setup();
    const [vx, vz] = sideways ? [0, speed] : [speed, 0];
    for (let i = 0; i < 120; i++) go(vx, vz);
    let before = go(vx, vz);
    let least = Infinity;
    let sum = 0;
    const frames = 240;
    for (let i = 0; i < frames; i++) {
        const now = go(vx, vz);
        // The hoof that slides least should carry her, whenever one is down.
        const slides = now.map((at, leg) => {
            const was = before[leg] ?? at;
            return Math.hypot(at.x - was.x, at.z - was.z) / (speed * STEP);
        });
        const best = Math.min(...slides);
        least = Math.min(least, best);
        sum += best;
        before = now;
    }
    return { least, mean: sum / frames };
}

// Slowed is 0.45 of 7 m/s, Pinned 0.15 of it, and a deep chill in between.
it.each([1.05, 2, 3.15, 4, 7, 9, 16])('has a hoof that stands still at %s m/s', (speed) => {
    expect(measureSlide(speed).least).toBeLessThan(0.25);
});
it.each([2, 3.15, 7])('has a hoof that stands still going aside at %s m/s', (speed) => {
    expect(measureSlide(speed, true).least).toBeLessThan(0.25);
});

/** The furthest that a hoof gets in one frame, beyond how far she goes herself, in each scenario. */
function measureJump(drive: (time: number) => [number, number], seconds = 3, from = 1) {
    const { body, go } = setup();
    let before = go(0, 0);
    let [most, at] = [0, 0];
    let was = body.position.clone();
    const speed = new THREE.Vector2();
    for (let i = 0; i < seconds * 60; i++) {
        const time = i * STEP;
        // As fast as she speeds up and slows down in the game.
        const change = new THREE.Vector2(...drive(time)).sub(speed);
        speed.add(change.clampLength(0, 120 * STEP));
        const now = go(speed.x, speed.y);
        expect(isFine(now)).toBe(true);
        if (time >= from)
            now.forEach((hoof, leg) => {
                const own = hoof.clone().sub(body.position);
                const last = (before[leg] ?? hoof).clone().sub(was);
                const jump = own.distanceTo(last);
                if (jump > most) [most, at] = [jump, time];
            });
        before = now;
        was = body.position.clone();
    }
    return { most, at };
}
const steady = () => measureJump(() => [7, 0]).most;

it.each<[string, (time: number) => [number, number]]>([
    ['turns aside', (time) => (time < 1.5 ? [7, 0] : [0, 7])],
    ['turns aside a moment later', (time) => (time < 1.55 ? [7, 0] : [0, 7])],
    ['turns around', (time) => (time < 1.5 ? [7, 0] : [-7, 0])],
    ['weaves', (time) => (Math.floor(time * 5) % 2 ? [5, 5] : [5, -5])],
    ['stops', (time) => (time < 1.5 ? [7, 0] : [0, 0])],
    ['starts', (time) => (time < 1.5 ? [0, 0] : [7, 0])],
    ['slows down', (time) => (time < 1.5 ? [7, 0] : [2, 0])],
    ['stutters', (time) => (Math.floor(time * 20) % 2 ? [7, 0] : [0, 0])],
])('never throws a hoof further than 0.35 m in a frame when she %s', (_name, drive) => {
    const [run, { most, at }] = [steady(), measureJump(drive)];
    // The gait before this one never went over 0.34 here, nor over 0.26 when she starts.
    expect(most, `at ${at.toFixed(2)} s, in a run ${run.toFixed(2)}`).toBeLessThan(0.35);
});

it('takes all of her legs along through a portal, whatever moment of her stride it is', () => {
    for (let moment = 0; moment < 40; moment++) {
        const { go } = setup();
        for (let i = 0; i < 60 + moment; i++) go(7, 0);
        go(1000 / STEP, 0);
        const hooves = Array.from({ length: 90 }, () => go(0, 0)).at(-1)!;
        for (const hoof of hooves) expect(hoof.y, `after ${moment} frames`).toBeLessThan(0.05);
    }
});

/** The furthest that a hoof on the ground slides in a frame while she sets off and stops again. */
function measureSlip(startsAt: number, seconds: number) {
    const { go } = setup();
    for (let i = 0; i < 60 + startsAt; i++) go(0, 0);
    let [before, speed, most] = [go(0, 0), 0, 0];
    for (let i = 0; i < (seconds + 0.6) * 60; i++) {
        // As fast as she speeds up and stops in the game.
        speed = i < seconds * 60 ? Math.min(7, speed + 45 * STEP) : Math.max(0, speed - 80 * STEP);
        const now = go(speed, 0);
        now.forEach((hoof, leg) => {
            const last = before[leg] ?? hoof;
            if (hoof.y < 0.015 && last.y < 0.015)
                most = Math.max(most, Math.hypot(hoof.x - last.x, hoof.z - last.z));
        });
        before = now;
    }
    return most;
}
it('sets off and stops without a hoof that slides, whatever moment of her stride it is', () => {
    const slips = Array.from({ length: 24 }, (_, index) => measureSlip(index, 0.1 + index * 0.04));
    expect(Math.max(...slips)).toBeLessThan(0.06);
});

it('settles after a run, with all hooves down, and stays put', () => {
    const { go } = setup();
    for (let i = 0; i < 97; i++) go(7, 1);
    for (let i = 0; i < 90; i++) go(0, 0);
    const first = go(0, 0);
    for (let i = 0; i < 60; i++) go(0, 0);
    const later = go(0, 0);
    later.forEach((hoof, leg) => {
        expect(hoof.distanceTo(first[leg] ?? hoof)).toBeLessThan(0.02);
        expect(Math.abs(hoof.y)).toBeLessThan(0.08);
    });
});

it('survives a teleport, no time, no distance, and very short and long frames', () => {
    const { body, go } = setup();
    for (let i = 0; i < 60; i++) go(7, 0);
    expect(isFine(go(0, 0, 0))).toBe(true);
    expect(isFine(go(7, 0, 1e-9))).toBe(true);
    expect(isFine(go(7, 0, 1))).toBe(true);
    body.position.set(500, 0, -300);
    for (let i = 0; i < 60; i++) {
        const hooves = go(0, 0);
        expect(isFine(hooves)).toBe(true);
        for (const hoof of hooves) expect(hoof.distanceTo(body.position)).toBeLessThan(2.5);
    }
});

it.each(MOVE_NAMES)('goes from a run into %s and back without tearing', (name) => {
    for (const step of [1 / 30, STEP, 1 / 240]) {
        const { body, go } = setup();
        const lasts = { windup: 0.3, recovery: 0.5 };
        for (let time = 0; time < 1; time += step) go(7, 0, step);
        for (let progress = -1; progress < 1;) {
            const hooves = go(progress < 0 ? 7 : 0, 0, step, { name, progress, lasts });
            expect(isFine(hooves)).toBe(true);
            for (const hoof of hooves) expect(hoof.distanceTo(body.position)).toBeLessThan(3.5);
            progress += step / (progress < 0 ? lasts.windup : lasts.recovery);
        }
        for (let time = 0; time < 2; time += step) go(0, 0, step);
        for (const hoof of go(0, 0, step)) expect(Math.abs(hoof.y)).toBeLessThan(0.08);
    }
});
