// Chooses the rooms of a dungeon, and where each is on the coarse grid of `roomPlaces.ts`: a path that never turns back to
// the left, and side rooms along it.
//
// It can't get stuck, because it never takes a step without knowing a way to finish from there. That way is always the
// same: on to the right, where nothing is yet, through rooms that also have space for a side room above or below. So a set
// needs one room like that, see `listMissingRooms`, and all of its other rooms can have any doors. Where rules leave
// fewer rooms to choose from, it needs one for every place of the path that they are about.

import type { Rng } from './rng.ts';
import { getNextFloat } from './rng.ts';
import type { RolledFor, RolledSizes, RoomShape } from './rolledRooms.ts';
import { rollRoom } from './rolledRooms.ts';
import type { Footprint, Place, PlaceArea, PlacedDoor } from './roomPlaces.ts';
import {
    getAlong,
    getFacedPlace,
    getFootprint,
    isSharing,
    placeByDoor,
    ROLLED_FOOTPRINT,
} from './roomPlaces.ts';
import type { Door, DoorMark, Purpose, Room, RoomPlan } from './roomPlan.ts';
import { listTurnings, SIDES } from './roomPlan.ts';

/** What sets a drawn room apart from those that may come up anywhere and any number of times. */
export type RoomRule =
    /** Only ever this room of the path, counted from the entrance, which is 0. Nothing without this rule can be there. */
    | { at: number }
    /** On the path at most once. */
    | 'once'
    /** Never on the path, which rooms with a chest would otherwise be too. */
    | 'beside'
    /** A side room in every dungeon, once, whether or not it has a chest. Its weight means nothing. */
    | 'alwaysBeside';

/**
 * A room that a dungeon can have: a drawn one, or one that is rolled in this shape. Twice the weight is twice as
 * likely, where both fit. A drawing for the arrival or the boss is only used for that.
 */
export type RoomChoice = { weight: number } & (
    { drawn: RoomPlan; rule?: RoomRule } | { rolled: RoomShape }
);

export interface WalkOptions extends RolledSizes {
    /** How many rooms lead from the entrance to the end, including both. */
    path: number;
    /**
     * How many rooms lie off that path. There is always space for one at every room of the path but the first and last,
     * unless a rule says which room that is and it has no space, and more than that are left out if they fit nowhere.
     */
    branches: number;
    /** Only boxes if missing. The first and last room are boxes too, unless one is drawn for them. */
    rooms?: readonly RoomChoice[];
}

/** A room in its place on the coarse grid. */
export interface WalkedRoom extends PlaceArea {
    role: RolledFor;
    room: Room;
    /** The shape it was rolled in, or its drawing. */
    from: RoomShape | RoomPlan;
}

/** Two rooms next to each other, and the doors that a passage joins, relative to their room. */
export interface RoomLink {
    role: 'path' | 'branch';
    /** The one closer to the entrance. */
    a: WalkedRoom;
    b: WalkedRoom;
    doorA: Door;
    doorB: Door;
}

/** How many rooms without a fight there are at most. */
const MOST_QUIET = 2;
/** How much less likely a drawing is with every time that it was used already. */
const AGAIN = 0.2;
/** How much likelier a room is put where two of its doors meet two of the last one, than any other way that it fits. */
const TOGETHER = 10;
/** How many rooms ahead it looks for a way to finish, before it takes a room that doesn't lead on to the right itself. */
const AHEAD = 1;

/** A room to choose, turned in one way. One that is rolled has no room before it is chosen. */
type Candidate = { footprint: Footprint } & (
    { from: RoomPlan; room: Room } | { from: RoomShape; room?: undefined }
);

/** Turning a drawing and reading it again takes long enough to do it only once. */
const knownTurnings = new WeakMap<RoomPlan, readonly { room: Room; footprint: Footprint }[]>();
function getTurnings(plan: RoomPlan) {
    const known =
        knownTurnings.get(plan) ??
        listTurnings(plan).map((room) => ({ room, footprint: getFootprint(room) }));
    knownTurnings.set(plan, known);
    return known;
}

