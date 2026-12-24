import { CommandError } from '../../terminal/commandError.ts';

/** Opens a page of ours in a new tab, for commands. */
export function openPage(address: string): void {
    if (!window.open(address, '_blank'))
        throw new CommandError(`The browser blocked the tab. Open ${address} yourself.`);
}
