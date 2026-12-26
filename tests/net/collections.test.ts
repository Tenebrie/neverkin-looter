import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createGame } from '../../src/server/game.ts';
import { createSaveFile } from '../../src/server/saveFile.ts';
import type { Content } from '../../src/sim/content.ts';
import { collectionContent as content } from '../support/collectionContent.ts';
import { strictHost } from '../support/host.ts';
import { play } from '../support/playInGame.ts';

let folder: string;
let path: string;
beforeEach(() => {
    folder = mkdtempSync(joinPath(tmpdir(), 'collections-'));
    path = joinPath(folder, 'play.json');
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** A server that goes on from the file, as if after a restart. */
const start = (its: Content = content) => {
    const file = createSaveFile(path, { log() {} });
    return createGame(its, undefined, () => 5, strictHost, undefined, undefined, {}, file);
};
const listKinds = (one: ReturnType<typeof play>) => one.getAccount().collection.kinds;

it('is one for all characters of a player, and everyone in a group has their own', async () => {
    const game = start();
    const [wren, second, friend] = [play(game, 'me'), play(game, 'me'), play(game, 'friend')];
    await wren.act({ type: 'handIn', item: wren.give('cap', { level: 4 }) });
    expect(wren.getBag()).toEqual([]);
    expect(listKinds(second)).toEqual(['cap']);
    expect(second.getAccount().scrap).toBe(4);
    expect(listKinds(friend)).toEqual([]);

    // Both hand in the same kind in the same tick, and only one of them loses it.
    wren.ask({ type: 'handIn', item: wren.give('boots', { level: 1 }) });
    await second.act({ type: 'handIn', item: second.give('boots', { level: 1 }) });
    expect([...wren.getBag(), ...second.getBag()]).toEqual(['boots']);
    expect(second.getAccount().scrap).toBe(5);

    // The same for the friend is news.
    await friend.act({ type: 'handIn', item: friend.give('cap', { level: 1 }) });
    expect(listKinds(friend)).toEqual(['cap']);
    expect(listKinds(wren)).toEqual(['cap', 'boots']);
});

it('only takes what they have in their own bag, at the tailor', async () => {
    const game = start();
    const [wren, friend] = [play(game, 'me'), play(game, 'friend')];
    const [cap, theirs] = [wren.give('cap'), friend.give('boots')];
    await wren.act({ type: 'handIn', item: theirs });
    wren.getActor().position = { x: 0, y: 15 };
    await wren.act({ type: 'handIn', item: cap });
    expect(listKinds(wren)).toEqual([]);
    expect([wren.getBag(), friend.getBag()]).toEqual([['cap'], ['boots']]);
});

it('tells clients only what they have themselves, so that nothing gives away a missing unique', async () => {
    const game = start();
    const [wren, friend] = [play(game, 'me'), play(game, 'friend')];
    await friend.act({ type: 'handIn', item: friend.give('crown') });
    await wren.act({ type: 'handIn', item: wren.give('cap') });
    expect(friend.getSeen()).toEqual([friend.getAccount()]);
    expect(wren.getSeen()).toEqual([wren.getAccount()]);
    expect(JSON.stringify(wren.getSeen())).not.toContain('crown');
});

it('is saved, with kinds and goals that this version of the game lacks', async () => {
    let game = start();
    const wren = play(game, 'me');
    for (const kind of ['coat', 'boots', 'cap', 'crown'])
        await wren.act({ type: 'handIn', item: wren.give(kind, { level: 1 }) });
    const { collection, scrap } = wren.getAccount();
    expect(scrap).toBe(3 + 10 + 500);
    game.save();

    const { coat, boots, irons, crown } = content.items;
    game = start({ ...content, items: { coat, boots, irons, crown } });
    const back = play(game, 'me', wren.character);
    expect(back.getAccount().collection).toEqual(collection);
    await back.act({ type: 'handIn', item: back.give('irons', { level: 1 }) });
    game.save();

    game = start();
    const again = play(game, 'me', wren.character).getAccount();
    expect(again.collection.kinds).toEqual([...collection.kinds, 'irons']);
    // The outfit was only finished now, and gave nothing twice.
    expect(again.scrap).toBe(scrap + 1 + 30);
});

/** Changes what the first player of the save file has. */
const editSave = (edit: (player: Record<string, unknown>) => void) => {
    const saved = JSON.parse(readFileSync(path, 'utf8')) as { players: Record<string, unknown>[] };
    const [player] = saved.players;
    if (!player) throw new Error('Nobody was saved');
    edit(player);
    writeFileSync(path, JSON.stringify(saved));
};

it('starts empty for those who played before there was one, or whose own can’t be read', async () => {
    let game = start();
    const wren = play(game, 'me');
    await wren.act({ type: 'handIn', item: wren.give('cap', { level: 2 }) });
    game.save();
    editSave((player) => delete player.collection);
    game = start();
    const back = play(game, 'me', wren.character);
    expect(back.getAccount()).toMatchObject({ scrap: 2, collection: { kinds: [], rewarded: [] } });
    // Nothing is written for someone who has none.
    game.save();
    editSave((player) => {
        expect(player).not.toHaveProperty('collection');
        player.collection = { kinds: 'all of them' };
    });

    game = start();
    expect(listKinds(play(game, 'me', wren.character))).toEqual([]);
    game.save();
    // It stays in the file, for whoever can.
    expect(readFileSync(path, 'utf8')).toContain('all of them');
});
