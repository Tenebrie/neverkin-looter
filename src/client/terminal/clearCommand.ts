import { definePageCommand } from './pageCommand.ts';

export const clearCommand = definePageCommand({
    name: 'clear',
    help: 'Empties this window, as Ctrl+L does',
    run({ clear }) {
        clear();
        return [];
    },
});
