import type { Voice } from './voices.ts';

/** How many can be voted on. */
const MOST = 3;

export type HeardSound = Pick<Voice, 'cue' | 'sound'>;

/**
 * The last sounds heard, each once, the latest first. Of all constant cues, such as footsteps, only
 * one counts, or they would push out everything else before anyone can vote.
 */
export function createLastHeard(isConstant: (cue: string) => boolean) {
    const sounds: HeardSound[] = [];
    return {
        add(voices: readonly Voice[]): void {
            for (const { cue, sound } of voices) {
                if (sounds[0]?.sound === sound) continue;
                const known = sounds.findIndex(
                    (other) => other.sound === sound || (isConstant(cue) && isConstant(other.cue)),
                );
                if (known >= 0) sounds.splice(known, 1);
                sounds.unshift({ cue, sound });
                if (sounds.length > MOST) sounds.pop();
            }
        },
        list: (): HeardSound[] => [...sounds],
    };
}
