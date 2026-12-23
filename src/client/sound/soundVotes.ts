import type { SoundVerdict } from '../../net/protocol.ts';

const STORED_AS = 'entailorment-sound-votes';

/** What the player thinks of sounds, by their names, kept in `storage`. */
export function createSoundVotes(
    storage: Pick<Storage, 'getItem' | 'setItem'>,
    onVote: (sound: string, verdict: SoundVerdict) => void,
) {
    const load = (): [string, SoundVerdict][] => {
        try {
            const stored: unknown = JSON.parse(storage.getItem(STORED_AS) ?? '{}');
            return typeof stored === 'object' && stored !== null
                ? Object.entries(stored as Record<string, SoundVerdict>)
                : [];
        } catch {
            return [];
        }
    };
    const votes = new Map(load());
    const set = (sound: string, verdict: SoundVerdict) => {
        if (verdict === 'none') votes.delete(sound);
        else votes.set(sound, verdict);
        storage.setItem(STORED_AS, JSON.stringify(Object.fromEntries(votes)));
        onVote(sound, verdict);
    };

    return {
        get: (sound: string): SoundVerdict => votes.get(sound) ?? 'none',
        isOut: (sound: string): boolean => votes.get(sound) === 'out',
        /** The same verdict again takes it back. */
        toggle(sound: string, verdict: SoundVerdict): void {
            set(sound, votes.get(sound) === verdict ? 'none' : verdict);
        },
        /** Takes back what was said about it, if anything. */
        clear(sound: string): boolean {
            if (!votes.has(sound)) return false;
            set(sound, 'none');
            return true;
        },
    };
}

export type SoundVotes = ReturnType<typeof createSoundVotes>;
