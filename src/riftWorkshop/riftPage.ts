import { REPORT } from '../client/bindings.ts';
import { places } from '../content/allPlaces.ts';
import { rooms as gameRooms } from '../content/allRooms.ts';
import { content } from '../content/gameContent.ts';
import type { RoomAnswers, RoomRequest } from '../net/roomChanges.ts';
import { getRoomTitle, RIFTS_PATH } from '../net/roomChanges.ts';
import { isField, make } from '../workshop/pageParts.ts';
import { createProblemReport } from '../workshop/problemReport.ts';
import { createPageConnection } from '../workshop/workshopConnection.ts';
import { toPlan } from './drawingPlan.ts';
import { createGamePane } from './gamePane.ts';
import { createPalette } from './palette.ts';
import { createPlanPane } from './planPane.ts';
import { createRoomDraft, forgetOldDraft, STORED_AS } from './roomDraft.ts';
import { createSendBox } from './sendBox.ts';
import { createTextBox } from './textBox.ts';
import type { RoomAddress } from './workshopRooms.ts';
import { createWorkshopRooms } from './workshopRooms.ts';
import './riftWorkshop.css';

// The rift workshop: a page of its own to draw rooms for rifts, and to walk in them in the game beside the drawing. It
// never changes the code: changes are a draft in this browser, which is sent to the server as a report.

const ask = createPageConnection<RoomRequest, RoomAnswers>(RIFTS_PATH);
const draft = createRoomDraft(localStorage, () => refresh());

/** Such as `#/drownedHarbour/dryDock`. */
const readAddress = (): Partial<RoomAddress> => {
    const [, place, room] = location.hash.split('/');
    return { ...(place !== undefined && { place }), ...(room !== undefined && { room }) };
};
const rooms = createWorkshopRooms({ places, rooms: gameRooms }, draft, {
    getAddress: readAddress,
    go({ place, room }) {
        history.replaceState(null, '', `#/${place}/${room}`);
        refresh();
    },
});

const said = make('span', { className: 'note said', attributes: { 'aria-live': 'polite' } });
const say = (text: string) => (said.textContent = text);
const problems = createProblemReport(
    { listDraft: () => draft.list(), send: (report) => ask({ type: 'report', ...report }) },
    say,
);

const game = createGamePane(content, rooms);
const plan = createPlanPane(rooms, {
    onLook: () => palette.refresh(),
    onEdit: (drawing) => game.show(drawing, plan.editor.isDragging),
    onText: () => textBox.open(toPlan(plan.editor.drawing, rooms.getPlan().turns).plan.plan),
});
const palette = createPalette(rooms, plan.editor, plan.take);
const textBox = createTextBox();
const sendBox = createSendBox(rooms, async (note, changes) => {
    const { name } = await ask({ type: 'send', note, changes });
    if (name === null) throw new Error('The server couldn’t write the files');
    return name;
});

const place = make(
    'select',
    { onchange: () => rooms.openPlace(place.value) },
    ...Object.keys(places).map((value) => make('option', { value }, getRoomTitle(value))),
);
const undo = make('button', { type: 'button', onclick: () => rooms.undo() }, 'Undo');
const redo = make('button', { type: 'button', onclick: () => rooms.redo() }, 'Redo');
const send = make(
    'button',
    { type: 'button', className: 'main', onclick: () => sendBox.open() },
    'Send to Claude',
);
document.body.append(
    make(
        'header',
        {},
        make('h1', {}, 'Rift workshop'),
        said,
        make('span', { className: 'grow' }),
        make('label', {}, 'Place', place),
        undo,
        redo,
        send,
    ),
    palette.element,
    plan.element,
    game.element,
    textBox.element,
    sendBox.element,
);

function refresh(): void {
    place.value = rooms.getPlaceName();
    undo.disabled = !draft.canUndo;
    redo.disabled = !draft.canRedo;
    plan.refresh();
    palette.refresh();
    sendBox.refresh();
    document.title = `${getRoomTitle(rooms.getOpen())} · Rift workshop`;
}

window.addEventListener('keydown', (event) => {
    const { key, target } = event;
    if (event.code === REPORT.code) {
        event.preventDefault();
        if (!event.repeat) problems.start();
        return;
    }
    if (isField(target) || document.querySelector('dialog[open]')) return;
    const isCommand = event.ctrlKey || event.metaKey;
    const letter = key.toLowerCase();
    if (isCommand && (letter === 'z' || letter === 'y')) {
        event.preventDefault();
        if (letter === 'y' || event.shiftKey) rooms.redo();
        else rooms.undo();
    } else if (isCommand || event.altKey) return;
    else if (key === '1') plan.editor.setTool('draw');
    else if (key === '2') plan.editor.setTool('place');
    else if (key === 'Escape') plan.editor.drop();
    else if (key === 'Delete' || key === 'Backspace') plan.editor.removePicked();
});
window.addEventListener('hashchange', refresh);
// Another tab of this page has the same draft.
window.addEventListener('storage', ({ key }) => {
    if (key === STORED_AS) draft.reload();
});

refresh();
document.body.dataset.ready = 'true';
ask({ type: 'hello' }).then(
    ({ game: played }) => {
        if (forgetOldDraft(draft, localStorage, played))
            say('The game has changed since, so your draft is gone. Undo brings it back.');
    },
    (error: unknown) => say(`${(error as Error).message}.`),
);
// One that was being written when the page reloaded goes on, with a new picture.
if (problems.hasDraft) problems.start();
