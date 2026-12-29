/**
 * The colours that the whole picture of a place leans towards, as a photographer would grade it. Elements, warnings and
 * neon keep their own. How dark or bright a colour here is makes no difference, only which one it is.
 */
export interface Mood {
    /** What the dark parts lean towards. */
    shade: number;
    /** What the bright parts lean towards. */
    light: number;
    /** How pure all colours are, where 1 is as they are, and 0 grey. */
    purity: number;
    /** How far apart dark and bright are, where 1 is as they are. */
    contrast: number;
}
