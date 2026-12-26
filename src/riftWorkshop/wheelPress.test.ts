import { expect, it } from 'vitest';
import { startWheelPress } from './wheelPress.ts';

it('is a tap as long as it stays within 3 px, and moves nothing', () => {
    const press = startWheelPress({ x: 100, y: 100 });
    expect(press.move({ x: 102, y: 102 })).toEqual({ x: 0, y: 0 });
    expect(press.isTap).toBe(true);
});

it('is a drag from 3 px on, also if it returns, and moves all of the way', () => {
    const press = startWheelPress({ x: 100, y: 100 });
    press.move({ x: 102, y: 100 });
    expect(press.move({ x: 103, y: 100 })).toEqual({ x: 3, y: 0 });
    expect(press.isTap).toBe(false);
    expect(press.move({ x: 100, y: 100 })).toEqual({ x: -3, y: 0 });
    expect(press.isTap).toBe(false);
});
