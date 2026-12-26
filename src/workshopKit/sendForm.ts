import { make } from './pageParts.ts';

/** What a draft of changes is about, to write down, and the way to send it. */
export function createSendForm<Change>({
    folder,
    listUnsent,
    send,
    onSent,
}: {
    /** Where the server keeps what is sent, such as `logs/rooms`. */
    folder: string;
    /** What is still to be sent. */
    listUnsent: () => readonly Change[];
    /** Resolves with the name that the server kept it under, or null if it couldn't. */
    send: (note: string, changes: readonly Change[]) => Promise<{ name: string | null }>;
    onSent: (changes: readonly Change[], name: string) => void;
}) {
    const note = make('textarea', {
        ...{ rows: 3, name: 'about', ariaLabel: 'What this is about' },
        placeholder: 'What this is about. Its first words name the folder.',
    });
    const submit = make('button', { type: 'submit' });
    const answer = make('p', { className: 'answer', attributes: { role: 'status' } });
    const element = make('form', { className: 'send' }, note, submit, answer);
    let isSending = false;

    const refresh = () => {
        const count = listUnsent().length;
        submit.textContent = count === 0 ? 'Nothing to send' : `Send ${count}`;
        submit.disabled = isSending || count === 0;
    };
    const sendAll = async () => {
        const changes = listUnsent();
        if (isSending || changes.length === 0) return;
        isSending = true;
        refresh();
        try {
            const { name } = await send(note.value, changes);
            if (name === null) throw new Error('The server couldn’t write the files');
            answer.textContent = `Sent: ${folder}/${name}`;
            note.value = '';
            onSent(changes, name);
        } catch (error) {
            // The draft stays as it is, so nothing is lost.
            answer.textContent = `Not sent: ${(error as Error).message}.`;
        } finally {
            isSending = false;
            refresh();
        }
    };
    element.addEventListener('submit', (event) => {
        event.preventDefault();
        void sendAll();
    });
    note.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) element.requestSubmit();
    });
    return {
        ...{ element, note, refresh },
        /** Forgets how it went last time. */
        forgetAnswer(): void {
            answer.textContent = '';
        },
    };
}
