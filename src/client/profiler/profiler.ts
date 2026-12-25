// Where the time of a frame goes, for the terminal's `profiler`. Wrap whatever deserves a line of its own:
//
//     profiler.time('cloth', () => moveCloth());
//
// A section within another one takes its time away from the outer one, so all of them add up.

/** What the processor does, in the order that it is shown. */
export const CPU_SECTIONS = {
    messages: 'Server messages',
    game: 'Game and prediction',
    view: 'What to show',
    sound: 'Sound',
    pointer: 'What is pointed at',
    places: 'Town and rift',
    bodies: 'Bodies',
    cloth: 'Cloth',
    effects: 'Effects',
    drawShadows: 'Drawing shadows',
    drawScene: 'Drawing the scene',
    drawGlow: 'Drawing the glow',
    drawPicture: 'Drawing the picture',
    labels: 'Names and numbers',
    skillBar: 'Skill bar',
    hud: 'Health, target, friends',
    panels: 'Panels and menus',
    browser: 'Browser: layout, paint',
    unaccounted: 'Unaccounted',
} as const;
export type CpuSection = keyof typeof CPU_SECTIONS;

/** What the graphics card draws for the 3D picture, one after the other. */
export const GPU_PASSES = {
    shadows: 'Shadows',
    scene: 'Scene',
    glow: 'Glow',
    picture: 'Final picture',
    other: 'Other',
} as const;
export type GpuPass = keyof typeof GPU_PASSES;

/** In milliseconds: what a frame spends on something on average, and the most that one did. */
export interface Cost {
    mean: number;
    worst: number;
}

export interface Profile {
    /** From one frame to the next, in milliseconds. */
    interval: Cost;
    cpu: Readonly<Record<CpuSection, Cost>>;
    /**
     * What is left between frames after all of `cpu`. The browser may put the page together then, such as what is
     * blurred, or wait for the graphics card or the screen, but it doesn't tell which.
     */
    wait: Cost;
    /** Missing if the browser doesn't tell. */
    gpu?: Readonly<Record<GpuPass, Cost>>;
}

/** How long it looks before it says anything, in milliseconds. Many clocks only tick once in one. */
const SUMMARY_MS = 1000;

/** Collects what frames spend, by name. */
function createLedger<Name extends string>(names: readonly Name[]) {
    const fill = () => Object.fromEntries(names.map((name) => [name, 0])) as Record<Name, number>;
    let [now, sum, worst] = [fill(), fill(), fill()];
    let frames = 0;
    return {
        add(name: Name, ms: number) {
            now[name] += ms;
        },
        /** Of everything in the current frame. */
        get total() {
            return names.reduce((sum, name) => sum + now[name], 0);
        },
        endFrame() {
            frames++;
            for (const name of names) {
                sum[name] += now[name];
                worst[name] = Math.max(worst[name], now[name]);
            }
            now = fill();
        },
        /** Everything since the last call. Undefined without a whole frame. */
        take(): Record<Name, Cost> | undefined {
            const costs = Object.fromEntries(
                names.map((name) => [name, { mean: sum[name] / frames, worst: worst[name] }]),
            ) as Record<Name, Cost>;
            const isEmpty = frames === 0;
            [sum, worst, frames] = [fill(), fill(), 0];
            return isEmpty ? undefined : costs;
        },
    };
}

const listNames = <Name extends string>(names: Readonly<Record<Name, string>>) =>
    Object.keys(names) as Name[];

export interface ProfilerClock {
    /** In milliseconds. */
    now: () => number;
    /** Calls back once the browser has shown what the current frame changed on the page. */
    afterPaint: (then: () => void) => void;
}

export function createProfiler({ now, afterPaint }: ProfilerClock) {
    let isOn = false;
    let onProfile: (profile: Profile) => void = () => {};
    /** The sections that are going on, from the outermost one, and how long others took within each. */
    const open: { section: CpuSection; since: number; within: number }[] = [];
    let cpu = createLedger(listNames(CPU_SECTIONS));
    let gpu = createLedger(listNames(GPU_PASSES));
    let intervals = createLedger(['frame', 'wait']);
    let frameStart: number | undefined;
    let summarySince = 0;

    const begin = (section: CpuSection) => {
        if (isOn) open.push({ section, since: now(), within: 0 });
    };
    const end = () => {
        const ended = open.pop();
        if (!ended) return;
        const took = now() - ended.since;
        cpu.add(ended.section, took - ended.within);
        const outer = open.at(-1);
        if (outer) outer.within += took;
    };
    const time = <Result>(section: CpuSection, run: () => Result): Result => {
        if (!isOn) return run();
        begin(section);
        try {
            return run();
        } finally {
            end();
        }
    };
    /** Ends the frame before, together with what happened since. */
    const startFrame = () => {
        const start = now();
        // What an error left open.
        open.length = 0;
        if (frameStart === undefined) summarySince = start;
        else {
            const interval = start - frameStart;
            intervals.add('frame', interval);
            intervals.add('wait', Math.max(0, interval - cpu.total));
            intervals.endFrame();
            cpu.endFrame();
        }
        frameStart = start;
        if (start - summarySince < SUMMARY_MS) return;
        summarySince = start;
        const [interval, spent, drawn] = [intervals.take(), cpu.take(), gpu.take()];
        if (interval && spent)
            onProfile({
                ...{ interval: interval.frame, wait: interval.wait, cpu: spent },
                ...(drawn && { gpu: drawn }),
            });
    };

    return {
        get isOn() {
            return isOn;
        },
        /** Off, it costs nothing. */
        set isOn(wanted: boolean) {
            isOn = wanted;
            open.length = 0;
            frameStart = undefined;
            cpu = createLedger(listNames(CPU_SECTIONS));
            gpu = createLedger(listNames(GPU_PASSES));
            intervals = createLedger(['frame', 'wait']);
        },
        /** Hears about once a second where the time went. */
        set onProfile(listener: (profile: Profile) => void) {
            onProfile = listener;
        },
        time,
        /** For what begins and ends in different places. Use `time` wherever possible. */
        begin,
        end,
        /** One whole frame. What no section within it claims is unaccounted. */
        frame(run: () => void): void {
            if (!isOn) return run();
            startFrame();
            try {
                time('unaccounted', run);
            } finally {
                const done = now();
                const during = frameStart;
                afterPaint(() => {
                    if (isOn && frameStart === during) cpu.add('browser', now() - done);
                });
            }
        },
        /** What the graphics card took for one frame, which it tells a little later. */
        addGpuFrame(passes: Iterable<readonly [GpuPass, number]>): void {
            for (const [pass, ms] of passes) gpu.add(pass, ms);
            gpu.endFrame();
        },
    };
}

/** Messages to oneself come after the browser has painted, unlike timers, which are held back. */
function createAfterPaint(): ProfilerClock['afterPaint'] {
    let channel: MessageChannel | undefined;
    let waiting: (() => void)[] = [];
    return (then) => {
        if (!channel) {
            channel = new MessageChannel();
            channel.port1.onmessage = () => {
                const due = waiting;
                waiting = [];
                for (const call of due) call();
            };
        }
        waiting.push(then);
        channel.port2.postMessage(undefined);
    };
}

export const profiler = createProfiler({
    now: () => performance.now(),
    afterPaint: createAfterPaint(),
});
