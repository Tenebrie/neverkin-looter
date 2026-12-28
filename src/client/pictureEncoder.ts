import { encodePicture } from './encodePicture.ts';

export interface PictureAsk {
    id: number;
    picture: ImageBitmap;
    options: ImageEncodeOptions;
}
export type PictureAnswer = 'ready' | { id: number; url: string } | { id: number; error: string };

/**
 * Encodes pictures in a worker, as a large one would hold up the page for several frames. Until that is
 * there, or if the browser can't start it, the page does it after all.
 */
export function createPictureEncoder(): typeof encodePicture {
    const worker = new Worker(new URL('./pictureWorker.ts', import.meta.url), { type: 'module' });
    const waiting = new Map<number, (answer: Exclude<PictureAnswer, 'ready'>) => void>();
    let isReady = false;
    let lastId = 0;
    worker.addEventListener('message', ({ data }: MessageEvent<PictureAnswer>) => {
        if (data === 'ready') isReady = true;
        else {
            waiting.get(data.id)?.(data);
            waiting.delete(data.id);
        }
    });
    return (picture, options) => {
        if (!isReady) return encodePicture(picture, options);
        return new Promise((resolve, reject) => {
            const id = ++lastId;
            waiting.set(id, (answer) => {
                if ('url' in answer) resolve(answer.url);
                else reject(new Error(answer.error));
            });
            worker.postMessage({ id, picture, options } satisfies PictureAsk, [picture]);
        });
    };
}
