/**
 * The colours that something uses wherever it shows: in its effects, warnings and icon. Effects take
 * whatever theme they are given, so the same skill can change its own. Colours are 0xrrggbb.
 */
export interface Theme {
    // From the brightest part of an effect to the darkest.
    hot: number;
    main: number;
    deep: number;
    /** Of warnings, if not the main one. Red is taken by what can hurt us. */
    warning?: number;
}
