import type { CueDef } from '../client/sound/cues.ts';
import { findCell, findStrikeCue } from '../client/sound/strikeCells.ts';
import type { SoundChange, SoundSetting } from '../net/soundChanges.ts';
import { toSoundChange } from '../net/soundChanges.ts';
import type { StrikeMoment } from '../sim/strikes.ts';
import { createChangeDraft } from '../workshopKit/changeDraft.ts';
import type { SoundPile, SpareSound } from './soundPile.ts';

/** The cues of the game, or those with the draft applied, where cells may be new. */
export type LibraryCues = Readonly<Record<string, CueDef>> & Readonly<Record<StrikeMoment, CueDef>>;

/** Where the browser keeps the draft. */
export const STORED_AS = 'entailorment-sounds';

/** The same for changes that replace each other: two of the same slider, or about the same sound. */
export const getChangeKey = (change: SoundChange): string =>
    change.type === 'setting'
        ? `setting ${change.cue} ${change.setting}`
        : `${change.type} ${change.sound}`;

const isSameSet = (a: readonly string[], b: readonly string[]) =>
    a.length === b.length && a.every((one) => b.includes(one));

function isIdle(change: SoundChange): boolean {
    if (change.type === 'pile') return change.decision === 'open' && change.comment.trim() === '';
    return change.type === 'setting'
        ? change.from === change.to
        : isSameSet(change.from, change.to);
}

export const createSoundDraft = (
    storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
    onChange?: () => void,
) =>
    createChangeDraft(
        { storedAs: STORED_AS, toChange: toSoundChange, getKey: getChangeKey, isIdle },
        storage,
        onChange,
    );

/** The cues that use a sound. */
export const listUses = (cues: LibraryCues, sound: string): string[] =>
    Object.keys(cues).filter((cue) => cues[cue]?.candidates.includes(sound));

/** A cue as it is, or as a cell without sounds begins: like the one that is heard instead of it. */
export function findCue(cues: LibraryCues, cue: string): CueDef | undefined {
    const known = cues[cue];
    const cell = findCell(cue);
    if (known || !cell) return known;
    const heard = cues[findStrikeCue(cues, cell)];
    return heard && { ...heard, candidates: [] };
}

/** The cue whose sounds are heard for one: another, if it is a cell without sounds. */
export function findHeardCue(cues: LibraryCues, cue: string): string {
    const cell = findCell(cue);
    return cell ? findStrikeCue(cues, cell) : cue;
}

/** Whether a cue can do without sounds, as another is heard instead. */
const canBeEmpty = (cue: string): boolean => findCell(cue)?.material !== undefined;

/** Whether a cue is still heard with one sound less. */
export const canLoseSound = (cues: LibraryCues, cue: string): boolean =>
    canBeEmpty(cue) || (cues[cue]?.candidates.length ?? 0) > 1;

/** The cues of the game with changes applied. What makes no sense for them does nothing. */
export function applySoundChanges(base: LibraryCues, changes: readonly SoundChange[]): LibraryCues {
    const cues: Record<string, CueDef> & Record<StrikeMoment, CueDef> = { ...base };
    for (const change of changes) {
        if (change.type !== 'cues') continue;
        const { sound, to } = change;
        for (const cue of new Set([...listUses(cues, sound), ...to])) {
            const def = cues[cue] ?? findCue(base, cue);
            if (!def) continue;
            const others = def.candidates.filter((one) => one !== sound);
            const isKept = def.candidates.includes(sound) && to.includes(cue);
            if (!isKept)
                cues[cue] = { ...def, candidates: to.includes(cue) ? [...others, sound] : others };
        }
    }
    // Taking back one of several changes can leave a cue without any sound, and nothing may be silent.
    for (const [cue, { candidates }] of Object.entries(base))
        if (!canBeEmpty(cue) && cues[cue]?.candidates.length === 0)
            cues[cue] = { ...cues[cue], candidates };
    for (const change of changes) {
        if (change.type !== 'setting') continue;
        const def = cues[change.cue];
        if (def) cues[change.cue] = { ...def, [change.setting]: change.to };
    }
    return cues;
}

/** What gives a cue another value than it has in the game. */
export function createSetting(
    base: LibraryCues,
    cue: string,
    setting: SoundSetting,
    to: number,
): SoundChange | undefined {
    const from = findCue(base, cue)?.[setting];
    return from === undefined ? undefined : { type: 'setting', cue, setting, from, to };
}

/** What uses a sound for these cues, and for no other. */
export const createUses = (
    base: LibraryCues,
    sound: string,
    to: readonly string[],
): SoundChange => ({ type: 'cues', sound, from: listUses(base, sound), to });

/** The same change from what the game has now, which may have moved on since it was made. */
export function toLatest(base: LibraryCues, change: SoundChange): SoundChange {
    if (change.type === 'pile') return change;
    return change.type === 'setting'
        ? (createSetting(base, change.cue, change.setting, change.to) ?? change)
        : createUses(base, change.sound, change.to);
}

/** Whether the game has it already, or the sound that it is about is no longer on the pile, as far as that is known. */
export const isDone = (base: LibraryCues, change: SoundChange, pile?: SoundPile): boolean =>
    change.type === 'pile'
        ? pile !== undefined && !pile.some(({ sound }) => sound === change.sound)
        : isIdle(toLatest(base, change));

/** What the draft says about a sound on the pile. */
export function findPileChange(
    draft: Pick<ReturnType<typeof createSoundDraft>, 'list'>,
    { sound, cue }: Pick<SpareSound, 'sound' | 'cue'>,
): Extract<SoundChange, { type: 'pile' }> {
    for (const { change } of draft.list())
        if (change.type === 'pile' && change.sound === sound) return change;
    return { type: 'pile', sound, cue, decision: 'open', comment: '' };
}
