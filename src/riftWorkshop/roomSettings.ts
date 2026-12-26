import { getRoomTitle, toRoomName } from '../net/roomChanges.ts';
import type { RoomPlan } from '../sim/roomPlan.ts';
import type { Part } from '../workshop/pageParts.ts';
import { fill, make } from '../workshop/pageParts.ts';
import type { WorkshopRooms } from './workshopRooms.ts';

const TURNS: Readonly<Record<RoomPlan['turns'], string>> = {
    any: 'Yes, every way',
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
    const weight = make('select');
    const turns = make(
        'select',
        {},
        ...Object.entries(TURNS).map(([value, text]) => make('option', { value }, text)),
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
    weight.addEventListener('change', () =>
        rooms.setWeight(weight.value === '' ? null : Number(weight.value)),
    );
    turns.addEventListener('change', () => rooms.setTurns(turns.value as RoomPlan['turns']));
    return {
        element: make(
            'div',
            { className: 'settings' },
            make('label', {}, 'Name', name),
            make('label', {}, 'How often?', weight),
            make('label', {}, 'May it be turned?', turns),
        ),
        refresh() {
            name.value = getRoomTitle(rooms.getOpen());
            // The code has the others by theirs.
            name.disabled = !rooms.isNew();
            const now = rooms.getWeight();
            fill(
                weight,
                ...listWeights(now).map((one) =>
                    make('option', { value: `${one.weight ?? ''}` }, one.text),
                ),
            );
            weight.value = `${now ?? ''}`;
            turns.value = rooms.getPlan().turns;
        },
    };
}
