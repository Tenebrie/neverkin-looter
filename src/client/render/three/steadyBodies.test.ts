import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { ActorView } from '../renderer.ts';
import { createDancer } from './dancerModel.ts';
import { createDryad } from './dryadModel.ts';
import { createWitch } from './witchModel.ts';

// How the head goes up and down, which is where one sees that a body jerks.

const paint = (color: number) => new THREE.MeshStandardNodeMaterial({ color });
const BODIES = {
    dryad: () => createDryad({ name: 'dryad', color: 0x6fca4f, height: 3.1 }, 0.6, paint),
    witch: () => createWitch({ name: 'witch', color: 0x9a6fd0, height: 2 }, 0.5, paint),
    dancer: () => createDancer({ name: 'dancer', color: 0x9a6fd0, height: 2 }, 0.5, paint),
};
const STEP = 1 / 120;

interface Moment {
    speed?: number;
    turn?: number;
    pose?: ActorView['pose'];
}

/** How fast the head rises at each moment from `from` on, in metres per second. */
function listRises(
    name: keyof typeof BODIES,
    { from, to }: { from: number; to: number },
    at: (time: number) => Moment,
): number[] {
    const { body, sway, anchors } = BODIES[name]();
    const place = new THREE.Vector3();
    const heights: number[] = [];
    for (let time = 0; time < to; time += STEP) {
        const { speed = 0, turn = 0, pose } = at(time);
        body.position.x += speed * STEP;
        body.rotation.y = turn;
        sway?.(time, STEP, 0, pose, 1, { worn: 0, isChanged: false });
        body.updateMatrixWorld(true);
        if (time >= from) heights.push(anchors?.head?.getWorldPosition(place).y ?? NaN);
    }
    return heights.slice(1).map((height, index) => (height - (heights[index] ?? 0)) / STEP);
}

it.each(['dryad', 'witch', 'dancer'] as const)(
    'keeps the head of the %s level in a turn',
    (name) => {
        const turns: ((time: number) => number)[] = [
            (time) => time * 1.5,
            (time) => time * 6,
            (time) => Math.floor(time / 0.8) * 1.3,
        ];
        for (const turn of turns) {
            const rises = listRises(name, { from: 1, to: 4 }, (time) => ({ turn: turn(time) }));
            expect(Math.max(...rises.map(Math.abs))).toBeLessThan(0.12);
        }
    },
);

it.each([0, 7])('leaps up once and is caught softly, from %s m/s', (speed) => {
    const lasts = { windup: 0, recovery: 0.42 };
    const rises = listRises('dryad', { from: 1, to: 1.5 }, (time) => {
        const progress = (time - 1) / lasts.recovery;
        if (progress < 0 || progress >= 1) return { speed };
        return { speed: 6 / lasts.recovery, pose: { name: 'leap', progress, lasts } };
    });
    // Down to gather herself, up, and down again, whatever is slower than a walk.
    const ways = rises.filter((rise) => Math.abs(rise) > 2).map(Math.sign);
    const changes = ways.filter((way, index) => index === 0 || way !== ways[index - 1]);
    expect(changes).toEqual([-1, 1, -1]);
    expect(Math.min(...rises)).toBeGreaterThan(-16);
});
