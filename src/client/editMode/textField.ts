import { create } from '../elements.ts';
import type { PageText } from './pageTexts.ts';
import type { Content } from './wording.ts';
import { groupPieces, joinWords, reword } from './wording.ts';

// Rewriting a text in place: a copy of it that can be typed into lies exactly over it, because its panel
// may write it again at any time. The field changes its content itself instead of leaving that to the
// browser, so that a value is always there as a whole or not at all.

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

/** One character, or a value. */
type Atom = string | number;

const toAtoms = (content: Content): Atom[] =>
    content.flatMap((one): Atom[] => (typeof one === 'number' ? [one] : one.split('')));

/** What was last cut or copied, as the clipboard only has its text. Values mean nothing in others. */
let clip: { key: string; text: string; atoms: readonly Atom[] } | undefined;

export interface TextField {
    /** What was typed so far. */
    read(): Content;
    /** Takes a key before the browser does, and returns whether it did. */
    press: (event: KeyboardEvent) => boolean;
    remove(): void;
}

/** Where some atoms are in the field: in a text, or a value of its own. */
interface Stretch {
    node: Text | HTMLElement;
    start: number;
    end: number;
}

/** Creates copies of the elements that a text is made of, looking the same outside of it. */
function createCopier({ element, parts }: PageText) {
    // They are looked up once, before anything changes on the page.
    const copies = parts.map(({ node, isValue }) => {
        const look = document.createElement('span');
        const styled = isValue ? node : node.parentElement;
        if (!(styled instanceof HTMLElement) || styled === element) return look;
        copyStyles(styled, look, TEXT_STYLES);
        if (styled.closest('.keyword')) look.classList.add('linked');
        if (!isValue) return look;
        for (const child of styled.childNodes) {
            const copy = child.cloneNode(true);
            if (child instanceof SVGElement && copy instanceof SVGElement) {
                copy.removeAttribute('class');
                copyStyles(child, copy, ICON_STYLES);
            }
            look.append(copy);
        }
        return look;
    });
    return (part: number) => copies[part]?.cloneNode(parts[part]?.isValue) as HTMLElement;
}

/**
 * Opens a field over a text, with the caret at `at` in the window. `now` is what it says, and `box`
 * where it is.
 */
