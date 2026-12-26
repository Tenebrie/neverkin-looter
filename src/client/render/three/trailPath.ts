/** A spot that something flew through: where, how far along its way that is in metres, and when, in seconds. */
export interface TrailPoint {
    at: readonly [number, number, number];
    place: number;
    born: number;
}

/** A stretch of the way, flown straight and at one speed. */
export interface TrailPiece {
    from: TrailPoint;
    to: TrailPoint;
}

/** How far a spot may be off what its piece says, in seconds and in metres. Nobody sees less than that. */
const TOLERANCE = { seconds: 0.012, metres: 0.02 };

const mix = (from: TrailPoint, to: TrailPoint, part: number): TrailPoint => {
    const blend = (a: number, b: number) => a + (b - a) * part;
    return {
        at: [blend(from.at[0], to.at[0]), blend(from.at[1], to.at[1]), blend(from.at[2], to.at[2])],
        place: blend(from.place, to.place),
        born: blend(from.born, to.born),
    };
};

/**
 * Remembers where something flew and when, in as few pieces as that takes: a single one for as long as it flies
 * straight on. So the age of every spot is known, whatever the frame rate, and once laid down it never changes.
 * Spots older than `life` seconds are forgotten.
 */
export function createTrailPath(life: number) {
    let pieces: TrailPiece[] = [];
    /** Every spot of the last piece, which still grows. */
    let spots: TrailPoint[] = [];

    const fits = (from: TrailPoint, to: TrailPoint) =>
        spots.every((spot) => {
            const { at, born } = mix(from, to, (spot.place - from.place) / (to.place - from.place));
            const off = Math.hypot(at[0] - spot.at[0], at[1] - spot.at[1], at[2] - spot.at[2]);
            return Math.abs(born - spot.born) < TOLERANCE.seconds && off < TOLERANCE.metres;
        });

    return {
        /** Adds where it is now. Nothing is added while it stands still. */
        lay(point: TrailPoint): void {
            const last = spots.at(-1);
            if (last && point.place <= last.place) return;
            const [from] = spots;
            if (!from || !last) {
                spots = [point];
                return;
            }
            const isLonger = spots.length > 1 && fits(from, point);
            if (isLonger) {
                pieces[pieces.length - 1] = { from, to: point };
                spots.push(point);
            } else {
                pieces.push({ from: last, to: point });
                spots = [last, point];
            }
        },
        /** What is left of it, the oldest first. */
        getPieces(now: number): readonly TrailPiece[] {
            const oldest = now - life;
            pieces = pieces.filter(({ to }) => to.born > oldest);
            return pieces.map(({ from, to }) =>
                from.born >= oldest
                    ? { from, to }
                    : { from: mix(from, to, (oldest - from.born) / (to.born - from.born)), to },
            );
        },
    };
}
