import type { FindCrossing } from './pavingJoints.ts';
import { createRandom } from './steadyRandom.ts';

// How a floor of stone breaks under a blow, in metres around the middle of it. What comes out is only shapes, which
// `brokenFloor.ts` draws.

interface Spot {
    x: number;
    y: number;
}

/** A bend of a crack, or one of its ends. */
export interface CrackPoint extends Spot {
    /** How far it is open to either side of its way. */
    left: number;
    right: number;
}

/** Straight pieces with hard bends, from where it begins to its tip. */
export interface Crack {
    points: readonly CrackPoint[];
    /** 0 for a hairline, into which one can't look. */
    depth: number;
}

/** A corner of a facet, with how much of its lean and its darkness it has there: 0 where the floor is whole again. */
interface FacetCorner extends Spot {
    part: number;
}

/** A piece of the floor that no longer lies level. */
export interface Facet {
    corners: readonly [FacetCorner, FacetCorner, FacetCorner];
    /** Where its upper side leans to, and how far: the flat part of its normal. */
    lean: Spot;
    /** How much of the light gets there, from 0 to 1. */
    open: number;
}

/** A piece of the crushed middle, which stands out of the gaps around it by so much. */
export interface Block {
    corners: readonly Spot[];
    lean: Spot;
    height: number;
    /** How large its top is, as a part of all its place. */
    share: number;
    /** As for a facet. */
    open: number;
}

/** A piece that came loose. */
export interface Stone extends Spot {
    size: number;
    /** From 0 to 1, for whatever tells one from another. */
    roll: number;
}

export interface BrokenGround {
    cracks: readonly Crack[];
    facets: readonly Facet[];
    blocks: readonly Block[];
    stones: readonly Stone[];
}

/** How much of everything there is where the floor hardly breaks. All of it is there where it breaks well. */
const FAINT = { strong: 0.6, open: 0.15, forks: 0.5 };
/** From this force on the middle is crushed, and from this one on pieces come loose. Both by more and more. */
const CRUSHED_FROM = 0.2;
const LOOSE_FROM = 0.3;
/** How much wider it opens for each 1 of force beyond that, which is hardly at all. */
const WIDER_BEYOND = 0.4;

/** How many strong cracks there are in the smallest one and for each metre more, and the most. */
const STRONG = { least: 4, perMetre: 0.9, most: 9 };
/** How far a strong one is open to either side where it begins, and how deep it is. However large all of it is. */
const OPEN = { least: 0.05, most: 0.078 };
const DEPTH = 0.2;
/** Those that are open less than this at their beginning are hairlines. */
const HAIRLINE = 0.013;
/** The crushed middle, as a part of the radius and in metres at most. */
const MIDDLE = { part: 0.24, most: 1.1 };
/** How many blocks it is crushed into, and how many of them are gone. */
const BLOCKS = { least: 9, perMetre: 3, gone: 0.14 };
/** The most stones. */
export const STONES = 24;
/** How often a crack that comes to a joint goes on along it. */
const ALONG_JOINTS = 0.6;
/** Straight pieces of a single crack, at most, and of all of them, after which nothing forks any more. */
const PIECES = { ofOne: 14, ofAll: 130 };
/** In a circle larger than this, in metres, the pieces get longer, too. */
const USUAL = 2.6;

const getLength = ({ x, y }: Spot) => Math.hypot(x, y);
const getDistance = (a: Spot, b: Spot) => Math.hypot(b.x - a.x, b.y - a.y);
const getPlace = ({ x, y }: Spot, angle: number, far: number): Spot => ({
    x: x + Math.cos(angle) * far,
    y: y + Math.sin(angle) * far,
});
const mix = (a: Spot, b: Spot, share: number): Spot => ({
    x: a.x + (b.x - a.x) * share,
    y: a.y + (b.y - a.y) * share,
});

