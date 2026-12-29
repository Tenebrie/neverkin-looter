import type { Place, Track } from './motionNumbers.ts';
import { getSpeeds } from './motionNumbers.ts';

// Draws what `measureMoves.ts` recorded, as an SVG: the paths of a body's parts with a dot for every frame, from its
// right side and from the game's camera, and under them how fast each part went.

/** One of the versions that are drawn side by side. */
export interface Drawn {
    title: string;
    step: number;
    /** The time of the first frame. */
    from: number;
    parts: ReadonlyMap<string, Track>;
}

const PANEL = { width: 620, height: 380, speeds: 230, gap: 24, top: 46 };
const COLORS = [
    '#ffffff',
    '#ffd166',
    '#ff8fa3',
    '#66d9e8',
    '#9be564',
    '#d0a2ff',
    '#ff9f43',
    '#7aa2ff',
];
/** As in threeRenderer.ts: how steeply the game's camera looks down, in radians, and it looks along -z. */
const CAMERA = (57 * Math.PI) / 180;
const VIEWS: readonly { name: string; look: (at: Place) => readonly [number, number] }[] = [
    { name: 'from the side', look: ([x, y]) => [x, y] },
    {
        name: "from the game's camera",
        look: ([x, y, z]) => [x, y * Math.cos(CAMERA) - z * Math.sin(CAMERA)],
    },
];

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const label = (x: number, y: number, text: string, color = '#ccd') =>
    `<text x="${x.toFixed(0)}" y="${y.toFixed(0)}" fill="${color}">${escape(text)}</text>`;

/** What fits these numbers in between two others, the same for everything that is drawn with it. */
function createScale(values: readonly number[], from: number, to: number) {
    const [least, most] = [Math.min(...values), Math.max(...values)];
    const each = (to - from) / Math.max(1e-6, most - least);
    return { each, least, put: (value: number) => from + (value - least) * each };
}

/** `versions` have the same parts, and are drawn as large as each other. */
export function drawMotion(versions: readonly Drawn[]): string {
    const { width, height, speeds: low, gap, top } = PANEL;
    const names = [...new Set(versions.flatMap(({ parts }) => [...parts.keys()]))];
    const getColor = (name: string) => COLORS[names.indexOf(name) % COLORS.length] ?? '#fff';
    const pieces: string[] = [];
    let y = top;
    for (const { name, look } of VIEWS) {
        const all = versions.flatMap(({ parts }) => [...parts.values()].flat().map(look));
        const across = createScale(
            all.map(([x]) => x),
            12,
            width - 12,
        );
        const up = createScale(
            all.map(([, high]) => high),
            12,
            height - 12,
        );
        const each = Math.min(across.each, up.each);
        for (const [column, { parts }] of versions.entries()) {
            const left = column * (width + gap) + gap;
            pieces.push(
                `<rect x="${left}" y="${y}" width="${width}" height="${height}" fill="#1f2b2a"/>`,
                label(left + 8, y + 16, name),
            );
            for (const [part, track] of parts) {
                const spots = track
                    .map(look)
                    .map(([x, high]) => [
                        left + 12 + (x - across.least) * each,
                        y + height - 12 - (high - up.least) * each,
                    ]);
                const line = spots
                    .map((spot) => spot.map((one) => one.toFixed(1)).join())
                    .join(' ');
                const color = getColor(part);
                pieces.push(
                    `<polyline points="${line}" fill="none" stroke="${color}" stroke-opacity=".45"/>`,
                    ...spots.map(
                        ([x = 0, down = 0]) =>
                            `<circle cx="${x.toFixed(1)}" cy="${down.toFixed(1)}" r="1.9" fill="${color}"/>`,
                    ),
                );
            }
        }
        y += height + gap;
    }

    const fast = versions.map(({ parts, step }) =>
        [...parts].map(([part, track]) => ({ part, speeds: getSpeeds(track, step) })),
    );
    const most = Math.max(1, ...fast.flat().flatMap(({ speeds }) => speeds));
    for (const [column, { step, from, title }] of versions.entries()) {
        const left = column * (width + gap) + gap;
        const count = Math.max(...(fast[column] ?? []).map(({ speeds }) => speeds.length));
        const toX = (index: number) => left + 12 + (index / Math.max(1, count - 1)) * (width - 24);
        const toY = (speed: number) => y + low - 12 - (speed / most) * (low - 34);
        pieces.push(
            `<rect x="${left}" y="${y}" width="${width}" height="${low}" fill="#1f2b2a"/>`,
            label(left + 8, y + 16, `speeds, up to ${most.toFixed(1)} m/s`),
            label(left, 28, title, '#fff'),
        );
        // A line for every tenth of a second, and a brighter one for the hit.
        for (let index = 0; index < count; index++) {
            const tenths = (from + index * step) * 10;
            if (Math.abs(tenths - Math.round(tenths)) > step * 5) continue;
            const x = toX(index).toFixed(1);
            const color = Math.round(tenths) === 0 ? '#fff' : '#3c4d4b';
            pieces.push(
                `<line x1="${x}" x2="${x}" y1="${y + 22}" y2="${y + low - 12}" stroke="${color}" stroke-opacity=".6"/>`,
            );
        }
        for (const { part, speeds } of fast[column] ?? []) {
            const line = speeds
                .map((speed, index) => `${toX(index).toFixed(1)},${toY(speed).toFixed(1)}`)
                .join(' ');
            pieces.push(`<polyline points="${line}" fill="none" stroke="${getColor(part)}"/>`);
        }
    }
    y += low + gap;
    names.forEach((name, index) => pieces.push(label(gap + index * 120, y, name, getColor(name))));
    const wide = versions.length * (width + gap) + gap;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${y + gap}" font-family="sans-serif" font-size="13"><rect width="100%" height="100%" fill="#141d1c"/>${pieces.join('')}</svg>`;
}