const isDrawn = (choice: RoomChoice): choice is Extract<RoomChoice, { drawn: RoomPlan }> =>
    'drawn' in choice;
/** What `Candidate.from` is for a choice. */
const getSource = (choice: RoomChoice): RoomPlan | RoomShape =>
    isDrawn(choice) ? choice.drawn : choice.rolled;

const listCandidates = (choice: RoomChoice): Candidate[] =>
    isDrawn(choice)
        ? getTurnings(choice.drawn).map((turning) => ({ from: choice.drawn, ...turning }))
        : [{ from: choice.rolled, footprint: ROLLED_FOOTPRINT }];

const BOXES: readonly RoomChoice[] = [{ rolled: 'box', weight: 1 }];

const USED_FOR = {
    start: ['arrival'],
    path: [undefined, 'chest'],
    branch: ['chest'],
    end: ['boss'],
} satisfies Record<RolledFor, (Purpose['is'] | undefined)[]>;

const getRule = (choice: RoomChoice): RoomRule | undefined =>
    isDrawn(choice) ? choice.rule : undefined;
/** Which room of the path it always is, if a rule says so. */
const getIndex = (choice: RoomChoice): number | undefined => {
    const rule = getRule(choice);
    return typeof rule === 'object' ? rule.at : undefined;
};

/** The rooms to choose from for this role, of the path those that can be anywhere. */
function listChoices(rooms: readonly RoomChoice[], role: RolledFor): readonly RoomChoice[] {
    const uses: readonly (string | undefined)[] = USED_FOR[role];
    const fitting = rooms.filter(
        (choice) =>
            getRule(choice) !== 'alwaysBeside' &&
            !(role === 'path' && getRule(choice) === 'beside') &&
            getIndex(choice) === undefined &&
            (!isDrawn(choice) || uses.includes(getTurnings(choice.drawn)[0]?.room.purpose?.is)),
    );
    if (role === 'path' || role === 'branch') return fitting;
    const drawn = fitting.filter(isDrawn);
    return drawn.length > 0 ? drawn : BOXES;
}

const isQuiet = ({ room }: Pick<Candidate, 'room'>) => room?.groups.length === 0;

const isFor = ({ mark }: PlacedDoor, path: Exclude<DoorMark, 'any'>) =>
    mark === 'any' || mark === path;
/** Whether the path may go on through a door. It never goes back to the left. */
const isWayOn = (door: PlacedDoor) => isFor(door, 'main') && door.side !== 'left';
/** Whether the path may come in through a door, as nothing goes on to the left. */
const isWayIn = (door: PlacedDoor) => isFor(door, 'main') && door.side !== 'right';
const isOnRight = (door: PlacedDoor) => isFor(door, 'main') && door.side === 'right';
const isOnLeft = (door: PlacedDoor) => isFor(door, 'main') && door.side === 'left';

/** The places of a room behind a door, one for every door of it that could be joined to that. */
const listAreas = (
    from: Footprint & Place,
    door: PlacedDoor,
    footprint: Footprint,
    path: Exclude<DoorMark, 'any'>,
): PlaceArea[] =>
    footprint.doors
        .filter((own) => own.side === SIDES[door.side].opposite && isFor(own, path))
        .map((own) => placeByDoor(footprint, own, getFacedPlace(from, door)));

/** Whether the path can go through a room from the left to the right, whatever is around it. */
const leadsRight = ({ footprint: { doors } }: Candidate) =>
    doors.some(isOnLeft) && doors.some(isOnRight);

/** Whether one of these side rooms fits above or below a room, without being wider. */
const hasSpaceBeside = ({ footprint }: Candidate, sideRooms: readonly Candidate[]) =>
    footprint.doors
        .filter((door) => SIDES[door.side].x === 0 && isFor(door, 'side'))
        .some((door) =>
            sideRooms.some((sideRoom) =>
                listAreas({ ...footprint, x: 0, y: 0 }, door, sideRoom.footprint, 'side').some(
                    ({ x, columns }) => x >= 0 && x + columns <= footprint.columns,
                ),
            ),
        );

