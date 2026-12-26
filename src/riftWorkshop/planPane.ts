import type { ShownCharacter } from '../net/roomChanges.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make, makeButton } from '../workshopKit/pageParts.ts';
import { createCharacterMarker } from './characterMarker.ts';
import type { Drawing, Thing } from './drawing.ts';
import { canResize } from './drawing.ts';
import { listFitWarnings } from '../sim/roomWalk.ts';
import { mirrorDrawing, toPlan, turnDrawing } from './drawingPlan.ts';
import type { PlanEditor, Point } from './planEditor.ts';
import { createPlanEditor } from './planEditor.ts';
import { paintPlan } from './planPicture.ts';
import { findCenter, moveCenter, placePlan, toPlanPoint } from './planView.ts';
import { startPress } from './pointerPress.ts';
import type { DrawingProblem } from './roomProblems.ts';
import { describeDrawing, listDrawingProblems, listPlaceProblems } from './roomProblems.ts';
import { createRoomSettings } from './roomSettings.ts';
import type { WorkshopRooms } from './workshopRooms.ts';

/** How many pixels a line has, for browsers that count in those how far the wheel turned. */
const LINE = 16;

/** The numbers of a mouse's buttons. */
const [LEFT, WHEEL, RIGHT] = [0, 1, 2];

