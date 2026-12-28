import { bossCommand } from './commands/bossCommand.ts';
import { buffCommand } from './commands/buffCommand.ts';
import { classCommand } from './commands/classCommand.ts';
import { collectionCommand } from './commands/collectionCommand.ts';
import { congaCommand } from './commands/congaCommand.ts';
import { dropCommand } from './commands/dropCommand.ts';
import { experienceCommand } from './commands/experienceCommand.ts';
import { friendCommand } from './commands/friendCommand.ts';
import { gameCommand } from './commands/gameCommand.ts';
import { giveCommand } from './commands/giveCommand.ts';
import { godCommand } from './commands/godCommand.ts';
import { gymCommand } from './commands/gymCommand.ts';
import { healCommand } from './commands/healCommand.ts';
import { homeCommand } from './commands/homeCommand.ts';
import { killCommand } from './commands/killCommand.ts';
import { levelCommand } from './commands/levelCommand.ts';
import { branchCommand } from './commands/branchCommand.ts';
import { loadCommand } from './commands/loadCommand.ts';
import { positionCommand } from './commands/positionCommand.ts';
import { queueCommand } from './commands/queueCommand.ts';
import { analyticsCommand } from './commands/analyticsCommand.ts';
import { reloadCommand } from './commands/reloadCommand.ts';
import { resetCommand } from './commands/resetCommand.ts';
import { restockCommand } from './commands/restockCommand.ts';
import { riftCommand } from './commands/riftCommand.ts';
import { saveCommand } from './commands/saveCommand.ts';
import { scrapCommand } from './commands/scrapCommand.ts';
import { skillCommand } from './commands/skillCommand.ts';
import { spawnCommand } from './commands/spawnCommand.ts';
import { teleportCommand } from './commands/teleportCommand.ts';
import { unlockCommand } from './commands/unlockCommand.ts';
import { CommandError } from './commandError.ts';
import { splitLine } from './commandLine.ts';
import type { Command, Vocabulary } from './defineCommand.ts';
import { readName, runLine } from './runCommand.ts';
import type { GameContext, WorldContext } from './worldContext.ts';

/** Those that also work while choosing a character. */
export const gameCommands: readonly Command<GameContext>[] = [
    saveCommand,
    loadCommand,
    resetCommand,
    branchCommand,
    reloadCommand,
];

/**
 * Every command about the world, in the order that `help` lists them. The server runs them, and
 * clients know them to complete them.
 */
export const worldCommands: readonly Command<WorldContext>[] = [
    spawnCommand,
    friendCommand,
    giveCommand,
    dropCommand,
    queueCommand,
    scrapCommand,
    collectionCommand,
    restockCommand,
    levelCommand,
    experienceCommand,
    riftCommand,
    gymCommand,
    unlockCommand,
    bossCommand,
    homeCommand,
    teleportCommand,
    positionCommand,
    healCommand,
    godCommand,
    killCommand,
    buffCommand,
    classCommand,
    skillCommand,
    ...gameCommands,
    gameCommand,
    congaCommand,
    analyticsCommand,
];

/** Runs a line of someone who is choosing a character, see `runLine`. */
export function runGameLine(line: string, context: GameContext, known: Vocabulary) {
    const name = readName(splitLine(line).words[0]?.text ?? '');
    const isIn = (commands: readonly Command<never>[]) => commands.some((one) => one.name === name);
    if (isIn(worldCommands) && !isIn(gameCommands))
        throw new CommandError(`You need a character for ${name}. Step into town first`);
    return runLine(line, gameCommands, context, known);
}
