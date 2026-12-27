/**
 * Adds a mark to an item in a grid, below those that it has already. They stack from the top left corner down, so
 * any number of them can be there at once, and whatever comes first always has the same place. They are drawn anew
 * when the window changes, and with them the size of a pixel, which keeps them all alike and evenly spaced.
 */
export function addItemMark(item: HTMLElement, mark: HTMLElement): void {
    let stack = item.querySelector<HTMLElement>(':scope > .marks');
    if (!stack) {
        stack = document.createElement('div');
        stack.className = 'marks';
        stack.style.setProperty('--pixel', `${1 / window.devicePixelRatio}px`);
        item.append(stack);
    }
    stack.append(mark);
}
