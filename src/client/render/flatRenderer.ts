import type { Rectangle } from '../../sim/rectangles.ts';
import type { Vec2 } from '../../sim/world.ts';
import { isWall, isWater } from './dungeonCells.ts';
import { layerBar } from '../barGhosts.ts';
import { getBarOpacity } from '../shownBars.ts';
import { createFrameCapture } from './frameCapture.ts';
import type { AreaView, CreateRenderer, EffectView } from './renderer.ts';
import { DROP_SECONDS } from './renderer.ts';

const PIXELS_PER_UNIT = 32;
const SEA = '#12382e';
const DECK = '#454350';

const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

/** Effects on whoever has a buff, all shown as an outline. */
const MARKS = new Set<EffectView['style']>([
    ...([
        'wisps',
        'verdict',
        'moons',
        'pin',
        'spears',
        'drops',
        'sprouts',
        'regrowth',
        'stars',
        'spiral',
    ] as const),
    ...([
        'embers',
        'fumes',
        'twins',
        'static',
        'halo',
        'stones',
        'bubble',
        'frost',
        'ice',
        'flames',
        'partyHat',
        'cardRing',
        'stuckCards',
        'lyingCard',
        'glare',
        'lostAir',
        'lantern',
        'starSteps',
        'orbitingStar',
    ] as const),
]);

/** A slice of a circle, or a lane. */
function fillArea(
    context: CanvasRenderingContext2D,
    { position, facing, radius, arc = 0, width }: Omit<AreaView, 'color' | 'opacity'>,
): void {
    context.save();
    context.translate(position.x, position.y);
    context.rotate(facing);
    context.beginPath();
    if (width === undefined) {
        context.moveTo(0, 0);
        context.arc(0, 0, radius, -arc / 2, arc / 2);
    } else context.rect(0, -width / 2, radius, width);
    context.fill();
    context.restore();
}

/** The bare shape of an effect, without any decoration. */
function drawEffect(context: CanvasRenderingContext2D, effect: EffectView): void {
    const { style, theme, position, origin, facing, radius, arc, width, progress } = effect;
    // What has ended only leaves decoration.
    if (effect.left !== undefined || effect.flights?.every(({ ended }) => ended)) return;
    context.fillStyle = context.strokeStyle = css(theme.main);
    context.beginPath();
    if (
        (style === 'orb' || style === 'card' || style === 'tin' || style === 'tossedTin') &&
        origin
    ) {
        const x = origin.x + (position.x - origin.x) * progress;
        const y = origin.y + (position.y - origin.y) * progress;
        context.globalAlpha = 1;
        context.arc(x, y, 0.2, 0, Math.PI * 2);
        context.fill();
    } else if (style === 'leech' && origin) {
        context.globalAlpha = 1 - progress;
        context.lineWidth = 0.08;
        context.moveTo(position.x, position.y);
        context.lineTo(origin.x, origin.y);
        context.stroke();
    } else if (MARKS.has(style)) {
        context.globalAlpha = 1;
        context.lineWidth = 0.08;
        context.arc(position.x, position.y, radius + 0.15, 0, Math.PI * 2);
        context.stroke();
    } else if (style !== 'charge' && style !== 'impact') {
        context.globalAlpha = 0.5 * (1 - progress) ** 2;
        fillArea(context, {
            position,
            facing,
            radius,
            ...(width === undefined ? { arc } : { width }),
        });
    }
}

