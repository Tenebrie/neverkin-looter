import { expect, it, vi } from 'vitest';
import type { Flying, HitView, Look, PartStart, TrailPartStart } from './elementLook.ts';
import { mixLooks } from './mixedLook.ts';

const [white, orange] = [1, 2].map((main) => ({ hot: main, main, deep: main })) as [
    ...[Theme, Theme],
];
type Theme = PartStart['theme'];

/** Remembers what each part is begun with. */
function createSpiedLook(own: Partial<Look> = {}) {
    const draw = vi.fn<(flying: Flying, seconds: number) => void>();
    const look = {
        body: vi.fn(() => draw),
        coating: vi.fn(() => draw),
        trail: vi.fn<(start: TrailPartStart) => typeof draw>(() => draw),
        edge: vi.fn(() => vi.fn()),
        swept: { air: vi.fn(), trace: vi.fn() },
        lash: vi.fn(),
        ...{ bright: 1, pull: 0, blast: 'ball', ground: 'untouched' },
        ...{ spark: vi.fn(), fleck: vi.fn(), hit: vi.fn() },
        ...own,
    } as unknown as Look & { trail: { mock: { calls: [TrailPartStart][] } } };
    return { look, draw };
}
const ground = { bright: 1, flicker: 0, leave: () => undefined };
const [strike, left] = [createSpiedLook(), createSpiedLook({ ground, pull: -6 })];
const mixed = mixLooks(strike.look, left.look, orange);
const start = { theme: white, seed: 3, share: 1, edge: Infinity, range: 8 };

it('lays both trails along the same path, each in its own colours', () => {
    mixed.trail(start);
    const [one, other] = [strike, left].map(({ look }) => look.trail.mock.calls[0]?.[0]);
    expect(one).toMatchObject({ theme: white, seed: 3, range: 8 });
    expect(other).toEqual({ ...one, theme: orange });
    expect(one?.begins).toBeDefined();
    expect(one?.size).toBeGreaterThan(1);
});

it('leaves on the ground, and pulls its pieces, as what it leaves does', () => {
    expect(mixed.ground).toBe(ground);
    expect(mixed.pull).toBe(-6);
    const area = { theme: white } as Parameters<Look['swept']['trace']>[0];
    mixed.swept.trace(area);
    expect(strike.look.swept.trace).toHaveBeenCalledWith(area);
    expect(left.look.swept.trace).toHaveBeenCalledWith({ theme: orange });
});

it('strikes with whatever is solid in either', () => {
    const lash = { theme: white, isHeavy: true } as Parameters<NonNullable<Look['lash']>>[0];
    mixed.lash?.(lash);
    expect(strike.look.lash).toHaveBeenCalledWith(lash);
    expect(left.look.lash).toHaveBeenCalledWith({ ...lash, theme: orange });
});

it('lands as both, with a burst of what it leaves, and less of that from one of many', () => {
    const { fleck } = left.look;
    const hit = { theme: white, position: { x: 0, y: 0 }, level: 1, facing: 0 } as HitView;
    const count = (share: number) => {
        vi.mocked(fleck).mockClear();
        mixed.hit(hit, { seed: 1, share, isBlow: false, size: 1 });
        return vi.mocked(fleck).mock.calls.length;
    };
    const whole = count(1);
    expect(whole).toBeGreaterThan(5);
    expect(count(0.3)).toBeLessThan(whole / 2);
    expect(vi.mocked(fleck).mock.calls.every(([theme]) => theme === orange)).toBe(true);
    expect(strike.look.hit).toHaveBeenCalled();
    expect(left.look.hit).toHaveBeenCalled();
});

it('strikes around an explosion while that grows, unless what strikes has one of its own', () => {
    const { blast } = mixed;
    if (typeof blast !== 'object') throw new Error('It has nothing around it');
    const draw = vi.fn();
    vi.mocked(strike.look.hit).mockReturnValueOnce(draw);
    const effect = { theme: white, position: { x: 0, y: 0 }, radius: 2, progress: 0 } as HitView;
    const drawAround = blast.around(effect, { seed: 1, share: 1 });
    drawAround({ ...effect, progress: 0.1 }, 0.02);
    expect(draw).toHaveBeenCalledOnce();
    drawAround({ ...effect, progress: 0.9 }, 0.02);
    expect(draw).toHaveBeenCalledOnce();
    const own = vi.fn();
    expect(mixLooks({ ...strike.look, blast: own }, left.look, orange).blast).toBe(own);
});
