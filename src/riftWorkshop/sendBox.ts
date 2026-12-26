import type { RoomChange } from '../net/roomChanges.ts';
import { describeRoomChange, getRoomTitle } from '../net/roomChanges.ts';
import { parseRoom } from '../sim/roomPlan.ts';
import { createBox } from '../workshopKit/box.ts';
import { makeChangeRow } from '../workshopKit/changeRow.ts';
import { fill, make } from '../workshopKit/pageParts.ts';
import { createSendForm } from '../workshopKit/sendForm.ts';
import { getChangeKey, isIdle } from './roomDraft.ts';
import type { WorkshopRooms } from './workshopRooms.ts';

/** Everything in the draft, each to take back by itself, and the way to send it. */
export function createSendBox(
    rooms: WorkshopRooms,
    send: (note: string, changes: readonly RoomChange[]) => Promise<{ name: string | null }>,
) {
    const { draft } = rooms;
    const form = createSendForm({
        folder: 'logs/rooms',
        listUnsent: rooms.listUnsent,
        send: (note, changes) =>
            send(
                note,
                // Where it was drawn only matters here.
                changes.map(rooms.toLatest).map((change): RoomChange => {
                    if (change.type !== 'room') return change;
                    const { type, room, from, to } = change;
                    return { type, room, from, to };
                }),
            ),
        onSent: (changes, name) => draft.markSent(changes, name),
    });
    const list = make('div', { className: 'changes' });
    const box = createBox('Send to Claude', form.element, list);

    const describeState = (change: RoomChange, sentIn: string | undefined): string | undefined => {
        if (isIdle(rooms.toLatest(change))) return 'The game has this now';
        if (sentIn !== undefined) return `Sent as ${sentIn}`;
        const isUnfinished = change.type === 'room' && parseRoom(change.to).problems.length > 0;
        return isUnfinished ? 'Not ready yet' : undefined;
    };
    const makeEntry = ({ change, sentIn }: { change: RoomChange; sentIn?: string }) => {
        const latest = rooms.toLatest(change);
        return makeChangeRow({
            about: { name: getRoomTitle(change.room) },
            title: change.type === 'room' ? 'Drawing' : 'How often',
            after: isIdle(latest) ? '' : describeRoomChange(latest),
            state: describeState(change, sentIn),
            key: getChangeKey(change),
            onUndo: () => rooms.takeBack(change),
        });
    };
    const refresh = () => {
        const entries = draft.list();
        form.refresh();
        fill(
            list,
            ...entries.map(makeEntry),
            entries.length === 0 &&
                make('p', { className: 'empty' }, 'Whatever you change is listed here.'),
        );
    };
    return {
        element: box.element,
        refresh,
        open(): void {
            form.forgetAnswer();
            refresh();
            box.open(form.note);
        },
    };
}