/** The drawing in the middle of the page, with what can be done to all of it, and what is wrong with it. */
export function createPlanPane(
    rooms: WorkshopRooms,
    {
        onLook,
        onEdit,
        onText,
        onTeleport,
    }: {
        /** Something about the tools or the drawing looks different. */
        onLook: () => void;
        /** The drawing is another one, also in the middle of a stroke. */
        onEdit: (drawing: Drawing) => void;
        onText: () => void;
        /** The character is to be here. */
        onTeleport: (to: Point) => void;
    },
): Part & {
    editor: PlanEditor;
    /** Has a tile pressed: a tap chooses it, and a drag brings one into the room. */
    take: (thing: Thing, press: PointerEvent) => void;
    showCharacter: (character: ShownCharacter | null) => void;
    /** Puts the character where the pointer is, if that is over the drawing. */
    teleport: () => void;
} {
    const hint = make('span');
    const canvas = make('canvas', { tabIndex: 0, id: 'plan', ariaLabel: 'The plan of the room' });
    const character = createCharacterMarker();
    const stage = make('div', { className: 'stage' }, canvas, character.element);
    const said = make('div', { className: 'problems', attributes: { 'aria-live': 'polite' } });
    const settings = createRoomSettings(rooms);

    /** What is in the middle of the canvas. */
    let center = findCenter(rooms.getDrawing());
    /** What was last opened, for the view to go there. */
    let shown: { name: string; drawing: string } | undefined;
    /** The one place that says where the drawing is, for what is painted and for the pointer alike. */
    const getSpot = () => placePlan(canvas.getBoundingClientRect(), center);

    let problems: readonly DrawingProblem[] = [];
    /** The drawing that the problems are about. */
    let checked: Drawing | undefined;
    let isPaintDue = false;
    const repaint = () => {
        if (isPaintDue) return;
        isPaintDue = true;
        requestAnimationFrame(() => {
            isPaintDue = false;
            const { drawing, picked, outline, doorPlaces } = editor;
            const marked = problems.flatMap(({ cells }) => cells);
            const spot = getSpot();
            character.follow(spot);
            paintPlan(canvas, devicePixelRatio, {
                ...{ drawing, marked, picked, outline, doorPlaces, spot },
            });
        });
    };
    const check = () => {
        const { drawing } = editor;
        if (drawing === checked) return;
        checked = drawing;
        const placed = toPlan(drawing, rooms.getPlan().turns);
        problems = listDrawingProblems(drawing, placed);
        const place =
            problems.length > 0
                ? []
                : listPlaceProblems(rooms.listChoices(), rooms.getPathLength());
        const lines = [...problems.map(({ text }) => text), ...place];
        fill(
            said,
            ...(lines.length > 0
                ? lines.map((text) => make('div', { className: 'bad' }, `${text}.`))
                : [make('strong', {}, 'Ready. '), `${describeDrawing(drawing, placed)}.`]),
            ...(problems.length > 0 ? [] : listFitWarnings(placed.plan)).map((text) =>
                make('div', { className: 'warning' }, `${text}.`),
            ),
        );
        onEdit(drawing);
    };
    const describeTool = (): string => {
        const { tool, picked, drawing, chosen } = editor;
        if (chosen)
            return `Click${canResize(chosen) ? ' or drag' : ''} to place, right click removes, Esc ends.`;
        if (tool === 'draw') return 'Left button draws, right button erases.';
        const thing = picked === undefined ? undefined : drawing.things[picked];
        if (thing && canResize(thing)) return 'Drag to move, pull a corner to resize.';
        return 'Drag things to move them, right click removes.';
    };
    const showEditor = () => {
        check();
        hint.textContent = describeTool();
        canvas.dataset.tool = editor.chosen ? 'draw' : editor.tool;
        remove.disabled = editor.picked === undefined;
        repaint();
        onLook();
    };
    const editor = createPlanEditor(rooms.getDrawing(), {
        onChange: () => showEditor(),
        onCommit: (drawing) => rooms.setDrawing(drawing),
    });

    const remove = makeButton('Delete', () => editor.removePicked());
    const element = make(
        'div',
        { className: 'panel' },
        make(
            'div',
            { className: 'bar' },
            make(
                'p',
                { className: 'about hint' },
                hint,
                make('span', {}, 'Wheel button: drag to look around, tap or T to go there.'),
            ),
            make(
                'div',
                { className: 'actions' },
                makeButton('Turn', () => editor.change(turnDrawing)),
                makeButton('Mirror', () => editor.change(mirrorDrawing)),
                remove,
                makeButton('Copy', () => rooms.copy(editor.drawing)),
                makeButton('As text', onText),
            ),
        ),
        stage,
        settings.element,
        said,
    );

    const toPoint = ({ clientX, clientY }: MouseEvent): Point => {
        const { left, top } = canvas.getBoundingClientRect();
        return toPlanPoint(getSpot(), { x: clientX - left, y: clientY - top });
    };
    /** The pointer's last event while it is over the canvas, or draws there. */
    let pointer: PointerEvent | undefined;
    const move = (event: PointerEvent) => {
        pointer = event;
        editor.move(toPoint(event));
    };
    /** With what happened since the last frame, so that a fast stroke is as it was drawn. */
    const listPassed = (event: PointerEvent) => {
        const passed = event.getCoalescedEvents();
        return passed.length > 0 ? passed : [event];
    };
    /** Moves the picture by so many pixels. What the pointer does goes on with the cell that is under it now. */
    const moveView = (by: Point) => {
        center = moveCenter(center, by, getSpot().cell);
        if (pointer) editor.move(toPoint(pointer));
        repaint();
    };
    let wheelPress: ReturnType<typeof startPress> | undefined;
    const endWheelPress = () => {
        wheelPress = undefined;
        delete canvas.dataset.moving;
    };

    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    // Browsers scroll by themselves after a press with the wheel button, or paste what was selected. It moves no focus either.
    for (const type of ['mousedown', 'mouseup', 'auxclick'] as const)
        canvas.addEventListener(type, (event) => {
            if (event.button === WHEEL) event.preventDefault();
        });
    canvas.addEventListener('pointerdown', (event) => {
        canvas.setPointerCapture(event.pointerId);
        if (event.button === WHEEL) {
            wheelPress = startPress({ x: event.clientX, y: event.clientY });
            return;
        }
        if (event.button !== LEFT && event.button !== RIGHT) return;
        // Also from the game, for the page to have its keys back.
        canvas.focus();
        editor.press(toPoint(event), event.button === RIGHT);
    });
    canvas.addEventListener('pointermove', (event) => {
        if (!wheelPress) return listPassed(event).forEach(move);
        for (const passed of listPassed(event)) {
            const by = wheelPress.move({ x: passed.clientX, y: passed.clientY });
            pointer = passed;
            moveView(by);
        }
        if (!wheelPress.isTap) canvas.dataset.moving = '';
    });
    canvas.addEventListener('pointerleave', () => {
        pointer = undefined;
        editor.leave();
    });
    canvas.addEventListener('pointerup', (event) => {
        if (wheelPress) {
            moveView(wheelPress.move({ x: event.clientX, y: event.clientY }));
            if (wheelPress.isTap) onTeleport(toPoint(event));
        }
        endWheelPress();
        editor.release();
    });
    canvas.addEventListener('pointercancel', () => {
        endWheelPress();
        editor.release();
    });
    canvas.addEventListener(
        'wheel',
        (event) => {
            event.preventDefault();
            // A pinch, which would zoom the page.
            if (event.ctrlKey) return;
            const { deltaMode, deltaX, deltaY } = event;
            const pixels = [1, LINE, canvas.clientHeight][deltaMode] ?? 1;
            moveView({ x: -deltaX * pixels, y: -deltaY * pixels });
        },
        { passive: false },
    );

    new ResizeObserver(() => {
        const { width, height } = stage.getBoundingClientRect();
        canvas.width = Math.round(width * devicePixelRatio);
        canvas.height = Math.round(height * devicePixelRatio);
        repaint();
    }).observe(stage);

    return {
        element,
        editor,
        showCharacter: (now) => character.show(now),
        take(thing, { clientX, clientY }) {
            const press = startPress({ x: clientX, y: clientY });
            const follow = (event: PointerEvent) => {
                for (const passed of listPassed(event)) {
                    const wasTap = press.isTap;
                    press.move({ x: passed.clientX, y: passed.clientY });
                    if (press.isTap) continue;
                    if (wasTap) {
                        editor.take(thing);
                        canvas.focus();
                    }
                    move(passed);
                }
            };
            const stop = (event: Event) => {
                window.removeEventListener('pointermove', follow);
                for (const type of ['pointerup', 'pointercancel'])
                    window.removeEventListener(type, stop);
                if (event.target !== canvas) pointer = undefined;
                if (!press.isTap) editor.release();
                else if (event.type === 'pointerup') {
                    editor.choose(thing);
                    // For Escape to end it, also after the game had the focus.
                    canvas.focus();
                }
            };
            window.addEventListener('pointermove', follow);
            for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, stop);
        },
        teleport() {
            if (pointer && canvas.matches(':hover')) onTeleport(toPoint(pointer));
        },
        refresh() {
            const drawing = rooms.getDrawing();
            const now = {
                name: `${rooms.getPlaceName()} ${rooms.getOpen()}`,
                drawing: JSON.stringify(drawing),
            };
            // One that only has another name now is still the same.
            if (shown && shown.name !== now.name && shown.drawing !== now.drawing)
                center = findCenter(drawing);
            shown = now;
            // Whether it is as it should be also depends on the other rooms.
            checked = undefined;
            settings.refresh();
            editor.show(drawing);
        },
    };
}
