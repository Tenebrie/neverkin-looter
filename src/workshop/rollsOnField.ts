import { getTagName } from '../net/workshopChangeText.ts';
import type { RollsOnValue } from '../net/workshopChanges.ts';
import { canRollOn } from '../sim/affixes.ts';
import { getPlaces, listAffixes, listItems, listPlaces, toTitle } from './catalogue.ts';
import type { FieldOptions } from './fieldEditors.ts';
import { createFieldRow } from './fieldEditors.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make, makeChoices } from '../workshopKit/pageParts.ts';
import { groupTagsAt, toggleTag, withRule } from './tagCatalogue.ts';
import { findBefore, setField } from './workshopState.ts';

/** Where an affix rolls: the slots, and below them a row for each with the tags that it asks for there. */
export function createRollsOnField(options: Omit<FieldOptions, 'field'>): Part {
    const all = { ...options, field: 'rollsOn' };
    const { workshop, about } = options;
    const set = (to: RollsOnValue) => {
        workshop.draft.settle();
        setField(workshop, about, all.field, to);
    };
    const control = make('div', { className: 'control' });
    const rows = make('div', { className: 'tag-rows' });

    const makeTagRow = (slot: string, rollsOn: RollsOnValue) => {
        const { content } = workshop.drafted;
        const rule = rollsOn[slot];
        const groups = groupTagsAt(content, slot, rule);
        if (groups.length === 0) return undefined;
        const here = listItems(content).filter(([, def]) => getPlaces(def).includes(slot));
        const fitting = here.filter(([, def]) =>
            canRollOn({ rollsOn: { [slot]: rule ?? 'any' } }, def),
        ).length;
        const label = `${toTitle(slot)} tags`;
        const count = `${here.length} item${here.length === 1 ? '' : 's'}`;
        return make(
            'div',
            { className: 'field' },
            make('span', { className: 'caption' }, label),
            make(
                'div',
                { className: 'control tag-groups' },
                ...groups.map(({ title, tags }) =>
                    make(
                        'div',
                        { className: 'tag-group' },
                        make('span', { className: 'about' }, title),
                        makeChoices(
                            `${label}, ${title.toLowerCase()}`,
                            tags,
                            (tag) => rule !== undefined && rule !== 'any' && rule.includes(tag),
                            (tag) => set(withRule(rollsOn, slot, toggleTag(rule, tag))),
                            (tag) => getTagName(content, tag),
                        ),
                    ),
                ),
                make(
                    'p',
                    { className: 'help' },
                    rule === 'any'
                        ? `None chosen: any ${slot === 'weapon' ? 'weapon' : 'item there'}, which is ${count}.`
                        : `Any one of these is enough. ${fitting} of ${count} there fit${fitting === 1 ? 's' : ''}.`,
                ),
            ),
        );
    };

    const row = createFieldRow(all, control, (value) => {
        const rollsOn = (value ?? {}) as RollsOnValue;
        const { content } = workshop.drafted;
        const isOn = (slot: string) => Object.hasOwn(rollsOn, slot);
        // Whatever affixes roll on in the code, and wherever items are worn.
        const slots = new Set([
            ...listPlaces(content),
            ...listAffixes(workshop.base).flatMap(([, affix]) => Object.keys(affix.rollsOn)),
            ...Object.keys(rollsOn),
        ]);
        const toggleSlot = (slot: string) => {
            // Switched off by mistake and on again, it asks for what it did in the game.
            const before = findBefore(workshop, about, all.field)?.from as RollsOnValue | undefined;
            set(withRule(rollsOn, slot, isOn(slot) ? undefined : (before?.[slot] ?? 'any')));
        };
        fill(control, makeChoices('Rolls on', [...slots], isOn, toggleSlot, toTitle));
        fill(rows, ...[...slots].filter(isOn).map((slot) => makeTagRow(slot, rollsOn)));
    });
    return {
        element: make('div', { className: 'rolls-on' }, row.element, rows),
        refresh: () => row.refresh(),
    };
}
