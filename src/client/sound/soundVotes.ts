import type { SoundOpinion, SoundVerdict } from '../../net/protocol.ts';

/** Two entries, so that builds from before there were comments still know the verdicts. */
const VERDICTS_STORED_AS = 'entailorment-sound-votes';
const COMMENTS_STORED_AS = 'entailorment-sound-comments';

/** Whether another tab has changed what is kept here, by the key of its `storage` event. */
export const isAboutVotes = (key: string | null): boolean =>
    key === VERDICTS_STORED_AS || key === COMMENTS_STORED_AS;

/** What can be said about a sound with one press. */
export const VERDICT_CHOICES = [
    { verdict: 'out', label: 'Not that one' },
    { verdict: 'more', label: 'More like that' },
] as const satisfies readonly { verdict: SoundVerdict; label: string }[];

/** What the player thinks of sounds, by their names, kept in `storage`. */
export function createSoundVotes(
    storage: Pick<Storage, 'getItem' | 'setItem'>,
    onVote: (sound: string, opinion: SoundOpinion) => void,
) {
    const load = <Value>(name: string): Map<string, Value> => {
        try {
            const stored: unknown = JSON.parse(storage.getItem(name) ?? '{}');
            return new Map(Object.entries((stored ?? {}) as Record<string, Value>));
        } catch {
            return new Map();
        }
    };
    let verdicts = load<SoundVerdict>(VERDICTS_STORED_AS);
    let comments = load<string>(COMMENTS_STORED_AS);

    const get = (sound: string): SoundOpinion => ({
        verdict: verdicts.get(sound) ?? 'none',
        comment: comments.get(sound) ?? '',
    });
    const set = (sound: string, { verdict, comment }: SoundOpinion) => {
        if (verdict === 'none') verdicts.delete(sound);
        else verdicts.set(sound, verdict);
        if (comment === '') comments.delete(sound);
        else comments.set(sound, comment);
        storage.setItem(VERDICTS_STORED_AS, JSON.stringify(Object.fromEntries(verdicts)));
        storage.setItem(COMMENTS_STORED_AS, JSON.stringify(Object.fromEntries(comments)));
        onVote(sound, { verdict, comment });
    };

    return {
        get,
        /** Reads what another tab has kept. */
        reload(): void {
            verdicts = load(VERDICTS_STORED_AS);
            comments = load(COMMENTS_STORED_AS);
        },
        isOut: (sound: string): boolean => verdicts.get(sound) === 'out',
        /** The same verdict again takes it back. */
        toggle(sound: string, verdict: SoundVerdict): void {
            const last = get(sound);
            set(sound, { ...last, verdict: last.verdict === verdict ? 'none' : verdict });
        },
        /** Says why, with or without a verdict. An empty comment takes it back. */
        comment(sound: string, text: string): void {
            const last = get(sound);
            const comment = text.trim();
            if (comment !== last.comment) set(sound, { ...last, comment });
        },
        /** Takes back what was said about it, if anything. */
        clear(sound: string): boolean {
            if (!verdicts.has(sound) && !comments.has(sound)) return false;
            set(sound, { verdict: 'none', comment: '' });
            return true;
        },
    };
}

export type SoundVotes = ReturnType<typeof createSoundVotes>;
