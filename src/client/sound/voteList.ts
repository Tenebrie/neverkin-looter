import { SOUND_VOTES } from '../bindings.ts';
import { MAX_SOUND_COMMENT } from '../../net/protocol.ts';
import { create, markAsPrivate, markAsTool } from '../elements.ts';
import { isTyping } from '../input.ts';
import type { CueName } from './cues.ts';
import type { GameSound } from './gameSound.ts';
import type { HeardSound } from './lastHeard.ts';
import { HEARD_WITHIN } from './lastHeard.ts';

/** What can be said about a sound, by the numbers 1 and 2. The next number plays it. */
const VERDICTS = [
    { verdict: 'out', label: 'Not that one' },
    { verdict: 'more', label: 'More like that' },
] as const;

/**
 * A list of what was heard lately and how often, opened with `SOUND_VOTES`, to throw sounds out or ask for
 * more like them, to play each of them again, and to say why. Numbers are for the chosen one, which the
 * arrows change. It stays as it was when it opened, and the game waits meanwhile, as for a menu. A vote given
 * again is taken back.
 *
 * Create it before other panels, so that its numbers and Escape reach nothing else.
 */
export function createVoteList(
    host: HTMLElement,
    sound: Pick<GameSound, 'listHeard' | 'listCandidates' | 'vote' | 'comment' | 'playAlone'>,
    { onToggle }: { onToggle: () => void },
) {
    const box = create('', host);
    box.id = 'sound-votes';
    box.dataset.ui = '';
    box.hidden = true;
    markAsTool(box);
    let heard: readonly HeardSound[] = [];
    /** The row that the numbers are for. */
    let chosen = 0;

    /** What is left of a cue, once something of it is out. */
    const describeRest = (cue: string): string => {
        const all = sound.listCandidates(cue as CueName);
        const left = all.filter(({ verdict }) => verdict !== 'out').length;
        if (left === all.length) return '';
        return left === 0 ? `${cue} is silent now` : `${left} of ${all.length} left`;
    };

    /** What a button does, by where its key is: a vote, or playing the sound after the last of those. */
    const act = (row: number, column: number) => {
        const one = heard[row];
        if (!one) return;
        chosen = row;
        const verdict = VERDICTS[column]?.verdict;
        if (verdict) sound.vote(one.sound, verdict);
        else sound.playAlone(one.cue as CueName, one.sound);
        draw();
    };

    const createButton = (host: HTMLElement, row: number, column: number, label: string) => {
        const button = document.createElement('button');
        button.type = 'button';
        const key = document.createElement('kbd');
        key.textContent = `${column + 1}`;
        button.append(key, label);
        button.addEventListener('click', () => act(row, column));
        host.append(button);
        return button;
    };

    /** Where to say why. It is kept on leaving the field, which draws nothing, as that may be for a button. */
    const createWhy = (host: HTMLElement, name: string, comment: string) => {
        const field = document.createElement('input');
        markAsPrivate(field);
        field.type = 'text';
        field.maxLength = MAX_SOUND_COMMENT;
        field.placeholder = 'Why? (if you like)';
        field.setAttribute('aria-label', `Why, about ${name}`);
        field.value = comment;
        field.addEventListener('blur', () => sound.comment(name, field.value));
        host.append(field);
    };
    /** Keeps what is being typed. */
    const leaveField = () => {
        const { activeElement } = document;
        if (activeElement instanceof HTMLElement && box.contains(activeElement))
            activeElement.blur();
    };
    const close = () => {
        leaveField();
        box.hidden = true;
        onToggle();
    };

    const draw = () => {
        const scrolled = box.scrollTop;
        box.replaceChildren();
        create('title', box, `Heard in the last ${HEARD_WITHIN} seconds`);
        if (heard.length === 0) create('none', box, 'Nothing');
        heard.forEach(({ cue, sound: name, count }, row) => {
            const line = create('sound', box);
            line.toggleAttribute('data-chosen', row === chosen);
            const now = sound.listCandidates(cue as CueName).find((one) => one.sound === name);
            line.dataset.verdict = now?.verdict ?? 'none';
            createButton(line, row, VERDICTS.length, '▶').setAttribute(
                'aria-label',
                `Play ${name}`,
            );
            create('count', line, `${count}×`);
            const names = create('names', line);
            create('cue', names, cue);
            create('candidate', names, name.slice(cue.length + 1));
            create('rest', names, describeRest(cue));
            VERDICTS.forEach(({ verdict, label }, column) => {
                const button = createButton(line, row, column, label);
                button.dataset.verdict = verdict;
                button.setAttribute('aria-pressed', `${now?.verdict === verdict}`);
            });
            createWhy(line, name, now?.comment ?? '');
        });
        create(
            'keys',
            box,
            `↑ ↓ choose · Again takes it back · ${SOUND_VOTES.label} or Esc closes`,
        );
        box.scrollTop = scrolled;
    };

    // Before anything else hears of it, so that no number here also uses a skill.
    window.addEventListener(
        'keydown',
        (event) => {
            const { code, metaKey, ctrlKey } = event;
            if (metaKey || ctrlKey) return;
            const isInField = isTyping(event);
            if (isInField && !box.contains(event.target as Node)) return;
            const number = Number(/^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1] ?? 0);
            if (code === SOUND_VOTES.code) {
                if (event.repeat) return;
                if (box.hidden) {
                    heard = sound.listHeard();
                    chosen = 0;
                    draw();
                    box.hidden = false;
                    box.scrollTop = 0;
                    onToggle();
                } else close();
            } else if (box.hidden) return;
            else if (isInField) {
                if (!['Enter', 'NumpadEnter', 'Escape'].includes(code)) return;
                leaveField();
            } else if (code === 'Escape') close();
            else if (code === 'ArrowUp' || code === 'ArrowDown') {
                const next = chosen + (code === 'ArrowUp' ? -1 : 1);
                chosen = Math.max(0, Math.min(heard.length - 1, next));
                draw();
                box.querySelector('[data-chosen]')?.scrollIntoView({ block: 'nearest' });
            } else if (number > 0 && number <= VERDICTS.length + 1) {
                if (!event.repeat) act(chosen, number - 1);
            } else return;
            event.stopImmediatePropagation();
            // Browsers offer to move through the page with the arrows on F7.
            event.preventDefault();
        },
        { capture: true },
    );

    return {
        get isOpen() {
            return !box.hidden;
        },
    };
}
