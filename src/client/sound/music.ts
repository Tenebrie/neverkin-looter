import type { Content } from '../../sim/content.ts';
import { getActorDef } from '../../sim/content.ts';
import type { SimEvent } from '../../sim/events.ts';
import type { Actor } from '../../sim/world.ts';
import { createSongPlayer } from './songPlayer.ts';
import { SONGS } from './songs/allSongs.ts';
import { createSynthesiser } from './synthesiser.ts';

/** Clocks further apart than this are set at once, in seconds, and otherwise drift together. */
const FAR_OFF = 0.08;
const DRIFT = 0.02;

/** Whoever is gone for longer than this has stopped, rather than died a moment before we hear of it, in seconds. */
const GONE = 0.5;

/** Plays what someone in the world sings, see `ActorDef.sings`. `getOut` gives where to, once there is sound. */
export function createMusic(content: Content, getOut: () => AudioNode | undefined) {
    let synthesiser: ReturnType<typeof createSynthesiser> | undefined;
    /** How far the clock of the sound is ahead of the world's, in seconds. */
    let ahead: number | undefined;
    const player = createSongPlayer(SONGS, (note, at, seconds) => {
        const out = getOut();
        if (!out || ahead === undefined) return;
        synthesiser ??= createSynthesiser(out);
        synthesiser.play(note, Math.max(out.context.currentTime, at + ahead), seconds);
    });
    let singer: { id: number; song: string; seen: number } | undefined;
    return {
        /** Call once per frame. `time` is that of the world as it is shown, in seconds. */
        update(actors: readonly Actor[], events: readonly SimEvent[], time: number): void {
            const context = getOut()?.context;
            if (context) {
                // What is asked for now is heard this much later.
                const late = 'outputLatency' in context ? Number(context.outputLatency) || 0 : 0;
                const wanted = context.currentTime - late - time;
                ahead =
                    ahead === undefined || Math.abs(wanted - ahead) > FAR_OFF
                        ? wanted
                        : ahead + (wanted - ahead) * DRIFT;
            }
            for (const event of events)
                if (event.type === 'death' && event.actor === singer?.id) {
                    player.finish(singer.song, time);
                    singer = undefined;
                }
            for (const actor of actors) {
                if (actor.health <= 0) continue;
                const singing = getActorDef(content, actor).sings?.(actor, actors);
                if (!singing) continue;
                singer = { id: actor.id, song: singing.song, seen: time };
                player.update(singing, time);
                return;
            }
            // The dead are out of sight a little before the news of their death is due.
            if (singer && time - singer.seen < GONE) return;
            singer = undefined;
            player.update(undefined, time);
        },
    };
}