/** What is left of a shape on the side of `here`, half the way to `there`. */
function cutBetween(shape: readonly Spot[], here: Spot, there: Spot): Spot[] {
    const middle = mix(here, there, 0.5);
    /** Above 0 on the side of `here`. */
    const getSide = ({ x, y }: Spot) =>
        (middle.x - x) * (there.x - here.x) + (middle.y - y) * (there.y - here.y);
    return shape.flatMap((corner, index) => {
        const next = shape[(index + 1) % shape.length] ?? corner;
        const [side, nextSide] = [getSide(corner), getSide(next)];
        const cut = side > 0 === nextSide > 0 ? [] : [mix(corner, next, side / (side - nextSide))];
        return side > 0 ? [corner, ...cut] : cut;
    });
}

/** How far along the way from `a` to `b` it meets that from `c` to `d`, from 0 to 1. */
function findMeeting(a: Spot, b: Spot, c: Spot, d: Spot): number | undefined {
    const [ax, ay, cx, cy] = [b.x - a.x, b.y - a.y, d.x - c.x, d.y - c.y];
    const slant = ax * cy - ay * cx;
    if (Math.abs(slant) < 1e-9) return undefined;
    const share = ((c.x - a.x) * cy - (c.y - a.y) * cx) / slant;
    const other = ((c.x - a.x) * ay - (c.y - a.y) * ax) / slant;
    // One that branches off begins on the other.
    return share > 1e-6 && share <= 1.15 && other >= -0.05 && other <= 1.05 ? share : undefined;
}

/**
 * Breaks a floor. The same seed breaks it the same way. A few strong cracks run outwards from a crushed middle and fork
 * into weaker ones, and none ever meets another, so that they enclose nothing. With `findCrossing`, some go along the
 * joints that they come to, which is asked for places around the middle. With a `force` of 0 these are a few hairlines,
 * and with 1 all of it, see `getForce`.
 */
