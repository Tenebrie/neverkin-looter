import { expect, it } from 'vitest';
import { formatMinutes } from './hud.ts';

it('shows times in minutes and seconds', () => {
    expect(formatMinutes(7.9)).toBe('0:07');
    expect(formatMinutes(60)).toBe('1:00');
    expect(formatMinutes(754)).toBe('12:34');
});
