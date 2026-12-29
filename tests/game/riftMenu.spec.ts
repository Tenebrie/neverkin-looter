import type { Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { WEEKDAYS } from '../../src/sim/entities.ts';
import type { Game } from '../../src/server/game.ts';
import { getExperienceAt } from '../../src/sim/levels.ts';
import { nameRiftPlace } from '../../src/sim/mood.ts';
import { getSpotBesideRiftstone } from '../support/besideRiftstone.ts';
import { expect, openRift, sendTo, test } from './fixtures.ts';

// The conduit and the technician, who are one thing to use. Its levels are in `levels.spec.ts`.

test.use({ spawns: false });

const { technician } = content.entities;
/** The flat view draws this many pixels to the metre, with our player in the middle. */
const SCALE = 32;

const getPlayer = (game: Game) => {
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player) throw new Error('No player');
    return player;
};
const getPlace = (game: Game, wanted: string) => {
    const entity = game.world.plainEntities.find(({ kind }) => kind === wanted);
    if (!entity) throw new Error(`No ${wanted}`);
    return entity.position;
};
const getBox = (page: Page) => page.locator('#choice');

async function clickOn(page: Page, game: Game, kind: string) {
    await page.waitForTimeout(500);
    const [me, it] = [getPlayer(game).position, getPlace(game, kind)];
    await page.mouse.click(640 + (it.x - me.x) * SCALE, 360 + (it.y - me.y) * SCALE);
}

for (const kind of ['riftstone', 'technician'])
    test(`a click on the ${kind} from afar walks there, and opens the menu of both`, async ({
        page,
        game,
    }) => {
        await page.goto('/?renderer=flat');
        const { x } = getPlace(game, kind);
        const start = { x, y: getPlace(game, 'riftstone').y + 9 };
        getPlayer(game).position = { ...start };
        await clickOn(page, game, kind);
        await expect(getBox(page).locator('.controls .use')).toContainText('Open rift 1');
        await expect(getBox(page).locator('.talk .name')).toHaveText('The technician');
        expect(getPlayer(game).position.y).toBeLessThan(start.y - 3);
    });

test('the key opens it next to the technician too, where only she is in reach', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    const { x, y } = getPlace(game, 'technician');
    const stone = getPlace(game, 'riftstone');
    const spot = { x: x + 2.5, y: y + 2.5 };
    const { reach } = content.entities.riftstone;
    expect(Math.hypot(spot.x - stone.x, spot.y - stone.y)).toBeGreaterThan(reach);
    getPlayer(game).position = { ...spot };
    await expect(page.locator('#prompt')).toContainText('Open a rift');
    await page.keyboard.press('KeyF');
    await expect(getBox(page)).toBeVisible();
    // Our character stays in sight between the two.
    const [left, right] = [
        await getBox(page).locator('.controls').boundingBox(),
        await getBox(page).locator('.talk').boundingBox(),
    ];
    if (!left || !right) throw new Error('No panels');
    expect(left.x + left.width).toBeLessThan(640 - 100);
    expect(right.x).toBeGreaterThan(640 + 100);
    expect(left.y).toBe(right.y);
    await page.screenshot({ path: testInfo.outputPath('both.png') });
    // The server lets it be used from there.
    await page.keyboard.press('KeyF');
    await expect.poll(() => game.world.rift?.level).toBe(1);
});

test('the key pressed twice before the next picture opens a rift too', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    getPlayer(game).position = getSpotBesideRiftstone();
    await expect(page.locator('#prompt:visible')).toContainText('Open a rift');
    // As a picture that takes long keeps both waiting.
    await page.evaluate(() => {
        for (const type of ['keydown', 'keyup', 'keydown', 'keyup'])
            document.body.dispatchEvent(
                new KeyboardEvent(type, { code: 'KeyF', key: 'f', bubbles: true }),
            );
    });
    await expect.poll(() => game.world.rift?.level).toBe(1);
    await expect(getBox(page)).toBeHidden();
});

