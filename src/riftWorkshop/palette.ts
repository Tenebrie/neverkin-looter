import type { PlaceDef } from '../content/definePlace.ts';
import type { DoorMark, RoomPlan } from '../sim/roomPlan.ts';
import { DOOR_SIGNS } from '../sim/roomPlan.ts';
import { getRoomTitle } from '../net/roomChanges.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make, makeButton, makeChoices } from '../workshopKit/pageParts.ts';
import type { Drawing, Thing } from './drawing.ts';
import { canAdd, isFloor, MARK_KINDS } from './drawing.ts';
import { fromPlan } from './drawingPlan.ts';
import { PLAN_COLORS, THING_COLORS } from './planColors.ts';
import type { PlanEditor, Tool } from './planEditor.ts';
import type { Shape } from './strokes.ts';
import type { TileLook } from './tileIcons.ts';
import { DOOR_LOOKS, makeIcon, MARK_LOOKS, PIECE_ICONS, SHAPE_LOOKS } from './tileIcons.ts';
import type { WorkshopRooms } from './workshopRooms.ts';

/** Something to place in the room. */
interface Offer {
    look: TileLook;
    thing: Thing;
}

/** All that a room of this place can have. */
export function listOffers({ tileset, pieces }: Pick<PlaceDef, 'tileset' | 'pieces'>): Offer[] {
    const start = { column: 0, row: 0 };
    return [
        ...MARK_KINDS.filter((kind) => kind !== 'water' || tileset.water !== undefined).map(
            (kind): Offer => ({
                look: MARK_LOOKS[kind],
                thing:
                    kind === 'door'
                        ? { kind, mark: 'any', ...start, columns: 2, rows: 1 }
                        : { kind, ...start, columns: 1, rows: 1 },
            }),
        ),
        ...pieces.map(({ name, piece, columns, rows }): Offer => ({
            look: { name, icon: PIECE_ICONS[piece.fills], color: THING_COLORS.piece },
            thing: { kind: 'piece', piece, ...start, columns, rows },
        })),
    ];
}

const TOOLS: Readonly<Record<Tool, { name: string; key: string }>> = {
    draw: { name: 'Draw', key: '1' },
    place: { name: 'Place', key: '2' },
};

/** The side of a picture of a room, in pixels, which is drawn finer than it shows. */
const PICTURE = 72;

/** A small picture of a room, with only its floor. */
function paintPicture(canvas: HTMLCanvasElement, drawing: Drawing): void {
    const pen = canvas.getContext('2d');
    if (!pen) return;
    pen.clearRect(0, 0, PICTURE, PICTURE);
    const cell = PICTURE / drawing.floor.length;
    pen.fillStyle = PLAN_COLORS.tool;
    for (const [row, line] of drawing.floor.entries())
        for (const column of line.keys())
            if (isFloor(drawing, column, row)) pen.fillRect(column * cell, row * cell, cell, cell);
}

const makePicture = (plan: RoomPlan): HTMLCanvasElement => {
    const canvas = make('canvas', { width: PICTURE, height: PICTURE });
    paintPicture(canvas, fromPlan(plan));
    return canvas;
};

/** A picture with a name below it, to choose or to drag. */
const makeTile = (
    picture: Element,
    name: string,
    props: Parameters<typeof makeButton>[2],
    onclick: () => void = () => {},
) => {
    const tile = makeButton(picture, onclick, props);
    tile.append(make('span', { className: 'name' }, name));
    return tile;
};

const makeHeading = (text: string) => make('h2', {}, text);

