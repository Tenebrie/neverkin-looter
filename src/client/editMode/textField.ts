import { create, VALUE_SELECTOR } from '../elements.ts';
import type { PageText } from './pageTexts.ts';
import type { Piece } from './wording.ts';

// Rewriting a text in place: a copy of it that can be typed into lies exactly over it, because its panel
// may write it again at any time.

const TEXT_STYLES = [
    'font-family',
    'font-size',
    'font-weight',
    'font-style',
    'font-variant-numeric',
    'letter-spacing',
    'line-height',
    'text-transform',
    'color',
];
const ICON_STYLES = ['width', 'height', 'fill', 'margin-left', 'margin-right', 'vertical-align'];

const copyStyles = (from: Element, to: HTMLElement | SVGElement, names: readonly string[]) => {
    const style = getComputedStyle(from);
    for (const name of names) to.style.setProperty(name, style.getPropertyValue(name));
};

/** How far the field reaches around the text, in pixels, as in index.html. */
const PADDING = 4;
/** What a text of one line may grow to before it wraps, in pixels. */
const WIDEST = 420;

const VALUES = '.fixed';

/** Fills `to` with a copy of a text as it reads now, with its values marked as fixed. */
function copyText(from: Element, to: HTMLElement, pieces: ReadonlyMap<Node, readonly Piece[]>) {
    for (const node of from.childNodes) {
        const own = pieces.get(node);
        if (node instanceof Text)
            for (const { text, isValue } of own ?? []) {
                if (!isValue) to.append(text);
                else {
                    const value = document.createElement('span');
                    value.className = 'fixed';
                    value.textContent = text;
                    to.append(value);
                }
            }
        else if (node instanceof SVGElement) {
            const icon = node.cloneNode(true) as SVGElement;
            icon.removeAttribute('class');
            copyStyles(node, icon, ICON_STYLES);
            to.append(icon);
        } else if (node instanceof HTMLElement && (own || node.matches('b, .keyword'))) {
            const copy = document.createElement('span');
            copyStyles(node, copy, TEXT_STYLES);
            if (own) copy.className = 'fixed';
            if (node.matches('.keyword')) copy.classList.add('linked');
            if (own && !node.matches(VALUE_SELECTOR)) copy.textContent = node.textContent;
            else if (own)
                for (const child of node.childNodes)
                    if (child instanceof SVGElement) copyText(node, copy, new Map());
                    else copy.append(child.cloneNode(true));
            else copyText(node, copy, pieces);
            to.append(copy);
        }
    }
}

const collectTextNodes = (root: Node): Text[] => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const found: Text[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) found.push(node as Text);
    return found;
};
const findValue = (node: Node): Element | null =>
    (node instanceof Element ? node : node.parentElement)?.closest(VALUES) ?? null;

/** The words in the field, as `Wording.runs`. */
function readRuns(field: HTMLElement): string[] {
    const runs = [''];
    let last: Element | null = null;
    for (const node of collectTextNodes(field)) {
        const value = findValue(node);
        if (value) {
            if (value !== last) runs.push('');
            last = value;
        } else runs.push(`${runs.pop() ?? ''}${node.data.replace(/\s/g, ' ')}`);
    }
    return runs;
}

