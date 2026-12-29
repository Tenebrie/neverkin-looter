import { MAX_SOUND_COMMENT } from '../net/protocol.ts';
import type { PileDecision } from '../net/soundChanges.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make, makeButton, makeChoices } from '../workshopKit/pageParts.ts';
import type { Library } from './libraryState.ts';
import { getCueTitle } from './libraryState.ts';
import { findHeardCue, findPileChange } from './soundDraft.ts';
import type { SpareSound } from './soundPile.ts';

const DECISION_TEXTS: Readonly<Record<Exclude<PileDecision, 'open'>, string>> = {
    keep: 'Keep',
    reject: 'Reject',
};
const DECISIONS = ['keep', 'reject'] as const;

/** The spare sounds of one cue, below those that it uses now. */
function createGroup(library: Library, cue: string, spares: readonly SpareSound[]): Part {
    /** The sound in use that spare ones are compared with, once one was chosen. */
    let chosen: string | undefined;
    const listUsed = () =>
        (library.cues[findHeardCue(library.cues, cue)]?.candidates ?? []).filter(
            (sound) => library.isThere(sound) && library.getOpinion(sound).verdict !== 'out',
        );
    const findReference = () => {
        const used = listUsed();
        return used.find((sound) => sound === chosen) ?? used[0];
    };

    const inUse = make('div', { className: 'in-use' });
    const showUsed = () => {
        const used = listUsed();
        fill(
            inUse,
            make('span', { className: 'caption' }, used.length > 0 ? 'In use' : 'None in use'),
            makeChoices(
                `In use for ${getCueTitle(cue)}`,
                used,
                (sound) => sound === findReference(),
                (sound) => {
                    chosen = sound;
                    library.playInTurn(cue, [sound]);
                    showUsed();
                },
                (sound) => `▶ ${sound}`,
            ),
        );
    };

    // They stay the same elements, so that one can be typed in while the draft changes.
    const rows = spares.map((spare) => {
        const { sound, why, problem } = spare;
        const change = (what: { decision?: PileDecision; comment?: string }) => {
            const { decision, comment } = findPileChange(library.draft, spare);
            library.draft.set({ type: 'pile', sound, cue, decision, comment, ...what });
        };
        const isMute = problem !== undefined;
        const play = makeButton('▶', () => library.playInTurn(cue, [spare]), {
            ...{ ariaLabel: `Play ${sound}`, disabled: isMute },
        });
        const compare = makeButton(
            'Compare',
            () => {
                const reference = findReference();
                library.playInTurn(cue, reference === undefined ? [spare] : [reference, spare]);
            },
            { ariaLabel: `Compare ${sound}`, title: 'The marked sound in use, then this one' },
        );
        const comment = make('input', {
            ...{ type: 'text', maxLength: MAX_SOUND_COMMENT },
            ...{ placeholder: 'Comment', ariaLabel: `Comment on ${sound}` },
            oninput: () => change({ comment: comment.value }),
            // What is typed next is another step to take back.
            onchange: () => library.draft.settle(),
        });
        const choices = make('div');
        const names = make(
            'span',
            { className: 'names' },
            make('span', { className: 'name' }, sound),
            make('span', { className: 'about' }, isMute ? `${why} · ${problem}` : why),
        );
        const element = make(
            'div',
            { className: 'spare', dataset: { spare: sound } },
            ...[play, compare, names, comment, choices],
        );
        const refresh = () => {
            const now = findPileChange(library.draft, spare);
            element.dataset.decision = now.decision;
            compare.disabled = isMute || findReference() === undefined;
            if (comment.value !== now.comment) comment.value = now.comment;
            fill(
                choices,
                makeChoices(
                    `What to do with ${sound}`,
                    DECISIONS,
                    (decision) => decision === now.decision,
                    (decision) => {
                        library.draft.settle();
                        // The same again takes it back.
                        change({ decision: decision === now.decision ? 'open' : decision });
                        library.draft.settle();
                    },
                    (decision) => DECISION_TEXTS[decision],
                ),
            );
        };
        return { element, refresh };
    });

    return {
        element: make(
            'div',
            { className: 'spares' },
            make('h3', {}, make('a', { href: `#${cue}` }, getCueTitle(cue))),
            inUse,
            ...rows.map(({ element }) => element),
        ),
        refresh() {
            showUsed();
            for (const row of rows) row.refresh();
        },
    };
}

/** The pile: sounds that aren't in the game, by the cue that they were meant for, to keep or reject. */
export function createPileSection(library: Library): Part {
    const { pile } = library;
    const groups = [...Map.groupBy(pile ?? [], ({ cue }) => cue)].map(([cue, spares]) =>
        createGroup(library, cue, spares),
    );
    const about = () => {
        if (!pile) return 'The spare sounds aren’t here.';
        if (pile.length === 0) return 'No spare sounds right now.';
        return 'Bought or made, but not in the game. Keep those that deserve a place somewhere, and reject the others.';
    };
    return {
        element: make(
            'section',
            { className: 'pile' },
            make('h2', {}, 'Spare sounds'),
            make('p', { className: groups.length > 0 ? 'help' : 'empty' }, about()),
            ...groups.map(({ element }) => element),
        ),
        refresh() {
            for (const group of groups) group.refresh();
        },
    };
}
