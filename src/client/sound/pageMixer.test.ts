import { beforeEach, expect, it, vi } from 'vitest';
import type { VolumePart } from './mixGraph.ts';
import { createPageMixer } from './pageMixer.ts';

const volumes = vi.hoisted(() => new Map<string, number>());
const loads = vi.hoisted((): string[] => []);
vi.mock('./mixer.ts', () => ({
    createMixer: (sounds: readonly string[], initial: Record<VolumePart, number>) => {
        loads.splice(0, Infinity, ...sounds);
        for (const [part, volume] of Object.entries(initial)) volumes.set(part, volume);
        return { setVolume: (part: string, volume: number) => volumes.set(part, volume) };
    },
}));

const PARTS = ['all', 'effects', 'ambience', 'music'] as const;
const listQuiet = () => PARTS.filter((part) => volumes.get(part) === 0);

beforeEach(() => {
    vi.stubGlobal('SOUND_FILES', []);
    vi.stubGlobal('navigator', { webdriver: false });
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
    vi.stubGlobal('window', { addEventListener: () => {} });
    return () => vi.unstubAllGlobals();
});

it('still plays what the player asks for while only the place is quiet, and brings each part back', () => {
    const page = createPageMixer();
    const before = new Map(volumes);
    page.setAside('place');
    expect(listQuiet()).toEqual(['ambience', 'music']);
    // Straight from one to another, such as when the card table opens from the menu.
    page.setAside('all');
    expect(listQuiet()).toEqual(['all']);
    page.setAside('nothing');
    expect(volumes).toEqual(before);
});

it('keeps a part quiet whose volume changes meanwhile, until it comes back', () => {
    const page = createPageMixer();
    page.setAside('place');
    page.setVolume('ambience', 50);
    expect(listQuiet()).toContain('ambience');
    page.setAside('nothing');
    expect(volumes.get('ambience')).toBe(0.25);
});

it('loads what only one page has besides, which counts as none of the game’s sounds', () => {
    vi.stubGlobal('SOUND_FILES', ['hit-a', 'ambience-sea']);
    const page = createPageMixer(['pile/hit-b']);
    expect(loads).toEqual(['hit-a', 'pile/hit-b']);
    expect(page.files).toEqual(['hit-a', 'ambience-sea']);
    expect(page.isThere('pile/hit-b')).toBe(false);
    createPageMixer();
    expect(loads).toEqual(['hit-a']);
});
