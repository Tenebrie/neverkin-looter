// What `npm run moves:sheet` is asked to draw: its arguments, and which combinations of moves,
// weapons and bodies they make. Kept apart from the script, which starts a browser, so that they can
// be tested.
import { parseArgs } from 'node:util';
import { content } from '../src/content/gameContent.ts';
import { WEAPON_NAMES } from '../src/sim/models.ts';
import { ALL_MOVES } from '../src/sim/vfx.ts';

export const DEFAULT_MOVE_SHEET = 'logs/moves/sheet.png';
export const MOVE_SHEET_USAGE =
    'Usage: npm run moves:sheet -- <moves> [--weapons sword,spear] [--bodies witch,dancer,dryad] ' +
    '[--wears weldersOutfit] [--from slash, slash:0.2 or run] [--lasts 0.12,0.32] [--running] [--close or --arms] [--behind] [--every 0.05] [--after 1] [--commit HEAD] [--out logs/moves/sheet.png]';

/** The moments of a move that are drawn. More than 1 is that many seconds after it ended. */
const MOMENTS = [-0.7, -0.35, -0.12, 0, 0.12, 0.35, 0.8, 1.15];
/** The same for one that takes effect at once, so that all of it comes after its start. */
const AT_ONCE = [0, 0.11, 0.22, 0.38, 0.55, 0.75, 0.94, 1.12];
/** The same for a transition, as a part of the time that the move takes. */
const TRANSITION = [0, 0.06, 0.12, 0.18, 0.25, 0.35, 0.55, 0.85];

/** How many moments are drawn that are as far apart as `--every` says. */
const EVENLY = 12;

/**
 * What is drawn like a move, and is none: someone who stands there, walks, runs, goes as fast as most skills let them, also
 * backwards and to the right, sets off and stops, or spins around quickly by half a circle, back and forth, also in a run, or once at the
 * pace at which that monster turns in the game.
 */
const WITHOUT_MOVE = {
    stand: { seconds: 1 },
    run: { seconds: 1, isRunning: true },
    walk: { seconds: 1, speed: 2 },
    jog: { seconds: 1, speed: 3.5 },
    backwards: { seconds: 1, speed: 3.5, way: Math.PI },
    aside: { seconds: 1, speed: 3.5, way: Math.PI / 2 },
    startAndStop: { seconds: 1.5, isRunning: true, stopsAt: 0.8 },
    turn: { seconds: 1, isTurning: true },
    turnBack: { seconds: 1, isRunning: true, isTurning: true, isAhead: true },
    turnAround: { seconds: 2.4, isTurning: 'once' },
} as const;
/** What only some monsters do, such as `smash`: whatever the skills in the game say. */
const POSES = Object.values(content.skills).flatMap(({ vfx }) =>
    typeof vfx?.pose === 'string' ? [vfx.pose] : [],
);
const isWithoutMove = (name: string): name is keyof typeof WITHOUT_MOVE =>
    Object.hasOwn(WITHOUT_MOVE, name);

/** One thing after another, as `drawMove` in moveSheetPage.mjs takes it. */
export type MovePart =
    | { move: string; left?: string; from?: number; to?: number; isRunning?: boolean }
    | {
          seconds: number;
          isRunning?: boolean;
          speed?: number;
          /** Where they go, in radians from where they look to their right. */
          way?: number;
          stopsAt?: number;
          isTurning?: boolean | 'once';
          /** Whether they go wherever they face. */
          isAhead?: boolean;
      };

export interface MoveRow {
    label: string;
    body: string;
    weapon?: string;
    offWeapon?: string;
    /** Names of garments, hats and outfits. */
    wears?: string[];
    parts: MovePart[];
    moments: readonly number[];
    lasts: { windup: number; recovery: number };
    isTransition: boolean;
    /** Everything, or only what is below or above the hips, and larger. */
    shows: 'body' | 'legs' | 'arms';
    /** From their left and from behind, rather than from their right and from the front. */
    isBehind: boolean;
}

export interface MoveSheetArgs {
    rows: MoveRow[];
    out: string;
    /** Draws the game as it was in this commit, instead of as it is now. */
    commit?: string;
}

/** So that a typo isn't drawn as someone who stands there with nothing. */
function checkName(kind: string, name: string, known: readonly string[]): void {
    if (!known.includes(name))
        throw new Error(`There is no ${kind} ${name}, only ${known.join(', ')}`);
}

const split = (list: string) => list.split(',').filter((one) => one !== '');

