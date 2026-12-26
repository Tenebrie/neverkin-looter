import { places } from '../content/allPlaces.ts';
import { rooms as gameRooms } from '../content/allRooms.ts';
import { content } from '../content/gameContent.ts';
import type { RoomAnswers, RoomRequest } from '../net/roomChanges.ts';
import { getRoomTitle, RIFTS_PATH } from '../net/roomChanges.ts';
import { makeLabelled, makeSelect } from '../workshopKit/fields.ts';
import { isBoxOpen, watchPageKeys } from '../workshopKit/pageKeys.ts';
import { isField, make } from '../workshopKit/pageParts.ts';
import { createProblemReport } from '../workshopKit/problemReport.ts';
import { createPageConnection } from '../workshopKit/pageConnection.ts';
import { createTopBar } from '../workshopKit/topBar.ts';
import { toPlan } from './drawingPlan.ts';
import { createGamePane } from './gamePane.ts';
import { isTeleportKey } from './gameKeys.ts';
import { createPalette } from './palette.ts';
import { createPlanPane } from './planPane.ts';
import { createRoomDraft, forgetOldDraft, STORED_AS } from './roomDraft.ts';
import { createSendBox } from './sendBox.ts';
import { createTextBox } from './textBox.ts';
import type { RoomAddress } from './workshopRooms.ts';
import { createWorkshopRooms } from './workshopRooms.ts';
import '../workshopKit/workshopKit.css';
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

const place = makeSelect(
    Object.keys(places).map((value) => ({ value, text: getRoomTitle(value) })),
    (to) => {
        // The next one has other things.
        plan.editor.drop();
        rooms.openPlace(to);
    },
);
const top = createTopBar({
    workshop: 'rifts',
    parts: [makeLabelled('Place', place)],
    steps: rooms,
    onSend: () => sendBox.open(),
});
const problems = createProblemReport(
    { listDraft: () => draft.list(), send: (report) => ask({ type: 'report', ...report }) },
    top.say,
);

const game = createGamePane(content, rooms, (character) => plan.showCharacter(character));
const plan = createPlanPane(rooms, {
    onLook: () => palette.refresh(),
    onTeleport: (to) => game.teleport(to),
    onEdit: (drawing) => game.show(drawing, plan.editor.isDragging),
    onText: () => textBox.open(toPlan(plan.editor.drawing, rooms.getPlan().turns).plan.plan),
});
const palette = createPalette(rooms, plan.editor, plan.take);
const textBox = createTextBox();
const sendBox = createSendBox(rooms, (note, changes) => ask({ type: 'send', note, changes }));

document.body.append(
    top.element,
    make(
        'div',
        { className: 'view' },
        make('main', { className: 'rift-workshop' }, palette.element, plan.element, game.element),
    ),
    textBox.element,
    sendBox.element,
);

function refresh(): void {
    place.value = rooms.getPlaceName();
    top.refresh();
    plan.refresh();
    palette.refresh();
    sendBox.refresh();
    document.title = `${getRoomTitle(rooms.getOpen())} · Rift Workshop`;
}

watchPageKeys({ steps: rooms, onReport: () => problems.start() });
window.addEventListener('keydown', (event) => {
    const { key, target } = event;
    if (isField(target) || isBoxOpen() || event.ctrlKey || event.metaKey || event.altKey) return;
    if (key === '1') plan.editor.setTool('draw');
    else if (key === '2') plan.editor.setTool('place');
    else if (key === 'Escape') plan.editor.drop();
    else if (key === 'Delete' || key === 'Backspace') plan.editor.removePicked();
    else if (isTeleportKey(event) && !event.repeat) plan.teleport();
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
            top.say('The game has changed since, so your draft is gone. Undo brings it back.');
    },
    (error: unknown) => top.say(`${(error as Error).message}.`),
);
// One that was being written when the page reloaded goes on, with a new picture.
if (problems.hasDraft) problems.start();
