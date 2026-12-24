import type { Voice } from './voices.ts';

/** How long ago a sound may have been heard to be offered for a vote, in seconds of the game. */
export const HEARD_WITHIN = 10;

export interface HeardSound extends Pick<Voice, 'cue' | 'sound'> {
    /** How often it was heard in that time. */
    count: number;
}

/** What was heard lately. Its time is that of the game, so that nothing is forgotten while it is paused. */
export function createLastHeard() {
    let heard: (Pick<Voice, 'cue' | 'sound'> & { at: number })[] = [];
    return {
        add(voices: readonly Voice[], now: number): void {
            heard = heard.filter(({ at }) => at >= now - HEARD_WITHIN);
            for (const { cue, sound } of voices) heard.push({ cue, sound, at: now });
        },
        /** Each sound once, the most frequent first, and of those heard as often the latest. */
        list(now: number): HeardSound[] {
            const sounds = new Map<string, HeardSound>();
            for (const { cue, sound, at } of heard.toReversed()) {
                if (at < now - HEARD_WITHIN) continue;
                const count = (sounds.get(sound)?.count ?? 0) + 1;
                sounds.set(sound, { cue, sound, count });
            }
            return [...sounds.values()].sort((a, b) => b.count - a.count);
        },
        /** For a world whose time is another. */
        forget(): void {
            heard = [];
        },
    };
}
