/** Toggles with Escape and shows an overlay. Returns whether the game is paused right now. */
export function createPause(host: HTMLElement, onResume: () => void): () => boolean {
  const overlay = document.createElement('div');
  overlay.id = 'paused';
  overlay.hidden = true;
  overlay.textContent = 'Paused';
  host.append(overlay);

  window.addEventListener('keydown', (event) => {
    if (event.code !== 'Escape' || event.repeat) return;
    overlay.hidden = !overlay.hidden;
    if (overlay.hidden) onResume();
  });
  return () => !overlay.hidden;
}
