import { beforeEach, expect, it } from 'vitest';
import { runLine } from '../../terminal/runCommand.ts';
import { createEditCommand } from '../terminal/editCommand.ts';
import type { NoteEdit, TextEdit } from './editLog.ts';
import { createEditLog, describeEdit } from './editLog.ts';
import type { Content } from './wording.ts';

let items: Map<string, string>;
/** As a page does when it loads. */
const load = () =>
    createEditLog({
        getItem: (key) => items.get(key) ?? null,
        setItem: (key, value) => void items.set(key, value),
        removeItem: (key) => void items.delete(key),
    });
beforeEach(() => (items = new Map()));

const place = {
    where: '#bar > .slot',
    about: 'skill jab',
    rect: { x: 1, y: 2, width: 3, height: 4 },
};
const text = (...now: Content): TextEdit => ({
    ...{ type: 'text', id: 'Deals {} damage', was: ['Deals ', 0, ' damage'], values: ['12'] },
    ...{ now, ...place },
});
const note: NoteEdit = { type: 'note', id: place.where, note: 'smaller', ...place };

it('keeps edits over a reload', () => {
    const log = load();
    log.set(text('Hurts ', 0));
    log.set(note);
    expect(load().list()).toEqual([text('Hurts ', 0), note]);
    expect(load().getText('Deals {} damage')?.now).toEqual(['Hurts ', 0]);
    expect(load().getNote(place.where)?.note).toBe('smaller');
});

it('forgets edits once another game is played, but not over a reload of the page', () => {
    const log = load();
    log.keepOnlyFor('first');
    log.set(note);
    const again = load();
    again.keepOnlyFor('first');
    expect(again.list()).toEqual([note]);
    const next = load();
    next.keepOnlyFor('second');
    expect(next.list()).toEqual([]);
    expect(load().list()).toEqual([]);
});

it('forgets edits from before it was known what they were made in', () => {
    const log = load();
    log.set(note);
    log.keepOnlyFor('first');
    expect(log.list()).toEqual([]);
});

it('has one edit for a text that is edited again, and takes changes back one by one', () => {
    const log = load();
    log.set(text('Hurts ', 0));
    log.set(text('Pains ', 0));
    log.remove('text', 'Deals {} damage');
    expect(log.list()).toEqual([]);
    const reloaded = load();
    expect(reloaded.undo()).toEqual(text('Pains ', 0));
    expect(reloaded.list()).toEqual([text('Pains ', 0)]);
    reloaded.undo();
    expect(reloaded.list()).toEqual([text('Hurts ', 0)]);
    reloaded.undo();
    expect(reloaded.list()).toEqual([]);
    expect(reloaded.undo()).toBeUndefined();
    expect(items.size).toBe(0);
});

it('starts without edits when what is stored cannot be read', () => {
    items.set('entailorment-edits', '{');
    expect(load().list()).toEqual([]);
});

it('brings edits from before values could move into the new form', () => {
    const base = { type: 'text', id: 'Deals {} damage', values: ['12'], ...place };
    const old = { ...base, from: ['Deals ', ' damage'], to: ['Hurts ', ''] };
    const broken = { ...base, from: ['Deals ', ' damage'] };
    items.set('entailorment-edits', JSON.stringify([old, broken, note]));
    expect(load().list()).toEqual([text('Hurts ', 0), note]);
});

it('says what was removed, and shows line breaks', () => {
    const at = 'skill jab, #bar > .slot';
    expect(describeEdit(text())).toBe(`Removed: "Deals {12} damage" · ${at}`);
    expect(describeEdit(text('Hurts\nmuch'))).toBe(
        `"Deals {12} damage" → "Hurts ⏎ much", without {12} · ${at}`,
    );
});

it('is listed, taken back and cleared by the command', () => {
    const log = load();
    let isOn = false;
    const editMode = {
        get isOn() {
            return isOn;
        },
        toggle: () => void (isOn = !isOn),
        list: () => log.list().map(describeEdit),
        undo() {
            const undone = log.undo();
            return undone && describeEdit(undone);
        },
        clear() {
            const { length } = log.list();
            log.clear();
            return length;
        },
    };
    const known = { content: { room: { width: 1, height: 1 }, actors: {}, skills: {} } };
    const command = createEditCommand(() => editMode);
    const edit = (flags: string) => {
        const context = { known, commands: [], clear() {}, close: () => {} };
        const said = runLine(`edit ${flags}`, [command], context, known);
        if (said instanceof Promise) throw new Error('It should answer at once');
        return said.join('\n');
    };
    log.set(text('Hurts ', 0));
    log.set(note);
    expect(edit('--list')).toBe(
        [
            '"Deals {12} damage" → "Hurts {12}" · skill jab, #bar > .slot',
            'Note: smaller · skill jab, #bar > .slot',
        ].join('\n'),
    );
    expect(edit('--undo')).toContain('smaller');
    expect(edit('--clear')).toBe('Removed 1 edit');
    expect(edit('--list')).toBe('There are no edits');
    expect(isOn).toBe(false);
    expect(edit('')).toContain('is on');
    expect(edit('')).toContain('is off');
});
