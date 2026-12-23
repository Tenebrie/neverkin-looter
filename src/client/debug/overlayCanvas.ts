/** A debug view that the terminal's `debug` turns on and off by its name. */
export interface DebugView {
    /** What it shows, in a few words. */
    readonly shows: string;
    readonly isOn: boolean;
    toggle(): void;
}

/** What to draw with. Everything is `scale` times larger than in pixels of the page. */
export interface OverlayPen {
    context: CanvasRenderingContext2D;
    scale: number;
}

/** A canvas over the whole game, for debug views that show the same with every renderer. */
export function createOverlayCanvas(host: HTMLElement, id: string) {
    const canvas = document.createElement('canvas');
    canvas.id = id;
    canvas.className = 'debug-overlay';
    canvas.hidden = true;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D canvas is not available');
    host.append(canvas);
    let scale = 1;
    const resize = () => {
        scale = Math.min(window.devicePixelRatio, 2);
        canvas.width = window.innerWidth * scale;
        canvas.height = window.innerHeight * scale;
    };
    window.addEventListener('resize', resize);
    resize();
    return {
        /** Shows it empty, to be drawn on, or hides it. Cheap to call every frame. */
        begin(isOn: boolean): OverlayPen | undefined {
            if (canvas.hidden !== !isOn) canvas.hidden = !isOn;
            if (!isOn) return undefined;
            context.clearRect(0, 0, canvas.width, canvas.height);
            return { context, scale };
        },
    };
}
