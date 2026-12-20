const MAX_LINES = 6;
const VISIBLE_MS = 4000;

/** Shows short messages in a corner of the screen for a few seconds. For development. */
export function createDebugLog(host: HTMLElement): (message: string) => void {
  const list = document.createElement('div');
  list.id = 'debug-log';
  host.append(list);

  return (message) => {
    const line = document.createElement('div');
    line.textContent = message;
    list.append(line);
    while (list.childElementCount > MAX_LINES) list.firstElementChild?.remove();
    setTimeout(() => line.remove(), VISIBLE_MS);
  };
}
