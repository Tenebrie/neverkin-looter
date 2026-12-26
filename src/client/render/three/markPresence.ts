import type { EffectView } from '../renderer.ts';
import type { Stage } from './stage.ts';
import { easeOut } from './stage.ts';

/** How strongly a mark shows in this frame. */
export interface Presence {
    /** How far its status has come, from 0 to 1. Without jumps, as stacks come and go. */
    much: number;
    /** 0 as it begins, soon 1, and back to 0 once its status is gone. */
    shown: number;
    /** Set in the first frame after its status is gone, for what happens only then. */
    isGoing: boolean;
}

/** Seconds for most of a change in how strong it is. */
const EASE_SECONDS = 0.2;

/** Follows how strong a mark is, for one that is there for a while and changes softly. Call it once a frame. */
export function followPresence(stage: Stage, fadeIn = 0.25) {
    const start = stage.clock;
    let much: number | undefined;
    let wasGoing = false;
    return ({ progress, left }: EffectView, seconds: number): Presence => {
        much = progress + ((much ?? progress) - progress) * Math.exp(-seconds / EASE_SECONDS);
        const isGoing = left !== undefined && !wasGoing;
        wasGoing ||= isGoing;
        const come = easeOut(Math.min(1, (stage.clock - start) / fadeIn));
        return { much, shown: come * (left ?? 1), isGoing };
    };
}
