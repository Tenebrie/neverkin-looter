import type { Rarity } from '../sim/affixes.ts';
import { RARITIES } from '../sim/affixes.ts';
import { HIGHEST_ITEM_LEVEL } from '../sim/monsterDrops.ts';

// What is open in the workshop, which its address holds behind the `#`, so that a reload or a link
// leads back there.

export const VIEWS = [
    'items',
    'affixes',
    'tags',
    'keywords',
    'grid',
    'issues',
    'balance',
    'outfits',
    'changes',
] as const;
export type View = (typeof VIEWS)[number];

export interface Address {
    view: View;
    /** The item, affix, tag, keyword or outfit that is open, or the place whose bases are compared. */
    id: string | undefined;
    search: string;
    /** What something new starts in: the family of an affix, or the place of an item. */
    within: string;
    /** The family that a new one is a copy of. */
    copy: string;
    // The item that shows as a preview.
    level: number;
    rarity: Rarity;
    /** The same number rolls the same item. */
    seed: number;
    /** Affixes that the preview has for sure, by id. */
    wanted: readonly string[];
    /** The item that an affix is shown on. The first that can have it, if missing. */
    on: string | undefined;
    /** What the table of bases or outfits is sorted by, and with a `-` before it, the largest first. As it sees fit, if empty. */
    sort: string;
    /** The stats that listed outfits have to have. */
    having: readonly string[];
    /** Whether only outfits are listed that have an implicit, or only those that lack one. */
    implicit: '' | 'there' | 'missing';
    // The item levels that listed outfits drop at, at least at one of them. 0 is any.
    from: number;
    to: number;
}

const START: Address = {
    view: 'items',
    id: undefined,
    search: '',
    within: '',
    copy: '',
    level: 1,
    rarity: 'rare',
    seed: 1,
    wanted: [],
    on: undefined,
    sort: '',
    having: [],
    implicit: '',
    from: 0,
    to: 0,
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
    const implicit = params.get('implicit');
    const readList = (name: string) => (params.get(name) ?? '').split(',').filter(Boolean);
    // Outfits go beyond the levels that anything drops at.
    const readBound = (name: string) => {
        const bound = Number(params.get(name));
        return isWhole(bound, 1000) ? bound : 0;
    };
    return {
        view: VIEWS.find((one) => one === view) ?? START.view,
        // A name of something in content, so anything else can't be found.
        id: /^\w+$/.test(id) ? id : undefined,
        search: params.get('search') ?? START.search,
        within: params.get('within') ?? START.within,
        copy: params.get('copy') ?? START.copy,
        level: isWhole(level, HIGHEST_ITEM_LEVEL) ? level : START.level,
        rarity: Object.hasOwn(RARITIES, rarity) ? (rarity as Rarity) : START.rarity,
        seed: isWhole(seed, 2 ** 31) ? seed : START.seed,
        wanted: readList('wanted'),
        on: params.get('on') ?? undefined,
        sort: params.get('sort') ?? START.sort,
        having: readList('having'),
        implicit: implicit === 'there' || implicit === 'missing' ? implicit : START.implicit,
        from: readBound('from'),
        to: readBound('to'),
    };
}

const NAMES = [
    'search',
    'within',
    'copy',
    'level',
    'rarity',
    'seed',
    'wanted',
    'on',
    'sort',
    'having',
    'implicit',
    'from',
    'to',
] as const satisfies readonly (keyof Address)[];

/** The other way round, without what is as at the start. */
export function formatAddress(address: Address): string {
    const params = new URLSearchParams();
    for (const name of NAMES) {
        const value = String(address[name] ?? '');
        if (value !== String(START[name] ?? '')) params.set(name, value);
    }
    const query = params.toString();
    return `#/${address.view}${address.id === undefined ? '' : `/${address.id}`}${query && `?${query}`}`;
}
