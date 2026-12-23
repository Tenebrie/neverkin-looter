import { create, markAsPrivate } from '../elements.ts';

/** From what the note is about, and from the edges of the window, in pixels. */
const GAP = 8;

export interface NoteBox {
    read(): string;
    remove(): void;
}

/** Opens a small box beside an element, to write a note about it. */
export function openNoteBox(host: HTMLElement, note: string, beside: DOMRect): NoteBox {
    const box = create('note-box', host);
    create('title', box, 'Note');
    const field = document.createElement('input');
    markAsPrivate(field);
    field.type = 'text';
    field.placeholder = 'What should change?';
    field.spellcheck = false;
    field.value = note;
    box.append(field);
    create('keys', box, note === '' ? 'Enter pins it · Esc cancels' : 'Empty removes it');
    const { width, height } = box.getBoundingClientRect();
    const right = beside.right + GAP;
    const left = right + width + GAP <= window.innerWidth ? right : beside.left - GAP - width;
    const top = Math.min(beside.top, window.innerHeight - height - GAP);
    box.style.left = `${Math.max(GAP, left)}px`;
    box.style.top = `${Math.max(GAP, top)}px`;
    field.focus();
    field.select();
    return { read: () => field.value.trim(), remove: () => box.remove() };
}
