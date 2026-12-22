/** What the key beside left Shift types on keyboards that have one there. */
const BESIDE_SHIFT = ['<', '>', '\\', '|', '`', '~'];

/**
 * Whether it is the key left of 1, whatever it types. Most keyboards call it `Backquote`. Macs with
 * an ISO keyboard swap two codes: it is `IntlBackslash` there, which elsewhere is the key beside
 * left Shift, and that one is `Backquote`. What they type tells them apart, as far as it can.
 */
export function isTerminalKey({
    code,
    key,
    metaKey,
    ctrlKey,
    altKey,
}: Pick<KeyboardEvent, 'code' | 'key' | 'metaKey' | 'ctrlKey' | 'altKey'>): boolean {
    if (metaKey || ctrlKey || altKey) return false;
    if (code === 'Backquote') return key !== '<' && key !== '>';
    return code === 'IntlBackslash' && !BESIDE_SHIFT.includes(key);
}
