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
import { healCommand } from './commands/healCommand.ts';
import { homeCommand } from './commands/homeCommand.ts';
import { killCommand } from './commands/killCommand.ts';
import { levelCommand } from './commands/levelCommand.ts';
import { branchCommand } from './commands/branchCommand.ts';
import { loadCommand } from './commands/loadCommand.ts';
import { positionCommand } from './commands/positionCommand.ts';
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
import type { Command } from './defineCommand.ts';
import type { WorldContext } from './worldContext.ts';

/**
 * Every command about the world, in the order that `help` lists them. The server runs them, and
 * clients know them to complete them.
 */
export const worldCommands: readonly Command<WorldContext>[] = [
    spawnCommand,
    friendCommand,
    giveCommand,
    dropCommand,
    scrapCommand,
    collectionCommand,
    restockCommand,
    levelCommand,
    experienceCommand,
    riftCommand,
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
    saveCommand,
    loadCommand,
    resetCommand,
    branchCommand,
    reloadCommand,
    gameCommand,
    congaCommand,
    analyticsCommand,
];
