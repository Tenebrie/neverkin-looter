import { expect, it } from 'vitest';
import { readPaintedMesh } from './glbMesh.ts';

const DECKS = ['squareDeck', 'ferryDeck', 'yardDeck', 'marketDeck', 'homeDeck', 'choirRaft'];
/** Where the ground lies that shows between boards, as in `add_bed`, and how far boards are from level. */
const GROUND = -0.035;
const LEVEL = 0.02;
/** Darker than this, as light and not as a screen shows it, paint is black at night. */
const NEARLY_BLACK = 0.04;

/** How bright everything is, on average, whose corners are all this close to a height. */
function getBrightness(deck: string, height: number, within: number): number {
    const { positions, colors } = readPaintedMesh(`public/models/slackwater/${deck}.glb`);
    let [sum, count] = [0, 0];
    for (let first = 0; first < positions.length; first += 9) {
        const isThere = [1, 4, 7].every(
            (y) => Math.abs((positions[first + y] ?? 0) - height) < within,
        );
        if (!isThere) continue;
        const [r = 0, g = 0, b = 0] = [0, 1, 2].map((channel) => colors[first / 3 + channel]);
        sum += r * 0.2126 + g * 0.7152 + b * 0.0722;
        count++;
    }
    expect(count, `${deck} has nothing at ${height}`).toBeGreaterThan(0);
    return sum / count;
}

// The players found black lines between the boards too harsh.
it.each(DECKS)('has gaps in %s that are darker than its boards, but not black', (deck) => {
    const gaps = getBrightness(deck, GROUND, 0.001);
    expect(gaps).toBeGreaterThan(NEARLY_BLACK);
    expect(gaps).toBeLessThan(getBrightness(deck, 0, LEVEL) * 0.6);
});
