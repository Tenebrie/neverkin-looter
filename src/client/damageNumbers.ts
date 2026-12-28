import type { Vec2 } from '../sim/world.ts';
import { css } from './elements.ts';

export interface DamageNumber {
    amount: number;
    /** Instead of the amount, such as when a resistance took all of it. */
    text?: string;
    /** Of its damage type, for those that aren't plain blows. */
    color?: number;
    /** Counts up from 0 for hits on one target at nearly the same time, to keep them apart. */
    lane: number;
    /** A critical hit of ours or of a friend, damage that we took, or evaded, or health that we gave or got. */
    kind: 'own' | 'friend' | 'taken' | 'evaded' | 'healed';
    /** Where it happened, on the ground. */
    position: Vec2;
    /** How tall whoever was hit is. */
    height: number;
    /** How high above the ground they were. */
    lift: number;
    /** From 0 to 1. */
    progress: number;
}

const STYLES = {
    own: { size: 20, color: '#ffd257', opacity: 1 },
    friend: { size: 15, color: '#b9c6e8', opacity: 0.6 },
    taken: { size: 17, color: '#ff6a5c', opacity: 1 },
    evaded: { size: 14, color: '#ffffff', opacity: 1 },
    healed: { size: 14, color: '#ffffff', opacity: 0.9 },
} as const;

/** Around each text, so that its edges aren't cut off. */
const PADDING = 2;
// In world units. Low enough to stay below a label above the head.
const RISE = 0.55;
const SPREAD = 0.45;
const LANE_WIDTH = 0.7;

/**
 * Draws numbers that pop up where someone was hit, then drift off. All on one canvas, because a page
 * element for each would be slow in a crowd.
 */
export function createDamageNumbers(
    host: HTMLElement,
    toScreen: (ground: Vec2, height: number) => Vec2,
): { show(numbers: readonly DamageNumber[]): void } {
    const canvas = document.createElement('canvas');
    canvas.id = 'damage-numbers';
    canvas.hidden = true;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D canvas is not available');
    host.append(canvas);

    let scale = 1;
    /** Finished texts. Drawing a picture is faster than drawing text. */
    const pictures = new Map<string, HTMLCanvasElement>();
    const resize = () => {
        scale = Math.min(window.devicePixelRatio, 2);
        canvas.width = window.innerWidth * scale;
        canvas.height = window.innerHeight * scale;
        pictures.clear();
    };
    window.addEventListener('resize', resize);
    resize();

    const pictureOf = (
        text: string,
        kind: DamageNumber['kind'],
        tint: number | undefined,
    ): HTMLCanvasElement => {
        const key = `${kind} ${tint ?? ''} ${text}`;
        const known = pictures.get(key);
        if (known) return known;
        const { size } = STYLES[kind];
        const color = tint === undefined ? STYLES[kind].color : css(tint);
        const picture = document.createElement('canvas');
        const brush = picture.getContext('2d');
        if (!brush) return picture;
        const font = `800 ${size * scale}px system-ui`;
        brush.font = font;
        picture.width = Math.ceil(brush.measureText(text).width + PADDING * 2 * scale);
        picture.height = Math.ceil((size * 1.2 + PADDING * 2) * scale);
        // Resizing has reset everything.
        brush.font = font;
        brush.textAlign = 'center';
        brush.textBaseline = 'middle';
        // Dark around the edge, so that light colours read on a light floor.
        brush.lineWidth = 3 * scale;
        brush.strokeStyle = 'rgb(0 0 0 / 55%)';
        brush.strokeText(text, picture.width / 2, picture.height / 2);
        brush.fillStyle = color;
        brush.fillText(text, picture.width / 2, picture.height / 2);
        pictures.set(key, picture);
        return picture;
    };

    return {
        show(numbers) {
            const isEmpty = numbers.length === 0;
            if (isEmpty && canvas.hidden) return;
            canvas.hidden = isEmpty;
            context.clearRect(0, 0, canvas.width, canvas.height);
            for (const {
                amount,
                text,
                color,
                lane,
                kind,
                position,
                height,
                lift,
                progress,
            } of numbers) {
                const shown = text ?? `${Math.max(1, Math.round(amount))}`;
                const picture = pictureOf(shown, kind, color);
                const eased = 1 - (1 - progress) ** 3;
                // To the right, to the left, further right and so on. Two 8s must not read as 88.
                const side = lane % 2 === 0 ? 1 : -1;
                const aside = SPREAD * (0.7 + 0.6 * eased) + Math.floor(lane / 2) * LANE_WIDTH;
                const ground = { x: position.x + side * aside, y: position.y };
                const { x, y } = toScreen(ground, lift + height * 0.6 + eased * RISE);
                const pop = 1 + 0.45 * Math.max(0, 1 - progress * 7);
                const [width, tall] = [picture.width * pop, picture.height * pop];
                context.globalAlpha = STYLES[kind].opacity * Math.min(1, (1 - progress) * 2.5);
                context.drawImage(
                    picture,
                    x * scale - width / 2,
                    y * scale - tall / 2,
                    width,
                    tall,
                );
            }
        },
    };
}
