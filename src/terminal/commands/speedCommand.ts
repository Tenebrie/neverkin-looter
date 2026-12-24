import { number } from '../argumentTypes.ts';
import { defineWorldCommand, optional } from '../defineCommand.ts';

export const speedCommand = defineWorldCommand({
    name: 'speed',
    help: 'Makes the game slower or faster for everyone, such as to look at how someone moves',
    details: ['Without a number, it is as fast as usual again.'],
    examples: ['speed 0.2', 'speed'],
    args: { speed: optional(number({ label: 'speed', least: 0.02, most: 3 })) },
    run({ setSpeed }, { speed = 1 }) {
        setSpeed(speed);
        return speed === 1 ? 'As fast as usual' : `${speed} times as fast as usual`;
    },
});
