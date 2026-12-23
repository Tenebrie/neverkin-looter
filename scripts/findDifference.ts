export interface Difference {
    /** Such as `world.actors.3.health`. */
    path: string;
    was: unknown;
    is: unknown;
}

const isParent = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;

/** The first part, however deep, that differs between two values made of JSON. */
export function findDifference(was: unknown, is: unknown, path = ''): Difference | undefined {
    if (!isParent(was) || !isParent(is)) return was === is ? undefined : { path, was, is };
    for (const key of new Set([...Object.keys(was), ...Object.keys(is)])) {
        const found = findDifference(was[key], is[key], path === '' ? key : `${path}.${key}`);
        if (found) return found;
    }
    return undefined;
}
