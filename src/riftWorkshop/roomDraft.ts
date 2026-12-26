import type { RoomChange } from '../net/roomChanges.ts';
import { toRoomChange } from '../net/roomChanges.ts';
import type { RoomPlan } from '../sim/roomPlan.ts';
import type { RoomChoice } from '../sim/roomWalk.ts';
import { createChangeDraft } from '../workshopKit/changeDraft.ts';

/** Where the browser keeps the draft. */
export const STORED_AS = 'entailorment-rooms';
/** Which game the draft was made in. */
const GAME_STORED_AS = 'entailorment-rooms-game';

/** The rooms of the game, by their names in the code. */
export type Rooms = Readonly<Record<string, RoomPlan>>;

type BrowserStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The same for changes that replace each other: two of the same drawing, or of the same weight. */
export const getChangeKey = (change: RoomChange): string =>
    change.type === 'room' ? `room ${change.room}` : `weight ${change.place} ${change.room}`;

/** Whether two drawings are the same room in the code. */
export function isSameRoom(a: RoomPlan, b: RoomPlan): boolean {
    const toText = ({ turns, plan, pieces = {} }: RoomPlan) =>
        JSON.stringify([
            ...[turns, plan],
            Object.entries(pieces)
                .sort(([one], [other]) => one.localeCompare(other))
                .map(([letter, { prop, fills, turn, scale }]) => [
                    letter,
                    prop,
                    fills,
                    turn,
                    scale,
                ]),
        ]);
    return toText(a) === toText(b);
}

/** Whether it asks for nothing, as the game has it already. */
export const isIdle = (change: RoomChange): boolean =>
    change.type === 'weight'
        ? change.from === change.to
        : change.from !== null && isSameRoom(change.from, change.to);

export const createRoomDraft = (storage: BrowserStorage, onChange?: () => void) =>
    createChangeDraft(
        { storedAs: STORED_AS, toChange: toRoomChange, getKey: getChangeKey, isIdle },
        storage,
        onChange,
    );
export type RoomDraft = ReturnType<typeof createRoomDraft>;

/**
 * Forgets a draft from another game than this, such as of another branch, whose rooms may be others. Returns whether there
 * was one. It is a step like any other, so that it can be taken back.
 */
export function forgetOldDraft(
    draft: RoomDraft,
    storage: BrowserStorage,
    game: string | null,
): boolean {
    if (game === null) return false;
    const last = storage.getItem(GAME_STORED_AS);
    storage.setItem(GAME_STORED_AS, game);
    const keys = draft.list().map(({ change }) => getChangeKey(change));
    if (last === null || last === game || keys.length === 0) return false;
    draft.settle();
    draft.remove(...keys);
    return true;
}

/** The rooms with a draft applied. */
export const applyRoomChanges = (rooms: Rooms, changes: readonly RoomChange[]): Rooms => ({
    ...rooms,
    ...Object.fromEntries(
        changes.flatMap((change) => (change.type === 'room' ? [[change.room, change.to]] : [])),
    ),
});

/** What a place has with a draft applied, by the name of each drawn room. */
export function applyWeights(
    weights: Readonly<Record<string, number>>,
    place: string,
    changes: readonly RoomChange[],
): Record<string, number> {
    const next = { ...weights };
    for (const change of changes) {
        if (change.type !== 'weight' || change.place !== place) continue;
        if (change.to === null) Reflect.deleteProperty(next, change.room);
        else next[change.room] = change.to;
    }
    return next;
}

/** How likely each drawn room of a place is, by its name. */
export function readWeights(rooms: Rooms, choices: readonly RoomChoice[]): Record<string, number> {
    const names = new Map(Object.entries(rooms).map(([name, plan]) => [plan, name]));
    return Object.fromEntries(
        choices.flatMap((choice) => {
            const name = 'drawn' in choice ? names.get(choice.drawn) : undefined;
            return name === undefined ? [] : [[name, choice.weight]];
        }),
    );
}

/**
 * What a place would choose from if its drawn rooms were `next`, each as likely as `weights` says. Each keeps the rule
 * that it has in the place now, as the workshop doesn't change those.
 */
export function buildChoices(
    now: { rooms: Rooms; choices: readonly RoomChoice[] },
    next: Rooms,
    weights: Readonly<Record<string, number>>,
): RoomChoice[] {
    const rules = new Map(
        now.choices.flatMap((choice) =>
            'drawn' in choice && choice.rule ? [[choice.drawn, choice.rule] as const] : [],
        ),
    );
    return [
        ...Object.entries(weights).flatMap(([name, weight]) => {
            const drawn = next[name];
            const before = now.rooms[name];
            const rule = before && rules.get(before);
            return drawn ? [{ drawn, weight, ...(rule && { rule }) }] : [];
        }),
        ...now.choices.filter((choice) => 'rolled' in choice),
    ];
}

/** The first of `name`, `name2`, `name3` and so on that is free. */
export function findFreeName(name: string, isTaken: (name: string) => boolean): string {
    let free = name;
    const stem = name.replace(/[0-9]+$/, '');
    for (let count = 2; isTaken(free); count++) free = `${stem}${count}`;
    return free;
}