const listAlways = (rooms: readonly RoomChoice[]) =>
    rooms.filter((choice) => getRule(choice) === 'alwaysBeside');

/** Whether the path can always go on through this room, and has space beside it for whatever may have to be there. */
function isSafe(choice: RoomChoice, rooms: readonly RoomChoice[]): boolean {
    const kinds = [
        listChoices(rooms, 'branch').flatMap(listCandidates),
        ...listAlways(rooms).map(listCandidates),
    ];
    return listCandidates(choice).some(
        (one) =>
            leadsRight(one) && !isQuiet(one) && kinds.every((kind) => hasSpaceBeside(one, kind)),
    );
}

/** How many rooms a path of this length lacks, of those that come up once, where no others would always do. */
function countMissingOnce(rooms: readonly RoomChoice[], path: number): number {
    const onPath = listChoices(rooms, 'path');
    const once = onPath.filter((choice) => getRule(choice) === 'once');
    const isEndless = onPath.some(
        (choice) => getRule(choice) === undefined && isSafe(choice, rooms),
    );
    if (once.length === 0 || isEndless) return 0;
    const fixed = new Set(rooms.map(getIndex).filter((index) => index !== undefined));
    const safe = once.filter((choice) => isSafe(choice, rooms));
    return Math.max(0, path - 2 - fixed.size - safe.length);
}

/**
 * What these rooms lack, so that a dungeon of them might not work out. Empty for a set that always does. `path` is as in
 * `WalkOptions`, and only matters where rooms come up once.
 */
export function listMissingRooms(
    rooms: readonly RoomChoice[],
    { path = 3 }: Partial<Pick<WalkOptions, 'path'>> = {},
): string[] {
    const listFor = (role: RolledFor) => listChoices(rooms, role).flatMap(listCandidates);
    const missing = [];
    const fixed = rooms.filter((choice) => getIndex(choice) !== undefined);
    if (fixed.some((choice) => !listCandidates(choice).some(leadsRight)))
        missing.push(
            'Doors for the main path at two opposite sides of every room that has its own place on it',
        );
    const more = countMissingOnce(rooms, path);
    if (more > 0)
        missing.push(
            `${more} more on the way that lead on and have space for every side room, as those that are there come up only once`,
        );
    const through = listFor('path').filter(
        (one) =>
            leadsRight(one) &&
            !isQuiet(one) &&
            one.footprint.doors.some((door) => SIDES[door.side].x === 0 && isFor(door, 'side')),
    );
    if (through.length === 0)
        missing.push(
            'A room on the way with monsters, doors for the main path at two opposite sides, and a door for side paths at another side',
        );
    const always = listAlways(rooms).map(listCandidates);
    if (
        through.length > 0 &&
        always.some((kind) => !through.some((one) => hasSpaceBeside(one, kind)))
    )
        missing.push(
            'A room on the way with space above or below for every side room that is always there',
        );
    if (!listFor('start').some(({ footprint }) => footprint.doors.some(isOnRight)))
        missing.push('A room to arrive in with a door for the main path on the right');
    if (!listFor('end').some(({ footprint }) => footprint.doors.some(isOnLeft)))
        missing.push('A room for the boss with a door for the main path on the left');
    const sideRooms = listFor('branch');
    // Without a room to be beside of, any is as good as it gets.
    const fits =
        through.length > 0
            ? through.some((one) => hasSpaceBeside(one, sideRooms))
            : sideRooms.some(({ footprint }) =>
                  footprint.doors.some((door) => isFor(door, 'side')),
              );
    if (!fits)
        missing.push(
            'A side room with a chest and a door for side paths, with no more doors beside that one than the rooms on the way have',
        );
    return missing;
}

/**
 * Why a room without mistakes comes up less than it could, or not at all, in a sentence each. Its doors and their marks
 * decide where it fits.
 */
