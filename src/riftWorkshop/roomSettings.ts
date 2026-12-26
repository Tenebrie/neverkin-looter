import { getRoomTitle, toRoomName } from '../net/roomChanges.ts';
import type { RoomPlan } from '../sim/roomPlan.ts';
import { makeLabelled, makeOptions, makeSelect } from '../workshopKit/fields.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make } from '../workshopKit/pageParts.ts';
import type { WorkshopRooms } from './workshopRooms.ts';

const TURNS: Readonly<Record<RoomPlan['turns'], string>> = {
    any: 'Yes, every way',
    half: 'Mirrored and upside down',
    mirrored: 'Only mirrored',
    fixed: 'No',
};

/** How likely a room can be made, next to 1 for a usual one. */
const WEIGHTS: readonly { weight: number | null; text: string }[] = [
    { weight: null, text: 'Never' },
    { weight: 0.4, text: 'Rarely' },
    { weight: 1, text: 'As usual' },
    { weight: 2, text: 'Often' },
];

/** Those to choose from, with the one that it has now, whatever that is. */
export const listWeights = (now: number | null) =>
    WEIGHTS.some(({ weight }) => weight === now)
        ? WEIGHTS
        : [...WEIGHTS, { weight: now, text: `Weight ${now}` }];

/** What a room is called, how often it comes up, and how it may be turned. */
export function createRoomSettings(rooms: WorkshopRooms): Part {
    const name = make('input', { type: 'text', maxLength: 40, spellcheck: false });
    const weight = makeSelect([], (value) => rooms.setWeight(value === '' ? null : Number(value)));
    const turns = makeSelect(
        Object.entries(TURNS).map(([value, text]) => ({ value, text })),
        (value) => rooms.setTurns(value as RoomPlan['turns']),
    );
    name.addEventListener('change', () => {
        const wanted = toRoomName(name.value);
        if (wanted === undefined || !rooms.rename(wanted))
            name.setCustomValidity(
                wanted === undefined ? 'A name needs letters' : 'Another room has this name',
            );
        name.reportValidity();
        name.setCustomValidity('');
        name.value = getRoomTitle(rooms.getOpen());
    });
    name.addEventListener('keydown', ({ key }) => {
        if (key === 'Enter') name.blur();
    });
    return {
        element: make(
            'div',
            { className: 'settings' },
            makeLabelled('Name', name, 'above'),
            makeLabelled('How often?', weight, 'above'),
            makeLabelled('May it be turned?', turns, 'above'),
        ),
        refresh() {
            name.value = getRoomTitle(rooms.getOpen());
            // The code has the others by theirs.
            name.disabled = !rooms.isNew();
            const now = rooms.getWeight();
            fill(
                weight,
                ...makeOptions(
                    listWeights(now).map((one) => ({
                        value: `${one.weight ?? ''}`,
                        text: one.text,
                    })),
                ),
            );
            weight.value = `${now ?? ''}`;
            turns.value = rooms.getPlan().turns;
        },
    };
}
