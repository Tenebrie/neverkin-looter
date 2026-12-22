import { TOOL_SELECTOR, VALUE_SELECTOR } from '../elements.ts';
import type { Content, TextPart, Wording } from './wording.ts';
import { groupPieces, hasWords, isEmptied, readWording, reword } from './wording.ts';

// Texts as they are on the page, whichever panel shows them. A text is everything an element says
// itself, with the keywords, bold numbers and icons among its words, but without the elements in it
// that are texts of their own.

// An edited text keeps what its panel wrote, out of sight, with the new text before it. So the panel
// can go on changing it, and its values can be anywhere in the new text.

/** The new text, within the element of the old one. */
const NEW_TEXT = '[data-new-text]';
/** Part of the text around it. */
const INLINE = `b, kbd, .keyword, .inline-icon, ${VALUE_SELECTOR}, ${NEW_TEXT}`;
/** Says nothing that could be read. */
const SILENT = 'svg, img, canvas, input, style, script';
const LOCKED = `kbd, ${VALUE_SELECTOR}`;

/** A part of a text, with where it is on the page. */
export interface PagePart extends TextPart {
    node: Text | HTMLElement;
}

export interface PageText extends Wording {
    element: HTMLElement;
    /** What its panel wrote, whether or not it was edited. */
    parts: PagePart[];
    /** What can be seen of it. */
    shown: Node[];
}

/** The element whose text this is part of. */
export function findTextElement(node: Node): HTMLElement | undefined {
    let element = node instanceof Element ? node : node.parentElement;
    while (element && (element.matches(INLINE) || !(element instanceof HTMLElement)))
        element = element.parentElement;
    return element instanceof HTMLElement ? element : undefined;
}

/** Around everything a text says, or around its element if that is nothing. */
export function measureText({ element, shown }: Pick<PageText, 'element' | 'shown'>): DOMRect {
    const range = document.createRange();
    const boxes = shown.flatMap((node) => {
        range.selectNode(node);
        return [...range.getClientRects()].filter(({ width, height }) => width > 0 && height > 0);
    });
    if (boxes.length === 0) return element.getBoundingClientRect();
    const left = Math.min(...boxes.map((box) => box.left));
    const top = Math.min(...boxes.map((box) => box.top));
    const right = Math.max(...boxes.map((box) => box.right));
    const bottom = Math.max(...boxes.map((box) => box.bottom));
    return new DOMRect(left, top, right - left, bottom - top);
}

/** An element like the one that a part is in, for new words to go in. */
function copyElements(node: Node, element: HTMLElement): { outer: Node; inner: Node } | undefined {
    const inner = node.parentElement?.cloneNode(false);
    if (!inner || !node.parentElement || node.parentElement === element) return undefined;
    let outer = inner;
    for (let at = node.parentElement.parentElement; at && at !== element; at = at.parentElement) {
        const around = at.cloneNode(false);
        around.appendChild(outer);
        outer = around;
    }
    return { outer, inner };
}

/** Adds text, with its line breaks. */
function appendLines(parent: Node, text: string): void {
    text.split('\n').forEach((line, index) => {
        if (index > 0) parent.appendChild(document.createElement('br'));
        if (line !== '') parent.appendChild(document.createTextNode(line));
    });
}

/**
 * Shows edited texts in place of those that the panels write, which know nothing of it. While there
 * are any, a text that is written again is edited again before the browser draws it. `getContent` has
 * what a text says instead, by its key.
 */
