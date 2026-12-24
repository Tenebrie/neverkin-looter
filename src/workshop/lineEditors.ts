import type { Subject } from '../net/workshopChanges.ts';
import type { AffixDef } from '../sim/affixes.ts';
import { getTier, growValue } from '../sim/affixes.ts';
import { listTemplatesOf } from './applyDraft.ts';
import { getChangeKey } from './draft.ts';
import type { ValueRange } from './lineField.ts';
import { createLineField } from './lineField.ts';
import { getLineShape } from './lineWording.ts';
import type { Part } from './pageParts.ts';
import { fill, make } from './pageParts.ts';
import type { Workshop } from './workshopState.ts';
import { findAdded, findShown, getContentOf, getTopValue } from './workshopState.ts';

/** What an affix comes to at a level, or in its first tier if it doesn't roll there yet. */
function getRange(affix: AffixDef, level: number): ValueRange {
    const { min = 0, max = 0 } = getTier(affix, level) ?? affix.tiers[0] ?? {};
    const [least, most] = [min, max].map((rolled) => growValue(affix, rolled, level));
    return { least: least ?? 0, most: most ?? 0 };
}

/** The lines of an affix that only the draft has: all of them in one field, as nothing else says any. */
function createAddedLines(workshop: Workshop, about: Subject): Part {
    const lines = createLineField(
        workshop,
        {
            ...{ label: 'Reads as', rows: 3 },
            placeholder:
                'As it reads at the top of its tier, such as: Gain 12 barrier when you dodge.',
        },
        (text) => {
            const added = findAdded(workshop, about);
            if (added) workshop.draft.set({ ...added, text });
        },
    );
    return {
        element: make(
            'div',
            { className: 'field' },
            make('span', { className: 'caption' }, 'Reads as'),
            lines.element,
        ),
        refresh() {
            const affix = findShown(workshop, about) as AffixDef | undefined;
            if (affix)
                lines.show(
                    findAdded(workshop, about)?.text ?? '',
                    getRange(affix, workshop.address.level),
                );
        },
    };
}

/**
 * The lines of an affix as tooltips show them, to reword. The game's own come from its code, so what is
 * edited is what they say for the level that is shown.
 */
export function createLineEditors(workshop: Workshop, about: Subject): Part {
    if (findAdded(workshop, about)) return createAddedLines(workshop, about);
    const element = make('div', { className: 'lines' });
    let shapes = '';
    interface Line {
        text: string;
        template: string;
    }
    let rows: { line: Line; lines: ReturnType<typeof createLineField>; was: HTMLElement }[] = [];

    const getKey = (line: string) =>
        getChangeKey({ type: 'text', about, from: line, text: '', value: 0, level: 0 });
    const findEdit = (line: string) => {
        const change = workshop.draft.find(getKey(line))?.change;
        return change?.type === 'text' ? change : undefined;
    };
    const build = (all: readonly Line[]) => {
        rows = all.map((line, index) => {
            const edit = (text: string) => {
                const affix = findShown(workshop, about) as AffixDef | undefined;
                const { level } = workshop.address;
                const value = affix && getTopValue(affix, level);
                if (value === undefined) return;
                const { text: from, template } = row.line;
                // Again as in the game, also in what rolls.
                if (text === template) workshop.draft.remove(getKey(from));
                else workshop.draft.set({ type: 'text', about, from, text, value, level });
            };
            const options = { label: `Line ${index + 1}`, rows: 2 };
            const lines = createLineField(workshop, options, edit);
            const row = { line, lines, was: make('div', { className: 'was' }) };
            return row;
        });
        fill(
            element,
            ...rows.map(({ lines, was }, index) =>
                make(
                    'div',
                    { className: 'field' },
                    make('span', { className: 'caption' }, index === 0 ? 'Reads as' : ''),
                    lines.element,
                    was,
                ),
            ),
        );
    };
    return {
        element,
        refresh() {
            const affix = findShown(workshop, about) as AffixDef | undefined;
            const { level } = workshop.address;
            const value = affix && getTopValue(affix, level);
            const all =
                value === undefined
                    ? []
                    : listTemplatesOf(getContentOf(workshop, about), about.id, value, level);
            const now = JSON.stringify(all.map(({ text }) => getLineShape(text)));
            if (now !== shapes) build(all);
            shapes = now;
            for (const [index, row] of rows.entries()) {
                row.line = all[index] ?? row.line;
                const edit = findEdit(row.line.text);
                if (affix) row.lines.show(edit?.text ?? row.line.template, getRange(affix, level));
                row.lines.element
                    .closest('.field')
                    ?.toggleAttribute('data-edited', edit !== undefined);
                if (edit)
                    fill(
                        row.was,
                        make(
                            'button',
                            {
                                ...{ type: 'button', className: 'quiet' },
                                ariaLabel: `Undo line ${index + 1}`,
                                onclick: () => workshop.draft.remove(getChangeKey(edit)),
                            },
                            'Undo',
                        ),
                        make('span', {}, `was “${row.line.text}”`),
                    );
                else fill(row.was);
            }
        },
    };
}
