import { isSet } from '../../terminal/argumentTypes.ts';
import type { EditMode } from '../editMode/editMode.ts';
import { definePageCommand } from './pageCommand.ts';

export type EditCommands = Pick<EditMode, 'isOn' | 'toggle' | 'list' | 'undo' | 'clear'>;

/** `getEditMode` is asked when it runs, as the terminal is there first. */
export const createEditCommand = (getEditMode: () => EditCommands) =>
    definePageCommand({
        name: 'edit',
        help: 'Turns edit mode on or off, to reword texts and pin notes in the game',
        details: [
            'Click a text to rewrite it, and Shift+click anything to pin a note to it.',
            'Numbers and keys in a text come from the rules: they can be moved or deleted, not changed.',
            'Shift+Enter starts a new line. Emptying a text removes it, and --undo brings it back.',
            'The edits stay in this browser and go with every report, until the server reloads or another branch is played.',
            '--list prints them, --undo takes the last one back, --clear removes all.',
        ],
        examples: ['edit', 'edit --list', 'edit --undo', 'edit --clear'],
        flags: { list: isSet, undo: isSet, clear: isSet },
        run(_context, { list = false, undo = false, clear = false }) {
            const editMode = getEditMode();
            if (clear) {
                const count = editMode.clear();
                return count === 0
                    ? 'There are no edits'
                    : `Removed ${count} edit${count === 1 ? '' : 's'}`;
            }
            const undone = undo ? editMode.undo() : undefined;
            if (undo) return undone === undefined ? 'There are no edits' : `Taken back: ${undone}`;
            if (list) {
                const edits = editMode.list();
                return edits.length > 0 ? edits : 'There are no edits';
            }
            editMode.toggle();
            return editMode.isOn
                ? 'Edit mode is on. Escape closes the terminal, and edit ends it.'
                : 'Edit mode is off';
        },
    });
