import { TICK_RATE } from '../../sim/config.ts';
import type { ActorView } from '../render/renderer.ts';
import type { RecentHits } from './recentHits.ts';

/** How long a body takes to come apart, in seconds. */
const SECONDS = 0.6;
/** How far it slides along with what struck it last, in metres. */
const SLIDE = 0.55;

interface Leftover {
    view: ActorView;
    since: number;
    /** Which way it was struck, in radians. Without a blow, as from poison, it stays where it is. */
    heading: number | undefined;
}

/**
 * The bodies of whoever isn't there any more. The rules take the dead away at once, and the news of their death comes a
 * little later, so this goes by who was in the picture before.
 */
export function createLeftovers(hits: Pick<RecentHits, 'directionOf' | 'flashOf'>) {
    let before: readonly ActorView[] = [];
    let last = 0;
    const leftovers = new Map<number, Leftover>();

    return {
        /** Returns what is left of those who were in the last picture, or shortly before. */
        update(present: readonly ActorView[], time: number): ActorView[] {
            const ids = new Set(present.map(({ id }) => id));
            // Nobody has died in a world that is new, or that nobody has looked at for long. Time may step back a little, as
            // the clock follows that of the server.
            const isSameWorld = Math.abs(time - last) < TICK_RATE && ids.size > 0;
            if (!isSameWorld) leftovers.clear();
            else
                for (const view of before)
                    if (!ids.has(view.id))
                        leftovers.set(view.id, {
                            ...{ view, since: time },
                            heading: hits.directionOf(view.id) || undefined,
                        });
            for (const [id, { since }] of leftovers)
                if (ids.has(id) || time - since >= SECONDS * TICK_RATE) leftovers.delete(id);
            [before, last] = [present, time];

            return [...leftovers.values()].map(({ view, since, heading }) => {
                const part = (time - since) / (SECONDS * TICK_RATE);
                const slid = heading === undefined ? 0 : SLIDE * (1 - (1 - part) ** 3);
                const body = { ...view };
                delete body.ridesOn;
                delete body.outline;
                delete body.ghost;
                return {
                    ...body,
                    position: {
                        x: view.position.x + Math.cos(heading ?? 0) * slid,
                        y: view.position.y + Math.sin(heading ?? 0) * slid,
                    },
                    flash: hits.flashOf(view.id, time),
                    still: true,
                    gone: Math.max(0.001, part),
                };
            });
        },
    };
}
