import { getTagName } from '../net/workshopChangeText.ts';
import type { AltersValue } from '../net/workshopChanges.ts';
import type { DamageType } from '../sim/stats.ts';
import type { FieldOptions } from './fieldEditors.ts';
import { createFieldRow } from './fieldEditors.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make, makeChoices } from '../workshopKit/pageParts.ts';
import { listDamageTypes, listOwnTags } from './tagCatalogue.ts';
import { setField } from './workshopState.ts';

/** With at least one of the two, or nothing, which is how a definition says that it alters nothing. */
function toAlters(tags: readonly string[], weakType: DamageType | undefined): AltersValue | null {
    const [first, ...others] = tags;
    if (first !== undefined)
        return { tags: [first, ...others], ...(weakType !== undefined && { weakType }) };
    return weakType === undefined ? null : { weakType };
}

/** What an affix changes about the item that it is on: tags that it gives it, and what a weapon deals. */
export function createAltersField(options: Omit<FieldOptions, 'field'>): Part {
    const all = { ...options, field: 'alters' };
    const { workshop, about } = options;
    const control = make('div', { className: 'control tag-groups' });
    return createFieldRow(all, control, (value) => {
        const { content } = workshop.drafted;
        const { tags = [], weakType } = (value ?? {}) as Partial<AltersValue>;
        const set = (next: AltersValue | null) => {
            workshop.draft.settle();
            setField(workshop, about, all.field, next);
        };
        const makeGroup = (title: string, choices: HTMLElement) =>
            make(
                'div',
                { className: 'tag-group' },
                make('span', { className: 'about' }, title),
                choices,
            );
        fill(
            control,
            makeGroup(
                'Gives it the tag',
                makeChoices(
                    'Gives it the tag',
                    // One that was removed since is here to be taken off.
                    [...new Set([...listOwnTags(content), ...tags])],
                    (one) => tags.some((tag) => tag === one),
                    (one) =>
                        set(
                            toAlters(
                                tags.some((tag) => tag === one)
                                    ? tags.filter((tag) => tag !== one)
                                    : [...tags, one],
                                weakType,
                            ),
                        ),
                    (one) => getTagName(content, one),
                ),
            ),
            makeGroup(
                'Weapon deals',
                makeChoices(
                    'Weapon deals',
                    listDamageTypes(content),
                    (one) => one === weakType,
                    (one) => set(toAlters(tags, one === weakType ? undefined : one)),
                    (one) => getTagName(content, one),
                ),
            ),
            value !== null &&
                make(
                    'p',
                    { className: 'help' },
                    'It rolls before the others, which can then ask for what the item is with it.',
                ),
        );
    });
}
