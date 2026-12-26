import type { ShownCharacter } from '../net/roomChanges.ts';
import { make } from '../workshopKit/pageParts.ts';
import { CHARACTER_COLORS } from './planColors.ts';
import type { PlanSpot } from './planView.ts';
import { makeIcon } from './tileIcons.ts';

/** Further than this at once, in cells, nobody walks. */
const JUMP = 1.5;

/** Points to the right, as a facing of 0 does. */
const ARROW = 'M29 15L5 22.5L10 15L5 7.5z';

/**
 * Where the character in the game is, over the drawing. An element of its own that the browser moves from one place to the
 * next, so that nothing is painted anew while they walk.
 */
export function createCharacterMarker() {
    const arrow = makeIcon({ icon: ARROW, color: CHARACTER_COLORS.fill });
    arrow.setAttribute('stroke', CHARACTER_COLORS.edge);
    const element = make(
        'div',
        { className: 'character', hidden: true, attributes: { 'aria-hidden': 'true' } },
        arrow,
    );
    let character: ShownCharacter | null = null;
    let spot: PlanSpot | undefined;
    /** Goes on past a full turn, so that the arrow always turns the short way. */
    let angle = 0;

    const place = (isWalking: boolean) => {
        element.hidden = !character || !spot;
        if (!character || !spot) return;
        const { left, top, cell } = spot;
        const turn = character.facing - angle;
        angle += Math.atan2(Math.sin(turn), Math.cos(turn));
        element.dataset.walking = `${isWalking}`;
        element.style.setProperty('--cell', `${cell}px`);
        element.style.transform = `translate(${left + character.x * cell}px, ${top + character.y * cell}px)`;
        arrow.style.transform = `rotate(${angle}rad)`;
    };
    return {
        element,
        /** Shows them there, or not at all. */
        show(next: ShownCharacter | null): void {
            const isWalking =
                next !== null &&
                character !== null &&
                Math.hypot(next.x - character.x, next.y - character.y) < JUMP;
            character = next;
            place(isWalking);
        },
        /** Keeps it where it is on the drawing, wherever that lies now. */
        follow(next: PlanSpot): void {
            const isSame =
                spot?.left === next.left && spot.top === next.top && spot.cell === next.cell;
            spot = next;
            if (!isSame) place(false);
        },
    };
}
