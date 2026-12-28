import type { PictureAnswer, PictureAsk } from './pictureEncoder.ts';
import { encodePicture } from './encodePicture.ts';

// Encodes pictures apart from the page, which it would hold up, see `pictureEncoder.ts`.

const answer = (message: PictureAnswer) => {
    (globalThis as unknown as Worker).postMessage(message);
};

globalThis.addEventListener('message', (event) => {
    const { id, picture, options } = (event as MessageEvent<PictureAsk>).data;
    encodePicture(picture, options).then(
        (url) => answer({ id, url }),
        (error: unknown) => answer({ id, error: String(error) }),
    );
});
answer('ready');
