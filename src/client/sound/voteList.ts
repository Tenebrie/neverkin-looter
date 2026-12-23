import { SOUND_VOTES } from '../bindings.ts';
import { create, markAsTool } from '../elements.ts';
import { isTyping } from '../input.ts';
import type { CueName } from './cues.ts';
import type { GameSound } from './gameSound.ts';
import type { HeardSound } from './lastHeard.ts';

/** What can be said about a sound. The keys go on from one to the next. */
const VERDICTS = [
    { verdict: 'out', label: 'Not that one' },
    { verdict: 'more', label: 'More like that' },
] as const;

/**
 * A small list of the last sounds heard, opened with `SOUND_VOTES`, to throw them out or ask for more
 * like them with one click or number. It stays as it was when it opened, and the game goes on
 * meanwhile. A vote given again is taken back.
 *
 * Create it before other panels, so that its numbers and Escape reach nothing else.
 */
export function createVoteList(
    host: HTMLElement,
    sound: Pick<GameSound, 'listHeard' | 'listCandidates' | 'vote'>,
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

    const vote = (row: number, column: number) => {
        const one = heard[row];
        const verdict = VERDICTS[column]?.verdict;
        if (!one || !verdict) return;
        sound.vote(one.sound, verdict);
        draw();
    };

    const draw = () => {
        box.replaceChildren();
        create('title', box, 'The last sounds');
        if (heard.length === 0) create('none', box, 'Nothing was heard yet');
        heard.forEach(({ cue, sound: name }, row) => {
            const line = create('sound', box);
            const now = sound.listCandidates(cue as CueName).find((one) => one.sound === name);
            line.dataset.verdict = now?.verdict ?? 'none';
            const names = create('names', line);
            create('cue', names, cue);
            create('candidate', names, name.slice(cue.length + 1));
            create('rest', names, describeRest(cue));
            VERDICTS.forEach(({ verdict, label }, column) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.dataset.verdict = verdict;
                button.setAttribute('aria-pressed', `${now?.verdict === verdict}`);
                const key = document.createElement('kbd');
                key.textContent = `${column * heard.length + row + 1}`;
                button.append(key, label);
                button.addEventListener('click', () => vote(row, column));
                line.append(button);
            });
        });
        create('keys', box, `Again takes it back · ${SOUND_VOTES.label} or Esc closes`);
    };

    // Before anything else hears of it, so that no number here also uses a skill.
    window.addEventListener(
        'keydown',
        (event) => {
            const { code, metaKey, ctrlKey } = event;
            if (isTyping(event) || metaKey || ctrlKey) return;
            const number = Number(/^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1] ?? 0);
            if (code === SOUND_VOTES.code) {
                if (!event.repeat) {
                    if (box.hidden) heard = sound.listHeard();
                    draw();
                    box.hidden = !box.hidden;
                }
            } else if (box.hidden) return;
            else if (code === 'Escape') box.hidden = true;
            else if (number > 0 && number <= heard.length * VERDICTS.length) {
                const index = number - 1;
                if (!event.repeat) vote(index % heard.length, Math.floor(index / heard.length));
            } else return;
            event.stopImmediatePropagation();
            // Browsers offer to move through the page with the arrows on F7.
            event.preventDefault();
        },
        { capture: true },
    );
}
