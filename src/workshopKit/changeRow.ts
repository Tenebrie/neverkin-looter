import { make, makeButton } from './pageParts.ts';

/** A change in a draft, as it is listed: what it is about, what it does, and the way to take it back. */
export function makeChangeRow({
    about,
    title,
    before,
    after,
    state,
    key,
    onUndo,
}: {
    about: { name: string; href?: string };
    /** What of that it changes. */
    title: string;
    before?: string;
    after: string;
    /** Whatever else there is to know, such as that it was sent. */
    state?: string | undefined;
    /** What tells it apart from others, for the focus to stay with it. */
    key: string;
    onUndo: () => void;
}): HTMLElement {
    const { name, href } = about;
    return make(
        'div',
        { className: 'change' },
        href === undefined ? make('span', {}, name) : make('a', { href }, name),
        make('span', { className: 'title' }, title),
        make(
            'span',
            { className: 'texts' },
            before !== undefined && make('del', {}, before),
            make('ins', {}, after),
            state !== undefined && make('em', {}, state),
        ),
        makeButton('Undo', onUndo, {
            ...{ className: 'quiet', ariaLabel: `Undo ${title} of ${name}` },
            dataset: { key: `undo ${key}` },
        }),
    );
}
