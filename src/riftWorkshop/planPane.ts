import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make, makeButton } from '../workshopKit/pageParts.ts';
import type { Drawing, Thing } from './drawing.ts';
import { canResize } from './drawing.ts';
import { mirrorDrawing, toPlan, turnDrawing } from './drawingPlan.ts';
import type { PlanEditor, Point } from './planEditor.ts';
import { createPlanEditor } from './planEditor.ts';
import { paintPlan } from './planPicture.ts';
import { findCenter, moveCenter, placePlan, toPlanPoint } from './planView.ts';
import type { DrawingProblem } from './roomProblems.ts';
import { describeDrawing, listDrawingProblems, listPlaceProblems } from './roomProblems.ts';
import { createRoomSettings } from './roomSettings.ts';
import { startWheelPress } from './wheelPress.ts';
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
    take: (thing: Thing) => void;
    /** Puts the character where the pointer is, if that is over the drawing. */
    teleport: () => void;
} {
    const hint = make('span');
    const canvas = make('canvas', { tabIndex: 0, id: 'plan', ariaLabel: 'The plan of the room' });
    const stage = make('div', { className: 'stage' }, canvas);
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
            const { drawing, picked, outline } = editor;
            const marked = problems.flatMap(({ cells }) => cells);
            const spot = getSpot();
            paintPlan(canvas, devicePixelRatio, { drawing, marked, picked, outline, spot });
        });
    };
    const check = () => {
        const { drawing } = editor;
        if (drawing === checked) return;
        checked = drawing;
        const placed = toPlan(drawing, rooms.getPlan().turns);
        problems = listDrawingProblems(drawing, placed);
        const place = problems.length > 0 ? [] : listPlaceProblems(rooms.listChoices());
        const lines = [...problems.map(({ text }) => text), ...place];
        fill(
            said,
            ...(lines.length > 0
                ? lines.map((text) => make('div', { className: 'bad' }, `${text}.`))
                : [make('strong', {}, 'Ready. '), `${describeDrawing(drawing, placed)}.`]),
        );
        onEdit(drawing);
    };
    const describeTool = (): string => {
        const { tool, picked, drawing } = editor;
        if (tool === 'draw') return 'Left button draws, right button erases.';
        const thing = picked === undefined ? undefined : drawing.things[picked];
        if (thing && canResize(thing)) return 'Drag to move, pull a corner to resize.';
        return 'Drag things to move them, right click removes.';
    };
    const showEditor = () => {
        check();
        hint.textContent = describeTool();
        canvas.dataset.tool = editor.tool;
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
    let wheelPress: ReturnType<typeof startWheelPress> | undefined;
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
            wheelPress = startWheelPress({ x: event.clientX, y: event.clientY });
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
        take(thing) {
            editor.take(thing);
            canvas.focus();
            const stop = (event: Event) => {
                window.removeEventListener('pointermove', move);
                for (const type of ['pointerup', 'pointercancel'])
                    window.removeEventListener(type, stop);
                if (event.target !== canvas) pointer = undefined;
                editor.release();
            };
            window.addEventListener('pointermove', move);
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
