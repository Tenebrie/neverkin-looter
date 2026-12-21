import type { Vec2 } from '../../sim/world.ts';
import { layerBar } from '../barGhosts.ts';
import { createFrameCapture } from './frameCapture.ts';
import type { CreateRenderer, EffectView } from './renderer.ts';
import { DROP_SECONDS } from './renderer.ts';

const PIXELS_PER_UNIT = 32;

const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

/** Effects on whoever has a buff, all shown as an outline. */
const MARKS = new Set<EffectView['style']>([
    ...(['wisps', 'verdict', 'moons', 'pin', 'drops', 'sprouts', 'stars'] as const),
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
    ] as const),
]);

/** The bare shape of an effect, without any decoration. */
function drawEffect(context: CanvasRenderingContext2D, effect: EffectView): void {
    const { style, theme, position, origin, facing, radius, arc, progress } = effect;
    context.fillStyle = context.strokeStyle = css(theme.main);
    context.beginPath();
    if ((style === 'orb' || style === 'card') && origin) {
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
        context.moveTo(position.x, position.y);
        context.arc(position.x, position.y, radius, facing - arc / 2, facing + arc / 2);
        context.fill();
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
            context.setTransform(
                scale,
                0,
                0,
                scale,
                canvas.width / 2 - focus.x * scale,
                canvas.height / 2 - focus.y * scale,
            );

            context.fillStyle = '#22222c';
            context.fillRect(-room.width / 2, -room.height / 2, room.width, room.height);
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
                context.fillStyle = '#2b2638';
                for (const [row, line] of rows.entries()) {
                    for (let column = 0; column < line.length; column++) {
                        if (line[column] === '#') continue;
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
                drawCircle(prop, model?.color, solid);
            }
            for (const entity of view.entities) {
                const { solid, reach } = content.entities?.[entity.kind] ?? {};
                drawCircle(entity, entity.model.color, solid, reach);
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

            for (const { position, facing, radius, arc, color, opacity } of view.areas) {
                context.globalAlpha = opacity;
                context.fillStyle = css(color);
                context.beginPath();
                context.moveTo(position.x, position.y);
                context.arc(position.x, position.y, radius, facing - arc / 2, facing + arc / 2);
                context.fill();
            }
            for (const effect of view.effects) drawEffect(context, effect);
            context.globalAlpha = 1;
            if (view.lockOn) {
                // A ring in our colour, which closes in when the lock begins, and shrinks and fades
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
                kind,
                model,
                position,
                facing,
                health = 1,
                healthGhost = health,
                flash = 0,
                pose,
                lift = 0,
                size: scale = 1,
                tint,
            } of view.actors) {
                const radius = (content.actors[kind]?.radius ?? 0) * scale;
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
                if (health > 0 && solid < 1) {
                    const top = position.y - radius - 0.4;
                    context.fillStyle = '#101018';
                    context.fillRect(position.x - 0.6, top, 1.2, 0.14);
                    context.fillStyle = css(color);
                    context.fillRect(position.x - 0.6, top, 1.2 * changing, 0.14);
                    context.fillStyle = css(tint ?? model.color);
                    context.fillRect(position.x - 0.6, top, 1.2 * solid, 0.14);
                }
            }
            frames.take();
        },

        capture: () => frames.capture(),

        // A plain disc in its colour, for the debug view.
        createPortrait(portraitHost) {
            const disc = document.createElement('div');
            disc.style.cssText =
                'width: 40%; aspect-ratio: 1; margin: 30% auto; border-radius: 50%';
            portraitHost.append(disc);
            return {
                show(actor) {
                    disc.style.background = actor ? css(actor.tint ?? actor.model.color) : '';
                },
            };
        },

        // From straight above, higher up looks the same, so place it further up the screen instead.
        toScreen,

        // The disc it draws.
        getScreenBounds(actorId) {
            const disc = discs.get(actorId);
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
