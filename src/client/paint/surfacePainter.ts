import { createPass } from '../bar/glPass.ts';
import { rgbOf } from '../bar/motion.ts';
import { createPaintedScrolling, getHidden, getScrolled } from './paintedScrolling.ts';
import { MOST_CALM, MOST_SPOTS, PAINT_SHADER, SPOTS } from './paintShader.ts';

// Paints what ordinary HTML lies on. An element says so with attributes:
//   data-paint="left|right|"  a painted surface, which runs off that edge of the window, if any
//   data-quick                 on a surface that is painted at once when it appears, or nearly
//   data-spot="swipe|rule|button"    painted into the surface it is in. Brighter while pointed at, and most if chosen.
//                              A button is for dark text, and there is one at most, for what a panel is there for.
//                              It lies flat while pressed
//   data-strength             how bright it is by itself, from 0 to 1
//   data-calm                 a text that no stars get in the way of
//   data-scrolls              what is in it is only painted where it can be seen
// `--hue` is the colour of either, as `#rrggbb`.

/** Its slow movements hardly need more, in frames per second. */
const RATE = 60;
/** More pixels than this for each CSS pixel make no visible difference. */
const MOST_DENSE = 2;
/** How far strokes reach past their surface, as a part of the most they can. */
const REACH = 0.6;
/** How far around a surface there may be paint, and how far one goes past the edge it runs off. */
const MARGIN = 190;
const PAST_EDGE = 190;
/** Painted long ago, for those who prefer less motion. */
const DRY = 9;
const QUICKER = 5;
/** After this many milliseconds unseen, everything is painted anew. */
const UNSEEN = 500;
/** Further than any window reaches. */
const FAR = 99_999;
const CHOSEN = '[data-held], :has(:checked)';
const POINTED_AT = ':enabled:hover, :not(button):hover, :has(:focus-visible), :focus-visible';
const PRESSED = '[data-spot="button"]:enabled:active';
/** How much brighter something gets while pointed at. */
const HINT = 0.4;

type Numbers = readonly number[];

/** Reads `--hue`, as light rather than as a colour on a page. */
const readHue = (element: Element): Numbers => {
    const text = getComputedStyle(element).getPropertyValue('--hue').trim();
    return rgbOf(Number.parseInt(text.slice(1), 16) || 0).map((part) => part ** 1.5);
};

export interface SurfacePainter {
    /** Call every frame while it can be seen. It paints what is due. */
    paint(time: number): void;
}

/**
 * Paints all surfaces inside of `root` on a canvas that covers the window, below what is on them. Those
 * that appear are painted stroke by stroke. Without WebGL 2, `root` gets `data-unpainted`.
 */
