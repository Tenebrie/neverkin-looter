import { definePageCommand } from './pageCommand.ts';

export interface ProfilerSwitch {
    readonly isOn: boolean;
    toggle(): void;
}

/** `getProfiler` is asked when it runs, as the terminal is there first. */
export const createProfilerCommand = (getProfiler: () => ProfilerSwitch) =>
    definePageCommand({
        name: 'profiler',
        help: 'Shows or hides where the time of each frame goes',
        details: [
            'In milliseconds per frame: the average of the last second, and the worst frame in it.',
            'Unaccounted is what our code did outside of the other lines.',
            'The GPU lines are only the 3D picture, without the panels and the skill bar.',
        ],
        examples: ['profiler'],
        args: {},
        run() {
            const profiler = getProfiler();
            profiler.toggle();
            return profiler.isOn ? 'Shows the profiler' : 'Hides the profiler';
        },
    });
