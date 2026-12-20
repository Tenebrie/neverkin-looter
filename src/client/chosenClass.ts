const STORED_AS = 'entailorment-class';

/** The class last chosen in this tab, or else in this browser. */
export const getChosenClass = (): string | undefined =>
    sessionStorage.getItem(STORED_AS) ?? localStorage.getItem(STORED_AS) ?? undefined;

export function rememberClass(kind: string): void {
    // Two tabs are two players, so one must not change the other.
    sessionStorage.setItem(STORED_AS, kind);
    localStorage.setItem(STORED_AS, kind);
}
