/** How much slower a blade goes while it drags. */
const SLOWED = 0.85;
/** How long it takes to catch up, compared with how long it dragged. */
const CATCHES_UP = 2.5;
/** The most of a recovery that dragging and catching up may take. */
const MOST = 0.9;

/**
 * How far through its recovery a move looks, from 0 to 1, if its blade met a body and drags for a moment, in seconds:
 * nearly still at first, and then faster until it is where it would be. Only the pose of whoever strikes waits. What they
 * do, and everyone else, goes on.
 */
export function dragBlade(progress: number, seconds: number, recovery: number): number {
    if (progress <= 0 || seconds <= 0) return progress;
    const drags = Math.min(seconds / recovery, MOST / (1 + CATCHES_UP));
    if (progress < drags) return progress * (1 - SLOWED);
    const part = Math.min(1, (progress - drags) / (drags * CATCHES_UP));
    return progress - SLOWED * drags * (1 - part * part * (3 - 2 * part));
}

/** A blade that speeds up smoothly is through after this many times as long as it dragged, and at least so many seconds. */
const EASES = { times: 4, least: 0.3 };
/**
 * But it takes no more than this many times what is left of the recovery, and never less than so many seconds. The little
 * that is still to come by the end goes within `LAST`.
 */
const EASES_WITHIN = 1.3;
const SHORTEST = 0.03;
/** `settle` has all but come to rest after this many times 1 / `pull`. */
const SETTLED = 4.7;
/** Whatever is left at the end goes within this last part of a recovery, so that no move ends late. */
const LAST = 0.4;

/** Seconds that a blade which speeds up smoothly is worked out by, whatever the frame rate. */
const STEP = 1 / 240;

/** A body that a blade meets on its way. */
export interface Meeting {
    /** When, in seconds since the attack took effect, and for how long the blade drags there. */
    at: number;
    seconds: number;
    /** How much it slows the blade, from 0 to 1, which is the most. */
    slows: number;
}

/** A stretch of time in which a blade drags. */
interface Drag {
    from: number;
    until: number;
    slows: number;
    /** How long the first meeting of it is alone, as others may still make it longer. */
    alone: number;
}

/**
 * The stretches in which a blade drags that meets all of these, one after another, and all of them within the recovery.
 * Several at once are as the one that slows it most. What comes later changes nothing about what was before it.
 */
function listDrags(meetings: readonly Meeting[], recovery: number): Drag[] {
    const drags: Drag[] = [];
    let room = (recovery * MOST) / (1 + CATCHES_UP);
    const edges = meetings
        .flatMap(({ at, seconds }) => [at, at + seconds])
        .toSorted((one, other) => one - other);
    for (const [index, from] of edges.entries()) {
        const next = edges[index + 1] ?? from;
        const going = meetings.filter(({ at, seconds }) => at <= from && at + seconds > from);
        const slows = Math.max(0, ...going.map((one) => one.slows));
        const alone = going.find((one) => one.slows === slows)?.seconds ?? 0;
        if (next <= from || slows <= 0 || room <= 0) continue;
        const until = Math.min(next, from + room / slows);
        room -= (until - from) * slows;
        const last = drags.at(-1);
        if (last?.slows === slows && last.until === from) last.until = until;
        else drags.push({ from, until, slows, alone });
    }
    return drags;
}

/** How far behind a blade is that dragged once, in seconds, and catches up as `dragBlade` has it, by the end at the latest. */
const lagStiffly = ({ from, until, slows }: Drag, now: number, recovery: number): number => {
    if (now <= from) return 0;
    if (now < until) return SLOWED * slows * (now - from);
    const takes = Math.min((until - from) * CATCHES_UP, recovery - until);
    const part = takes > 0 ? Math.min(1, (now - until) / takes) : 1;
    return SLOWED * slows * (until - from) * (1 - part * part * (3 - 2 * part));
};

/** The same for one that speeds up smoothly, from the pace that it dragged at. In plain numbers, as it takes many steps. */
function lagSoftly(drags: readonly Drag[], now: number, recovery: number): number {
    let [lag, speed, next] = [0, 0, 0];
    for (let time = drags[0]?.from ?? now; time < now; time += STEP) {
        while (next < drags.length && (drags[next]?.from ?? now) <= time) next++;
        const drag = drags[next - 1];
        if (!drag) break;
        const passes = Math.min(STEP, now - time);
        const left = (recovery - drag.from - drag.alone) * EASES_WITHIN;
        const takes = Math.min(Math.max(EASES.least, drag.alone * EASES.times), left);
        // As `settle` in `recoils.ts`: drawn to nothing without swinging past it.
        const pull = SETTLED / Math.max(SHORTEST, takes);
        const [kept, rush] = [Math.exp(-pull * passes), speed + pull * lag];
        const slowest = time < drag.until ? SLOWED * drag.slows : -Infinity;
        const eased = (speed - pull * rush * passes) * kept;
        lag = eased < slowest ? lag + slowest * passes : (lag + rush * passes) * kept;
        speed = Math.max(eased, slowest);
    }
    return lag;
}

/**
 * The same as `dragBlade` for a blade that meets bodies on its way, at each of them for as long as it says. `eases` is how
 * smoothly it speeds up again, where 0 is as `dragBlade` does.
 */
export function dragThrough(
    progress: number,
    meetings: readonly Meeting[],
    recovery: number,
    eases: number,
): number {
    if (progress <= 0 || progress >= 1) return progress;
    const now = progress * recovery;
    const drags = listDrags(meetings, recovery);
    const stiff = drags.reduce((sum, drag) => sum + lagStiffly(drag, now, recovery), 0);
    const ends = Math.min(1, (1 - progress) / LAST);
    const share = ends * ends * (3 - 2 * ends);
    const soft = eases > 0 ? lagSoftly(drags, now, recovery) * share : 0;
    return progress - (stiff * (1 - eases) + soft * eases) / recovery;
}
