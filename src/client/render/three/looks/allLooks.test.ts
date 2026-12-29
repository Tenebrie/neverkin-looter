import { expect, it } from 'vitest';
import type { Looks } from './allLooks.ts';
import { getLook, LOOK_NAMES } from './allLooks.ts';
import type { Look } from './elementLook.ts';

const nothing = () => undefined;
/** Told apart by its functions, which draw nothing. */
const createFakeLook = (): Look => ({
    body: () => nothing,
    bright: 1,
    pull: 0,
    coating: () => nothing,
    trail: () => nothing,
    edge: () => nothing,
    swept: { air: nothing, trace: nothing },
    spark: () => undefined,
    fleck: () => undefined,
    hit: () => undefined,
    blast: 'ball',
    ground: 'untouched',
});
/** Every one there is, by the list that names them all. */
const looks = Object.fromEntries(
    LOOK_NAMES.map((name) => [name, createFakeLook()]),
) as unknown as Looks;

it('is that of the type, or plain light', () => {
    expect(getLook(looks, 'fire')).toEqual(looks.fire);
    expect(getLook(looks, undefined)).toEqual(looks.plain);
});

it('keeps the part that a skill brings, and takes the rest from the type', () => {
    const body = () => nothing;
    const look = getLook(looks, 'cold', { body });
    expect(look.body).toBe(body);
    const { coating, trail, hit } = looks.cold;
    expect(look).toMatchObject({ coating, trail, hit });
});