export function listFitWarnings(plan: RoomPlan): string[] {
    const turnings = getTurnings(plan);
    const [first] = turnings;
    if (!first) return [];
    const { room } = first;
    const is = room.purpose?.is;
    const hasDoor = (fits: (door: PlacedDoor) => boolean) =>
        turnings.some(({ footprint }) => footprint.doors.some(fits));
    const isOnWay = turnings.some(({ footprint: { doors } }) =>
        doors.some((from) => isWayIn(from) && doors.some((to) => to !== from && isWayOn(to))),
    );
    const warnings = [];
    if (is === 'arrival' || is === 'boss') {
        if (!hasDoor(is === 'boss' ? isWayIn : isWayOn))
            warnings.push('It never comes up, as the main path can’t get to any of its doors');
        if (room.doors.some(({ mark }) => mark === 'side'))
            warnings.push(
                'Its doors for side paths never open, as side rooms are only along the way',
            );
        return warnings;
    }
    const isSideRoom = is === 'chest' && hasDoor((door) => isFor(door, 'side'));
    if (is === 'chest' && !isSideRoom)
        warnings.push('Its chest is never there, as a side room needs a door for side paths');
    if (!isOnWay && !isSideRoom) {
        const count = room.doors.filter(({ mark }) => mark !== 'side').length;
        warnings.push(
            count < 2
                ? 'It never comes up, as the main path needs one door to come in and another to go on'
                : 'It never comes up, as the main path never goes to the left. Move a door, or let the room be turned',
        );
    }
    return warnings;
}

/** A door of a room that is in its place already. */
interface Joint {
    spot: Spot;
    door: PlacedDoor;
}

/** A room in its place while the dungeon is planned. */
type Spot = Candidate &
    Footprint &
    PlaceArea & {
        role: RolledFor;
        /** Where one comes from. Only the first room has none. */
        joint?: Joint;
    };

interface Walk {
    /** The path in its order, and then the side rooms. */
    spots: readonly Spot[];
    /** Side rooms that would fit all at once, in case that no others do. Those that always have to be there come first. */
    spare: readonly Spot[];
}

/** One of the rooms to choose from, in every way that it can be turned. */
interface Option {
    choice: RoomChoice;
    candidates: readonly Candidate[];
}

const putSpot = (candidate: Candidate, role: RolledFor, place: Place, joint?: Joint): Spot => ({
    ...candidate,
    ...{ role, x: place.x, y: place.y },
    ...candidate.footprint,
    ...(joint && { joint }),
});

/**
 * The doors through which a room meets the one that it is reached from: those that were chosen, and then every other pair
 * that is as far from those in both rooms, so that the passages are side by side.
 */
function listMeetings(
    { spot, door }: Joint,
    a: Room,
    next: Spot,
    b: Room,
): { doorA: Door; doorB: Door }[] {
    const path = next.role === 'branch' ? 'side' : 'main';
    const { side } = door;
    const pairs = spot.doors.flatMap((own, index) => {
        if (own.side !== side || !isFor(own, path)) return [];
        const faced = getFacedPlace(spot, own);
        const other = next.doors.findIndex((one) => {
            const { x, y } = getFacedPlace(next, one);
            const isFacing = one.side === SIDES[side].opposite && isFor(one, path);
            return isFacing && x === faced.x - SIDES[side].x && y === faced.y - SIDES[side].y;
        });
        const [doorA, doorB] = [a.doors[index], b.doors[other]];
        return doorA && doorB ? [{ isChosen: own.at === door.at, doorA, doorB }] : [];
    });
    const chosen = pairs.find(({ isChosen }) => isChosen);
    if (!chosen) return [];
    const measure = ({ doorA, doorB }: typeof chosen) => getAlong(doorA) - getAlong(doorB);
    return [chosen, ...pairs.filter((pair) => pair !== chosen)]
        .filter((pair) => measure(pair) === measure(chosen))
        .map(({ doorA, doorB }) => ({ doorA, doorB }));
}

const getArea = ({ columns, rows }: Footprint) => columns * rows;

/** Whether two doors of a room meet two of the last one. Rolled rooms never have two on a side. */
const isTogether = (spot: Spot): boolean => {
    const { joint, room } = spot;
    if (!room || !joint?.spot.room) return false;
    return listMeetings(joint, joint.spot.room, spot, room).length > 1;
};