export function openTextField(
    host: HTMLElement,
    text: PageText,
    now: Content,
    box: DOMRect,
    at: { x: number; y: number },
): TextField {
    const { element, parts, key, values } = text;
    const field = create('rewording', host);
    field.contentEditable = 'true';
    field.spellcheck = false;
    field.setAttribute('role', 'textbox');
    field.setAttribute('aria-label', 'New words');
    copyStyles(element, field, [...TEXT_STYLES, 'text-align']);
    const copyPart = createCopier(text);

    let atoms = toAtoms(now);
    let stretches: Stretch[] = [];
    const toContent = (some: readonly Atom[]) => joinWords(some);

    const draw = () => {
        field.replaceChildren();
        stretches = [];
        let start = 0;
        const add = (node: Text | HTMLElement, length: number) => {
            stretches.push({ node, start, end: start + length });
            start += length;
        };
        for (const { part, pieces } of groupPieces(parts, reword(parts, toContent(atoms)))) {
            const isWhole = part !== undefined && parts[part]?.isValue;
            const around = part === undefined ? field : copyPart(part);
            if (around !== field) field.append(around);
            for (const { text: said, value } of pieces)
                if (value === undefined) {
                    const words = document.createTextNode(said);
                    around.append(words);
                    add(words, said.length);
                } else {
                    const fixed = isWhole ? around : document.createElement('span');
                    if (!isWhole) {
                        fixed.textContent = said;
                        around.append(fixed);
                    }
                    fixed.classList.add('fixed');
                    add(fixed, 1);
                }
        }
        // A line that is still empty takes no space without this.
        if (atoms.length === 0 || atoms.at(-1) === '\n') field.append(document.createElement('br'));
    };

    /** Where a point of the page is among the atoms. Within a value, it is on the side of `isEnd`. */
    const findPosition = (node: Node, offset: number, isEnd: boolean): number => {
        const point = document.createRange();
        point.setStart(node, offset);
        for (const { node: own, start, end } of stretches) {
            if (own === node && own instanceof Text) return start + offset;
            if (own instanceof HTMLElement && own.contains(node)) {
                const before = document.createRange();
                before.selectNodeContents(own);
                before.setEnd(node, offset);
                const { length } = before.toString();
                if (length === 0) return start;
                return length >= own.textContent.length || isEnd ? end : start;
            }
            if (point.comparePoint(own, 0) >= 0) return start;
        }
        return atoms.length;
    };
    const placeCaret = (position: number) => {
        const near = stretches.filter(({ start, end }) => start <= position && position <= end);
        const { node, start } = near.find((one) => one.node instanceof Text) ?? near[0] ?? {};
        const range = document.createRange();
        if (node instanceof Text) range.setStart(node, position - (start ?? 0));
        else if (node) {
            // Inside its edge, where every browser shows the caret.
            range.selectNodeContents(node);
            range.collapse(position === start);
        } else range.selectNodeContents(field);
        range.collapse(true);
        const selection = getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
    };
    const toPositions = (range: AbstractRange): [number, number] => {
        const { startContainer, startOffset, endContainer, endOffset, collapsed } = range;
        const start = findPosition(startContainer, startOffset, false);
        // In the middle of a value, a caret goes to its start.
        return collapsed ? [start, start] : [start, findPosition(endContainer, endOffset, true)];
    };
    const getSelected = (): [number, number] => {
        const selection = getSelection();
        const isHere = selection?.rangeCount && field.contains(selection.anchorNode);
        return isHere ? toPositions(selection.getRangeAt(0)) : [atoms.length, atoms.length];
    };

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
    const least = Math.ceil(width) + 1;
    field.style.minWidth = `${least}px`;
    field.style.maxWidth = `${isWrapped ? least : Math.max(WIDEST, least)}px`;
    field.style.minHeight = `${box.height}px`;
    field.style.top = `${box.top - PADDING}px`;

    interface Step {
        atoms: Atom[];
        caret: number;
    }
    let undone: Step[] = [];
    const done: Step[] = [];
    const show = (step: Step) => {
        ({ atoms } = step);
        draw();
        place();
        placeCaret(step.caret);
    };
    const replace = ([start, end]: [number, number], added: readonly Atom[]) => {
        if (start === end && added.length === 0) return;
        done.push({ atoms, caret: end });
        undone = [];
        show({
            atoms: [...atoms.slice(0, start), ...added, ...atoms.slice(end)],
            caret: start + added.length,
        });
    };

    const isComposed = ({ isComposing, inputType }: InputEvent) =>
        isComposing || inputType.includes('Composition');
    field.addEventListener('beforeinput', (event) => {
        // What is being composed, such as an accent, can't be stopped. It is put in when done.
        if (isComposed(event)) return;
        event.preventDefault();
        const { inputType, data } = event;
        const [range] = event.getTargetRanges();
        const positions = range ? toPositions(range) : getSelected();
        if (inputType === 'insertLineBreak' || inputType === 'insertParagraph')
            replace(positions, ['\n']);
        else if (inputType.startsWith('delete')) replace(positions, []);
        else if (inputType === 'insertText' || inputType === 'insertReplacementText') {
            const typed = data ?? event.dataTransfer?.getData('text/plain') ?? '';
            replace(positions, typed.split(''));
        }
    });
    let composedAt: [number, number] = [0, 0];
    field.addEventListener('compositionstart', () => (composedAt = getSelected()));
    field.addEventListener('compositionend', ({ data }) => {
        show({ atoms, caret: composedAt[1] });
        replace(composedAt, data.split(''));
    });
    // Dragging would drop text without its values.
    field.addEventListener('dragstart', (event) => event.preventDefault());
    const copy = (event: ClipboardEvent) => {
        event.preventDefault();
        const [start, end] = getSelected();
        if (start === end) return;
        const taken = atoms.slice(start, end);
        const said = taken.map((one) => (typeof one === 'number' ? values[one] : one)).join('');
        clip = { key, text: said, atoms: taken };
        event.clipboardData?.setData('text/plain', said);
        if (event.type === 'cut') replace([start, end], []);
    };
    field.addEventListener('copy', copy);
    field.addEventListener('cut', copy);
    field.addEventListener('paste', (event) => {
        event.preventDefault();
        const raw = event.clipboardData?.getData('text/plain') ?? '';
        const pasted = raw.replace(/\r\n?/g, '\n').replace(/[^\S\n]/g, ' ');
        const isOwn = clip?.key === key && clip.text === pasted;
        replace(getSelected(), isOwn && clip ? clip.atoms : pasted.split(''));
    });

    draw();
    place();
    field.focus();
    const caret = document.caretPositionFromPoint?.(at.x, at.y);
    const isHit = caret && field.contains(caret.offsetNode);
    placeCaret(isHit ? findPosition(caret.offsetNode, caret.offset, true) : atoms.length);

    return {
        read: () => toContent(atoms),
        press({ key: pressed, metaKey, ctrlKey, shiftKey }) {
            if (!(metaKey || ctrlKey) || pressed.toLowerCase() !== 'z') return false;
            const step = (shiftKey ? undone : done).pop();
            if (!step) return true;
            (shiftKey ? done : undone).push({ atoms, caret: getSelected()[1] });
            show(step);
            return true;
        },
        remove: () => field.remove(),
    };
}
