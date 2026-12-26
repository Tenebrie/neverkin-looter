import { ROOM_GAME_PARAM } from '../net/roomChanges.ts';
import type { Content } from '../sim/content.ts';
import { getHighestLevel } from '../sim/levels.ts';
import type { Part } from '../workshop/pageParts.ts';
import { make } from '../workshop/pageParts.ts';
import type { Drawing } from './drawing.ts';
import { toPlan } from './drawingPlan.ts';
import { createGameControl } from './gameControl.ts';
import type { WorkshopRooms } from './workshopRooms.ts';

/** Where the browser keeps who walks there. */
const STORED_AS = 'entailorment-rooms-player';

/** How wide the game has to be for all of its panels, in pixels of the page. */
const GAME_WIDTH = 960;

interface Walker {
    class: string;
    level: number;
    riftLevel: number;
}

const listLevels = (highest: number) => Array.from({ length: highest }, (_, at) => `${at + 1}`);

/** The game beside the drawing: the frame it runs in, and what one can do there. */
export function createGamePane(
    content: Pick<Content, 'classes' | 'levels' | 'rift'>,
    rooms: WorkshopRooms,
): Part & { show: (drawing: Drawing, isDrawing: boolean) => void } {
    const id = [...crypto.getRandomValues(new Uint32Array(2))].map((n) => n.toString(36)).join('-');
    const params = new URLSearchParams(location.search);
    params.set(ROOM_GAME_PARAM, id);
    const frame = make('iframe', { src: `/riftGame?${params.toString()}`, title: 'The game' });
    const empty = make('div', { className: 'empty' }, 'Draw a room, and walk in it here');

    // Smaller where there is little room, so that its panels don't lie on each other.
    const stage = make('div', { className: 'stage' }, frame, empty);
    new ResizeObserver(() => {
        const scale = Math.min(1, stage.clientWidth / GAME_WIDTH);
        Object.assign(frame.style, {
            width: `${100 / scale}%`,
            height: `${100 / scale}%`,
            transform: `scale(${scale})`,
        });
    }).observe(stage);

    let areAwake = false;
    const control = createGameControl(id, (state) => {
        areAwake = state.areAwake;
        wake.textContent = areAwake ? 'Send them to sleep' : 'Wake the monsters';
        wake.setAttribute('aria-pressed', `${areAwake}`);
    });
    const enter = () => frame.contentWindow?.focus();
    const walk = make(
        'button',
        {
            ...{ type: 'button', className: 'main' },
            onclick() {
                control.tell({ type: 'walk' });
                enter();
            },
        },
        'Walk here',
    );
    const wake = make(
        'button',
        {
            ...{ type: 'button', className: 'wake', ariaPressed: 'false' },
            onclick() {
                control.tell({ type: areAwake ? 'sleep' : 'wake' });
                enter();
            },
        },
        'Wake the monsters',
    );

    const makeSelect = (options: readonly { value: string; text: string }[]) =>
        make('select', {}, ...options.map(({ value, text }) => make('option', { value }, text)));
    const makeLevels = (highest: number) =>
        makeSelect(listLevels(highest).map((value) => ({ value, text: value })));
    const kind = makeSelect(
        Object.entries(content.classes ?? {}).map(([value, { name }]) => ({
            value,
            text: name ?? value,
        })),
    );
    const level = makeLevels(content.levels ? getHighestLevel(content.levels) : 1);
    const riftLevel = makeLevels(content.rift?.levels?.highest ?? 1);
    const fields = { class: kind, level, riftLevel };
    try {
        const stored = JSON.parse(localStorage.getItem(STORED_AS) ?? '{}') as Partial<Walker>;
        for (const [name, field] of Object.entries(fields)) {
            const value = `${stored[name as keyof Walker] ?? ''}`;
            if ([...field.options].some((option) => option.value === value)) field.value = value;
        }
    } catch {
        // Then they are as at first.
    }
    const readWalker = (): Walker => ({
        class: kind.value,
        level: Number(level.value),
        riftLevel: Number(riftLevel.value),
    });

    let last: Drawing | undefined;
    const show = (drawing: Drawing, isDrawing: boolean) => {
        last = drawing;
        const { plan, at } = toPlan(drawing, rooms.getPlan().turns);
        const isEmpty = plan.plan.length === 0;
        empty.hidden = !isEmpty;
        for (const button of [walk, wake]) button.disabled = isEmpty;
        if (isEmpty) return;
        control.show({ place: rooms.getPlaceName(), plan, at, ...readWalker() }, isDrawing);
    };
    for (const field of Object.values(fields))
        field.addEventListener('change', () => {
            localStorage.setItem(STORED_AS, JSON.stringify(readWalker()));
            if (last) show(last, false);
        });

    return {
        element: make(
            'section',
            { className: 'play' },
            make(
                'div',
                { className: 'bar' },
                walk,
                wake,
                make('span', { className: 'grow' }),
                make('label', {}, 'Class', kind),
                make('label', {}, 'Level', level),
                make('label', {}, 'Rift level', riftLevel),
            ),
            stage,
        ),
        show,
        refresh() {
            if (last) show(last, false);
        },
    };
}