/** Takes one of a list at random, by weight. */
function takeAny<T>(rng: Rng, list: T[], getWeight: (one: T) => number = () => 1): T | undefined {
    let left = getNextFloat(rng) * list.reduce((sum, one) => sum + getWeight(one), 0);
    const index = list.findIndex((one) => (left -= getWeight(one)) < 0);
    return list.splice(index < 0 ? list.length - 1 : index, 1)[0];
}

/** Chooses every room and its place. */
function planWalk(rng: Rng, { path, branches, rooms = BOXES }: WalkOptions): readonly Spot[] {
    const toOptions = (some: readonly RoomChoice[]): Option[] =>
        some.map((choice) => ({ choice, candidates: listCandidates(choice) }));
    const listFor = (role: RolledFor) => toOptions(listChoices(rooms, role));
    const choices = {
        ...{ start: listFor('start'), path: listFor('path') },
        ...{ branch: listFor('branch'), end: listFor('end') },
    };
    /** By which room of the path they are. */
    const fixed = Map.groupBy(
        toOptions(rooms.filter((choice) => getIndex(choice) !== undefined)),
        ({ choice }) => getIndex(choice),
    );
    /** Side rooms that have to be there. */
    const always = toOptions(listAlways(rooms));
    // Only what fits elsewhere than the others, and the smallest first.
    const sideRooms = [
        ...new Map(
            choices.branch
                .flatMap(({ candidates }) => candidates)
                .map((one) => [JSON.stringify(one.footprint), one]),
        ).values(),
    ].sort((a, b) => getArea(a.footprint) - getArea(b.footprint));
    /** Whether a room of the path is sure to have space for any side room, should it come to that. */
    const isSpacious = (index: number): boolean =>
        fixed
            .get(index)
            ?.some(({ candidates }) =>
                candidates.some(
                    (one) =>
                        leadsRight(one) &&
                        [sideRooms, ...always.map((option) => option.candidates)].every((kind) =>
                            hasSpaceBeside(one, kind),
                        ),
                ),
            ) ?? true;
    const spacious = Array.from({ length: path - 2 }, (_, index) => isSpacious(index + 1));
    const promised = Math.min(branches, spacious.filter(Boolean).length);

    const count = ({ spots }: Walk, role: RolledFor) =>
        spots.filter((spot) => spot.role === role).length;
    const isFree = (spots: readonly PlaceArea[], area: PlaceArea) =>
        !spots.some((spot) => isSharing(spot, area));
    const listFreeDoors = (
        spots: readonly PlaceArea[],
        spot: Spot,
        fits: (door: PlacedDoor) => boolean,
    ) =>
        spot.doors.filter(
            (door) =>
                fits(door) && isFree(spots, { ...getFacedPlace(spot, door), columns: 1, rows: 1 }),
        );
    /** How many side rooms have to fit now, as every room that is still to come has space for one. */
    const countOwed = (walk: Walk) =>
        promised -
        spacious.slice(count(walk, 'path')).filter(Boolean).length -
        count(walk, 'branch');
    /** Those that always have to be there, and aren't yet. */
    const listAwaited = (spots: readonly Spot[]) =>
        always.filter(
            ({ choice }) =>
                !spots.some(({ role, from }) => role === 'branch' && from === getSource(choice)),
        );

    /** Finds places for more side rooms, until there are enough or no more fit. */
    function reserve({ spots, spare }: Walk): Walk {
        const wanted = countOwed({ spots, spare });
        const all = [...spare];
        // Further right, they could be in the way of the path.
        const right = spots.some(({ role }) => role === 'end') ? Infinity : getRight(spots);
        const findSpare = (
            spot: Spot,
            door: PlacedDoor,
            candidates: readonly Candidate[] = sideRooms,
        ): Spot | undefined => {
            const taken = [...spots, ...all];
            if (!isFree(taken, { ...getFacedPlace(spot, door), columns: 1, rows: 1 }))
                return undefined;
            for (const candidate of candidates)
                for (const area of listAreas(spot, door, candidate.footprint, 'side'))
                    if (area.x + area.columns <= right && isFree(taken, area))
                        return putSpot(candidate, 'branch', area, { spot, door });
            return undefined;
        };
        for (const { candidates } of listAwaited([...spots, ...spare])) {
            if (all.length >= wanted) return { spots, spare: all };
            const found = spots
                .filter(({ role }) => role === 'path')
                .flatMap((spot) => spot.doors.map((door) => ({ spot, door })))
                .filter(({ door }) => isFor(door, 'side'))
                .reduce<Spot | undefined>(
                    (last, { spot, door }) => last ?? findSpare(spot, door, candidates),
                    undefined,
                );
            // Anything else in its place would only hide that it is missing.
            if (!found) return { spots, spare: all };
            all.push(found);
        }
        for (const spot of spots) {
            if (spot.role !== 'path') continue;
            for (const door of spot.doors) {
                if (all.length >= wanted) return { spots, spare: all };
                const found = isFor(door, 'side') ? findSpare(spot, door) : undefined;
                if (found) all.push(found);
            }
        }
        return { spots, spare: all };
    }
    const isAwaited = ({ from }: Spot) => always.some(({ choice }) => getSource(choice) === from);
    const add = ({ spots, spare }: Walk, spot: Spot): Walk =>
        reserve({
            spots: [...spots, spot],
            // One that is there now needs no place any more, and another might not fit in that.
            spare: spare.filter(
                (other) =>
                    !isSharing(other, spot) &&
                    !(spot.role === 'branch' && other.from === spot.from && isAwaited(other)),
            ),
        });

    /** Every way to have this room next, through this door. */
    const listSpots = (
        { spots }: Walk,
        joint: Joint,
        role: RolledFor,
        candidates: readonly Candidate[],
    ): Spot[] =>
        candidates.flatMap((candidate) =>
            listAreas(
                joint.spot,
                joint.door,
                candidate.footprint,
                role === 'branch' ? 'side' : 'main',
            )
                .filter((area) => isFree(spots, area))
                .map((area) => putSpot(candidate, role, area, joint)),
        );
    const isAllowed = (walk: Walk, role: RolledFor, { choice, candidates }: Option) => {
        const [first] = candidates;
        if (role !== 'path' || !first) return true;
        const onPath = walk.spots.filter((spot) => spot.role === 'path');
        if (getRule(choice) === 'once' && onPath.some(({ from }) => from === first.from))
            return false;
        return !isQuiet(first) || onPath.filter(isQuiet).length < MOST_QUIET;
    };
    const getNextRole = (walk: Walk) => (count(walk, 'path') < path - 2 ? 'path' : 'end');
    /** What could be next in this role. */
    const listOptions = (walk: Walk, role: RolledFor): readonly Option[] => {
        const own = role === 'path' ? fixed.get(count(walk, 'path') + 1) : undefined;
        return own ?? choices[role].filter((option) => isAllowed(walk, role, option));
    };

    /** Whether there is a way to finish from here. Rather no than wrong. */
    function canFinish(walk: Walk, ahead: number): boolean {
        const { spots, spare } = walk;
        const last = spots.at(-1);
        if (!last) return false;
        const hasSpare = spare.length >= countOwed(walk);
        if (last.role === 'end' || last.role === 'branch') return hasSpare;
        // Nothing is to the right of it, and it leads there.
        if (hasSpare && last.x + last.columns === getRight(spots) && last.doors.some(isOnRight))
            return true;
        if (ahead === 0) return false;
        const role = getNextRole(walk);
        return listFreeDoors(spots, last, isWayOn).some((door) =>
            listOptions(walk, role).some(({ candidates }) =>
                listSpots(walk, { spot: last, door }, role, candidates).some((spot) =>
                    canFinish(add(walk, spot), ahead - 1),
                ),
            ),
        );
    }

    /** Chooses a room first, and then one of the ways that it fits in. */
    function choose(
        walk: Walk,
        role: RolledFor,
        listFitting: (candidates: readonly Candidate[]) => readonly Spot[],
        options = listOptions(walk, role),
    ): Walk | undefined {
        const open = [...options];
        const getWeight = ({ choice }: (typeof open)[number]) =>
            choice.weight *
            (isDrawn(choice)
                ? AGAIN ** walk.spots.filter(({ from }) => from === choice.drawn).length
                : 1);
        const take = () => takeAny(rng, open, getWeight);
        for (let one = take(); one; one = take()) {
            const fitting = [...listFitting(one.candidates)];
            const takeSpot = () =>
                takeAny(rng, fitting, (spot) => (isTogether(spot) ? TOGETHER : 1));
            for (let spot = takeSpot(); spot; spot = takeSpot()) {
                const next = add(walk, spot);
                if (canFinish(next, AHEAD)) return next;
            }
        }
        return undefined;
    }
    /** Has one more room, behind any of these doors. */
    function goOn(
        walk: Walk,
        role: RolledFor,
        doors: (Joint & { weight: number })[],
        options?: readonly Option[],
    ): Walk | undefined {
        const take = () => takeAny(rng, doors, ({ weight }) => weight);
        for (let one = take(); one; one = take()) {
            const { spot, door } = one;
            const next = choose(
                walk,
                role,
                (some) => listSpots(walk, { spot, door }, role, some),
                options,
            );
            if (next) return next;
        }
        return undefined;
    }

    const raise = (role: RolledFor): never => {
        throw new Error(
            [`No ${role} room fits any more`, ...listMissingRooms(rooms, { path })].join(
                '. Missing: ',
            ),
        );
    };
    let walk =
        choose({ spots: [], spare: [] }, 'start', (candidates) =>
            candidates.map((candidate) => putSpot(candidate, 'start', { x: 0, y: 0 })),
        ) ?? raise('start');
    for (let index = 1; index < path; index++) {
        const role = getNextRole(walk);
        const spot = walk.spots.at(-1) ?? raise(role);
        const doors = listFreeDoors(walk.spots, spot, isWayOn).map((door) => ({
            ...{ spot, door, weight: 1 },
        }));
        walk = goOn(walk, role, doors) ?? raise(role);
    }
    for (let index = 0; index < branches; index++) {
        const { spots } = walk;
        // First those that have to be there.
        const awaited = always[index];
        // A door is likelier the more free ones its room has, so that a hub is one.
        const doors = spots
            .filter(({ role }) => role === 'path')
            .flatMap((spot) => {
                const free = listFreeDoors(spots, spot, (door) => isFor(door, 'side'));
                return free.map((door) => ({ spot, door, weight: free.length }));
            });
        const next = goOn(walk, 'branch', doors, awaited && [awaited]);
        if (!next && awaited) raise('branch');
        if (!next) break;
        walk = next;
    }
    return walk.spots;
}

