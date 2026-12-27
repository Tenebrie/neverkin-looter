/** A spot that something flew through: where, how far along its way that is in metres, and when, in seconds. */
export interface TrailPoint {
    at: readonly [number, number, number];
    place: number;
    born: number;
}

/** A stretch of the way, flown nearly straight and at one speed. */
interface TrailPiece {
    from: TrailPoint;
    to: TrailPoint;
}

/** A direction: around the vertical, and how far it points up. Both in radians. */
export type Heading = readonly [yaw: number, pitch: number];

/** A stretch of the way, and where it heads at both ends. It has that in common with the ones next to it. */
export interface JoinedPiece extends TrailPiece {
    leaves: Heading;
    arrives: Heading;
}

const getLength = ({ from: { at: a }, to: { at: b } }: TrailPiece) =>
    Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;

/** Where two pieces head as they meet, which is halfway between their own ways. */
function getHeading(before: TrailPiece, after: TrailPiece): Heading {
    // For every piece in every frame, so nothing is made along the way.
    const one = 1 / getLength(before);
    const other = 1 / getLength(after);
    const along = (axis: 0 | 1 | 2) =>
        (before.to.at[axis] - before.from.at[axis]) * one +
        (after.to.at[axis] - after.from.at[axis]) * other;
    const x = along(0);
    const z = along(2);
    return [Math.atan2(z, x), Math.atan2(along(1), Math.hypot(x, z))];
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
        /** What is left of it, the oldest first. Together they are one smooth curve. */
        getPieces(now: number): readonly JoinedPiece[] {
            const oldest = now - life;
            pieces = pieces.filter(({ to }) => to.born > oldest);
            return pieces.map((piece, index) => {
                const { from, to } = piece;
                const headings = {
                    leaves: getHeading(pieces[index - 1] ?? piece, piece),
                    arrives: getHeading(piece, pieces[index + 1] ?? piece),
                };
                if (from.born >= oldest) return { from, to, ...headings };
                const left = mix(from, to, (oldest - from.born) / (to.born - from.born));
                return { from: left, to, ...headings };
            });
        },
    };
}
