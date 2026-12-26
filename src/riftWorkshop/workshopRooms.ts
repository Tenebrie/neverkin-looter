import type { RoomAnswers, RoomChange, RoomRequest } from '../net/roomChanges.ts';
import type { PlaceDef } from '../content/definePlace.ts';
import type { RoomChoice } from '../sim/roomWalk.ts';
import type { RoomPlan } from '../sim/roomPlan.ts';
import type { AskServer } from '../workshopKit/pageConnection.ts';
import type { Drawing } from './drawing.ts';
import { emptyDrawing, settle } from './drawing.ts';
import { fromPlan, toPlan } from './drawingPlan.ts';
import type { RoomDraft, Rooms } from './roomDraft.ts';
import {
    applyRoomChanges,
    applyWeights,
    findFreeName,
    getChangeKey,
    isIdle,
    readWeights,
} from './roomDraft.ts';

type Turns = RoomPlan['turns'];
export type AskRooms = AskServer<RoomRequest, RoomAnswers>;

/** What the page is about: a place, and one of its rooms. */
export interface RoomAddress {
    place: string;
    /** Its name in the code. */
    room: string;
}

/** What a new room is called until it has a name. */
const NEW_ROOM = 'newRoom';
/** How likely a new room is, as all are at first. */
const USUAL_WEIGHT = 1;

export type WorkshopRooms = ReturnType<typeof createWorkshopRooms>;

