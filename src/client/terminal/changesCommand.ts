import type { ChangesPanel } from '../changelog/changesPanel.ts';
import { definePageCommand } from './pageCommand.ts';

/** `getPanel` is asked when it runs, as the terminal is there first. */
export const createChangesCommand = (getPanel: () => Pick<ChangesPanel, 'open'>) =>
    definePageCommand({
        name: 'changes',
        help: 'Shows what changed in the game, and what of it you haven’t read yet',
        details: [
            'Opening it marks nothing. Click a line to mark it as read or unread, and drag or Shift+click for many.',
            'What you have read stays in this browser.',
        ],
        examples: ['changes'],
        run({ close }) {
            // It opens in the place of the terminal, which would cover it and take its keys.
            close();
            const unread = getPanel().open();
            return unread === 0 ? 'You have read all changes' : `${unread} unread`;
        },
    });