test('a rift can be opened on Hard, which is still chosen the next time', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    game.world.completedRiftLevel = 10;
    const player = getPlayer(game);
    // Where every level is worth something else.
    player.experience = getExperienceAt(content.levels, 5);
    player.position = getSpotBesideRiftstone();
    const box = getBox(page);
    const chosen = box.locator('.option[aria-pressed="true"]');
    const note = box.locator('.controls > .note');
    const measure = () => box.locator('.controls').boundingBox();
    await expect(page.locator('#prompt')).toContainText('Open a rift');
    await page.keyboard.press('KeyF');
    await expect(chosen).toHaveText('Normal');
    await page.keyboard.press('Digit2');
    await expect(note).toContainText('87% damage');
    const size = await measure();
    // Everything stays where it is, at every level and on either.
    for (const difficulty of ['Normal', 'Hard']) {
        await expect(chosen).toHaveText(difficulty);
        // The panel has been painted by then.
        await page.waitForTimeout(800);
        await page.screenshot({ path: testInfo.outputPath(`${difficulty}.png`) });
        for (let level = 10; level > 1; level--) {
            await page.keyboard.press('ArrowLeft');
            expect(await measure()).toEqual(size);
        }
        await page.keyboard.press('Digit2');
        await page.keyboard.press('KeyX');
    }
    await expect(chosen).toHaveText('Normal');
    await box.locator('.option', { hasText: 'Hard' }).click();
    await expect(chosen).toHaveText('Hard');
    await expect(note).toContainText('161% damage');
    await expect(box.locator('.difficulty .note')).toContainText('better affix tiers');
    await page.keyboard.press('KeyF');
    await expect.poll(() => game.world.rift?.difficulty).toBe('hard');
    const { rift } = game.world;
    expect(rift?.level).toBe(10);
    const boss = game.world.actors.find(({ id }) => id === rift?.boss?.id);
    expect(boss?.buffs.hardRift?.stacks).toBe(9);

    await page.keyboard.press('KeyF');
    await expect(box.locator('.title')).toHaveText('Rift 10, Hard');
    await page.screenshot({ path: testInfo.outputPath('open.png') });
    // Inside, the line about the rift says so too.
    await page.keyboard.press('Escape');
    player.position = { ...rift!.dungeon.entrance };
    await expect(page.locator('#rift-level')).toHaveText('Rift level 10, Hard');
    await expect(page.locator('#arrival')).toHaveText(nameRiftPlace(content, rift!)!);
    // The prompt says once the page knows of either, where the key means something else. It keeps its text while it is hidden.
    const prompt = page.locator('#prompt:visible');
    await sendTo(page, getSpotBesideRiftstone());
    await expect(prompt).toContainText('Abandon the rift');
    await page.keyboard.press('KeyF');
    await page.keyboard.press('KeyF');
    await expect.poll(() => game.world.rift).toBeNull();
    await expect(prompt).toContainText('Open a rift');
    await page.keyboard.press('KeyF');
    await expect(chosen).toHaveText('Hard');
});

test('small talk is answered in place, and never in the way of the key', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    getPlayer(game).position = getSpotBesideRiftstone();
    await expect(page.locator('#prompt')).toContainText('Open a rift');
    await page.keyboard.press('KeyF');
    const talk = getBox(page).locator('.talk');
    const words = talk.locator('.words');
    await expect(words).toHaveText(technician.interact.greeting);
    await expect(talk.locator('[data-current="true"]')).toHaveCount(0);
    const size = await talk.boundingBox();
    for (const said of technician.interact.smallTalk ?? []) {
        if (!('answers' in said)) continue;
        const { answers } = said;
        const answer =
            typeof answers === 'string' ? answers : answers[WEEKDAYS[new Date().getDay()]!];
        await page.keyboard.press('ArrowDown');
        await expect(talk.locator('[data-current="true"]')).toHaveText(said.label);
        await page.keyboard.press('Enter');
        await expect(words).toHaveText(answer);
        expect(await talk.boundingBox()).toEqual(size);
    }
    expect(game.world.rift).toBeNull();
    // Pointing at something to say marks it only for as long.
    await talk.getByText('Goodbye').hover();
    await expect(talk.locator('[data-current="true"]')).toHaveText('Goodbye');
    await page.mouse.move(640, 600);
    await expect(talk.locator('[data-current="true"]')).toHaveCount(0);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('KeyF');
    await expect.poll(() => game.world.rift?.level).toBe(1);
});

test('an open rift is closed or kept there, and only by who meant to', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    game.world.completedRiftLevel = 2;
    const player = getPlayer(game);
    player.experience = getExperienceAt(content.levels, 3);
    player.position = getSpotBesideRiftstone();
    const prompt = page.locator('#prompt');
    const box = getBox(page);
    await expect(prompt).toContainText('Open a rift');
    await openRift(page);
    await expect(prompt).toContainText('Abandon the rift');

    // The key asks first.
    await page.keyboard.press('KeyF');
    await expect(box.locator('.title')).toHaveText('Rift 3');
    await expect(box.locator('.use')).toContainText('Abandon the rift');
    await expect(box.locator('.tier')).toHaveCount(0);
    expect(game.world.rift).not.toBeNull();

    // Once its boss is beaten, the same button says so.
    const { rift } = game.world;
    if (!rift) throw new Error('No rift');
    game.world.rift = { ...rift, completedAt: game.world.tick };
    await expect(box.locator('.use')).toContainText('Close the rift');

    // A friend closes it meanwhile. Our next press must not keep it open.
    const inside = { ...player, id: game.world.nextId++, position: { ...rift.dungeon.entrance } };
    game.world.actors = [...game.world.actors, inside];
    game.world.rift = { ...game.world.rift, closesAt: game.world.tick + 100_000 };
    await expect(box).toBeHidden();
    await expect(prompt).toContainText('Keep the rift open');
    await page.keyboard.press('KeyF');
    await expect(box.locator('.use')).toContainText('Keep the rift open');
    await box.locator('.use').click();
    await expect.poll(() => game.world.rift?.closesAt).toBeUndefined();
});
