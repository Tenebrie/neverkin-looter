import type { SoundOpinion, SoundVerdict } from '../net/protocol.ts';
import { toWords } from '../net/workshopChangeText.ts';
import { findCell } from '../client/sound/strikeCells.ts';
import type { createSoundDraft, LibraryCues } from './soundDraft.ts';
import type { Situation } from './situations.ts';
import type { SoundPile, SpareSound } from './soundPile.ts';

/** What every part of the page goes by: the game's cues, the draft of changes to them, and what is chosen. */
export interface Library {
    readonly base: LibraryCues;
    readonly draft: ReturnType<typeof createSoundDraft>;
    /** The cues with the draft applied. */
    readonly cues: LibraryCues;
    /** The chosen cue, which can be a cell without sounds. */
    readonly chosen: string;
    /** Every sound there is, also those that nothing uses. */
    readonly sounds: readonly string[];
    /** Those that were bought and put aside, which are never among the others. */
    readonly pile: SoundPile;
    isThere(sound: string): boolean;
    getOpinion(sound: string): SoundOpinion;
    vote(sound: string, verdict: SoundVerdict): void;
    comment(sound: string, text: string): void;
    /** Plays one sound as loud as the chosen cue is, and nothing else of it. */
    playAlone(sound: string): void;
    /** Plays sounds one right after the other, as loud as this cue is. Those on the pile are spare ones. */
    playInTurn(cue: string, sounds: readonly (string | SpareSound)[]): void;
    play(situation: Situation): void;
}

/** What a cue is called, such as `hoof slam`, or `any slam` for one without a material. */
export function getCueTitle(cue: string): string {
    const cell = findCell(cue);
    return cell ? `${cell.material ?? 'any'} ${cell.moment}` : toWords(cue);
}

/** How many sounds of a cue can be heard, of how many. */
export function countSounds(library: Library, cue: string) {
    const all = library.cues[cue]?.candidates ?? [];
    const left = all.filter((sound) => library.getOpinion(sound).verdict !== 'out').length;
    return { left, all: all.length };
}

/** The same in words, such as `2 of 3 sounds`. */
export function describeCount(library: Library, cue: string): string {
    const { left, all } = countSounds(library, cue);
    if (left === 0) return 'silent, all out';
    return `${left === all ? '' : `${left} of `}${all} sound${all === 1 ? '' : 's'}`;
}
