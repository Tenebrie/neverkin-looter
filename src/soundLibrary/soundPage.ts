import { CUES } from '../client/sound/cues.ts';
import { createLastHeard } from '../client/sound/lastHeard.ts';
import { createPageMixer } from '../client/sound/pageMixer.ts';
import { createSoundVotes, isAboutVotes } from '../client/sound/soundVotes.ts';
import { findCell, findStrikeCue } from '../client/sound/strikeCells.ts';
import type { CueCall } from '../client/sound/voices.ts';
import { createVoices } from '../client/sound/voices.ts';
import type { SoundAnswers, SoundRequest } from '../net/soundChanges.ts';
import { SOUNDS_PATH } from '../net/soundChanges.ts';
import { isField, make } from '../workshop/pageParts.ts';
import { createPageConnection } from '../workshop/workshopConnection.ts';
import { createCueDetail } from './cueDetail.ts';
import { createCueGrid } from './cueGrid.ts';
import { createDraftChanges } from './draftChanges.ts';
import type { Library } from './libraryState.ts';
import { createStepPlayer, FIGHT_SECONDS, planFight, planSituation } from './situations.ts';
import type { LibraryCues } from './soundDraft.ts';
import { applySoundChanges, createSoundDraft, findCue, STORED_AS } from './soundDraft.ts';
import '../workshop/workshop.css';
import './soundLibrary.css';

// The sound library: a page of its own to hear the sounds of the game in different situations, and to
// adjust them. It never changes the code: changes are a draft in this browser, which is sent to the server
// as a report. It plays through the same voices and mixer as the game, so that it sounds the same.

const base: LibraryCues = CUES;
const page = createPageMixer();
const ask = createPageConnection<SoundRequest, SoundAnswers>(SOUNDS_PATH);
const said = make('p', { className: 'said', attributes: { 'aria-live': 'polite' } });
const votes = createSoundVotes(localStorage, (sound, opinion) => {
    ask({ type: 'vote', sound, ...opinion })
        .then(() => (said.textContent = `Kept what you think of ${sound}`))
        .catch((error: unknown) => {
            said.textContent = `Only this browser knows your vote: ${(error as Error).message}`;
        });
});

const draft = createSoundDraft(localStorage, () => refresh());
/** The cues with the draft applied, always the same object, as the voices keep it. */
const cues = { ...base } as Record<string, LibraryCues[string]> & LibraryCues;
const applyDraft = () => {
    // Cells that only the draft had are gone with it.
    for (const cue of Object.keys(cues)) if (!(cue in base)) Reflect.deleteProperty(cues, cue);
    const changes = draft.list().map(({ change }) => change);
    Object.assign(cues, applySoundChanges(base, changes));
};

const voices = createVoices<string>(cues, page.mixer, votes.isOut);
const now = () => performance.now() / 1000;
const heard = createLastHeard();
const heardNow = make('p', { className: 'heard', attributes: { 'aria-label': 'Heard' } });
const player = createStepPlayer((calls: readonly CueCall<string>[]) => {
    heard.add(voices.play(calls, now()), now());
    heardNow.textContent = heard
        .list(now())
        .map(({ sound, count }) => (count > 1 ? `${sound} ${count}×` : sound))
        .join(' · ');
});
const fight = createStepPlayer(
    (calls: readonly CueCall<string>[]) => void voices.play(calls, now()),
);

const readChosen = (): string => {
    const cue = location.hash.slice(1);
    return findCue(base, cue) ? cue : 'swing';
};
const library: Library = {
    ...{ base, draft, cues },
    get chosen() {
        return readChosen();
    },
    sounds: [...new Set([...Object.values(base).flatMap((def) => def.candidates), ...page.files])],
    isThere: (sound) => page.isThere(sound),
    getOpinion: (sound) => votes.get(sound),
    vote(sound, verdict) {
        votes.toggle(sound, verdict);
        refresh();
    },
    comment: (sound, text) => votes.comment(sound, text),
    playAlone(sound) {
        page.mixer.unlock();
        void page.mixer.loaded.then(() => voices.playAlone(library.chosen, sound, now()));
    },
    play(situation) {
        page.mixer.unlock();
        void page.mixer.loaded.then(() => {
            heard.forget();
            const steps = planSituation(cues, library.chosen, situation);
            if (steps) player.start(steps);
        });
    },
};

/** What the chosen cue plays, which the fight leaves out. */
const listChosen = (): Set<string> => {
    const cell = findCell(library.chosen);
    return new Set([library.chosen, ...(cell ? [findStrikeCue(cues, cell)] : [])]);
};
/** Nothing while nobody looks, as browsers then hold up its timing. */
const planRound = () => (document.hidden ? [] : planFight(cues, listChosen()));
const inFight = make('input', {
    type: 'checkbox',
    onchange() {
        fight.stop();
        if (!inFight.checked) return;
        page.mixer.unlock();
        void page.mixer.loaded.then(() => {
            if (inFight.checked) fight.repeat(planRound, FIGHT_SECONDS);
        });
    },
});

const grid = createCueGrid(library);
const detail = createCueDetail(library);
const changes = createDraftChanges(library, async (note, sent) => {
    const { name } = await ask({ type: 'send', note, changes: sent });
    if (name === null) throw new Error('The server couldn’t write the files');
    return name;
});
document.body.append(
    make(
        'header',
        { className: 'top' },
        make('strong', {}, 'Sound workshop'),
        make('label', { className: 'in-fight' }, inFight, 'A fight in the background'),
        make('span', { className: 'about' }, `Volume ${page.getVolume('all')}, as in the game`),
        said,
    ),
    make(
        'div',
        { className: 'view' },
        make(
            'main',
            { className: 'sound-library' },
            grid.element,
            make('div', { className: 'chosen' }, detail.element, heardNow, changes.element),
        ),
    ),
);

function refresh(): void {
    applyDraft();
    for (const part of [grid, detail, changes]) part.refresh();
}

window.addEventListener('hashchange', () => {
    draft.settle();
    refresh();
});
window.addEventListener('keydown', (event) => {
    const isUndo = event.key === 'z' && (event.ctrlKey || event.metaKey) && !event.shiftKey;
    // Sliders have nothing to take back by themselves.
    const isTyping = isField(event.target) && !event.target.matches('[type=range], select');
    if (!isUndo || isTyping) return;
    event.preventDefault();
    draft.undo();
});
// Another tab of this page has the same draft, and the game the same votes.
window.addEventListener('storage', ({ key }) => {
    if (key === STORED_AS) draft.reload();
    if (!isAboutVotes(key)) return;
    votes.reload();
    refresh();
});

refresh();
document.body.dataset.ready = 'true';
