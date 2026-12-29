import type { Change } from '../net/workshopChanges.ts';
import { toChange } from '../net/workshopChanges.ts';
import type { UpgradeEntries } from '../workshopKit/changeDraft.ts';
import { createChangeDraft } from '../workshopKit/changeDraft.ts';
import { isSameValue } from './definitionFields.ts';
import { isSameImplicit } from './implicitWords.ts';
import { getLineShape } from './lineWording.ts';

/** Where the browser keeps it, which tells other tabs apart that change it. */
export const STORED_AS = 'entailorment-workshop';

/** The same for changes that replace each other, such as two of the same field. */
export function getChangeKey(change: Change): string {
    const { type, about } = change;
    const subject = `${type} ${about.type} ${about.id}`;
    if (change.type === 'field') return `${subject} ${change.field}`;
    if (change.type === 'text') return `${subject} ${getLineShape(change.from)}`;
    if (change.type === 'drawing') return `${subject} ${change.run} ${change.file}`;
    if (change.type === 'implicit') return `${subject} ${change.on ?? ''}`;
    return subject;
}

/** Whether it asks for nothing, such as a field that is again as it was. */
function isIdle(change: Change): boolean {
    if (change.type === 'field') return isSameValue(change.from, change.to);
    if (change.type === 'implicit') return isSameImplicit(change.from, change.to);
    if (change.type === 'note') return change.note.trim() === '';
    return change.type === 'drawing' && change.verdict === 'comment' && change.note.trim() === '';
}

/** Every change made in the workshop, see `createChangeDraft`. */
export const createDraft = (
    storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
    onChange?: () => void,
    upgrade?: UpgradeEntries,
) =>
    createChangeDraft(
        { storedAs: STORED_AS, toChange, getKey: getChangeKey, isIdle },
        ...([storage, onChange, upgrade] as const),
    );

export type Draft = ReturnType<typeof createDraft>;
