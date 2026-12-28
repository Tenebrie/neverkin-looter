/** A picture as a data URL. It can't be used for anything else after that. */
export async function encodePicture(
    picture: ImageBitmap,
    options: ImageEncodeOptions,
): Promise<string> {
    const canvas = new OffscreenCanvas(picture.width, picture.height);
    canvas.getContext('bitmaprenderer')?.transferFromImageBitmap(picture);
    return readAsUrl(await canvas.convertToBlob(options));
}

/** Reads it as a data URL, without holding up the page. */
export const readAsUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error ?? new Error('It can’t be read'));
        reader.readAsDataURL(blob);
    });
