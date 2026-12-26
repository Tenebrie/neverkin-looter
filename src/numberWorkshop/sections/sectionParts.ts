import { make } from '../../workshopKit/pageParts.ts';
import type { Format } from '../charts/chartParts.ts';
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

export const formatShare: Format = (value) => {
    const percent = value * 100;
    const text = Math.abs(percent) < 9.95 ? percent.toFixed(1) : percent.toFixed(0);
    return `${Number(text) === 0 ? '0' : text.replace('-', '−')}%`;
};
export const formatGain: Format = (value) =>
    `${value > 0 && formatShare(value) !== '0%' ? '+' : ''}${formatShare(value)}`;

/** A number in a table. With a colour, the more it is above zero the more it stands out, and below in red. */
export function makeGainCell(value: number | undefined, format: Format, color?: string) {
    const cell = make('td', { className: 'number' }, value === undefined ? '–' : format(value));
    if (color !== undefined && value !== undefined && Math.abs(value) >= 0.005) {
        const strength = Math.min(80, Math.abs(value) * (value > 0 ? 600 : 300));
        cell.style.background = `color-mix(in srgb, ${value > 0 ? color : '#a04050'} ${strength}%, transparent)`;
    }
    return cell;
}
