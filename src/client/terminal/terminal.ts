import type { Branch } from '../../terminal/branches.ts';
import type { Content } from '../../sim/content.ts';
import type { Vec2 } from '../../sim/world.ts';
import { gameCommands, worldCommands } from '../../terminal/allWorldCommands.ts';
import { splitLine } from '../../terminal/commandLine.ts';
import { complete } from '../../terminal/completion.ts';
import type { Command, Vocabulary } from '../../terminal/defineCommand.ts';
import { getAvailable, runLine } from '../../terminal/runCommand.ts';
import type { CommandAnswer } from '../session.ts';
import { tuning } from '../tuning.ts';
import { describeAffixes } from './affixTexts.ts';
import type { ChangesPanel } from '../changelog/changesPanel.ts';
import { createChangesCommand } from './changesCommand.ts';
import { clearCommand } from './clearCommand.ts';
import type { EditCommands } from './editCommand.ts';
import { createEditCommand } from './editCommand.ts';
import { createHelpCommand } from './helpCommand.ts';
import { itemWorkshopCommand } from './itemWorkshopCommand.ts';
import { createLineEditor } from './lineEditor.ts';
import type { PageContext } from './pageCommand.ts';
import type { DebugViews } from './debugCommand.ts';
import { createDebugCommand } from './debugCommand.ts';
import { elementCommand } from './elementCommand.ts';
import { poseCommand } from './poseCommand.ts';
import type { ProfilerSwitch } from './profilerCommand.ts';
import type { HitsSwitch } from './hitsCommand.ts';
import { createHitsCommand } from './hitsCommand.ts';
import { createProfilerCommand } from './profilerCommand.ts';
import { soundWorkshopCommand } from './soundWorkshopCommand.ts';
import { riftWorkshopCommand } from './riftWorkshopCommand.ts';
import { numberWorkshopCommand } from './numberWorkshopCommand.ts';
import { createTerminalHistory } from './terminalHistory.ts';
import { createTerminalWindow } from './terminalWindow.ts';
import { lookCommand } from './lookCommand.ts';
import { tuneCommand } from './tuneCommand.ts';
import type { VolumeControl } from '../sound/pageMixer.ts';
import { createVolumeCommand } from './volumeCommand.ts';

export interface Terminal {
    readonly isOpen: boolean;
    /** Whether it dims the game, which then doesn't react to the pointer. */
    readonly isShading: boolean;
    /** Whether it does so while it is open. */
    setShading: (isWanted: boolean) => void;
    /**
     * Runs a line as if it was typed, for tests and photo scenes. Resolves with what it says, and
     * rejects if it fails.
     */
    run: (line: string) => Promise<string>;
}

/**
 * A command line in the game, for development. Commands about the picture run here, and the others go
 * to the server as text. See `src/terminal` for the commands about the world.
 */
export function createTerminal(
    host: HTMLElement,
    content: Content,
    {
        getAccess,
        hasCharacter,
        getEditMode,
        getSound,
        getDebugViews,
        getProfiler,
        getHits,
        getChanges,
        send,
        ...options
    }: {
        /** What the server allows. Without it, the terminal doesn't open. */
        getAccess: () => { builds?: readonly Branch[]; saves?: readonly string[] } | undefined;
        /** Whether there is one yet, without which most commands do nothing. */
        hasCharacter: () => boolean;
        getEditMode: () => EditCommands;
        getSound: () => VolumeControl;
        getDebugViews: () => DebugViews;
        getProfiler: () => ProfilerSwitch;
        getHits: () => HitsSwitch;
        getChanges: () => ChangesPanel;
        /** Sends a line to the server. */
        send: (line: string, onAnswer: (answer: CommandAnswer) => void) => void;
        isAside: () => boolean;
        onReport: () => void;
        onToggle: (open: boolean) => void;
        onPoint: (at: Vec2) => void;
    },
): Terminal {
    const affixTexts = describeAffixes(content);
    const getKnown = (): Vocabulary => ({
        content,
        affixTexts,
        builds: getAccess()?.builds,
        saves: getAccess()?.saves,
    });
    const pageCommands: readonly Command<PageContext>[] = [
        tuneCommand,
        lookCommand,
        poseCommand,
        elementCommand,
        createEditCommand(getEditMode),
        createVolumeCommand(getSound),
        createDebugCommand(getDebugViews),
        createProfilerCommand(getProfiler),
        createHitsCommand(getHits),
        createChangesCommand(getChanges),
        itemWorkshopCommand,
        soundWorkshopCommand,
        numberWorkshopCommand,
        riftWorkshopCommand,
        createHelpCommand(() => getAll()),
        clearCommand,
    ];
    const getAll = (): readonly Command<never>[] =>
        getAvailable<never>(
            [...(hasCharacter() ? worldCommands : gameCommands), ...pageCommands],
            getKnown(),
        );
    const isPageCommand = (line: string) => {
        const name = splitLine(line).words[0]?.text.toLowerCase();
        return pageCommands.some((command) => command.name === name);
    };

    const remind = () => {
        const count = tuning.listTuned().length;
        view.setReminder(
            count === 0
                ? ''
                : `${count} value${count === 1 ? ' is' : 's are'} tuned · tune --diff, tune --reset`,
        );
    };

    const run = (line: string): Promise<string> =>
        new Promise((resolve, reject) => {
            view.print([line], 'command');
            const said: string[] = [];
            const hear = ({
                lines,
                failed,
                done,
            }: {
                lines: readonly string[];
                failed?: boolean;
                done?: boolean;
            }) => {
                view.print(lines, failed ? 'error' : 'answer');
                said.push(...lines);
                if (failed) reject(new Error(lines.join('\n')));
                else if (done) resolve(said.join('\n'));
            };
            if (splitLine(line).words.length === 0) hear({ lines: [], done: true });
            else if (isPageCommand(line)) {
                const context = {
                    known: getKnown(),
                    commands: getAll(),
                    clear: view.clear,
                    close: () => {
                        if (view.isOpen) view.toggle();
                    },
                };
                Promise.resolve()
                    .then(() => runLine(line, pageCommands, context, context.known))
                    .then((lines) => hear({ lines, done: true }))
                    .catch((error: unknown) =>
                        hear({ lines: [(error as Error).message], failed: true, done: true }),
                    )
                    .finally(remind);
            } else if (getAccess()) send(line, hear);
            else hear({ lines: ['The server takes no commands'], failed: true, done: true });
        });

    const editor = createLineEditor(createTerminalHistory(localStorage), (line, cursor) =>
        complete(line, cursor, getAll(), getKnown()),
    );
    const view = createTerminalWindow(host, editor, {
        ...options,
        canOpen: () => getAccess() !== undefined,
        // What went wrong has been printed.
        onRun: (line) => void run(line).catch(() => {}),
    });
    remind();

    return {
        get isOpen() {
            return view.isOpen;
        },
        get isShading() {
            return view.isShading;
        },
        setShading: view.setShading,
        run,
    };
}