export function createSurfacePainter(root: HTMLElement): SurfacePainter {
    const canvas = document.createElement('canvas');
    canvas.className = 'paint';
    root.prepend(canvas);
    const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
    root.toggleAttribute('data-unpainted', !gl);
    if (!gl) return { paint: () => {} };

    let pass = createPass(gl, PAINT_SHADER);
    canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        root.toggleAttribute('data-unpainted', true);
    });
    canvas.addEventListener('webglcontextrestored', () => {
        pass = createPass(gl, PAINT_SHADER);
        root.toggleAttribute('data-unpainted', false);
    });

    const scrolling = createPaintedScrolling(root);
    let lastFrame = 0;
    const pointer = { x: -9999, y: -9999 };
    window.addEventListener('pointermove', ({ clientX, clientY }) => {
        Object.assign(pointer, { x: clientX, y: clientY });
    });
    const calmer = window.matchMedia('(prefers-reduced-motion: reduce)');
    /** When each surface that can be seen appeared, and how far each spot has lit up. */
    let since = new Map<Element, number>();
    const lit = new WeakMap<Element, number>();
    let last = -Infinity;

    const paintSurface = (surface: HTMLElement, box: DOMRect, seed: number, seconds: number) => {
        const scale = canvas.width / window.innerWidth;
        const side = surface.dataset.paint;
        const left = box.left - (side === 'left' ? PAST_EDGE : 0);
        const right = box.right + (side === 'right' ? PAST_EDGE : 0);
        const [x, y] = [(left + right) / 2, box.top + box.height / 2];
        /** Where something is, from the middle of the surface, and half its size. */
        const place = (element: Element) => {
            const { left, top, width, height } = element.getBoundingClientRect();
            const list = element.closest('[data-scrolls]');
            const further = list && list !== element ? getScrolled(list).further : 0;
            return [left + width / 2 - x, y - top + further - height / 2, width / 2, height / 2];
        };
        /** How low and how high an element can be seen, from the middle of the surface, and how softly it ends there. */
        const clip = (element: Element): [low: number, high: number, ...soft: number[]] => {
            const list = element.closest('[data-scrolls]');
            if (!list) return [-FAR, FAR, 0, 0];
            const { top, bottom } = list.getBoundingClientRect();
            const { above, below } = getHidden(list);
            return [y - bottom, y - top, below, above];
        };
        const isShown = (element: Element) => {
            if (element.getClientRects().length === 0) return false;
            const [, middle = 0, , half = 0] = place(element);
            const [low, high] = clip(element);
            return middle + half > low && middle - half < high;
        };
        const find = (selector: string, most: number) =>
            [...surface.querySelectorAll<HTMLElement>(selector)].filter(isShown).slice(0, most);
        const spots = find('[data-spot]', MOST_SPOTS);
        const calm = find('[data-calm]', MOST_CALM);
        const list = surface.querySelector('[data-scrolls]');
        const hues = spots.flatMap((spot) => {
            const own = spot.matches(CHOSEN) ? 1 : Number(spot.dataset.strength ?? 0);
            const wanted = spot.matches(PRESSED)
                ? 1
                : Math.min(1, own + (spot.matches(POINTED_AT) ? HINT : 0));
            const before = lit.get(spot) ?? wanted;
            const now = before + (wanted - before) * (1 - 0.000002 ** seconds);
            lit.set(spot, now);
            // The whole part says what it is.
            const named = Object.entries(SPOTS).find(([name]) => name === spot.dataset.spot);
            const kind = named?.[1] ?? SPOTS.swipe;
            return [...readHue(spot), kind + now * 0.99];
        });

        gl.scissor(
            Math.floor((left - MARGIN) * scale),
            Math.floor(canvas.height - (box.bottom + MARGIN) * scale),
            Math.ceil((right - left + MARGIN * 2) * scale),
            Math.ceil((box.height + MARGIN * 2) * scale),
        );
        pass({
            uTime: last / 1000,
            uAt: [x, window.innerHeight - y],
            uHalf: [(right - left) / 2, box.height / 2],
            uHand: [pointer.x - x, y - pointer.y],
            uScale: scale,
            uSeed: seed,
            uAge: calmer.matches
                ? DRY
                : ((last - (since.get(surface) ?? last)) / 1000) *
                  (surface.dataset.quick === undefined ? 1 : QUICKER),
            uReach: REACH,
            uHue: readHue(surface),
            uSpotCount: spots.length,
            uSpot: spots.flatMap(place),
            uSpotHue: hues,
            uSpotClip: spots.flatMap(clip),
            uRoll: list ? [...clip(list).slice(0, 2), getScrolled(list).shown] : [FAR, FAR, 0],
            uCalmCount: calm.length,
            uCalm: calm.flatMap(place),
        });
    };

    return {
        paint(time) {
            const hasScrolled = scrolling.move(Math.min((time - lastFrame) / 1000, 0.1));
            lastFrame = time;
            // Along with what scrolls, it is painted in every frame.
            const isDue = hasScrolled || time - last >= 1000 / RATE - 1;
            if (gl.isContextLost() || !isDue) return;
            const seconds = Math.min((time - last) / 1000, 0.1);
            if (time - last > UNSEEN) since.clear();
            last = time;
            const density = Math.min(MOST_DENSE, window.devicePixelRatio);
            const width = Math.round(window.innerWidth * density);
            const height = Math.round(window.innerHeight * density);
            if (canvas.width !== width || canvas.height !== height)
                Object.assign(canvas, { width, height });
            gl.viewport(0, 0, width, height);
            gl.disable(gl.SCISSOR_TEST);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.enable(gl.SCISSOR_TEST);
            gl.enable(gl.BLEND);
            // What it paints is multiplied by its alpha already.
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

            const surfaces = [...root.querySelectorAll<HTMLElement>('[data-paint]')];
            const shown = surfaces.filter((one) => one.getClientRects().length > 0);
            since = new Map(shown.map((one) => [one, since.get(one) ?? time]));
            for (const one of shown)
                paintSurface(
                    ...([one, one.getBoundingClientRect()] as const),
                    ...([(surfaces.indexOf(one) + 1) * 0.37, seconds] as const),
                );
        },
    };
}
