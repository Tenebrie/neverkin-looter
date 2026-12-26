import type { ShownCharacter } from '../net/roomChanges.ts';
import { ROOM_GAME_PARAM } from '../net/roomChanges.ts';
import type { Content } from '../sim/content.ts';
import { getHighestLevel } from '../sim/levels.ts';
import { makeLabelled, makeSelect } from '../workshopKit/fields.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { make, makeButton } from '../workshopKit/pageParts.ts';
import type { Drawing } from './drawing.ts';
import { toPlan } from './drawingPlan.ts';
import { createGameControl } from './gameControl.ts';
import { handMovesToGame } from './gameKeys.ts';
import type { Point } from './planEditor.ts';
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
    /** Hears where the character is now, or null while there is nobody, or no room. */
    onCharacter: (character: ShownCharacter | null) => void,
): Part & {
    show: (drawing: Drawing, isDrawing: boolean) => void;
    /** Puts the character at a place on the drawing, which leaves the focus where it is. */
    teleport: (to: Point) => void;
} {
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
    let character: ShownCharacter | null = null;
    const control = createGameControl(id, (state) => {
        areAwake = state.areAwake;
        wake.textContent = areAwake ? 'Send them to sleep' : 'Wake the monsters';
        wake.setAttribute('aria-pressed', `${areAwake}`);
        character = state.character;
        onCharacter(empty.hidden ? character : null);
    });
    const enter = () => frame.contentWindow?.focus();
    const walk = makeButton('Walk here', () => {
        control.tell({ type: 'walk' });
        enter();
    });
    const wake = makeButton(
        'Wake the monsters',
        () => {
            control.tell({ type: areAwake ? 'sleep' : 'wake' });
            enter();
        },
        { className: 'wake', ariaPressed: 'false' },
    );
    handMovesToGame(frame);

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
        if (empty.hidden === isEmpty) {
            empty.hidden = !isEmpty;
            onCharacter(isEmpty ? null : character);
        }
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
            'div',
            { className: 'panel' },
            make(
                'div',
                { className: 'bar' },
                walk,
                wake,
                make(
                    'div',
                    { className: 'walker' },
                    makeLabelled('Class', kind),
                    makeLabelled('Level', level),
                    makeLabelled('Rift level', riftLevel),
                ),
            ),
            stage,
        ),
        show,
        teleport({ x, y }) {
            if (empty.hidden) control.tell({ type: 'teleport', position: { x, y } });
        },
        refresh() {
            if (last) show(last, false);
        },
    };
}
