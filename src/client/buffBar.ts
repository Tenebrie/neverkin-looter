import { TICK_RATE } from '../sim/config.ts';
import type { Content } from '../sim/content.ts';
import { getBuffDef } from '../sim/content.ts';
import type { Actor } from '../sim/world.ts';
import { create, createIcon, css } from './elements.ts';

/** Shows our own buffs above the skill bar. Cards lie side by side, like a hand. */
export function createBuffBar(host: HTMLElement, content: Content) {
    const bar = create('', host);
    bar.id = 'buff-bar';
    let shown = '';

    const add = (name: string, stacks: number, secondsLeft: number) => {
        const { name: title, icon, look, maxStacks = 1 } = getBuffDef(content, name);
        const isCard = look?.shape === 'card';
        const isGauge = look?.shape === 'gauge';
        for (let i = 0; i < (isCard ? stacks : 1); i++) {
            const tile = create(look?.shape ? `buff ${look.shape}` : 'buff', bar);
            tile.dataset.buff = name;
            tile.title = title ?? '';
            tile.style.setProperty('--main', css(look?.palette.main ?? 0xffffff));
            tile.style.setProperty('--hot', css(look?.palette.hot ?? 0xffffff));
            if (isGauge) tile.style.setProperty('--part', `${(stacks / maxStacks) * 100}%`);
            if (icon !== undefined) tile.append(createIcon(icon));
            if (!isCard && stacks > 1) create('stacks', tile, `${stacks}`);
            if (Number.isFinite(secondsLeft)) create('time', tile, `${secondsLeft}`);
        }
    };

    return {
        /** Cheap to call every frame. */
        show({ buffs }: Pick<Actor, 'buffs'>): void {
            const visible = Object.entries(buffs)
                .filter(([name]) => getBuffDef(content, name).name !== undefined)
                .map(([name, { stacks, ticksLeft }]) => ({
                    name,
                    stacks,
                    secondsLeft: Math.ceil(ticksLeft / TICK_RATE),
                    isNext: getBuffDef(content, name).look?.shape === 'nextCard',
                }))
                .sort(
                    (a, b) => Number(a.isNext) - Number(b.isNext) || a.name.localeCompare(b.name),
                );
            const state = visible.map((buff) => Object.values(buff).join()).join(';');
            if (state === shown) return;
            shown = state;
            bar.replaceChildren();
            for (const { name, stacks, secondsLeft } of visible) add(name, stacks, secondsLeft);
        },
    };
}
