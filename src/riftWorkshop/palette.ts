import type { PlaceDef } from '../content/definePlace.ts';
import type { RoomPlan } from '../sim/roomPlan.ts';
import { getRoomTitle } from '../net/roomChanges.ts';
import type { Part } from '../workshop/pageParts.ts';
import { fill, make } from '../workshop/pageParts.ts';
import type { Drawing, Thing } from './drawing.ts';
import { canAdd, isFloor, MARK_KINDS } from './drawing.ts';
import { fromPlan } from './drawingPlan.ts';
import type { PlanEditor, Tool } from './planEditor.ts';
import type { Shape } from './strokes.ts';
import type { TileLook } from './tileIcons.ts';
import { makeIcon, MARK_LOOKS, PIECE_COLOR, PIECE_ICONS, SHAPE_LOOKS } from './tileIcons.ts';
import type { WorkshopRooms } from './workshopRooms.ts';

/** Something to drag into the room. */
interface Offer {
    look: TileLook;
    thing: Thing;
}

/** All that a room of this place can have. Water and landmarks would come here once places have them. */
export function listOffers({ pieces }: Pick<PlaceDef, 'pieces'>): Offer[] {
    const start = { column: 0, row: 0 };
    return [
        ...MARK_KINDS.map((kind): Offer => {
            const size = kind === 'door' ? { columns: 2, rows: 1 } : { columns: 1, rows: 1 };
            return { look: MARK_LOOKS[kind], thing: { kind, ...start, ...size } };
        }),
        ...pieces.map(({ name, piece, columns, rows }): Offer => ({
            look: { name, icon: PIECE_ICONS[piece.fills], color: PIECE_COLOR },
            thing: { kind: 'piece', piece, ...start, columns, rows },
        })),
    ];
}

const TOOLS: readonly { tool: Tool; name: string; key: string }[] = [
    { tool: 'draw', name: 'Draw', key: '1' },
    { tool: 'place', name: 'Place', key: '2' },
];

/** The side of a picture of a room, in pixels, which is drawn finer than it shows. */
const PICTURE = 78;

/** A small picture of a room, with only its floor. */
function paintPicture(canvas: HTMLCanvasElement, drawing: Drawing): void {
    const pen = canvas.getContext('2d');
    if (!pen) return;
    pen.clearRect(0, 0, PICTURE, PICTURE);
    const cell = PICTURE / drawing.floor.length;
    pen.fillStyle = '#cfc6e6';
    for (const [row, line] of drawing.floor.entries())
        for (const column of line.keys())
            if (isFloor(drawing, column, row)) pen.fillRect(column * cell, row * cell, cell, cell);
}

const makePicture = (plan: RoomPlan): HTMLCanvasElement => {
    const canvas = make('canvas', { width: PICTURE, height: PICTURE });
    paintPicture(canvas, fromPlan(plan));
    return canvas;
};

const makeHeading = (text: string) => make('h2', {}, text);

/** The tools, what can be dragged into the room, and the rooms to open. */
export function createPalette(
    rooms: WorkshopRooms,
    editor: PlanEditor,
    /** Goes on until the pointer is let go, wherever it is. */
    onTake: (thing: Thing) => void,
): Part {
    const tools = make('div', { className: 'modes' });
    const shapes = make('div', { className: 'tiles' });
    const things = make('div', { className: 'tiles' });
    const list = make('div', { className: 'tiles rooms' });
    const element = make(
        'aside',
        {},
        tools,
        makeHeading('Draw with'),
        shapes,
        makeHeading('Drag into the room'),
        things,
        makeHeading('Rooms'),
        list,
    );

    for (const { tool, name, key } of TOOLS)
        tools.append(
            make(
                'button',
                { type: 'button', dataset: { tool }, onclick: () => editor.setTool(tool) },
                `${name} `,
                make('kbd', {}, key),
            ),
        );
    for (const [shape, look] of Object.entries(SHAPE_LOOKS) as [Shape, TileLook][])
        shapes.append(
            make(
                'button',
                {
                    type: 'button',
                    dataset: { shape },
                    onclick: () => editor.setTool('draw', shape),
                },
                makeIcon(look),
                look.name,
            ),
        );

    /** What the lists were last made for, as they only change with it. */
    let madeFor: string | undefined;
    const refreshLists = () => {
        const names = rooms.listNames();
        const now = JSON.stringify([
            rooms.getPlaceName(),
            names.map((name) => [name, rooms.getPlan(name), rooms.getWeight(name)]),
        ]);
        if (now === madeFor) return;
        madeFor = now;
        fill(
            things,
            ...listOffers(rooms.getPlace()).map(({ look, thing }) => {
                const button = make(
                    'button',
                    { type: 'button', dataset: { thing: thing.kind } },
                    makeIcon(look),
                    look.name,
                );
                button.addEventListener('pointerdown', (event) => {
                    if (event.button !== 0 || button.disabled) return;
                    event.preventDefault();
                    // Touch would keep the pointer to the tile.
                    if (button.hasPointerCapture(event.pointerId))
                        button.releasePointerCapture(event.pointerId);
                    onTake(thing);
                });
                return button;
            }),
        );
        fill(
            list,
            // First, so that it stays where it is as rooms are added.
            make(
                'button',
                { type: 'button', dataset: { room: '' }, onclick: () => rooms.addEmpty() },
                make('canvas', { width: PICTURE, height: PICTURE }),
                'Empty',
            ),
            ...names.map((name) =>
                make(
                    'button',
                    {
                        type: 'button',
                        dataset: {
                            room: name,
                            key: name,
                            ...(rooms.getWeight(name) === null && { unused: '' }),
                        },
                        onclick: () => rooms.open(name),
                    },
                    makePicture(rooms.getPlan(name)),
                    getRoomTitle(name),
                ),
            ),
        );
    };

    const press = (button: HTMLButtonElement, isPressed: boolean) =>
        button.setAttribute('aria-pressed', `${isPressed}`);
    return {
        element,
        refresh() {
            refreshLists();
            for (const button of tools.querySelectorAll('button'))
                press(button, button.dataset.tool === editor.tool);
            for (const button of shapes.querySelectorAll('button'))
                press(button, editor.tool === 'draw' && button.dataset.shape === editor.shape);
            for (const button of things.querySelectorAll('button'))
                button.disabled = !canAdd(editor.drawing, button.dataset.thing as Thing['kind']);
            for (const button of list.querySelectorAll('button'))
                press(button, button.dataset.room === rooms.getOpen());
        },
    };
}
