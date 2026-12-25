import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const page = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

const layers = new Map(
    [...page.matchAll(/--layer-([\w-]+): (\d+);/g)].map(([, name = '', at]) => [name, Number(at)]),
);

it('takes every z-index from the named layers', () => {
    const used = [...page.matchAll(/z-index: ([^;]+);/g)].map(([, value = '']) => value);
    const isNamed = (value: string) => {
        const name = /^var\(--layer-([\w-]+)\)$/.exec(value)?.[1];
        return name !== undefined && layers.has(name);
    };
    // Only what lies behind its own parent does without.
    expect(used.filter((value) => !isNamed(value) && value !== '-1')).toEqual([]);
});

it('puts the profiler over reports, then the terminal, that over edit mode, then panels, then labels in the world', () => {
    const order = ['profiler', 'report', 'terminal', 'edit-mode', 'explanations', 'menu'];
    const all = [...order, 'item-tooltip', 'held-item', 'panels', 'hud-front', 'hud', 'labels'];
    expect([...layers].sort(([, a], [, b]) => b - a).map(([name]) => name)).toEqual(all);
    expect(new Set(layers.values()).size).toBe(layers.size);
});
