import type { Part } from '../workshop/pageParts.ts';
import { fill, make } from '../workshop/pageParts.ts';
import type { Drawing, Thing } from './drawing.ts';
import { canResize } from './drawing.ts';
import { mirrorDrawing, toPlan, turnDrawing } from './drawingPlan.ts';
import type { PlanEditor, Point } from './planEditor.ts';
import { createPlanEditor } from './planEditor.ts';
import { fitPlan, getPlanColors, paintPlan } from './planPicture.ts';
import type { DrawingProblem } from './roomProblems.ts';
import { describeDrawing, listDrawingProblems, listPlaceProblems } from './roomProblems.ts';
import { createRoomSettings } from './roomSettings.ts';
import type { WorkshopRooms } from './workshopRooms.ts';

/** The drawing in the middle of the page, with what can be done to all of it, and what is wrong with it. */
export function createPlanPane(
    rooms: WorkshopRooms,
    {
        onLook,
        onEdit,
        onText,
    }: {
        /** Something about the tools or the drawing looks different. */
        onLook: () => void;
        /** The drawing is another one, also in the middle of a stroke. */
        onEdit: (drawing: Drawing) => void;
        onText: () => void;
    },
): Part & { editor: PlanEditor; take: (thing: Thing) => void } {
    const hint = make('span', { className: 'note' });
    const canvas = make('canvas', { tabIndex: 0, id: 'plan', ariaLabel: 'The plan of the room' });
    const stage = make('div', { className: 'stage' }, canvas);
    const said = make('div', { className: 'problems', attributes: { 'aria-live': 'polite' } });
    const settings = createRoomSettings(rooms);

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
            const { tileset } = rooms.getPlace();
            const marked = problems.flatMap(({ cells }) => cells);
            const colors = getPlanColors(tileset);
            paintPlan(canvas, devicePixelRatio, { drawing, marked, picked, outline, colors });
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
                : [
                      make('span', { className: 'good' }, 'Ready. '),
                      `${describeDrawing(drawing, placed)}.`,
                  ]),
        );
        onEdit(drawing);
    };
    const describeTool = (): string => {
        const { tool, picked, drawing } = editor;
        if (tool === 'draw') return 'Left button draws, right button erases';
        const thing = picked === undefined ? undefined : drawing.things[picked];
        if (thing && canResize(thing)) return 'Drag to move, pull a corner to resize';
        return 'Drag things to move them, right click removes';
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

    const makeButton = (text: string, onclick: () => void) =>
        make('button', { type: 'button', onclick }, text);
    const remove = makeButton('Delete', () => editor.removePicked());
    const element = make(
        'section',
        { className: 'plan' },
        make(
            'div',
            { className: 'bar' },
            hint,
            make('span', { className: 'grow' }),
            makeButton('Turn', () => editor.change(turnDrawing)),
            makeButton('Mirror', () => editor.change(mirrorDrawing)),
            remove,
            makeButton('Copy', () => rooms.copy(editor.drawing)),
            makeButton('As text', onText),
        ),
        stage,
        settings.element,
        said,
    );

    const toPoint = ({ clientX, clientY }: MouseEvent): Point => {
        const { left, top, width, height } = canvas.getBoundingClientRect();
        const spot = fitPlan(width, height);
        return {
            x: (clientX - left - spot.left) / spot.cell,
            y: (clientY - top - spot.top) / spot.cell,
        };
    };
    /** With what happened since the last frame, so that a fast stroke is as it was drawn. */
    const follow = (event: PointerEvent) => {
        const passed = event.getCoalescedEvents();
        for (const one of passed.length > 0 ? passed : [event]) editor.move(toPoint(one));
    };
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 && event.button !== 2) return;
        canvas.setPointerCapture(event.pointerId);
        editor.press(toPoint(event), event.button === 2);
    });
    canvas.addEventListener('pointermove', follow);
    canvas.addEventListener('pointerleave', () => editor.leave());
    for (const type of ['pointerup', 'pointercancel'] as const)
        canvas.addEventListener(type, () => editor.release());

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
            const move = (event: PointerEvent) => editor.move(toPoint(event));
            const stop = () => {
                window.removeEventListener('pointermove', move);
                for (const type of ['pointerup', 'pointercancel'])
                    window.removeEventListener(type, stop);
                editor.release();
            };
            window.addEventListener('pointermove', move);
            for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, stop);
        },
        refresh() {
            // Whether it is as it should be also depends on the other rooms.
            checked = undefined;
            settings.refresh();
            editor.show(rooms.getDrawing());
        },
    };
}
