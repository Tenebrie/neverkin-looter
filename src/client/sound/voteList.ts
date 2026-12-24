import { SOUND_VOTES } from '../bindings.ts';
import { MAX_SOUND_COMMENT } from '../../net/protocol.ts';
import { create, markAsPrivate, markAsTool } from '../elements.ts';
import { isTyping } from '../input.ts';
import type { CueName } from './cues.ts';
import type { GameSound } from './gameSound.ts';
import type { HeardSound } from './lastHeard.ts';

/** What can be said about a sound. The keys go on from one to the next, and then to playing it. */
const VERDICTS = [
    { verdict: 'out', label: 'Not that one' },
    { verdict: 'more', label: 'More like that' },
] as const;

/**
 * A small list of the last sounds heard, opened with `SOUND_VOTES`, to throw them out or ask for more
 * like them with one click or number, to play each of them again, and to say why. It stays as it was
 * when it opened, and the game goes on meanwhile. A vote given again is taken back.
 *
 * Create it before other panels, so that its numbers and Escape reach nothing else.
 */
export function createVoteList(
    host: HTMLElement,
    sound: Pick<GameSound, 'listHeard' | 'listCandidates' | 'vote' | 'comment' | 'playAlone'>,
) {
    const box = create('', host);
    box.id = 'sound-votes';
    box.dataset.ui = '';
    box.hidden = true;
    markAsTool(box);
    let heard: readonly HeardSound[] = [];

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
        const verdict = VERDICTS[column]?.verdict;
        if (!verdict) return sound.playAlone(one.cue as CueName, one.sound);
        sound.vote(one.sound, verdict);
        draw();
    };

    const createButton = (host: HTMLElement, row: number, column: number, label: string) => {
        const button = document.createElement('button');
        button.type = 'button';
        const key = document.createElement('kbd');
        key.textContent = `${column * heard.length + row + 1}`;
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
    };

    const draw = () => {
        box.replaceChildren();
        create('title', box, 'The last sounds');
        if (heard.length === 0) create('none', box, 'Nothing was heard yet');
        heard.forEach(({ cue, sound: name }, row) => {
            const line = create('sound', box);
            const now = sound.listCandidates(cue as CueName).find((one) => one.sound === name);
            line.dataset.verdict = now?.verdict ?? 'none';
            createButton(line, row, VERDICTS.length, '▶').setAttribute(
                'aria-label',
                `Play ${name}`,
            );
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
        create('keys', box, `Again takes it back · ${SOUND_VOTES.label} or Esc closes`);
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
                    draw();
                    box.hidden = false;
                } else close();
            } else if (box.hidden) return;
            else if (isInField) {
                if (!['Enter', 'NumpadEnter', 'Escape'].includes(code)) return;
                leaveField();
            } else if (code === 'Escape') close();
            else if (number > 0 && number <= heard.length * (VERDICTS.length + 1)) {
                const index = number - 1;
                if (!event.repeat) act(index % heard.length, Math.floor(index / heard.length));
            } else return;
            event.stopImmediatePropagation();
            // Browsers offer to move through the page with the arrows on F7.
            event.preventDefault();
        },
        { capture: true },
    );
}
