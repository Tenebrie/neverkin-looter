import type { Change, Subject } from '../net/workshopChanges.ts';
import type { AffixDef } from '../sim/affixes.ts';
import { getTier, growValue } from '../sim/affixes.ts';
import { listLinesOf } from './applyDraft.ts';
import { getChangeKey } from './draft.ts';
import { getLineShape, retellLine } from './lineWording.ts';
import type { Part } from './pageParts.ts';
import { fill, make } from './pageParts.ts';
import type { Workshop } from './workshopState.ts';
import { findAdded, findShown, getContentOf } from './workshopState.ts';

/** The most that an affix comes to at a level, which its lines are shown for. */
export function getTopValue(affix: AffixDef, level: number): number | undefined {
    const tier = getTier(affix, level) ?? affix.tiers[0];
    return tier && growValue(affix, tier.max, level);
}

/**
 * The lines of an affix as tooltips show them, to reword. Its code makes them from its value, so what is
 * edited is what they say for the level that is shown.
 */
export function createLineEditors(workshop: Workshop, about: Subject): Part {
    const element = make('div', { className: 'lines' });
    let shapes = '';
    let rows: { line: string; field: HTMLTextAreaElement; was: HTMLElement }[] = [];

    const findEdit = (line: string) => {
        const wanted: Change = { type: 'text', about, from: line, to: '', value: 0, level: 0 };
        const change = workshop.draft.find(getChangeKey(wanted))?.change;
        return change?.type === 'text' ? change : undefined;
    };
    const build = (lines: readonly string[]) => {
        rows = lines.map((line, index) => {
            const field = make('textarea', {
                rows: 2,
                name: 'line',
                ariaLabel: `Line ${index + 1}`,
            });
            const was = make('div', { className: 'was' });
            const row = { line, field, was };
            field.oninput = () => {
                const affix = findShown(workshop, about) as AffixDef | undefined;
                const { level } = workshop.address;
                const value = affix && getTopValue(affix, level);
                if (value === undefined) return;
                const to = field.value;
                workshop.draft.set({ type: 'text', about, from: row.line, to, value, level });
            };
            return row;
        });
        fill(
            element,
            ...rows.map(({ field, was }, index) =>
                make(
                    'div',
                    { className: 'field' },
                    make('span', { className: 'caption' }, index === 0 ? 'Reads as' : ''),
                    make('div', { className: 'control' }, field),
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
            // A new one has a template of its own.
            const lines =
                value === undefined || findAdded(workshop, about)
                    ? []
                    : listLinesOf(getContentOf(workshop, about), about.id, value, level).map(
                          ({ text }) => text,
                      );
            const now = JSON.stringify(lines.map(getLineShape));
            if (now !== shapes) build(lines);
            shapes = now;
            for (const [index, row] of rows.entries()) {
                row.line = lines[index] ?? '';
                const edit = findEdit(row.line);
                const text = (edit && retellLine(edit, row.line)) ?? row.line;
                if (document.activeElement !== row.field && row.field.value !== text)
                    row.field.value = text;
                row.field.closest('.field')?.toggleAttribute('data-edited', edit !== undefined);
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
                        make('span', {}, `was “${row.line}”`),
                    );
                else fill(row.was);
            }
        },
    };
}