const isBefore = (node: Node, other: Node) =>
    (node.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

function placeCaret(node: Node, offset: number) {
    getSelection()?.setBaseAndExtent(node, offset, node, offset);
}

/** Puts words beside a value, never into it, and the caret after them. */
function insertBeside(field: HTMLElement, value: Element, text: string, isBefore: boolean) {
    // Out of what only makes the value bold.
    let outer = value;
    const isAtEdge = (one: Element) =>
        one === (isBefore ? one.parentElement?.firstChild : one.parentElement?.lastChild);
    while (outer.parentElement && outer.parentElement !== field && isAtEdge(outer))
        outer = outer.parentElement;
    let neighbour = isBefore ? outer.previousSibling : outer.nextSibling;
    if (!(neighbour instanceof Text)) {
        neighbour = document.createTextNode('');
        if (isBefore) outer.before(neighbour);
        else outer.after(neighbour);
    }
    const words = neighbour as Text;
    const at = isBefore ? words.length : 0;
    words.insertData(at, text);
    placeCaret(words, at + text.length);
}

/** Replaces the words in a range, and leaves the values in it where they are. */
function replaceWords(field: HTMLElement, range: StaticRange, text: string) {
    const { startContainer, startOffset, endContainer, endOffset } = range;
    const live = document.createRange();
    live.setStart(startContainer, startOffset);
    live.setEnd(endContainer, endOffset);
    const inside = collectTextNodes(field).filter(
        (node) => !findValue(node) && live.intersectsNode(node),
    );
    const value = findValue(startContainer);
    const isAtStart = value !== null && startContainer instanceof Text && startOffset === 0;
    for (const node of inside) {
        const from = node === startContainer ? startOffset : 0;
        const until = node === endContainer ? endOffset : node.length;
        node.deleteData(from, until - from);
    }
    // Values that lose all words between them keep a space, so that they stay apart.
    const touched = [...field.querySelectorAll(VALUES)].filter((one) => live.intersectsNode(one));
    touched.slice(1).forEach((after, index) => {
        const before = touched[index];
        const between = inside.filter(
            (node) => before && isBefore(before, node) && isBefore(node, after),
        );
        if (between.every(({ length }) => length === 0)) between[0]?.appendData(' ');
    });
    if (value) insertBeside(field, value, text, isAtStart);
    else if (startContainer instanceof Text) {
        startContainer.insertData(startOffset, text);
        placeCaret(startContainer, startOffset + text.length);
    } else {
        const added = document.createTextNode(text);
        const at = document.createRange();
        at.setStart(startContainer, startOffset);
        at.insertNode(added);
        placeCaret(added, text.length);
    }
}

export interface TextField {
    /** The words as typed so far, as `Wording.runs`. */
    read(): string[];
    remove(): void;
}

/**
 * Opens a field over a text, with the caret at `at` in the window. `pieces` are what the parts of the text say
 * now, and `box` is where it is.
 */
export function openTextField(
    host: HTMLElement,
    { element, parts }: PageText,
    pieces: readonly (readonly Piece[])[],
    box: DOMRect,
    at: { x: number; y: number },
): TextField {
    const field = create('rewording', host);
    field.contentEditable = 'true';
    field.spellcheck = false;
    field.setAttribute('role', 'textbox');
    field.setAttribute('aria-label', 'New words');
    copyStyles(element, field, [...TEXT_STYLES, 'text-align']);
    copyText(element, field, new Map(parts.map(({ node }, index) => [node, pieces[index] ?? []])));
    const { paddingLeft, paddingRight, textAlign } = getComputedStyle(element);
    const inner = element.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
    // More than one line keeps the width it wraps at.
    const isWrapped = box.height > parseFloat(getComputedStyle(element).fontSize) * 2.2;
    const width = isWrapped ? Math.max(inner, box.width) : box.width;
    const place = () => {
        // Centred text grows to both sides, and text at the right to the left.
        const own = field.getBoundingClientRect().width - 2 * PADDING;
        const spare = isWrapped ? own - box.width : own - width;
        const share = { center: 0.5, right: 1, end: 1 }[textAlign] ?? 0;
        const left = Math.min(box.left - spare * share, window.innerWidth - own - 3 * PADDING);
        field.style.left = `${Math.max(PADDING, left) - PADDING}px`;
    };
    // A little more, as a rounded width would wrap the last word.
    field.style.minWidth = `${Math.ceil(width) + 1}px`;
    field.style.maxWidth = `${isWrapped ? Math.ceil(width) + 1 : Math.max(WIDEST, Math.ceil(width) + 1)}px`;
    field.style.minHeight = `${box.height}px`;
    field.style.top = `${box.top - PADDING}px`;
    place();

    const listValues = () => [...field.querySelectorAll(VALUES)].map((value) => value.textContent);
    const values = listValues().join('\n');
    let good = [...field.childNodes].map((node) => node.cloneNode(true));
    field.addEventListener('beforeinput', (event) => {
        const { inputType } = event;
        // What is being composed, such as an accent, can't be stopped. It is checked afterwards.
        if (event.isComposing || inputType.startsWith('history')) return;
        const isInsert = inputType.startsWith('insert');
        const isBreak = inputType === 'insertParagraph' || inputType === 'insertLineBreak';
        const [range] = event.getTargetRanges();
        if (isBreak || !range || !(isInsert || inputType.startsWith('delete'))) {
            event.preventDefault();
            return;
        }
        const live = document.createRange();
        live.setStart(range.startContainer, range.startOffset);
        live.setEnd(range.endContainer, range.endOffset);
        const isAtValue = [...field.querySelectorAll(VALUES)].some((one) =>
            live.intersectsNode(one),
        );
        const isTyped = inputType === 'insertText' || !isInsert;
        // The browser does the rest, and can undo it.
        if (!isAtValue && isTyped && range.startContainer === range.endContainer) return;
        event.preventDefault();
        const text = event.data ?? event.dataTransfer?.getData('text/plain') ?? '';
        replaceWords(field, range, isInsert ? text.replace(/\s+/g, ' ') : '');
        field.dispatchEvent(new Event('input'));
    });
    field.addEventListener('input', () => {
        // Whatever got past that, the values stay.
        if (listValues().join('\n') === values)
            good = [...field.childNodes].map((node) => node.cloneNode(true));
        else {
            field.replaceChildren(...good.map((node) => node.cloneNode(true)));
            placeCaret(field, field.childNodes.length);
        }
        place();
    });

    field.focus();
    const caret = document.caretPositionFromPoint?.(at.x, at.y);
    if (caret && field.contains(caret.offsetNode)) placeCaret(caret.offsetNode, caret.offset);
    else placeCaret(field, field.childNodes.length);

    return { read: () => readRuns(field), remove: () => field.remove() };
}