/** The rooms of the game with the draft applied, and the one that is open, which everything on the page goes by. */
export function createWorkshopRooms(
    { places, rooms: base }: { places: Readonly<Record<string, PlaceDef>>; rooms: Rooms },
    draft: RoomDraft,
    {
        getAddress,
        go,
    }: {
        getAddress: () => Partial<RoomAddress>;
        /** Opens a room, and shows it. */
        go: (to: RoomAddress) => void;
    },
) {
    const listChanges = () => draft.list().map(({ change }) => change);
    const getRooms = () => applyRoomChanges(base, listChanges());
    const getPlaceName = (): string => {
        const { place = '' } = getAddress();
        return Object.hasOwn(places, place) ? place : (Object.keys(places)[0] ?? '');
    };
    const getPlace = (): PlaceDef => {
        const place = places[getPlaceName()];
        if (!place) throw new Error('There is no place for rooms');
        return place;
    };
    const getBaseWeights = () => readWeights(base, getPlace().rooms);
    const getWeights = () => applyWeights(getBaseWeights(), getPlaceName(), listChanges());
    const listNames = (): string[] => {
        const weights = getWeights();
        const names = Object.keys(getRooms());
        const isIn = (name: string) => Object.hasOwn(weights, name);
        return [...names.filter(isIn), ...names.filter((name) => !isIn(name))];
    };
    const getOpen = (): string => {
        const { room = '' } = getAddress();
        return Object.hasOwn(getRooms(), room) ? room : (listNames()[0] ?? NEW_ROOM);
    };
    const findRoomChange = (name: string) => {
        const change = draft.find(`room ${name}`)?.change;
        return change?.type === 'room' ? change : undefined;
    };
    const getPlan = (name = getOpen()): RoomPlan => getRooms()[name] ?? { turns: 'any', plan: [] };
    const open = (room: string) => go({ place: getPlaceName(), room });

    const createRoomChange = (name: string, drawing: Drawing, turns: Turns): RoomChange => {
        const { plan, at } = toPlan(settle(drawing), turns);
        return { type: 'room', room: name, from: base[name] ?? null, to: plan, at };
    };
    const createWeight = (room: string, to: number | null): RoomChange => ({
        ...{ type: 'weight', place: getPlaceName(), room },
        ...{ from: getBaseWeights()[room] ?? null, to },
    });
    /** The same change from what the game has now, which may have moved on since it was made. */
    const toLatest = (change: RoomChange): RoomChange => {
        const { room } = change;
        if (change.type === 'room') return { ...change, from: base[room] ?? null };
        const weights = readWeights(base, places[change.place]?.rooms ?? []);
        return { ...change, from: weights[room] ?? null };
    };
    /** Every change is a step of its own to take back. */
    const step = (changes: readonly RoomChange[], gone?: readonly string[]) => {
        draft.settle();
        draft.replaceAll(changes, gone);
    };
    const add = (name: string, drawing: Drawing, turns: Turns) => {
        const free = findFreeName(name, (one) => Object.hasOwn(getRooms(), one));
        step([createRoomChange(free, drawing, turns), createWeight(free, USUAL_WEIGHT)]);
        open(free);
    };
    /** Goes to what a step was about, so that nothing changes out of sight. */
    const travel = (move: () => boolean) => {
        const before = new Map(
            draft.list().map(({ change }) => [getChangeKey(change), JSON.stringify(change)]),
        );
        const last = getOpen();
        if (!move()) return;
        const after = new Map(draft.list().map(({ change }) => [getChangeKey(change), change]));
        const changed = [
            ...[...after].filter(([key, change]) => before.get(key) !== JSON.stringify(change)),
        ].map(([, { room }]) => room);
        open(changed.length === 0 || changed.includes(last) ? last : (changed[0] ?? last));
    };

    return {
        draft,
        places,
        open,
        getPlace,
        getPlaceName,
        listNames,
        getOpen,
        getPlan,
        openPlace: (place: string) => go({ place, room: '' }),
        /** Whether only the draft has it. */
        isNew: (name = getOpen()): boolean => !Object.hasOwn(base, name),
        isChanged: (name: string): boolean =>
            draft.list().some(({ change }) => change.room === name),
        getWeight: (name = getOpen()): number | null => getWeights()[name] ?? null,
        /** The open room as it is drawn, and where it was drawn. */
        getDrawing(): Drawing {
            const plan = getPlan();
            if (plan.plan.length === 0) return emptyDrawing;
            return fromPlan(plan, findRoomChange(getOpen())?.at);
        },
        setDrawing: (drawing: Drawing): void =>
            step([createRoomChange(getOpen(), drawing, getPlan().turns)]),
        setTurns(turns: Turns): void {
            const { at } = findRoomChange(getOpen()) ?? {};
            const drawing = fromPlan(getPlan(), at);
            step([createRoomChange(getOpen(), drawing, turns)]);
        },
        setWeight: (weight: number | null): void => step([createWeight(getOpen(), weight)]),
        /** A new room without anything. One that is still empty will do. */
        addEmpty(): void {
            const names = listNames();
            const unused = names.find(
                (name) => !Object.hasOwn(base, name) && getPlan(name).plan.length === 0,
            );
            if (unused === undefined) add(NEW_ROOM, emptyDrawing, 'any');
            else open(unused);
        },
        /** A new room that begins as the open one is. */
        copy(drawing: Drawing): void {
            add(getOpen(), drawing, getPlan().turns);
        },
        /** Gives a new room another name, and says whether it could have it. */
        rename(to: string): boolean {
            const name = getOpen();
            if (to === name) return true;
            if (Object.hasOwn(getRooms(), to) || Object.hasOwn(base, name)) return false;
            const own = listChanges().filter(({ room }) => room === name);
            step(
                own.map((change) => ({ ...change, room: to })),
                own.map(getChangeKey),
            );
            open(to);
            return true;
        },
        undo: (): void => travel(() => draft.undo()),
        redo: (): void => travel(() => draft.redo()),
        get canUndo() {
            return draft.canUndo;
        },
        get canRedo() {
            return draft.canRedo;
        },
        /** What the place would choose from, with the draft applied. */
        listChoices(): RoomChoice[] {
            const rooms = getRooms();
            return [
                ...Object.entries(getWeights()).flatMap(([name, weight]) => {
                    const drawn = rooms[name];
                    return drawn ? [{ drawn, weight }] : [];
                }),
                ...getPlace().rooms.filter((choice) => 'rolled' in choice),
            ];
        },
        /** Takes back one change, whenever it was made. A new room is gone without its drawing, and so is all about it. */
        takeBack(change: RoomChange): void {
            const { room } = change;
            const isGone = change.type === 'room' && !Object.hasOwn(base, room);
            const some = isGone ? listChanges().filter((one) => one.room === room) : [change];
            draft.settle();
            draft.remove(...some.map(getChangeKey));
        },
        toLatest,
        /**
         * The changes of a list that are one for whoever made them, each to be told, sent and taken back together: a new
         * room is its drawing and what brings it into the place.
         */
        groupChanges<Entry extends { change: RoomChange; sentIn?: string }>(
            entries: readonly Entry[],
        ): Entry[][] {
            const getGroup = ({ change, sentIn }: Entry) =>
                Object.hasOwn(base, change.room)
                    ? getChangeKey(change)
                    : `new ${change.room} ${sentIn ?? ''}`;
            return [...Map.groupBy(entries, getGroup).values()];
        },
        /** What is still to be sent: what wasn't, unless the game has it already. */
        listUnsent: (): RoomChange[] =>
            draft
                .list()
                .filter(({ change, sentIn }) => sentIn === undefined && !isIdle(toLatest(change)))
                .map(({ change }) => change),
    };
}
