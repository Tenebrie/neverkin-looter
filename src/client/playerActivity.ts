import type { Activity } from '../net/attention.ts';
import type { Actor } from '../sim/world.ts';
import type { OpenPanels } from './openPanels.ts';

/** Without touching anything for this long, someone who stands still is idle. */
const IDLE_MS = 5000;

/** Tells what the player is busy with, for their analytics. */
export function createPlayerActivity(panels: Pick<OpenPanels, 'activity'>) {
    let touchedAt = 0;
    for (const type of ['keydown', 'pointermove', 'pointerdown', 'wheel'])
        window.addEventListener(type, () => (touchedAt = performance.now()), { capture: true });
    return ({ velocity }: Actor, isInFight: boolean): Activity => {
        if (!document.hasFocus()) return 'away';
        const { activity } = panels;
        if (activity !== undefined) return activity;
        if (isInFight) return 'fight';
        if (Math.hypot(velocity.x, velocity.y) > 0.1) return 'walk';
        return performance.now() - touchedAt > IDLE_MS ? 'idle' : 'stand';
    };
}
