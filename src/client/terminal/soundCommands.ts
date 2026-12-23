import { isSet, number, oneOf } from '../../terminal/argumentTypes.ts';
import { CommandError } from '../../terminal/commandError.ts';
import { optional } from '../../terminal/defineCommand.ts';
import type { CueName } from '../sound/cues.ts';
import { CUE_NAMES } from '../sound/cues.ts';
import type { CandidateStatus, GameSound } from '../sound/gameSound.ts';
import { definePageCommand } from './pageCommand.ts';

export type SoundControls = Pick<GameSound, 'volume' | 'play' | 'listCandidates' | 'forgetVotes'>;

/** `getSound` is asked when they run, as the terminal is there first. */
export const createVolumeCommand = (getSound: () => SoundControls) =>
    definePageCommand({
        name: 'volume',
        help: 'Prints or sets how loud the game is',
        details: ['It stays in this browser. 0 is silent.'],
        examples: ['volume', 'volume 40'],
        args: { percent: optional(number({ label: 'percent', least: 0, most: 100 })) },
        run(_context, { percent }) {
            const sound = getSound();
            if (percent !== undefined) sound.volume = percent;
            return `The volume is ${sound.volume}`;
        },
    });

const NOTES = { out: 'voted out', more: 'more like it', none: '' };

const describeCandidate = ({ sound, isThere, verdict }: CandidateStatus): string => {
    const notes = [isThere ? '' : 'no file', NOTES[verdict]].filter(Boolean);
    return notes.length === 0 ? sound : `${sound} (${notes.join(', ')})`;
};

export const createSoundCommand = (getSound: () => SoundControls) =>
    definePageCommand({
        name: 'sound',
        help: 'Plays a sound of the game, or lists them all',
        details: [
            'Its candidates play in turn, as in the game. Those voted out are left out.',
            '--reset takes back the votes on its candidates.',
        ],
        examples: ['sound', 'sound critical', 'sound hit --reset'],
        args: {
            cue: optional(oneOf<CueName>('cue', () => CUE_NAMES.map((value) => ({ value })))),
        },
        flags: { reset: isSet },
        async run(_context, { cue, reset = false }) {
            const sound = getSound();
            const describe = (name: CueName) =>
                sound.listCandidates(name).map(describeCandidate).join(', ');
            if (cue === undefined) {
                if (reset)
                    throw new CommandError('Say which cue to reset, such as "sound hit --reset"');
                return CUE_NAMES.map(describe);
            }
            if (reset) {
                const count = sound.forgetVotes(cue);
                return count === 0
                    ? `There are no votes on ${cue}`
                    : `Took back ${count} vote${count === 1 ? '' : 's'} on ${cue}`;
            }
            const heard = await sound.play(cue);
            if (heard.length === 0) return `Nothing to hear: ${describe(cue)}`;
            return `Played ${heard.join(' with ')}`;
        },
    });
