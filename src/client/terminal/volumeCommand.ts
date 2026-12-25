import { number } from '../../terminal/argumentTypes.ts';
import { optional } from '../../terminal/defineCommand.ts';
import type { GameSound } from '../sound/gameSound.ts';
import { definePageCommand } from './pageCommand.ts';

export type VolumeControl = Pick<GameSound, 'volume'>;

/** `getSound` is asked when it runs, as the terminal is there first. */
export const createVolumeCommand = (getSound: () => VolumeControl) =>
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
