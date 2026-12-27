import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { ActorView } from '../renderer.ts';
import { createDancer } from './dancerModel.ts';
import { createDryad } from './dryadModel.ts';
import { createWitch } from './witchModel.ts';

const paint = (color: number) => new THREE.MeshStandardNodeMaterial({ color });
const BODIES = {
    dryad: () => createDryad({ name: 'dryad', color: 0x6fca4f, height: 3.1 }, 0.6, paint),
    witch: () => createWitch({ name: 'witch', color: 0x9a6fd0, height: 2 }, 0.5, paint),
    dancer: () => createDancer({ name: 'dancer', color: 0x9a6fd0, height: 2 }, 0.5, paint),
};
const STEP = 1 / 60;

interface Moment {
    speed?: number;
    turn?: number;
    pose?: ActorView['pose'];
}

/** When which foot comes down, in seconds. */
function listLandings(name: keyof typeof BODIES, seconds: number, at: (time: number) => Moment) {
    const { body, sway, getFeetDown } = BODIES[name]();
    const landings: { time: number; foot: number }[] = [];
    let before: boolean[] = [];
    for (let frame = 0; frame < seconds / STEP; frame++) {
        const time = frame * STEP;
        const { speed = 0, turn = 0, pose } = at(time);
        body.position.x += speed * STEP;
        body.rotation.y = turn;
        // Her dress is slow, and not what this is about.
        sway?.(time, STEP, 0, pose, 1, { worn: 0, isChanged: false });
        const down = [...(getFeetDown?.() ?? [])];
        for (const [foot, isDown] of down.entries())
            if (isDown && before[foot] === false) landings.push({ time, foot });
        before = down;
    }
    return landings;
}

it.each([
    ['dryad', 1.5, 4],
    ['dryad', 3.15, 4],
    ['dryad', 7, 4],
    ['dryad', 9, 4],
    ['witch', 3, 2],
    ['witch', 7, 2],
    ['dancer', 7, 2],
] as const)('has every foot of the %s come down in turn at %s m/s', (name, speed, count) => {
    const landings = listLandings(name, 6, () => ({ speed })).filter(({ time }) => time > 2);
    // Never the same one again before all others had their turn.
    const order = landings.slice(0, count).map(({ foot }) => foot);
    expect(new Set(order).size).toBe(count);
    expect(landings.length).toBeGreaterThan(count * 2);
    for (const [index, { foot }] of landings.entries()) expect(foot).toBe(order[index % count]);
});

it('has her run in pairs of taps, and walk in even ones', () => {
    const measureGaps = (speed: number) => {
        const times = listLandings('dryad', 6, () => ({ speed }))
            .map(({ time }) => time)
            .filter((time) => time > 2);
        const gaps = times.slice(1).map((time, index) => time - (times[index] ?? 0));
        return Math.max(...gaps) / Math.min(...gaps);
    };
    expect(measureGaps(7)).toBeGreaterThan(2);
    expect(measureGaps(1.5)).toBeLessThan(1.6);
});

it.each(['dryad', 'witch'] as const)('hears nothing of the %s standing still', (name) => {
    expect(listLandings(name, 5, () => ({}))).toEqual([]);
});

it.each([
    ['dryad', 4],
    ['witch', 2],
] as const)('has the %s step around once with each foot to turn', (name, count) => {
    const landings = listLandings(name, 3, (time) => ({ turn: time < 1 ? 0 : 1.2 }));
    expect(new Set(landings.map(({ foot }) => foot)).size).toBe(count);
    expect(landings.length).toBeLessThanOrEqual(count * 2);
});

it('has all of her hooves come down at the end of a leap', () => {
    const lasts = { windup: 0.3, recovery: 0.45 };
    const landings = listLandings('dryad', 3, (time) => {
        const progress = time < 1.3 ? (time - 1.3) / 0.3 : (time - 1.3) / 0.45;
        return time > 1 && progress < 1 ? { pose: { name: 'leap', progress, lasts } } : {};
    });
    expect(new Set(landings.map(({ foot }) => foot)).size).toBe(4);
    for (const { time } of landings) expect(time).toBeGreaterThan(1.5);
});
