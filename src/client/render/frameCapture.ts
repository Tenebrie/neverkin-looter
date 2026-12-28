/**
 * The `data-` attribute that marks a renderer's canvas, whose frames are taken here, so that a
 * picture of the whole page can use the frame instead, see `captureScreen`.
 */
export const SCENE_CANVAS = 'scene';

export interface FrameCapture {
    /** Resolves with the next frame drawn. Encoding it would hold up the next one. */
    capture(): Promise<ImageBitmap>;
    /**
     * Call right after drawing a frame. The browser may clear the canvas once it has shown it, so the
     * picture must be taken before then.
     */
    take(): void;
}

/** Takes pictures of what a renderer draws on its canvas. */
export function createFrameCapture(canvas: HTMLCanvasElement): FrameCapture {
    canvas.dataset[SCENE_CANVAS] = '';
    const waiting: ((picture: Promise<ImageBitmap>) => void)[] = [];
    return {
        capture: () => new Promise((resolve) => waiting.push(resolve)),
        take() {
            if (waiting.length === 0) return;
            for (const resolve of waiting.splice(0)) resolve(createImageBitmap(canvas));
        },
    };
}
