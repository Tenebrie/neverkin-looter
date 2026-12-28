import { expect, it } from 'vitest';
import { collectionContent as content } from '../../tests/support/collectionContent.ts';
import type { Account } from './accounts.ts';
import type { Collection } from './collection.ts';
import {
    EMPTY_COLLECTION,
    findTiers,
    getOutfitGoals,
    getTierProgress,
    handIn,
    isPrecious,
    listCollected,
    lock,
    unlock,
} from './collection.ts';
import type { Inventory } from './inventory.ts';
import type { Item } from './items.ts';

const createAccount = (now: Partial<Account> = {}): Account => ({
    ...{ locker: [], scrap: 0, shelves: {}, clothes: {}, paid: {} },
    ...{ collection: EMPTY_COLLECTION, ...now },
});
const carry = (...items: Item[]): Inventory => ({
    worn: {},
    bag: items.map((item, y) => ({ item, x: 0, y, turns: 0 })),
});
/** Hands these in one after the other, and returns what that came to. */
const handInAll = (kinds: readonly string[], level = 5) =>
    kinds.reduce((account, kind) => unlock(content, account, kind, level).account, createAccount());

it('uses an item up, whatever it has, and pays for it by its level', () => {
    const item = { id: 1, kind: 'cap', level: 7, affixes: [{ id: 'any', value: 1 }] };
    const other = { id: 2, kind: 'boots', level: 1 };
    const account = createAccount({ scrap: 3, paid: { 1: 12, 2: 5 } });
    const done = handIn(content, { inventory: carry(item, other), account }, 1);
    if (typeof done === 'string') throw new Error(done);
    expect(done.inventory.bag.map((one) => one.item)).toEqual([other]);
    expect(done.account.scrap).toBe(10);
    expect(done.account.collection.kinds).toEqual(['cap']);
    // It is gone, so nobody can ask for their money back.
    expect(done.account.paid).toEqual({ 2: 5 });
    expect(done.outfit).toBeUndefined();
});

it('refuses what is there already, what has no place in it, and what is worn or in hand', () => {
    const attempt = (inventory: Inventory, collection: Collection = EMPTY_COLLECTION) =>
        handIn(content, { inventory, account: createAccount({ collection }) }, 1);
    expect(attempt(carry({ id: 1, kind: 'cap' }), { kinds: ['cap'], rewarded: [] })).toBe('known');
    expect(attempt(carry({ id: 1, kind: 'heirloom' }))).toBe('notWanted');
    expect(attempt({ worn: { head: { id: 1, kind: 'cap' } }, bag: [] })).toBe('gone');
    expect(attempt({ worn: {}, bag: [], held: { id: 1, kind: 'cap' } })).toBe('gone');
});

it('rewards an outfit once for one body, and once for all of it', () => {
    const scrapAfter = (...kinds: string[]) => handInAll(kinds, 1).scrap;
    expect(scrapAfter('coat')).toBe(1);
    // Either body will do, and the other gives nothing more by itself.
    expect(scrapAfter('coat', 'boots')).toBe(2 + 10);
    expect(scrapAfter('coat', 'irons')).toBe(2 + 10);
    expect(scrapAfter('boots', 'irons')).toBe(2);
    expect(scrapAfter('coat', 'boots', 'irons')).toBe(3 + 10 + 30);
    const last = unlock(content, handInAll(['coat', 'boots']), 'irons');
    expect(last.outfit).toBe('sailors');
    const goals = getOutfitGoals(content, 'sailors', last.account.collection);
    expect([goals?.body.isReached, goals?.outfit.isReached]).toEqual([true, true]);
});

it('gives a unique its own reward, and nothing by its level', () => {
    expect(handInAll(['crown'], 9).scrap).toBe(500);
});

it('gives no reward again for a goal that was rewarded before, and catches up on one that wasn’t', () => {
    const having = (rewarded: string[]) =>
        createAccount({ collection: { kinds: ['coat'], rewarded } });
    expect(unlock(content, having(['body:sailors']), 'boots', 1).account.scrap).toBe(1);
    // Another version had fewer pieces in it, or no reward for it.
    const late = createAccount({ collection: { kinds: ['coat', 'boots'], rewarded: [] } });
    expect(unlock(content, late, 'cap', 1).account.scrap).toBe(1 + 10);
});

it('keeps what an outfit gave when it gets another piece later, and gives only for the piece', () => {
    const before = handInAll(['coat', 'boots', 'irons'], 1);
    const { sailors } = content.collection.outfits;
    if (!sailors) throw new Error('No outfit');
    const kinds = [...sailors.kinds, 'helmet'];
    const grown = {
        ...content,
        collection: { ...content.collection, outfits: { sailors: { ...sailors, kinds } } },
    };
    expect(getOutfitGoals(grown, 'sailors', before.collection)?.outfit.isReached).toBe(false);
    const { account, outfit } = unlock(grown, before, 'helmet', 1);
    expect(account.scrap).toBe(before.scrap + 1);
    expect(account.collection.rewarded).toEqual(before.collection.rewarded);
    expect(outfit).toBeUndefined();
});

it('counts for a tier what drops there first, and no uniques', () => {
    expect(listCollected(content)).toEqual(['coat', 'boots', 'irons', 'helmet', 'cap', 'crown']);
    const [first, second] = content.collection.tiers;
    if (!first || !second) throw new Error('No tiers');
    const { collection } = handInAll(['coat', 'cap', 'crown']);
    expect(getTierProgress(content, collection, first)).toEqual({ have: 2, all: 4 });
    expect(getTierProgress(content, collection, second)).toEqual({ have: 0, all: 1 });
    expect(findTiers(content, content.items.coat)).toEqual({ from: 1, to: 2 });
    expect(findTiers(content, content.items.helmet)).toEqual({ from: 3, to: 4 });
    expect(findTiers(content, content.items.cap)).toBeUndefined();
});

it('can be taken back for testing, with what it had been rewarded for', () => {
    const all = handInAll(['coat', 'boots', 'irons', 'crown'], 1);
    const less = lock(content, all, (kind) => kind === 'irons');
    expect(less.collection.kinds).toEqual(['coat', 'boots', 'crown']);
    expect(less.collection.rewarded).toEqual(['body:sailors', 'unique:crown']);
    expect(less.scrap).toBe(all.scrap);
});

it('asks once more about uniques, and what is rare or better', () => {
    const affixes = (count: number) =>
        Array.from({ length: count }, (_, index) => ({ id: `${index}`, value: 1 }));
    const isAsked = (kind: string, count: number) =>
        isPrecious(content, { id: 1, kind, affixes: affixes(count) });
    expect([0, 1, 2, 3, 4, 6].map((count) => isAsked('cap', count))).toEqual([
        false,
        false,
        false,
        true,
        true,
        true,
    ]);
    expect(isAsked('crown', 0)).toBe(true);
});
