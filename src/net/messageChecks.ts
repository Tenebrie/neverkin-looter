// What the server makes sure of in requests from pages that are tools, as anyone could send them.

/** No text in a request is longer. */
export const MAX_TEXT = 4000;
export const MAX_NAME = 64;

export const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);
export const isText = (value: unknown): value is string =>
    typeof value === 'string' && value.length <= MAX_TEXT;
export const isNumber = (value: unknown): value is number => Number.isFinite(value);
export const isCount = (value: unknown): value is number =>
    Number.isInteger(value) && Number(value) >= 0;
/** A name in the code, never one that every object has a property by. */
export const isName = (value: unknown): value is string =>
    typeof value === 'string' &&
    value.length <= MAX_NAME &&
    /^[a-z]\w*$/i.test(value) &&
    !(value in Object.prototype);

/** A list with every entry made sure of, or undefined if any is malformed. */
export function toAll<T>(value: unknown, most: number, toOne: (one: unknown) => T | undefined) {
    if (!Array.isArray(value) || value.length > most) return undefined;
    const all = value.map(toOne);
    return all.every((one) => one !== undefined) ? all : undefined;
}

/** What a request says, if it is a record in JSON with an `id` to answer by. */
export function parseRequest(
    data: unknown,
): (Record<string, unknown> & { id: number }) | undefined {
    if (typeof data !== 'string') return undefined;
    let request: unknown;
    try {
        request = JSON.parse(data);
    } catch {
        return undefined;
    }
    if (!isRecord(request) || !isCount(request.id)) return undefined;
    return { ...request, id: request.id };
}
