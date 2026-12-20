export interface Menu {
    readonly isOpen: boolean;
    /** Updates the text on screen. Cheap to call every frame. */
    show(status: { connected: boolean; paused: boolean }): void;
}

/** The fullscreen menu, toggled with Escape. Also shows when there is no connection. */
export function createMenu(host: HTMLElement, onToggle: (open: boolean) => void): Menu {
    let isOpen = false;
    const overlay = document.createElement('div');
    overlay.id = 'menu';
    overlay.hidden = true;
    host.append(overlay);

    const toggle = () => {
        isOpen = !isOpen;
        onToggle(isOpen);
    };
    window.addEventListener('keydown', (event) => {
        if (event.code === 'Escape' && !event.repeat) toggle();
    });
    // Browsers stop running the game in hidden tabs, so the player can't act there anyway.
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && !isOpen) toggle();
    });

    return {
        get isOpen() {
            return isOpen;
        },
        show({ connected, paused }) {
            const open = paused ? 'Paused' : 'Menu (others are still playing)';
            const text = connected ? open : 'Connecting...';
            if (overlay.textContent !== text) overlay.textContent = text;
            overlay.hidden = connected && !isOpen;
        },
    };
}