/** The first column that is free of all rooms, and everything to the right of it too. */
const getRight = (spots: readonly PlaceArea[]) =>
    Math.max(...spots.map(({ x, columns }) => x + columns));

/**
 * All rooms of a dungeon, those of the path first, and which doors lead from one to the next: first one passage to every
 * room, in the same order, and then those beside another.
 */
export function walkRooms(
    rng: Rng,
    options: WalkOptions,
): { rooms: WalkedRoom[]; links: RoomLink[] } {
    const spots = planWalk(rng, options);
    const rooms = new Map(
        spots.map((spot): [Spot, WalkedRoom] => {
            const { from, role, x, y, columns, rows } = spot;
            const room = spot.room ?? rollRoom(rng, spot.from, role, options);
            return [spot, { role, room, from, x, y, columns, rows }];
        }),
    );
    const links = spots.map((spot): RoomLink[] => {
        const { joint } = spot;
        const [a, b] = [joint && rooms.get(joint.spot), rooms.get(spot)];
        if (!joint || !a || !b) return [];
        const role = spot.role === 'branch' ? 'branch' : 'path';
        return listMeetings(joint, a.room, spot, b.room).map((doors) => ({
            role,
            a,
            b,
            ...doors,
        }));
    });
    return {
        rooms: [...rooms.values()],
        links: [
            ...links.flatMap(([first]) => first ?? []),
            ...links.flatMap(([, ...others]) => others),
        ],
    };
}
