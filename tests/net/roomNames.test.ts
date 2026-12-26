import { expect, it } from 'vitest';
import { getRoomTitle, parseRoomControl, toRoomName } from '../../src/net/roomChanges.ts';

it('makes names for the code of what someone types, and reads them again', () => {
    expect(toRoomName('The grand hall')).toBe('theGrandHall');
    expect(toRoomName('  Café "Zur Möwe" 2 ')).toBe('cafeZurMowe2');
    expect(toRoomName('12 monkeys’ den')).toBe('monkeysDen');
    expect(toRoomName('class')).toBe('classRoom');
    expect(toRoomName('!?')).toBeUndefined();
    expect(getRoomTitle('theGrandHall')).toBe('The grand hall');
    expect(getRoomTitle('newRoom2')).toBe('New room 2');
});

it('takes nothing else than what the page tells its game', () => {
    const shown = {
        ...{ place: 'harbour', plan: { turns: 'any', plan: ['...'] }, at: { column: 1, row: 1 } },
        ...{ class: 'mage', level: 3, riftLevel: 2 },
    };
    const parse = (value: unknown) => parseRoomControl(JSON.stringify(value));
    expect(parse({ type: 'show', shown })).toEqual({ type: 'show', shown });
    expect(parse({ type: 'wake', more: 1 })).toEqual({ type: 'wake' });
    expect(parse({ type: 'show', shown: { ...shown, level: 0 } })).toBeUndefined();
    expect(
        parse({ type: 'show', shown: { ...shown, at: { column: 99, row: 1 } } }),
    ).toBeUndefined();
    expect(parse({ type: 'stop' })).toBeUndefined();
    expect(parseRoomControl('{')).toBeUndefined();
});
