import * as THREE from 'three/webgpu';
import { beforeAll, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { measureTreads } from './motionNumbers.ts';
import { drawMotion } from './motionPicture.ts';
import type { Game } from './motionRecorder.ts';
import { loadGame, record } from './motionRecorder.ts';
import { getScript } from './motionScripts.ts';

const STEP = 1 / 60;
const LASTS = { windup: 0.3, recovery: 0.3 };
let game: Game;
beforeAll(async () => {
    game = await loadGame(resolve(import.meta.dirname, '..'));
});

it('follows the feet, hands and weapon of someone who strikes', () => {
    const script = getScript('slash', 7, LASTS);
    const { parts, feet, body } = record(
        THREE,
        game,
        { name: 'witch', weapon: 'sword' },
        script,
        STEP,
    );
    expect([...parts.keys()]).toEqual(
        expect.arrayContaining(['hips', 'chest', 'head', 'left hand', 'right hand', 'weapon']),
    );
    expect([...feet.keys()]).toEqual(['left', 'right']);
    for (const track of parts.values()) expect(track).toHaveLength(body.length);
});

it('tells feet apart that belong to one shape with bones', () => {
    const { feet } = record(THREE, game, { name: 'waiter' }, getScript('run', 3, LASTS), STEP);
    expect(feet.size).toBe(6);
    for (const treads of feet.values()) {
        const { stands, usual } = measureTreads(treads, STEP);
        expect(stands).toBeGreaterThan(0.3);
        expect(usual).toBeLessThan(0.2);
    }
});

it('draws two versions next to each other', () => {
    const recording = record(THREE, game, { name: 'witch' }, getScript('stop', 7, LASTS), STEP);
    const svg = drawMotion([
        { title: 'before', ...recording },
        { title: 'now', ...recording },
    ]);
    expect(svg).toMatch(/^<svg/);
    expect(svg).toContain('before');
    expect(svg).toContain('now');
    expect(svg).not.toContain('NaN');
});

it('knows no move that is none', () => {
    expect(() => getScript('moonwalk', 7, LASTS)).toThrow('moonwalk');
});