/** Reads the arguments after the script's name. Throws the usage when no move is named. */
export function parseMoveSheetArgs(args: readonly string[]): MoveSheetArgs {
    const { values, positionals } = parseArgs({
        args: [...args],
        allowPositionals: true,
        options: {
            weapons: { type: 'string', default: 'none' },
            bodies: { type: 'string', default: 'witch,dancer,dryad' },
            wears: { type: 'string' },
            from: { type: 'string' },
            lasts: { type: 'string', default: '0.12,0.32' },
            running: { type: 'boolean', default: false },
            close: { type: 'boolean', default: false },
            arms: { type: 'boolean', default: false },
            behind: { type: 'boolean', default: false },
            every: { type: 'string' },
            after: { type: 'string', default: '0' },
            commit: { type: 'string' },
            out: { type: 'string', default: DEFAULT_MOVE_SHEET },
        },
    });
    const moves = positionals.flatMap(split);
    if (moves.length === 0) throw new Error(MOVE_SHEET_USAGE);
    const [windup = NaN, recovery = NaN] = split(values.lasts).map(Number);
    if (!(windup >= 0 && recovery > 0)) throw new Error(`Not two times: ${values.lasts}`);
    const { from, running: isRunning } = values;
    const [every, after] = [Number(values.every ?? 0), Number(values.after)];
    if (!(every >= 0 && after >= 0))
        throw new Error(`Not two times: ${values.every}, ${values.after}`);
    /** As parts of the time that a move takes, as all moments of a transition are. */
    const evenly = Array.from(
        { length: EVENLY },
        (_, index) => (after + index * every) / ((windup + recovery) * 1.15),
    );
    // Another commit may have had others.
    if (!values.commit) {
        const before = from === undefined || from === 'run' ? [] : [from.split(':')[0] ?? ''];
        for (const move of [...moves.filter((one) => !isWithoutMove(one)), ...before].flatMap(
            (one) => one.split('+'),
        ))
            checkName('move', move, [...new Set([...ALL_MOVES, ...POSES])]);
        for (const held of split(values.weapons))
            for (const one of held.split('+'))
                if (one !== '') checkName('weapon', one, ['none', ...WEAPON_NAMES]);
    }
    const rows = moves.flatMap((move) =>
        split(values.weapons).flatMap((held) =>
            split(values.bodies).map((body): MoveRow => {
                // Two weapons are written as `sword+handgun`, and `+sword` is only in the left hand.
                const [main = '', off = ''] = held === 'none' ? [] : held.split('+');
                return {
                    label: [from && `${from} →`, move, held !== 'none' && `with ${held}`, body]
                        .filter(Boolean)
                        .join(' '),
                    body,
                    ...(main && { weapon: main }),
                    ...(off && { offWeapon: off }),
                    ...(values.wears && { wears: split(values.wears) }),
                    parts: [
                        ...getStart(from, isRunning),
                        isWithoutMove(move)
                            ? {
                                  ...WITHOUT_MOVE[move],
                                  ...(every > 0 && { seconds: after + EVENLY * every }),
                              }
                            : { ...readHands(move), isRunning },
                    ],
                    moments:
                        every > 0
                            ? evenly
                            : from || isWithoutMove(move)
                              ? TRANSITION
                              : windup === 0
                                ? AT_ONCE
                                : MOMENTS,
                    lasts: { windup, recovery },
                    isTransition: from !== undefined || isWithoutMove(move) || every > 0,
                    shows: values.arms ? 'arms' : values.close ? 'legs' : 'body',
                    isBehind: values.behind,
                };
            }),
        ),
    );
    return { rows, out: values.out, ...(values.commit && { commit: values.commit }) };
}

/** Two moves at once, one for each hand, are written as `overhead+powerShot`, the right one first. */
function readHands(moves: string): { move: string; left?: string } {
    const [move = '', left] = moves.split('+');
    return { move, ...(left && { left }) };
}

/** What comes before the move: running, or another move, up to where `:0.2` says it is interrupted. */
function getStart(from: string | undefined, isRunning: boolean): MovePart[] {
    if (from === undefined) return isRunning ? [{ seconds: 1, isRunning }] : [];
    if (from === 'run') return [{ seconds: 1, isRunning: true }];
    const [move = '', until] = from.split(':');
    const to = until === undefined ? 1 : Number(until);
    if (!(to > -1 && to <= 1)) throw new Error(`Not a moment from -1 to 1: ${until}`);
    return [{ move, to, isRunning }];
}
