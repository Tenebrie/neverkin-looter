import type { FrogModel } from '../../sim/models.ts';
import type { Vec2 } from '../../sim/world.ts';

/** What a frog sings for someone who walks past like this, in the tune that this many rifts have led to. */
export function getFrogNote(
    { parts, voice }: Pick<FrogModel, 'parts' | 'voice'>,
    riftsClosed: number,
    { x, y }: Readonly<Vec2> = { x: 0, y: 0 },
): number {
    const part = parts[riftsClosed % parts.length];
    if (!part) return voice;
    return x < 0 && -x > Math.abs(y) ? part.back : part.there;
}
