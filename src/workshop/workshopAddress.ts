import type { Rarity } from '../sim/affixes.ts';
import { RARITIES } from '../sim/affixes.ts';
import { HIGHEST_ITEM_LEVEL } from '../sim/monsterDrops.ts';

// What is open in the workshop, which its address holds behind the `#`, so that a reload or a link
// leads back there.

export const VIEWS = ['items', 'affixes', 'tags', 'grid', 'issues', 'balance', 'changes'] as const;
export type View = (typeof VIEWS)[number];

export interface Address {
    view: View;
    /** The item, affix or tag that is open, or the place whose bases are compared. */
    id: string | undefined;
    search: string;
    // The item that shows as a preview.
    level: number;
    rarity: Rarity;
    /** The same number rolls the same item. */
    seed: number;
    /** Affixes that the preview has for sure, by id. */
    wanted: readonly string[];
    /** The item that an affix is shown on. The first that can have it, if missing. */
    on: string | undefined;
    /** What the table of bases is sorted by, and with a `-` before it, the largest first. By its worth, if empty. */
    sort: string;
}

const START: Address = {
    view: 'items',
    id: undefined,
    search: '',
    level: 1,
    rarity: 'rare',
    seed: 1,
    wanted: [],
    on: undefined,
    sort: '',
};

const isWhole = (value: number, most: number) =>
    Number.isInteger(value) && value >= 1 && value <= most;

/** Reads what follows the `#`. Whatever makes no sense is as it is at the start. */
export function parseAddress(hash: string): Address {
    const [path = '', query = ''] = hash.replace(/^#/, '').split(/\?(.*)/s);
    const [, view, id = ''] = path.split('/');
    const params = new URLSearchParams(query);
    const [level, seed] = [Number(params.get('level')), Number(params.get('seed'))];
    const rarity = params.get('rarity') ?? '';
    return {
        view: VIEWS.find((one) => one === view) ?? START.view,
        // A name of something in content, so anything else can't be found.
        id: /^\w+$/.test(id) ? id : undefined,
        search: params.get('search') ?? START.search,
        level: isWhole(level, HIGHEST_ITEM_LEVEL) ? level : START.level,
        rarity: Object.hasOwn(RARITIES, rarity) ? (rarity as Rarity) : START.rarity,
        seed: isWhole(seed, 2 ** 31) ? seed : START.seed,
        wanted: (params.get('wanted') ?? '').split(',').filter(Boolean),
        on: params.get('on') ?? undefined,
        sort: params.get('sort') ?? START.sort,
    };
}

/** The other way round, without what is as at the start. */
export function formatAddress(address: Address): string {
    const params = new URLSearchParams();
    for (const name of ['search', 'level', 'rarity', 'seed', 'wanted', 'on', 'sort'] as const) {
        const value = String(address[name] ?? '');
        if (value !== String(START[name] ?? '')) params.set(name, value);
    }
    const query = params.toString();
    return `#/${address.view}${address.id === undefined ? '' : `/${address.id}`}${query && `?${query}`}`;
}
