import { content } from '../../src/content/gameContent.ts';

/** How far one stands from its middle: within its reach, and not inside it. */
const DISTANCE = 3.1;

/** A place in front of the riftstone from which it can be used, wherever the town has it. */
export function getSpotBesideRiftstone() {
    const stone = content.room.entities.find(({ kind }) => kind === 'riftstone');
    if (!stone) throw new Error('No riftstone in town');
    return { x: stone.position.x, y: stone.position.y + DISTANCE };
}