/** The tools, what can be placed in the room, and the rooms to open. */
export function createPalette(
    rooms: WorkshopRooms,
    editor: PlanEditor,
    /** A press on a tile, which goes on until the pointer is let go, wherever it is. */
    onTake: (thing: Thing, press: PointerEvent) => void,
): Part {
    const tools = make('div');
    const shapes = make('div', { className: 'tiles' });
    const things = make('div', { className: 'tiles' });
    const doors = make('div');
    const list = make('div', { className: 'tiles rooms' });
    const element = make(
        'aside',
        { className: 'panel palette' },
        tools,
        makeHeading('Draw with'),
        shapes,
        makeHeading('Click or drag into the room'),
        things,
        makeHeading('Which path doors are for'),
        doors,
        makeHeading('Rooms'),
        list,
    );

    for (const [shape, look] of Object.entries(SHAPE_LOOKS) as [Shape, TileLook][])
        shapes.append(
            makeTile(makeIcon(look), look.name, { dataset: { shape } }, () =>
                editor.setTool('draw', shape),
            ),
        );

    let shownRoom: string | undefined;
    let shownTool: Tool | undefined;
    const refreshTools = () => {
        if (editor.tool === shownTool) return;
        shownTool = editor.tool;
        fill(
            tools,
            makeChoices(
                'Tool',
                Object.keys(TOOLS) as Tool[],
                (tool) => tool === editor.tool,
                (tool) => editor.setTool(tool),
                (tool) =>
                    make('span', {}, `${TOOLS[tool].name} `, make('kbd', {}, TOOLS[tool].key)),
            ),
        );
    };

    let shownMark: DoorMark | undefined;
    const refreshDoors = () => {
        if (editor.doorMark === shownMark) return;
        shownMark = editor.doorMark;
        fill(
            doors,
            makeChoices(
                'Which path doors are for',
                Object.keys(DOOR_SIGNS) as DoorMark[],
                (mark) => mark === editor.doorMark,
                (mark) => editor.setDoorMark(mark),
                (mark) => {
                    const { name, icon, color } = DOOR_LOOKS[mark];
                    return make('span', {}, icon !== undefined && makeIcon({ icon, color }), name);
                },
            ),
        );
    };

    /** What the lists were last made for, as they only change with it. */
    let madeFor: string | undefined;
    let offers: readonly { button: HTMLButtonElement; thing: Thing }[] = [];
    const refreshLists = () => {
        const names = rooms.listNames();
        const now = JSON.stringify([
            rooms.getPlaceName(),
            names.map((name) => [
                name,
                rooms.getPlan(name),
                rooms.getWeight(name),
                rooms.isChanged(name),
            ]),
        ]);
        if (now === madeFor) return;
        madeFor = now;
        offers = listOffers(rooms.getPlace()).map(({ look, thing }) => {
            const button = makeTile(makeIcon(look), look.name, {
                dataset: { thing: thing.kind, key: look.name },
            });
            // With the keyboard. The pointer may be about to drag it.
            button.addEventListener('click', ({ detail }) => {
                if (detail === 0) editor.choose(thing);
            });
            button.addEventListener('pointerdown', (event) => {
                if (event.button !== 0 || button.disabled) return;
                event.preventDefault();
                // Touch would keep the pointer to the tile.
                if (button.hasPointerCapture(event.pointerId))
                    button.releasePointerCapture(event.pointerId);
                onTake(thing, event);
            });
            return { button, thing };
        });
        fill(things, ...offers.map(({ button }) => button));
        fill(
            list,
            // First, so that it stays where it is as rooms are added.
            makeTile(
                make('canvas', { width: PICTURE, height: PICTURE }),
                'Empty',
                { dataset: { room: '' } },
                () => rooms.addEmpty(),
            ),
            ...names.map((name) =>
                makeTile(
                    makePicture(rooms.getPlan(name)),
                    getRoomTitle(name),
                    {
                        dataset: {
                            room: name,
                            key: name,
                            ...(rooms.getWeight(name) === null && { unused: '' }),
                            ...(rooms.isChanged(name) && { edited: '' }),
                        },
                    },
                    () => rooms.open(name),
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
            refreshTools();
            refreshDoors();
            for (const button of shapes.querySelectorAll('button'))
                press(button, editor.tool === 'draw' && button.dataset.shape === editor.shape);
            for (const { button, thing } of offers) {
                button.disabled = !canAdd(editor.drawing, thing.kind);
                press(button, editor.isChosen(thing));
            }
            const open = rooms.getOpen();
            for (const button of list.querySelectorAll('button')) {
                const isOpen = button.dataset.room === open;
                press(button, isOpen);
                // Only then, as one may have scrolled elsewhere since.
                if (isOpen && open !== shownRoom) button.scrollIntoView({ block: 'nearest' });
            }
            shownRoom = open;
        },
    };
}
