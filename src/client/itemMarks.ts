/**
 * Adds a mark to an item in a grid, below those that it has already. They stack from the top left corner down, so
 * any number of them can be there at once, and whatever comes first always has the same place.
 */
export function addItemMark(item: HTMLElement, mark: HTMLElement): void {
    let stack = item.querySelector(':scope > .marks');
    if (!stack) {
        stack = document.createElement('div');
        stack.className = 'marks';
        item.append(stack);
    }
    stack.append(mark);
}