export function breakGround(
    radius: number,
    seed: number,
    force: number,
    findCrossing: FindCrossing = () => undefined,
): BrokenGround {
    const random = createRandom(1 + Math.floor(Math.abs(seed) * 99991));
    // The first ones of close starts are close, too.
    for (let i = 0; i < 4; i++) random();
    const between = (low: number, high: number) => low + random() * (high - low);
    const pickSide = () => (random() < 0.5 ? -1 : 1);
    const coarse = Math.max(1, radius / USUAL) ** 0.6;

    const taken: (readonly [Spot, Spot])[] = [];
    /** Goes from there about that way for so long, or until it would meet another. */
    const walk = (
        start: Spot,
        aim: number,
        length: number,
        piece: readonly [number, number],
    ): Spot[] => {
        const way = [start];
        let side = pickSide();
        let left = length;
        let isStopped = false;
        const goTo = (next: Spot) => {
            const at = way.at(-1) ?? start;
            const meeting = Math.min(
                ...taken.map(([from, to]) => findMeeting(at, next, from, to) ?? Infinity),
                // Nor its own way, but for the piece that it goes on from.
                ...way
                    .slice(1, -1)
                    .map((to, index) => findMeeting(at, next, way[index] ?? to, to) ?? Infinity),
            );
            isStopped = meeting !== Infinity;
            const end = isStopped ? mix(at, next, meeting * 0.6) : next;
            left -= getDistance(at, end);
            way.push(end);
        };
        while (!isStopped && left > piece[0] * 0.4 && way.length < PIECES.ofOne) {
            const at = way.at(-1) ?? start;
            const next = getPlace(
                at,
                aim + side * between(0.12, 0.62),
                Math.min(left, between(...piece) * coarse),
            );
            // Mostly to and fro, as it would turn away otherwise.
            if (random() < 0.85) side = -side;
            const crossing = findCrossing(at, next);
            const onward = crossing
                ? crossing.along.x * Math.cos(aim) + crossing.along.y * Math.sin(aim)
                : 0;
            if (!crossing || Math.abs(onward) < 0.35 || random() > ALONG_JOINTS) {
                goTo(next);
                continue;
            }
            if (getDistance(at, crossing.at) > 0.06) goTo(crossing.at);
            const far =
                Math.sign(onward) * Math.min(Math.max(left, 0.1), between(...piece) * coarse);
            const { x, y } = crossing.at;
            // A little off the joint, or it would come to the same one again.
            const off = side * 0.012;
            if (!isStopped)
                goTo({
                    x: x + crossing.along.x * far + crossing.along.y * off,
                    y: y + crossing.along.y * far + crossing.along.x * off,
                });
        }
        way.slice(1).forEach((to, index) => taken.push([way[index] ?? start, to]));
        return way;
    };

    /** Opens a way, less and less to its tip, and never evenly. */
    const open = (way: readonly Spot[], half: number): Crack => {
        const lengths = way.map((to, index) => getDistance(way[index - 1] ?? to, to));
        const total = lengths.reduce((sum, length) => sum + length, 0) || 1;
        let gone = 0;
        const points = way.map((spot, index) => {
            gone += lengths[index] ?? 0;
            const wide = half * Math.max(0, 1 - gone / total) ** 0.75;
            const chip = () => Math.max(0.0015, wide * between(0.55, 1.35));
            return { ...spot, left: chip(), right: chip() };
        });
        return { points, depth: half < HAIRLINE ? 0 : DEPTH * Math.min(1, half / OPEN.least) };
    };

    const most = Math.min(1, force);
    /** From this share of it with no force to all of it. */
    const grow = (share: number) => share + (1 - share) * most;
    /** From nothing at one force to all of it at 1, and on. */
    const growFrom = (from: number) => Math.max(0, (force - from) / (1 - from));
    const count = Math.round(
        Math.min(STRONG.most, STRONG.least + STRONG.perMetre * radius) * grow(FAINT.strong),
    );
    const crushed = Math.min(1, growFrom(CRUSHED_FROM));
    const middle = Math.min(MIDDLE.most, radius * MIDDLE.part) * crushed;
    const widening = FAINT.open ** (1 - most) + (force - most) * WIDER_BEYOND;
    const turn = random() * Math.PI * 2;
    const angles = Array.from(
        { length: count },
        (_, index) => turn + ((index + between(-0.27, 0.27)) / count) * Math.PI * 2,
    );
    const nowhere: Spot = { x: 0, y: 0 };
    const strong = angles.map((angle) => {
        const start = getPlace(nowhere, angle, Math.max(middle, radius * 0.04) * between(0.7, 1.3));
        const length = radius * between(0.72, 1.02) - getLength(start);
        return walk(start, angle, length, [0.24, 0.62]);
    });

    const cracks: Crack[] = strong.map((way) =>
        // From a little inside of the middle, or one would see where it begins.
        open(
            [mix(way[0] ?? nowhere, nowhere, 0.12), ...way],
            between(OPEN.least, OPEN.most) * widening,
        ),
    );
    /** Lets others branch off where one bends, on the outside of the bend, from its `first` point on. */
    const fork = ({ points }: Crack, chance: number, first = 1): Crack[] => {
        const tip = points.at(-1);
        return points.flatMap((at, index) => {
            const [before, after] = [points[index - 1], points[index + 1]];
            if (!tip || !before || !after || index < first || random() > chance) return [];
            if (taken.length >= PIECES.ofAll) return [];
            const came = Math.atan2(at.y - before.y, at.x - before.x);
            const goes = Math.atan2(after.y - at.y, after.x - at.x);
            const outside = Math.sign(Math.sin(came - goes)) || 1;
            const length = Math.max(0.22, getDistance(at, tip) * between(0.4, 0.85));
            const way = walk(
                at,
                came + outside * between(0.25, 0.75),
                Math.min(length, radius - getLength(at)),
                [0.13, 0.36],
            );
            if (way.length < 2) return [];
            return [open(way, Math.min(at.left, at.right) * between(0.5, 0.8))];
        });
    };
    // The strongest first, so that only the finest are missing where there would be too many.
    const branches = cracks.flatMap((crack) => fork(crack, 0.72 * grow(FAINT.forks), 2));
    const twigs = branches.flatMap((branch) => fork(branch, 0.6 * grow(FAINT.forks)));
    cracks.push(...branches, ...twigs, ...twigs.flatMap((twig) => fork(twig, 0.4 * most)));

    const facets: Facet[] = [];
    /** Down to the middle, or up from it if it is less than 0, and `aside` of that way in radians. */
    const lean = (corners: readonly Spot[], steep: number, aside: number): Spot => {
        const x = corners.reduce((sum, corner) => sum + corner.x, 0);
        const y = corners.reduce((sum, corner) => sum + corner.y, 0);
        const angle = Math.atan2(-y, -x) + aside;
        return { x: Math.cos(angle) * steep, y: Math.sin(angle) * steep };
    };
    /** How far a place on a crack is from its tip, as a part of all of it. */
    const getPart = (spot: Spot, way: readonly Spot[]) => {
        const [start, tip] = [way[0] ?? spot, way.at(-1) ?? spot];
        return Math.min(1, getDistance(spot, tip) / (getDistance(start, tip) || 1));
    };
    strong.forEach((one, index) => {
        const other = strong[(index + 1) % count] ?? one;
        // Each piece between two cracks went its own way: mostly down with the middle, and some were pushed up.
        const isRaised = random() < 0.3;
        const steep = isRaised ? between(-0.55, -0.35) : between(0.35, 0.75);
        const aside = between(-0.9, 0.9);
        let [a, b] = [0, 0];
        while (a < one.length - 1 || b < other.length - 1) {
            const [here, there] = [one[a], other[b]];
            const [nextHere, nextThere] = [one[a + 1], other[b + 1]];
            const goesHere =
                !nextThere || (nextHere && getLength(nextHere) <= getLength(nextThere));
            const next = goesHere ? nextHere : nextThere;
            if (!here || !there || !next) break;
            if (goesHere) a++;
            else b++;
            // Down to nothing between the tips of both cracks, where it still hangs on to the rest.
            const corners = [
                { ...here, part: getPart(here, one) },
                { ...there, part: getPart(there, other) },
                { ...next, part: getPart(next, goesHere ? one : other) },
            ] as const;
            facets.push({
                corners,
                lean: lean(corners, (steep + between(-0.12, 0.12)) * most, aside),
                open: 1 + ((isRaised ? 0.2 : -0.36) + between(-0.08, 0.08)) * most,
            });
        }
    });

    // The middle is crushed into crooked blocks, which are smaller and lie deeper the closer they are to its heart.
    const rim = strong.flatMap((one, index) => {
        const [start, end] = [one[0], strong[(index + 1) % count]?.[0]];
        if (!start || !end) return [];
        const notch = mix(mix(start, end, between(0.3, 0.7)), nowhere, between(0, 0.3));
        const corners = [start, end, notch] as const;
        const [a, c, d] = corners.map((corner) => ({ ...corner, part: 1 }));
        if (a && c && d)
            facets.push({
                corners: [a, c, d],
                lean: lean(corners, between(0.3, 0.7) * most, 0),
                open: 1 - 0.25 * most,
            });
        return [start, notch];
    });
    const heart = getPlace(nowhere, random() * 7, middle * 0.25);
    const pieces = Math.round((BLOCKS.least + BLOCKS.perMetre * radius) * crushed);
    const seeds = Array.from({ length: pieces }, () =>
        getPlace(heart, random() * Math.PI * 2, middle * 1.15 * random() ** 0.8),
    );
    const blocks = seeds.flatMap((seed): Block[] => {
        const corners = seeds.reduce<Spot[]>(
            (left, other) => (other === seed ? left : cutBetween(left, seed, other)),
            rim,
        );
        if (corners.length < 3) return [];
        const far = Math.min(1, getDistance(seed, heart) / middle);
        const isGone = random() < BLOCKS.gone;
        return [
            {
                corners,
                lean: lean(corners, between(0.1, 0.7), between(-1.1, 1.1)),
                height: isGone ? 0 : between(0.02, 0.13),
                share: isGone ? 0.8 : between(0.74, 0.95),
                open: isGone ? 0.3 : 0.62 + 0.33 * far,
            },
        ];
    });

    const loose = Math.min(STONES, Math.round((5 + radius * 4) * growFrom(LOOSE_FROM)));
    const stones = Array.from({ length: loose }, () => {
        // Most lie around the edge of the middle, and the further out, the smaller.
        const far = random() ** 1.6;
        const spot = getPlace(
            nowhere,
            random() * Math.PI * 2,
            middle * 0.5 + (radius * 0.8 - middle * 0.5) * far,
        );
        return { ...spot, size: between(0.05, 0.13) * (1.15 - far * 0.6), roll: random() };
    });
    // Pieces that lie level look like the floor does.
    return { cracks, facets: most > 0 ? facets : [], blocks, stones };
}
