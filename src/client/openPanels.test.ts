import { describe, expect, it, vi } from 'vitest';
import type { OpenPanels, PanelName } from './openPanels.ts';
import { createOpenPanels } from './openPanels.ts';

const NAMES: readonly PanelName[] = [
    ...(['cards', 'menu', 'terminal', 'edits', 'report', 'votes', 'changes', 'confirm'] as const),
    ...(['choice', 'skills', 'locker', 'shop', 'collection', 'inventory'] as const),
];

/** With these open, and what each does as the world goes away. */
function open(...opened: PanelName[]) {
    const closed: string[] = [];
    const panel = (name: PanelName) => ({
        isOpen: () => opened.includes(name),
        onLeaving: name === 'terminal' ? ('stays' as const) : () => void closed.push(name),
        onReconnecting: 'stays' as const,
    });
    const panels = createOpenPanels(
        Object.fromEntries(NAMES.map((name) => [name, panel(name)])) as Parameters<
            typeof createOpenPanels
        >[0],
    );
    return { panels, closed };
}

const BESIDE = ['locker', 'shop', 'collection'] as const;
const BAG = [...BESIDE, 'inventory'] as const;
const STANDING = ['cards', 'menu', 'terminal', 'edits', 'report', 'votes', 'changes'] as const;

type Question = Parameters<OpenPanels['blocks']>[0];
/** Which panels keep what from the game. */
const BLOCKED: Record<Question, readonly PanelName[]> = {
    world: [...STANDING, 'skills'],
    worldAtOnce: ['menu'],
    moves: STANDING,
    itemActions: ['cards', 'menu', 'report', 'votes', 'changes'],
    facing: [...STANDING, 'choice', 'skills', ...BAG],
    clicks: STANDING,
    people: ['cards', 'menu', 'terminal', 'edits', 'votes', 'changes'],
    mounts: ['cards', 'menu', 'terminal', 'edits', 'votes', 'changes', ...BAG],
    opponents: ['changes', 'skills', ...BAG],
    targeting: ['menu', 'terminal', 'changes', 'skills', ...BAG],
    drops: ['menu', 'changes'],
    zoom: ['menu', 'terminal', 'changes', ...BAG],
    keys: ['menu', 'changes'],
    talk: ['menu'],
    sound: ['cards'],
    toolKeys: ['report'],
    menuWhenHidden: ['cards', 'changes'],
    characterSheet: ['choice', ...BESIDE],
};

describe('open panels', () => {
    it('block nothing while none is open', () => {
        const { panels } = open();
        for (const what of Object.keys(BLOCKED) as Question[])
            expect(panels.blocks(what)).toBe(false);
        expect(panels.keeps('target')).toBe(false);
        expect(panels.drawWhilePaused(true)).toBe(false);
        expect(panels.activity).toBeUndefined();
    });

    it.each(Object.entries(BLOCKED))('block %s', (what, names) => {
        const blocking = NAMES.filter((name) => open(name).panels.blocks(what as Question));
        expect(blocking.toSorted()).toEqual(names.toSorted());
    });

    it('block what any of them blocks', () => {
        const { panels } = open('inventory', 'cards');
        expect(panels.blocks('zoom')).toBe(true);
        expect(panels.blocks('sound')).toBe(true);
        expect(panels.blocks('talk')).toBe(false);
    });

    it('keep the world drawn while it waits, as far as they show it', () => {
        const draw = (isPointerMoving: boolean) =>
            NAMES.filter((name) => open(name).panels.drawWhilePaused(isPointerMoving));
        expect(draw(false)).toEqual(['terminal', 'edits', 'skills']);
        expect(draw(true)).toEqual(['menu', 'terminal', 'edits', 'skills']);
    });

    it('say what the player is busy with, the one on top first', () => {
        expect(open('inventory').panels.activity).toBe('inventory');
        expect(open('inventory', 'shop').panels.activity).toBe('shop');
        expect(open('inventory', 'shop', 'choice').panels.activity).toBe('talk');
        expect(open('inventory', 'votes').panels.activity).toBe('menu');
        expect(open('menu', 'cards').panels.activity).toBe('cards');
    });

    it('leave it to what is under a question what the player is busy with', () => {
        expect(open('confirm', 'inventory').panels.activity).toBe('inventory');
        expect(open('confirm').panels.activity).toBeUndefined();
    });

    it('are named in reports', () => {
        const described = Object.entries(open('inventory', 'locker', 'votes').panels.describe());
        expect(described.flatMap(([name, isOpen]) => (isOpen ? [name] : [])).sort()).toEqual([
            ...['inventory', 'locker', 'votes'],
        ]);
    });

    it('close when the world goes away, unless they stay or are closed already', () => {
        const { panels, closed } = open('terminal', 'skills', 'inventory');
        panels.close('onReconnecting');
        expect(closed).toEqual([]);
        panels.close('onLeaving');
        expect(closed).toEqual(['skills', 'inventory']);
    });

    it('are asked anew each time', () => {
        const isOpen = vi.fn(() => false);
        const shut = { isOpen: () => false, onLeaving: 'stays', onReconnecting: 'stays' } as const;
        const all = Object.fromEntries(NAMES.map((name) => [name, shut])) as Parameters<
            typeof createOpenPanels
        >[0];
        const panels = createOpenPanels({ ...all, menu: { ...shut, isOpen } });
        expect(panels.blocks('talk')).toBe(false);
        isOpen.mockReturnValue(true);
        expect(panels.blocks('talk')).toBe(true);
    });
});
