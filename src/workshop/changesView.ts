import { describeChange } from '../net/workshopChangeText.ts';
import type { Change, DraftEntry } from '../net/workshopChanges.ts';
import { isOwnFamily } from './affixFamilies.ts';
import type { ChangeState } from './applyDraft.ts';
import { findOutfitById } from './catalogue.ts';
import { findDef, readField } from './definitionFields.ts';
import { getChangeKey } from './draft.ts';
import { readImplicit } from './implicitWords.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make } from '../workshopKit/pageParts.ts';
import { linkTo } from './subjectParts.ts';
import type { Workshop } from './workshopState.ts';
import { getNames, getTitle } from './workshopState.ts';

const STATES: Readonly<Record<ChangeState, string>> = {
    open: '',
    done: 'The game has this now',
    moved: 'The game has changed here since',
    gone: 'What this is about is gone, so it does nothing',
};

/** What is still to be sent: what wasn't, unless the game has it already or lacks what it is about. */
export const listUnsent = ({ draft, drafted }: Workshop): Change[] =>
    draft
        .list()
        .filter(({ sentIn }) => sentIn === undefined)
        .map(({ change }) => change)
        .filter((change) => {
            const state = drafted.states.get(getChangeKey(change));
            return state !== 'done' && state !== 'gone';
        });

/** A change as it came out: in the family that was found for it, and without empty lines at its end. */
function toFinished({ drafted }: Workshop, change: Change): Change {
    const { affixes = {} } = drafted.content;
    const family = affixes[change.about.id]?.family;
    const named = family === undefined || isOwnFamily(family) ? undefined : family;
    if (change.type === 'field') {
        const isFamily = change.field === 'family' && named !== undefined;
        return isFamily ? { ...change, to: named } : change;
    }
    if (change.type === 'text') return { ...change, text: change.text.trimEnd() };
    if (change.type === 'implicit')
        return { ...change, to: { ...change.to, text: change.to.text.trim() } };
    if (change.type !== 'add' || change.about.type !== 'affix') return change;
    return {
        ...change,
        ...(change.text !== undefined && { text: change.text.trimEnd() }),
        fields: { ...change.fields, ...(named !== undefined && { family: named }) },
    };
}

/** The same as it is sent: from what the game has now, which may have moved on since it was made. */
function toLatest(workshop: Workshop, change: Change): Change {
    const finished = toFinished(workshop, change);
    if (finished.type === 'implicit') {
        const outfit = findOutfitById(finished.about.id);
        return outfit ? { ...finished, from: readImplicit(workshop.base, outfit) } : finished;
    }
    const def = finished.type === 'field' ? findDef(workshop.base, finished.about) : undefined;
    return finished.type === 'field' && def
        ? { ...finished, from: readField(def, finished.field) }
        : finished;
}

/** Everything in the draft, each to take back by itself, and the way to send it. */
export function createChangesView(workshop: Workshop): Part {
    const note = make('textarea', {
        ...{ rows: 3, name: 'about', ariaLabel: 'What this is about' },
        placeholder: 'What this is about. Its first words name the folder.',
    });
    const send = make('button', { type: 'submit' }, 'Send');
    const answer = make('p', { className: 'answer', attributes: { role: 'status' } });
    const form = make('form', { className: 'send' }, note, send, answer);
    const list = make('div', { className: 'changes' });
    const element = make('main', { className: 'changes-view' }, form, list);

    const submit = async () => {
        const changes = listUnsent(workshop);
        if (changes.length === 0) return;
        send.disabled = true;
        try {
            const { name } = await workshop.ask({
                type: 'send',
                note: note.value,
                changes: changes.map((change) => toLatest(workshop, change)),
            });
            if (name === null) throw new Error('The server couldn’t write the files');
            answer.textContent = `Sent: logs/workshop/${name}`;
            note.value = '';
            workshop.draft.markSent(changes, name);
        } catch (error) {
            // The draft stays as it is, so nothing is lost.
            answer.textContent = `Not sent: ${(error as Error).message}.`;
        } finally {
            send.disabled = listUnsent(workshop).length === 0;
        }
    };
    form.onsubmit = (event) => {
        event.preventDefault();
        void submit();
    };
    note.onkeydown = (event) => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) form.requestSubmit();
    };

    const makeEntry = ({ change }: DraftEntry) => {
        const key = getChangeKey(change);
        const { title, before, after } = describeChange(
            toFinished(workshop, change),
            getNames(workshop),
        );
        const state = workshop.drafted.states.get(key) ?? 'open';
        return make(
            'div',
            { className: 'change', dataset: { state } },
            make(
                'a',
                { className: 'row name', href: linkTo(workshop, change.about), dataset: { key } },
                getTitle(workshop, change.about),
            ),
            make('span', { className: 'title' }, title),
            make(
                'span',
                { className: 'texts' },
                before !== undefined && make('del', {}, before),
                after !== undefined && make('ins', {}, after),
                STATES[state] && make('em', {}, STATES[state]),
            ),
            make(
                'button',
                {
                    ...{ type: 'button', className: 'quiet' },
                    dataset: { key: `undo ${key}` },
                    ariaLabel: `Undo ${title} of ${getTitle(workshop, change.about)}`,
                    onclick: () => workshop.draft.remove(key),
                },
                'Undo',
            ),
        );
    };
    return {
        element,
        refresh() {
            const entries = workshop.draft.list();
            const { states } = workshop.drafted;
            const count = listUnsent(workshop).length;
            send.textContent = count === 0 ? 'Nothing to send' : `Send ${count}`;
            send.disabled = count === 0;
            const done = entries
                .map(({ change }) => getChangeKey(change))
                .filter((key) => states.get(key) === 'done');
            const groups = Map.groupBy(entries, ({ sentIn }) => sentIn);
            fill(
                list,
                done.length > 0 &&
                    make(
                        'p',
                        {},
                        make(
                            'button',
                            { type: 'button', onclick: () => workshop.draft.remove(...done) },
                            `Clear ${done.length} that the game has now`,
                        ),
                    ),
                ...[...groups]
                    .sort(([a], [b]) =>
                        a === undefined ? -1 : b === undefined ? 1 : b.localeCompare(a),
                    )
                    .map(([sentIn, some]) =>
                        make(
                            'section',
                            {},
                            make(
                                'h2',
                                {},
                                sentIn === undefined ? 'Not sent yet' : `Sent as ${sentIn}`,
                            ),
                            ...some.map(makeEntry),
                        ),
                    ),
                entries.length === 0 &&
                    make(
                        'p',
                        { className: 'empty' },
                        'Whatever you edit is listed here until you send it.',
                    ),
            );
        },
    };
}
