import { expect, it } from 'vitest';
import { parsePlayScript } from './playScript.ts';

it('holds keys together for a while', () => {
    expect(parsePlayScript('hold W+d 0.5')).toEqual([
        { type: 'down', key: 'KeyW' },
        { type: 'down', key: 'KeyD' },
        { type: 'wait', seconds: 0.5 },
        { type: 'up', key: 'KeyW' },
        { type: 'up', key: 'KeyD' },
    ]);
});

it('keeps a key down across other actions', () => {
    const steps = parsePlayScript('down W; click right 700 300; look; up W');
    expect(steps.map(({ type }) => type)).toEqual([
        ...['down', 'point', 'down', 'wait', 'up', 'look', 'up'],
    ]);
    expect(steps[1]).toEqual({ type: 'point', x: 700, y: 300 });
    expect(steps[2]).toEqual({ type: 'down', key: 'Mouse2' });
});

it('refuses what it does not understand, before anything is done', () => {
    for (const script of ['jump', 'hold W', 'hold W 500', 'press Hyper', 'click 5', 'wait 1 2'])
        expect(() => parsePlayScript(`wait 1; ${script}`), script).toThrow();
});
