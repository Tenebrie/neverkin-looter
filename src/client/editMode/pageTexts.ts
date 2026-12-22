import { TOOL_SELECTOR, VALUE_SELECTOR } from '../elements.ts';
import type { Piece, TextPart, Wording } from './wording.ts';
import { hasWords, lacksRoom, readWording, reword } from './wording.ts';

// Texts as they are on the page, whichever panel shows them. A text is everything an element says
// itself, with the keywords, bold numbers and icons among its words, but without the elements in it
// that are texts of their own.

/** Part of the text around it. */
const INLINE = `b, kbd, .keyword, .inline-icon, ${VALUE_SELECTOR}`;
/** Says nothing that could be read. */
const SILENT = 'svg, img, canvas, input, style, script';
const LOCKED = `kbd, ${VALUE_SELECTOR}`;

/** A part of a text, with where it is on the page. */
export interface PagePart extends TextPart {
    node: Text | HTMLElement;
}

export interface PageText extends Wording {
    element: HTMLElement;
    parts: PagePart[];
}

/** The element whose text this is part of. */
export function findTextElement(node: Node): HTMLElement | undefined {
    let element = node instanceof Element ? node : node.parentElement;
    while (element && (element.matches(INLINE) || !(element instanceof HTMLElement)))
        element = element.parentElement;
    return element instanceof HTMLElement ? element : undefined;
}

/** Around everything a text says. */
export function measureText({ parts }: Pick<PageText, 'parts'>): DOMRect {
    const range = document.createRange();
    const boxes = parts.flatMap(({ node }) => {
        range.selectNode(node);
        return [...range.getClientRects()].filter(({ width, height }) => width > 0 && height > 0);
    });
    if (boxes.length === 0) return new DOMRect();
    const left = Math.min(...boxes.map((box) => box.left));
    const top = Math.min(...boxes.map((box) => box.top));
    const right = Math.max(...boxes.map((box) => box.right));
    const bottom = Math.max(...boxes.map((box) => box.bottom));
    return new DOMRect(left, top, right - left, bottom - top);
}

/**
 * Shows edited texts in place of those that the panels write, which know nothing of it. While `watch`
 * is on, a text that is written again is edited again before the browser draws it. `getWords` has the
 * new words for a text, by its key.
 */
export function createPageTexts(getWords: (key: string) => readonly string[] | undefined) {
    /** What the panels wrote in nodes that say something else now. */
    const originals = new WeakMap<Text, { original: string; written: string }>();
    const readOriginal = (node: Text) => {
        const known = originals.get(node);
        // Written again by its panel, it is the original.
        return known && known.written === node.data ? known.original : node.data;
    };

    const collectParts = (parent: Element, isMarked: boolean): PagePart[] =>
        [...parent.childNodes].flatMap((node): PagePart[] => {
            if (node instanceof Text) return [{ node, text: readOriginal(node), isMarked }];
            if (!(node instanceof HTMLElement) || node.matches(SILENT)) return [];
            if (node.matches(LOCKED)) return [{ node, text: node.textContent, isValue: true }];
            return node.matches(INLINE) ? collectParts(node, true) : [];
        });

    /** What an element's text is in the code, whether or not it was edited. */
    const read = (element: HTMLElement): PageText => {
        const parts = collectParts(element, false);
        return { element, parts, ...readWording(parts) };
    };

    /** The text as it reads now, in the pieces of each part. */
    const getPieces = ({ parts, key, runs }: PageText): Piece[][] =>
        reword(parts, getWords(key) ?? runs);

    /** Empty texts around everything within a text, for words to go in. */
    const makeRoom = ({ element }: PageText) => {
        for (const child of [...element.childNodes]) {
            if (!(child instanceof Element) || !child.matches(INLINE)) continue;
            if (!(child.previousSibling instanceof Text)) child.before('');
            if (!(child.nextSibling instanceof Text)) child.after('');
        }
    };

    const update = (element: HTMLElement) => {
        let text = read(element);
        const words = hasWords(text) ? getWords(text.key) : undefined;
        if (words && lacksRoom(text.parts, words)) {
            makeRoom(text);
            text = read(element);
        }
        const pieces = words && reword(text.parts, words);
        text.parts.forEach(({ node, text: original }, index) => {
            if (!(node instanceof Text)) return;
            const wanted = pieces?.[index]?.map((piece) => piece.text).join('') ?? original;
            if (node.data !== wanted) node.data = wanted;
            if (wanted === original) originals.delete(node);
            else originals.set(node, { original, written: wanted });
        });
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
        getPieces,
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
