import type { SoundChange } from '../net/soundChanges.ts';
import { describeSoundChange } from '../net/soundChanges.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make } from '../workshopKit/pageParts.ts';
import type { Library } from './libraryState.ts';
import { getCueTitle } from './libraryState.ts';
import { getChangeKey, isDone, toLatest } from './soundDraft.ts';

/** What is still to be sent: what wasn't, unless the game has it already. */
const listUnsent = ({ base, draft, pile }: Library): SoundChange[] =>
    draft
        .list()
        .filter(
            ({ change, sentIn }) =>
                // What is said about spare sounds goes by itself, see `spareTeller.ts`.
                change.type !== 'pile' && sentIn === undefined && !isDone(base, change, pile),
        )
        .map(({ change }) => change);

/** Everything in the draft, each to take back by itself, and the way to send it. */
export function createDraftChanges(
    library: Library,
    send: (note: string, changes: readonly SoundChange[]) => Promise<string>,
): Part {
    const { draft, base, pile } = library;
    const note = make('textarea', {
        ...{ rows: 2, name: 'about', ariaLabel: 'What this is about' },
        placeholder: 'What this is about. Its first words name the folder.',
    });
    const submit = make('button', { type: 'submit' });
    const answer = make('p', { className: 'answer', attributes: { role: 'status' } });
    const form = make('form', { className: 'send' }, note, submit, answer);
    const list = make('div', { className: 'changes' });
    const element = make('section', {}, form, list);

    form.onsubmit = (event) => {
        event.preventDefault();
        const changes = listUnsent(library);
        if (changes.length === 0) return;
        submit.disabled = true;
        const latest = changes.map((change) => toLatest(base, change));
        send(note.value, latest)
            .then((name) => {
                answer.textContent = `Sent: logs/sounds/${name}`;
                note.value = '';
                draft.markSent(changes, name);
            })
            // The draft stays as it is, so nothing is lost.
            .catch((error: unknown) => {
                answer.textContent = `Not sent: ${(error as Error).message}.`;
            })
            .finally(() => (submit.disabled = listUnsent(library).length === 0));
    };

    const makeEntry = ({ change, sentIn }: { change: SoundChange; sentIn?: string }) => {
        const { about, title, before, after } = describeSoundChange(toLatest(base, change));
        const name = change.type === 'setting' ? getCueTitle(about) : about;
        const state = isDone(base, change, pile)
            ? change.type === 'pile'
                ? 'No longer on the pile'
                : 'The game has this now'
            : sentIn !== undefined && `Sent as ${sentIn}`;
        const [cue = library.chosen] = change.type === 'cues' ? change.to : [change.cue];
        return make(
            'div',
            { className: 'change' },
            make('a', { href: `#${cue}` }, name),
            make('span', { className: 'title' }, title),
            make(
                'span',
                { className: 'texts' },
                make('del', {}, before),
                make('ins', {}, after),
                state && make('em', {}, state),
            ),
            make(
                'button',
                {
                    ...{ type: 'button', className: 'quiet' },
                    dataset: { key: `undo ${getChangeKey(change)}` },
                    ariaLabel: `Undo ${title} of ${name}`,
                    onclick: () => draft.remove(getChangeKey(change)),
                },
                'Undo',
            ),
        );
    };

    return {
        element,
        refresh() {
            const entries = draft.list();
            const count = listUnsent(library).length;
            submit.textContent = count === 0 ? 'Nothing to send' : `Send ${count}`;
            submit.disabled = count === 0;
            fill(
                list,
                ...entries.map(makeEntry),
                entries.length > 0
                    ? make(
                          'button',
                          {
                              type: 'button',
                              onclick: () =>
                                  draft.remove(
                                      ...entries.map(({ change }) => getChangeKey(change)),
                                  ),
                          },
                          'Undo all',
                      )
                    : make(
                          'p',
                          { className: 'empty' },
                          'Whatever you change is heard here at once, and listed here until you send it. What you say about new and spare sounds is sent by itself.',
                      ),
            );
        },
    };
}
