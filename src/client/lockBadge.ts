import { create, createIcon } from './elements.ts';

/** A padlock. */
export const LOCK =
    'M7 10 L7 7.5 A5 5 0 0 1 17 7.5 L17 10 L18.5 10 L18.5 20 L5.5 20 L5.5 10 Z M9.2 10 L14.8 10 L14.8 7.5 A2.8 2.8 0 0 0 9.2 7.5 Z';

/** Shows a small padlock in the corner of a tile while its buildup only waits, see `isLocked`, or none. */
export function showLockBadge(tile: HTMLElement, isLocked: boolean): void {
    const badge = tile.querySelector('.lock-badge');
    if (!isLocked) badge?.remove();
    else if (!badge) create('lock-badge', tile).append(createIcon(LOCK));
}
