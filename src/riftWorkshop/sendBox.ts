import type { RoomChange, RoomDraftEntry } from '../net/roomChanges.ts';
import { describeRoomChange, getRoomTitle } from '../net/roomChanges.ts';
import { parseRoom } from '../sim/roomPlan.ts';
import { createBox } from '../workshopKit/box.ts';
import { makeChangeRow } from '../workshopKit/changeRow.ts';
import { fill, make } from '../workshopKit/pageParts.ts';
import { createSendForm } from '../workshopKit/sendForm.ts';
import { getChangeKey, isIdle } from './roomDraft.ts';
import type { WorkshopRooms } from './workshopRooms.ts';

const listChanges = (groups: readonly (readonly RoomDraftEntry[])[]): RoomChange[] =>
    groups.flat().map(({ change }) => change);

/** Everything in the draft, each to take back by itself, and the way to send it. */
export function createSendBox(
    rooms: WorkshopRooms,
    send: (note: string, changes: readonly RoomChange[]) => Promise<{ name: string | null }>,
) {
    const { draft } = rooms;
    const form = createSendForm({
        folder: 'logs/rooms',
        listUnsent: () => rooms.groupChanges(rooms.listUnsent().map((change) => ({ change }))),
        send: (note, groups) =>
            send(
                note,
                // Where it was drawn only matters here.
                listChanges(groups)
                    .map(rooms.toLatest)
                    .map((change): RoomChange => {
                        if (change.type !== 'room') return change;
                        const { type, room, from, to } = change;
                        return { type, room, from, to };
                    }),
            ),
        onSent: (groups, name) => draft.markSent(listChanges(groups), name),
    });
    const list = make('div', { className: 'changes' });
    const box = createBox('Send to Claude', form.element, list);

    const describeState = (group: readonly RoomDraftEntry[]): string | undefined => {
        if (group.every(({ change }) => isIdle(rooms.toLatest(change))))
            return 'The game has this now';
        const sentIn = group[0]?.sentIn;
        if (sentIn !== undefined) return `Sent as ${sentIn}`;
        const isUnfinished = group.some(
            ({ change }) => change.type === 'room' && parseRoom(change.to).problems.length > 0,
        );
        return isUnfinished ? 'Not ready yet' : undefined;
    };
    const makeEntry = (group: readonly RoomDraftEntry[]) => {
        // Without its drawing, there is nothing left of a new room.
        const drawn = group.find(({ change }) => change.type === 'room');
        const { change } = drawn ?? group[0] ?? {};
        if (!change) return undefined;
        const title =
            change.type === 'weight'
                ? 'How often'
                : rooms.isNew(change.room)
                  ? 'New room'
                  : 'Drawing';
        return makeChangeRow({
            about: { name: getRoomTitle(change.room) },
            title,
            after: listChanges([group])
                .map(rooms.toLatest)
                .filter((one) => !isIdle(one))
                .map(describeRoomChange)
                .join('\n'),
            state: describeState(group),
            key: getChangeKey(change),
            onUndo: () => rooms.takeBack(change),
        });
    };
    const refresh = () => {
        const entries = draft.list();
        form.refresh();
        fill(
            list,
            ...rooms.groupChanges(entries).map(makeEntry),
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
