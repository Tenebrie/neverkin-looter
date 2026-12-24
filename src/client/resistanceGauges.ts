import type { Content } from '../sim/content.ts';
import { getResistance } from '../sim/defences.ts';
import type { HarmfulType } from '../sim/stats.ts';
import { getStats, resistanceOf } from '../sim/stats.ts';
import type { Actor } from '../sim/world.ts';
import { create, css } from './elements.ts';
import { getTypeName } from './statText.ts';

/**
 * Our own resistances, above the buffs, but only while something wears them down or they refill.
 * Above 100 they take whole hits, so the gauge has a mark there, and breaks when it falls below.
 */
export function createResistanceGauges(host: HTMLElement, content: Content) {
    const bar = create('', host);
    bar.id = 'resistances';
    const gauges = new Map<
        HarmfulType,
        { element: HTMLElement; fill: HTMLElement; text: HTMLElement; full: number }
    >();

    return {
        /** Cheap to call every frame. */
        show(player: Actor): void {
            const stats = getStats(content, player);
            const worn = player.health > 0 ? (player.ablation ?? {}) : {};
            for (const [type, gauge] of gauges) {
                if (type in worn) continue;
                gauge.element.remove();
                gauges.delete(type);
            }
            for (const type of Object.keys(worn) as HarmfulType[]) {
                const full = stats[resistanceOf(type)];
                let gauge = gauges.get(type);
                // Gear changed while it showed, which moves the mark or takes it away.
                if (gauge && gauge.full !== full) {
                    gauge.element.remove();
                    gauges.delete(type);
                    gauge = undefined;
                }
                if (full <= 0) continue;
                if (!gauge) {
                    const element = create('gauge', bar);
                    element.style.setProperty(
                        '--main',
                        css(content.damageTypes?.[type].theme.main ?? 0xffffff),
                    );
                    element.title = `${getTypeName(content, type)} Resistance`;
                    const track = create('track', element);
                    const fill = create('fill', track);
                    if (full > 100) create('mark', track).style.left = `${(100 / full) * 100}%`;
                    gauge = { element, fill, text: create('text', element), full };
                    gauges.set(type, gauge);
                }
                const now = Math.max(0, getResistance(content, player, type));
                const part = `${((now / full) * 100).toFixed(1)}%`;
                if (gauge.fill.style.width !== part) gauge.fill.style.width = part;
                const text = `${Math.round(now)}%`;
                if (gauge.text.textContent !== text) gauge.text.textContent = text;
                const state = full >= 100 ? (now >= 100 ? 'immune' : 'broken') : 'worn';
                if (gauge.element.dataset.state !== state) gauge.element.dataset.state = state;
            }
        },
    };
}
