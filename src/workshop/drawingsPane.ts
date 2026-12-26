import { getItemPictureUrl } from '../client/itemPictures.ts';
import type { Drawing, DrawingVerdict, Subject } from '../net/workshopChanges.ts';
import type { ItemDef } from '../sim/items.ts';
import { getChangeKey } from './draft.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make } from '../workshopKit/pageParts.ts';
import type { Workshop } from './workshopState.ts';
import { findShown } from './workshopState.ts';

const VERDICTS: Readonly<Record<Exclude<DrawingVerdict, 'comment'>, string>> = {
    choose: 'Use this',
    reject: 'Reject',
};

/** One picture that was drawn, and what to do with it. */
function createDrawing(workshop: Workshop, about: Subject, drawing: Drawing): Part {
    const { run, file, style, seed } = drawing;
    const start = { type: 'drawing', about, run, file, verdict: 'comment', note: '' } as const;
    const key = getChangeKey(start);
    const read = () => {
        const change = workshop.draft.find(key)?.change;
        return change?.type === 'drawing' ? change : start;
    };
    const image = make('img', { alt: `Drawing ${seed}` });
    workshop
        .ask({ type: 'getDrawing', run, file })
        .then(({ image: url }) => {
            if (url !== null) image.src = url;
        })
        .catch(() => (image.alt = 'It couldn’t be loaded'));
    const comment = make('input', { type: 'text', placeholder: 'Comment', ariaLabel: 'Comment' });
    comment.oninput = () => workshop.draft.set({ ...read(), note: comment.value });
    const buttons = (['choose', 'reject'] as const).map((verdict) => ({
        verdict,
        button: make(
            'button',
            {
                type: 'button',
                onclick() {
                    workshop.draft.settle();
                    const now = read();
                    const isTaken = now.verdict === verdict;
                    workshop.draft.set({ ...now, verdict: isTaken ? 'comment' : verdict });
                },
            },
            VERDICTS[verdict],
        ),
    }));
    const element = make(
        'figure',
        { className: 'drawing' },
        image,
        make('figcaption', {}, `${style} ${seed} · ${run.slice(0, 10)}`),
        make('div', { className: 'choices' }, ...buttons.map(({ button }) => button)),
        comment,
    );
    return {
        element,
        refresh() {
            const { verdict, note } = read();
            element.dataset.verdict = verdict;
            for (const { verdict: own, button } of buttons)
                button.setAttribute('aria-pressed', `${own === verdict}`);
            if (document.activeElement !== comment && comment.value !== note) comment.value = note;
        },
    };
}

/** The picture that an item has, a way to ask for another, and all that were drawn of it. */
export function createDrawingsPane(workshop: Workshop, about: Subject): Part {
    const current = make('div', { className: 'current' });
    const wish = make('textarea', {
        ...{ rows: 3, name: 'picture', ariaLabel: 'What the new picture should be like' },
        placeholder: 'What should be different',
    });
    const askKey = getChangeKey({ type: 'picture', about, note: '' });
    const findAsked = () => {
        const change = workshop.draft.find(askKey)?.change;
        return change?.type === 'picture' ? change : undefined;
    };
    const asks = make('input', { type: 'checkbox', name: 'newPicture' });
    asks.onchange = () => {
        workshop.draft.settle();
        if (asks.checked) workshop.draft.set({ type: 'picture', about, note: wish.value });
        else workshop.draft.remove(askKey);
    };
    wish.oninput = () => workshop.draft.set({ type: 'picture', about, note: wish.value });
    const list = make('div', { className: 'drawings' }, 'Looking for drawings…');
    let drawings: Part[] = [];
    workshop
        .ask({ type: 'listDrawings', item: about.id })
        .then(({ drawings: found }) => {
            drawings = found.map((drawing) => createDrawing(workshop, about, drawing));
            for (const drawing of drawings) drawing.refresh();
            const none = 'Nothing has been drawn of it yet.';
            fill(list, ...(found.length > 0 ? drawings.map((part) => part.element) : [none]));
        })
        .catch((error: unknown) => fill(list, `No drawings: ${(error as Error).message}.`));
    const element = make(
        'div',
        { className: 'pictures' },
        make(
            'div',
            { className: 'asking' },
            current,
            make(
                'div',
                { className: 'control' },
                make('label', {}, asks, 'Ask for a new picture'),
                wish,
            ),
        ),
        list,
    );
    return {
        element,
        refresh() {
            const def = findShown(workshop, about) as ItemDef | undefined;
            const url = def && getItemPictureUrl(about.id, def);
            if (current.dataset.url !== `${url}`)
                fill(
                    current,
                    url ? make('img', { src: url, alt: 'Its picture now' }) : 'It has no picture',
                );
            current.dataset.url = `${url}`;
            const asked = findAsked();
            asks.checked = asked !== undefined;
            if (document.activeElement !== wish) wish.value = asked?.note ?? '';
            for (const drawing of drawings) drawing.refresh();
        },
    };
}