/** Unlit top-down view of exactly what the simulation sees. Open with `?renderer=flat`. */
export const createFlatRenderer: CreateRenderer = (host, { content }) => {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D canvas is not available');
    host.append(canvas);
    const frames = createFrameCapture(canvas);

    const resize = () => {
        canvas.width = window.innerWidth * window.devicePixelRatio;
        canvas.height = window.innerHeight * window.devicePixelRatio;
        canvas.style.width = `${window.innerWidth}px`;
        canvas.style.height = `${window.innerHeight}px`;
    };
    window.addEventListener('resize', resize);
    resize();

    const { room } = content;
    let focus = { x: 0, y: 0 };
    /** Where each actor's disc was last drawn, on the ground, and how large it was. */
    const discs = new Map<number, { position: Vec2; size: number }>();
    /** The same for entities that aren't actors. */
    const places = new Map<number, { position: Vec2; size: number }>();
    const toScreen = ({ x, y }: Vec2, height: number) => ({
        x: window.innerWidth / 2 + (x - focus.x) * PIXELS_PER_UNIT,
        y: window.innerHeight / 2 + (y - focus.y - height / 2) * PIXELS_PER_UNIT,
    });

    return Promise.resolve({
        name: 'flat',

        render(view) {
            focus = { ...view.focus };
            const scale = PIXELS_PER_UNIT * window.devicePixelRatio;
            context.setTransform(1, 0, 0, 1, 0, 0);
            context.clearRect(0, 0, canvas.width, canvas.height);
            if (room.decks && !view.isInRift) {
                context.fillStyle = SEA;
                context.fillRect(0, 0, canvas.width, canvas.height);
            }
            context.setTransform(
                scale,
                0,
                0,
                scale,
                canvas.width / 2 - focus.x * scale,
                canvas.height / 2 - focus.y * scale,
            );

            const fillRectangle = ({ position, width, depth, turn = 0 }: Rectangle) => {
                context.save();
                context.translate(position.x, position.y);
                // The canvas turns clockwise, and the world the other way, see `Prop.turn`.
                context.rotate(-turn);
                context.fillRect(-width / 2, -depth / 2, width, depth);
                context.restore();
            };
            const { width, height, decks } = room;
            context.fillStyle = decks ? DECK : '#22222c';
            for (const deck of decks ?? [{ position: { x: 0, y: 0 }, width, depth: height }])
                fillRectangle(deck);
            context.strokeStyle = '#353542';
            context.lineWidth = 0.04;
            context.beginPath();
            for (let x = -room.width / 2; x <= room.width / 2; x += 2) {
                context.moveTo(x, -room.height / 2);
                context.lineTo(x, room.height / 2);
            }
            for (let y = -room.height / 2; y <= room.height / 2; y += 2) {
                context.moveTo(-room.width / 2, y);
                context.lineTo(room.width / 2, y);
            }
            context.stroke();

            if (view.rift) {
                const { origin, cell, rows } = view.rift.dungeon;
                for (const [row, line] of rows.entries()) {
                    for (let column = 0; column < line.length; column++) {
                        if (isWall(line[column])) continue;
                        context.fillStyle = isWater(line[column]) ? '#12303c' : '#2b2638';
                        // A little overlap hides the seams.
                        const [x, y] = [origin.x + column * cell, origin.y + row * cell];
                        context.fillRect(x, y, cell + 0.02, cell + 0.02);
                    }
                }
            }
            const drawCircle = (
                { position }: { position: Readonly<Vec2> },
                color = 0xffffff,
                solid?: number,
                reach = 0.4,
            ) => {
                context.fillStyle = css(color);
                context.globalAlpha = solid === undefined ? 0.4 : 1;
                context.beginPath();
                context.arc(position.x, position.y, solid ?? reach, 0, Math.PI * 2);
                context.fill();
            };
            for (const prop of [...(room.props ?? []), ...(view.rift?.props ?? [])]) {
                const { model, solid } = content.props?.[prop.kind] ?? {};
                const scale = (model?.scale ?? 1) * (prop.scale ?? 1);
                if (typeof solid === 'object') {
                    context.globalAlpha = 1;
                    context.fillStyle = css(model?.color ?? 0xffffff);
                    const turn = (model?.turn ?? 0) + (prop.turn ?? 0);
                    const [width, depth] = [solid.width * scale, solid.depth * scale];
                    fillRectangle({ position: prop.position, width, depth, turn });
                } else drawCircle(prop, model?.color, solid && solid * scale);
            }
            places.clear();
            for (const entity of view.entities) {
                const { solid, reach } = content.entities?.[entity.kind] ?? {};
                drawCircle(entity, entity.model.color, solid, reach);
                places.set(entity.id, { position: { ...entity.position }, size: solid ?? 0.4 });
            }
            context.globalAlpha = 1;
            // Items on the ground, as small diamonds that grow while they fly in.
            for (const { position, from, age, color } of view.drops) {
                const part = Math.min(1, age / DROP_SECONDS);
                const x = from.x + (position.x - from.x) * part;
                const y = from.y + (position.y - from.y) * part;
                const size = 0.18 + 0.1 * part;
                context.fillStyle = css(color);
                context.beginPath();
                context.moveTo(x, y - size);
                context.lineTo(x + size, y);
                context.lineTo(x, y + size);
                context.lineTo(x - size, y);
                context.fill();
            }

            for (const area of view.areas) {
                context.globalAlpha = area.opacity;
                context.fillStyle = css(area.color);
                fillArea(context, area);
            }
            for (const effect of view.effects) drawEffect(context, effect);
            context.globalAlpha = 1;
            if (view.lockOn) {
                // A ring, which closes in when the lock begins, and shrinks and fades
                // when it ends.
                const { position, radius, age, color, fade = 0 } = view.lockOn;
                const closing = 1 - Math.min(1, age / 0.2);
                context.strokeStyle = css(color);
                context.lineWidth = 0.1;
                context.globalAlpha = 1 - fade;
                context.beginPath();
                const reach = (radius + 0.3) * (1 + closing) * (1 - fade * 0.4);
                context.arc(position.x, position.y, reach, 0, Math.PI * 2);
                context.stroke();
                context.globalAlpha = 1;
            }

            discs.clear();
            for (const {
                id,
                model,
                position,
                facing,
                health = 1,
                healthGhost = health,
                flash = 0,
                pose,
                lift = 0,
                radius: baseRadius = 0,
                size: scale = 1,
                tint,
                barColor,
                meter,
                resource,
                barrier,
                barsShown,
            } of view.actors) {
                const radius = baseRadius * scale;
                const isDodging = pose?.name === 'roll' || pose?.name === 'leap';
                context.globalAlpha = health <= 0 ? 0.3 : isDodging ? 0.6 : 1;
                context.fillStyle = context.strokeStyle =
                    flash > 0.3 ? '#ffffff' : css(model.color);
                context.lineWidth = 0.15;
                context.beginPath();
                // Closer to us is larger.
                const size = radius * (1 + lift * 0.4);
                discs.set(id, { position: { ...position }, size });
                context.arc(position.x, position.y, size, 0, Math.PI * 2);
                context.fill();
                context.beginPath();
                context.moveTo(position.x, position.y);
                context.lineTo(
                    position.x + Math.cos(facing) * radius * 2,
                    position.y + Math.sin(facing) * radius * 2,
                );
                context.stroke();
                context.globalAlpha = 1;

                const { solid, changing, color } = layerBar(health, healthGhost);
                const top = position.y - radius - 0.4;
                const opacity = getBarOpacity({
                    ...{ health, healthGhost },
                    ...(barrier !== undefined && { barrier }),
                    ...(meter && { meter }),
                    ...(barsShown !== undefined && { barsShown }),
                });
                context.globalAlpha = opacity;
                if (opacity > 0) {
                    context.fillStyle = '#101018';
                    context.fillRect(position.x - 0.6, top, 1.2, 0.14);
                    context.fillStyle = css(color);
                    context.fillRect(position.x - 0.6, top, 1.2 * changing, 0.14);
                    context.fillStyle = css(tint ?? barColor ?? model.color);
                    context.fillRect(position.x - 0.6, top, 1.2 * solid, 0.14);
                }
                // What it spends and a buff that fills up, as thin lines just below.
                const lines = opacity > 0 ? [resource, meter] : [];
                for (const [index, line] of lines.filter((one) => one !== undefined).entries()) {
                    const at = top + 0.17 + index * 0.1;
                    context.fillStyle = '#101018';
                    context.fillRect(position.x - 0.6, at, 1.2, 0.08);
                    context.fillStyle = css(line.color);
                    context.fillRect(position.x - 0.6, at, 1.2 * line.value, 0.08);
                }
                context.globalAlpha = 1;
            }
            frames.take();
        },

        capture: () => frames.capture(),

        // From straight above, higher up looks the same, so place it further up the screen instead.
        toScreen,

        // The disc it draws.
        getScreenBounds(entityId) {
            const disc = discs.get(entityId) ?? places.get(entityId);
            if (!disc) return undefined;
            const { x, y } = toScreen(disc.position, 0);
            const reach = disc.size * PIXELS_PER_UNIT;
            return { left: x - reach, top: y - reach, right: x + reach, bottom: y + reach };
        },

        screenToGround({ x, y }) {
            return {
                x: focus.x + (x - window.innerWidth / 2) / PIXELS_PER_UNIT,
                y: focus.y + (y - window.innerHeight / 2) / PIXELS_PER_UNIT,
            };
        },
    });
};
