import type { RoomChange } from '../net/roomChanges.ts';
import { describeRoomChange, getRoomTitle } from '../net/roomChanges.ts';
import { parseRoom } from '../sim/roomPlan.ts';
import { fill, make } from '../workshop/pageParts.ts';
import { getChangeKey, isIdle } from './roomDraft.ts';
import type { WorkshopRooms } from './workshopRooms.ts';

/** Everything in the draft, each to take back by itself, with a note to send it with. */
export function createSendBox(
    rooms: WorkshopRooms,
    send: (note: string, changes: readonly RoomChange[]) => Promise<string>,
) {
    const { draft } = rooms;
    const note = make('textarea', {
        ...{ rows: 3, ariaLabel: 'What this is about' },
        placeholder: 'What this is about, if you like',
    });
    const list = make('div', { className: 'changes' });
    const answer = make('p', { className: 'answer', attributes: { role: 'status' } });
    const submit = make('button', { type: 'submit', className: 'main' }, 'Send');
    const close = make('button', { type: 'button', onclick: () => box.close() }, 'Close');
    const form = make(
        'form',
        {},
        make('h2', {}, 'Send to Claude'),
        list,
        note,
        make('div', { className: 'buttons' }, answer, close, submit),
    );
    const box = make('dialog', { className: 'send' }, form);

    form.addEventListener('submit', (event) => {
        event.preventDefault();
        const changes = rooms.listUnsent();
        if (changes.length === 0) return;
        submit.disabled = true;
        // Where it was drawn only matters here.
        const latest = changes.map(rooms.toLatest).map((change): RoomChange => {
            if (change.type !== 'room') return change;
            const { type, room, from, to } = change;
            return { type, room, from, to };
        });
        send(note.value, latest)
            .then((name) => {
                answer.textContent = `Sent: logs/rooms/${name}`;
                note.value = '';
                draft.markSent(changes, name);
            })
            // The draft stays as it is, so nothing is lost.
            .catch((error: unknown) => {
                answer.textContent = `Not sent: ${(error as Error).message}.`;
            })
            .finally(refresh);
    });

    const makeEntry = ({ change, sentIn }: { change: RoomChange; sentIn?: string }) => {
        const latest = rooms.toLatest(change);
        const isUnfinished = change.type === 'room' && parseRoom(change.to).problems.length > 0;
        const state = isIdle(latest)
            ? 'The game has this now'
            : sentIn !== undefined
              ? 'Sent'
              : isUnfinished && 'Not ready yet';
        const title = getRoomTitle(change.room);
        return make(
            'div',
            { className: 'change' },
            make('strong', {}, title),
            make('span', {}, isIdle(latest) ? '' : describeRoomChange(latest)),
            make('em', {}, state),
            make(
                'button',
                {
                    ...{ type: 'button', ariaLabel: `Undo this for ${title}` },
                    dataset: { key: getChangeKey(change) },
                    onclick: () => rooms.takeBack(change),
                },
                'Undo',
            ),
        );
    };
    const refresh = () => {
        const entries = draft.list();
        submit.disabled = rooms.listUnsent().length === 0;
        fill(
            list,
            ...(entries.length > 0
                ? entries.map(makeEntry)
                : [make('p', { className: 'note' }, 'Nothing has changed yet.')]),
        );
    };
    return {
        element: box,
        refresh,
        open(): void {
            answer.textContent = '';
            refresh();
            box.showModal();
            note.focus();
        },
    };
}