export function createPageTexts(getContent: (key: string) => Content | undefined) {
    /** What the panels wrote in nodes that are empty now. */
    const originals = new WeakMap<Text, string>();
    // Written again by its panel, it isn't empty.
    const readOriginal = (node: Text) => node.data || (originals.get(node) ?? '');

    const collectParts = (parent: Element, isMarked: boolean): PagePart[] =>
        [...parent.childNodes].flatMap((node): PagePart[] => {
            if (node instanceof Text) return [{ node, text: readOriginal(node), isMarked }];
            if (!(node instanceof HTMLElement) || node.matches(`${SILENT}, ${NEW_TEXT}`)) return [];
            if (node.matches(LOCKED)) return [{ node, text: node.textContent, isValue: true }];
            return node.matches(INLINE) ? collectParts(node, true) : [];
        });

    const read = (element: HTMLElement): PageText => {
        const parts = collectParts(element, false);
        const isEdited = element.dataset.edited !== undefined;
        const shown = isEdited
            ? [...(element.querySelector(`:scope > ${NEW_TEXT}`)?.childNodes ?? [])]
            : parts.map(({ node }) => node);
        return { element, parts, shown, ...readWording(parts) };
    };

    /** Shows what the panel wrote. */
    const restore = (element: HTMLElement) => {
        delete element.dataset.edited;
        for (const node of [...element.childNodes])
            if (node instanceof Text) {
                const original = readOriginal(node);
                originals.delete(node);
                if (node.data !== original) node.data = original;
            } else if (node instanceof HTMLElement) {
                if (node.matches(NEW_TEXT)) node.remove();
                else delete node.dataset.away;
            }
    };

    const buildNewText = ({ element, parts }: PageText, content: Content): HTMLElement => {
        const written = document.createElement('span');
        written.dataset.newText = '';
        for (const { part, pieces } of groupPieces(parts, reword(parts, content))) {
            const own = part === undefined ? undefined : parts[part];
            const text = pieces.map((piece) => piece.text).join('');
            if (own?.isValue) {
                written.append(own.node.cloneNode(true));
                continue;
            }
            const copy = own && copyElements(own.node, element);
            appendLines(copy?.inner ?? written, text);
            if (copy) written.append(copy.outer);
        }
        return written;
    };

    const update = (element: HTMLElement) => {
        const isEdited = element.dataset.edited !== undefined;
        const text = read(element);
        const content = hasWords(text) ? getContent(text.key) : undefined;
        if (isEdited) restore(element);
        if (!content) return;
        const isGone = isEmptied(content);
        const written = isGone ? undefined : buildNewText(text, content);
        const own = new Set(
            text.parts.map(({ node }) => {
                let at: Node = node;
                while (at.parentNode && at.parentNode !== element) at = at.parentNode;
                return at;
            }),
        );
        const [first] = own;
        if (written) element.insertBefore(written, first ?? null);
        for (const node of own)
            if (node instanceof Text) {
                originals.set(node, node.data);
                node.data = '';
            } else if (node instanceof HTMLElement) node.dataset.away = '';
        // Without the space it took, unless it holds something else, or its place in a grid.
        const holdsMore = [...element.children].some((child) => !own.has(child));
        const isCell =
            isGone &&
            element.parentElement !== null &&
            getComputedStyle(element.parentElement).display.includes('grid');
        element.dataset.edited = isGone && !holdsMore && !isCell ? 'removed' : '';
    };

    /** Every element with a text of its own, from here on down. */
    const findAll = (root: Node): Set<HTMLElement> => {
        const found = new Set<HTMLElement>();
        const add = (node: Node) => {
            const element = findTextElement(node);
            if (element && element.closest(TOOL_SELECTOR) === null) found.add(element);
        };
        if (root instanceof Text) add(root);
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) add(node);
        return found;
    };

    const observer = new MutationObserver((records) => {
        const changed = new Set<HTMLElement>();
        for (const { type, target, addedNodes } of records) {
            const nodes = type === 'characterData' ? [target] : [...addedNodes];
            for (const node of nodes)
                if (node.isConnected) for (const element of findAll(node)) changed.add(element);
            // Without some of its nodes, a text may be another one.
            const element = type === 'childList' ? findTextElement(target) : undefined;
            if (element?.isConnected && element.closest(TOOL_SELECTOR) === null)
                changed.add(element);
        }
        changed.forEach(update);
        // Those are our own.
        observer.takeRecords();
    });
    const updateAll = () => {
        findAll(document.body).forEach(update);
        observer.takeRecords();
    };

    return {
        read,
        /** Every text on the page with words in it. */
        list: (): PageText[] => [...findAll(document.body)].map(read).filter(hasWords),
        /** Shows the edits as they are now, and from now on if there are any. */
        refresh(hasEdits: boolean): void {
            observer.disconnect();
            updateAll();
            if (hasEdits)
                observer.observe(document.body, {
                    childList: true,
                    characterData: true,
                    subtree: true,
                });
        },
    };
}

export type PageTexts = ReturnType<typeof createPageTexts>;
