import { execFileSync } from 'node:child_process';
import { content } from '../content/gameContent.ts';
import { generateRoomIn } from '../content/riftContent.ts';
import { DEFAULT_PORT } from '../net/protocol.ts';
import { SOUNDS_PATH } from '../net/soundChanges.ts';
import { WORKSHOP_PATH } from '../net/workshopChanges.ts';
import { forgetTransientStates } from '../sim/affixes.ts';
import { getHighestLevel } from '../sim/levels.ts';
import type { SwitchReply } from './buildSwitch.ts';
import { createBuildSwitch } from './buildSwitch.ts';
import type { Game } from './game.ts';
import { createGame } from './game.ts';
import { createReportLog, loadReportedWorld } from './reportLog.ts';
import { openRiftWorkshop } from './roomDoor.ts';
import { createSaveFile } from './saveFile.ts';
import { createSoundChangeLog } from './soundChangeLog.ts';
import { createSoundDoor } from './soundDoor.ts';
import { createSoundVoteLog } from './soundVoteLog.ts';
import { createSpareVerdictLog } from './spareVerdictLog.ts';
import { createAnalyticsLog } from './analyticsLog.ts';
import { createStatsLog } from './statsLog.ts';
import { serve } from './webSocketServer.ts';
import { createWorkshopDoor } from './workshopDoor.ts';
import { createWorkshopLog } from './workshopLog.ts';

// Only this computer can join unless asked otherwise.
const host = process.argv.includes('--host') ? '0.0.0.0' : 'localhost';
// A reported world to play again, given as its folder or its world.json.
const loadAt = process.argv.indexOf('--load');
const load = loadAt === -1 ? undefined : process.argv[loadAt + 1];
if (loadAt !== -1 && load === undefined)
    throw new Error('--load needs a report folder or world.json');
const saved = load === undefined ? undefined : loadReportedWorld(load);
if (saved) forgetTransientStates(content, saved);

// Where the game goes on from and saves to. A reported world is only there to be tried.
const saveAt = process.argv.indexOf('--save');
const savePath = saveAt === -1 ? undefined : process.argv[saveAt + 1];
if (saveAt !== -1 && savePath === undefined) throw new Error('--save needs a file');
const save = savePath === undefined || saved ? undefined : createSaveFile(savePath);

// Another port than the usual, such as for `npm run play` next to `npm run dev`.
const portAt = process.argv.indexOf('--port');
const port = portAt === -1 ? DEFAULT_PORT : Number(process.argv[portAt + 1]);
if (!Number.isInteger(port)) throw new Error('--port needs a number');

/** The level given after an option, or 1. */
function readLevel(option: string, highest: number): number {
    const at = process.argv.indexOf(option);
    const level = at === -1 ? 1 : Number(process.argv[at + 1]);
    if (!Number.isInteger(level) || level < 1 || level > highest)
        throw new Error(`${option} needs a level from 1 to ${highest}`);
    return level;
}
/** The channel to the process that started this one, without which this one ends too. */
function toChannel(): Parameters<typeof createBuildSwitch>[0] {
    process.on('disconnect', stop);
    return {
        send: (request) => process.send?.(request),
        onMessage: (handler) => process.on('message', (reply) => handler(reply as SwitchReply)),
    };
}
// Every rift below this level counts as completed from the start.
const riftLevel = readLevel('--rift-level', content.rift.levels.highest);
// The level that new players start at.
const playerLevel = readLevel('--level', getHighestLevel(content.levels));
const played = {
    ...content,
    rift: { ...content.rift, levels: { ...content.rift.levels, completed: riftLevel - 1 } },
    levels: { ...content.levels, start: playerLevel },
};

/** What this runs, with a plus if files have changed since. Unknown outside of a repository. */
function getCommit(): string | undefined {
    const git = (...args: string[]) =>
        execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    try {
        return git('rev-parse', '--short', 'HEAD') + (git('status', '--porcelain', '-uno') && '+');
    } catch {
        return undefined;
    }
}

const commit = getCommit();
const stats = createStatsLog('logs/stats.jsonl');
const reports = createReportLog('logs/reports', stats.note, undefined, commit);
const soundVotes = createSoundVoteLog('logs/soundVotes.jsonl');
const monitor = {
    ...stats,
    saveReport: reports.saveReport,
    ...soundVotes,
    analytics: createAnalyticsLog('logs/analytics', commit),
};
// Lets players use commands, which `npm run dev` and `npm run play` do. Off by default.
const takesCommands = process.argv.includes('--terminal');
// `npm run play` can also switch to other commits when it is asked to.
const canSwitch = takesCommands && process.argv.includes('--can-switch');
const builds = canSwitch && createBuildSwitch(toChannel(), () => game.announceRestart());
// Under `npm run dev` the server starts again with every change of the code, which is still the same game. A plus for
// changed files comes and goes with that.
const playing = canSwitch ? `${commit} ${Date.now()}` : commit?.replace('+', '');
const terminal = takesCommands
    ? { ...(builds && { builds }), ...(playing !== undefined && { game: playing }) }
    : undefined;
// Whoever plays a reported world takes over someone in it, rather than choosing a character.
const playerKind = saved ? 'player' : undefined;
const game: Game = createGame(played, playerKind, Date.now, {}, monitor, saved, terminal, save);

/** Saves first. Whoever starts this one again waits until it has ended. */
function stop() {
    try {
        game.save();
    } finally {
        process.exit();
    }
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, stop);

const running = await serve(game, host, port, stats);
// The workshops are for whoever works on the game, as the terminal is.
if (takesCommands) {
    running.open(
        WORKSHOP_PATH,
        createWorkshopDoor(
            createWorkshopLog('logs/workshop', content, getCommit),
            'logs/images',
            reports,
        ),
    );
    running.open(
        SOUNDS_PATH,
        createSoundDoor(
            createSoundChangeLog('logs/sounds', getCommit),
            soundVotes,
            createSpareVerdictLog('logs/spareSounds.jsonl'),
        ),
    );
    openRiftWorkshop(running, {
        ...{ content, generateRoom: generateRoomIn, folder: 'logs/rooms', reports, getCommit },
        ...{
            game: playing,
            monitor: { ...soundVotes, saveReport: reports.saveReport, record() {}, report() {} },
        },
    });
}
console.log(`Game server listening on ${host}:${running.port}`);
if (load !== undefined) console.log(`Everyone who joins takes over a player from ${load}`);
if (riftLevel > 1) console.log(`Rifts are open up to level ${riftLevel}`);
if (playerLevel > 1) console.log(`New players start at level ${playerLevel}`);
