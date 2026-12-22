import { expect, it } from 'vitest';
import { createRestPin, PIN_MS } from './tooltipPin.ts';

it('pins once the pointer has rested on the same thing long enough', () => {
    const pin = createRestPin(true);
    expect(pin.update('cap', 0)).toBe(false);
    expect(pin.update('cap', PIN_MS - 1)).toBe(false);
    expect(pin.update('cap', PIN_MS)).toBe(true);
    expect(pin.update('cap', PIN_MS + 500)).toBe(true);
});

it('starts again on something else, and never pins on nothing', () => {
    const pin = createRestPin(true);
    pin.update('cap', 0);
    expect(pin.update('boots', PIN_MS - 100)).toBe(false);
    expect(pin.update('boots', PIN_MS + 100)).toBe(false);
    expect(pin.update('boots', 2 * PIN_MS - 100)).toBe(true);
    expect(pin.update(undefined, 0)).toBe(false);
    expect(pin.update(undefined, 10 * PIN_MS)).toBe(false);
});

it('waits again after it is unpinned, also on the same thing', () => {
    const pin = createRestPin(true);
    pin.update('cap', 0);
    expect(pin.update('cap', PIN_MS)).toBe(true);
    pin.unpin();
    expect(pin.update('cap', PIN_MS + 1)).toBe(false);
    expect(pin.update('cap', 2 * PIN_MS + 1)).toBe(true);
});

it('pins only when told to where resting is not enough', () => {
    const pin = createRestPin(false);
    pin.pin();
    expect(pin.update('cap', 0)).toBe(false);
    expect(pin.update('cap', 10 * PIN_MS)).toBe(false);
    pin.pin();
    expect(pin.update('cap', 10 * PIN_MS)).toBe(true);
    // Another thing starts over.
    expect(pin.update('boots', 10 * PIN_MS)).toBe(false);
});
