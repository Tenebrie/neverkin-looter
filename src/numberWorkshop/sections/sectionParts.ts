import type { Build } from '../expectedCurve.ts';
import type { MeasuredPlayer, Measurements } from '../measurements.ts';
import type { NumbersAddress } from '../numbersAddress.ts';

/** What every part of the page is made from. */
export interface NumbersView {
    measurements: Measurements;
    address: NumbersAddress;
    /** Changes what shows. */
    go: (change: Partial<NumbersAddress>) => void;
    nameOf: (kind: string) => string;
}

/** Checked with the dataviz palette validator on `--raised`: the classes together, and the builds together. */
export const CLASS_COLORS: Readonly<Record<string, string>> = {
    hexdealer: '#9887ef',
    sentinel: '#00a888',
    dancer: '#d28e05',
};
export const BUILD_COLORS: Readonly<Record<Build, string>> = {
    attack: '#e76624',
    hybrid: '#00a888',
    spell: '#338ced',
};
export const ONLY_COLOR = '#338ced';

/** The levels that show, as the address says. */
export const isShown = (
    { address, measurements }: NumbersView,
    { level }: { level: number },
): boolean => address.beyond || level <= measurements.today.riftLevel;

export const findPlayer = (
    { measurements }: NumbersView,
    kind: string,
    build: Build,
): MeasuredPlayer | undefined =>
    measurements.players.find((one) => one.kind === kind && one.build === build);
