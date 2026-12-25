import type { Page } from '@playwright/test';
import type { Game } from '../../src/server/game.ts';
import { INTERACT } from '../../src/client/bindings.ts';
import { expect, runCommand, test } from './fixtures.ts';

test.use({ spawns: false });

const getPlayer = (game: Game) => {
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player) throw new Error('No player');
    return player;
};
const getPerson = (game: Game, wanted: string) => {
    const person = game.world.plainEntities.find(({ kind }) => kind === wanted);
    if (!person) throw new Error(`No ${wanted}`);
    return person;
};

/** Puts our player this far south of someone, and the pointer on them. The camera is on our player. */
async function pointAt(page: Page, game: Game, kind: string, away: number) {
    const { x, y } = getPerson(game, kind).position;
    getPlayer(game).position = { x, y: y + away };
    const name = page.locator('.overhead');
    await expect
        .poll(async () => {
            // Up the screen from the middle, until it says who that is.
            for (let up = 40; up <= 420; up += 25) {
                await page.mouse.move(640, 360 - up);
                await page.waitForTimeout(60);
                if ((await name.count()) > 0) return true;
            }
            return false;
        })
        .toBe(true);
    return name;
}

for (const renderer of ['three', 'flat'])
    test(`a click on someone walks there and talks with the ${renderer} renderer`, async ({
        page,
        game,
    }, testInfo) => {
        await page.goto(`/?renderer=${renderer}`);
        const name = await pointAt(page, game, 'bartender', 6);
        await expect(name).toHaveText('The bartender');
        await page.screenshot({ path: testInfo.outputPath('pointedAt.png') });
        const player = getPlayer(game);
        const { skill } = player.action ?? {};
        await page.mouse.down();
        await page.mouse.up();
        const box = page.locator('#choice');
        await expect(box).toBeVisible();
        // Nobody was attacked on the way.
        expect(player.action?.skill).toBe(skill);
        await expect(box.locator('.name')).toHaveText('The bartender');
        const says = page.locator('.overhead .says');
        await expect(says).toHaveText('What’ll it be?');
        await page.waitForTimeout(600);
        await page.screenshot({ path: testInfo.outputPath('talking.png') });

        // What opens a screen takes the place of the menu.
        await box.getByText('Buy & Sell').click();
        await expect(box).toBeHidden();
        await expect(says).toHaveCount(0);
        await expect(page.locator('#inventory .shelf')).toBeVisible();
    });

for (const renderer of ['three', 'flat'])
    test(`an answer leaves the menu as it is with the ${renderer} renderer`, async ({
        page,
        game,
    }, testInfo) => {
        await page.goto(`/?renderer=${renderer}`);
        // Menus are up to the client, whatever the server knows of them.
        await page.evaluate(() => {
            const def = window.game?.content.entities?.bartender;
            if (typeof def?.interact !== 'object') throw new Error('Nobody to talk to');
            const { smallTalk = [] } = def.interact;
            const rumour = { label: 'Heard any rumours?', answers: 'The boat is late again.' };
            def.interact = { ...def.interact, smallTalk: [...smallTalk, rumour] };
        });
        const { x, y } = getPerson(game, 'bartender').position;
        getPlayer(game).position = { x, y: y + 2.5 };
        await expect(page.locator('#prompt')).toContainText('Talk');
        await page.keyboard.press(INTERACT.code);
        const box = page.locator('#choice');
        await expect(box).toBeVisible();
        const says = page.locator('.overhead .says');
        await expect(says).toHaveText('What’ll it be?');

        // An answer is said right there, and then the usual thing is to leave.
        // It leaves the menu as it is.
        const size = await box.locator('.panel').boundingBox();
        await box.getByText('Heard any rumours?').click();
        await expect(says).toContainText('late');
        expect(await box.locator('.panel').boundingBox()).toEqual(size);
        await page.waitForTimeout(400);
        await page.screenshot({ path: testInfo.outputPath('answered.png') });
        // Nor does it mark anything else.
        await expect(box.locator('[data-current=true]')).toContainText('Heard any rumours?');
        await page.keyboard.press('Escape');
        await expect(box).toBeHidden();
        await expect(says).toHaveCount(0);
    });

test('small talk is above what the numbers pick, and the key twice takes the first of those', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    const box = page.locator('#choice');
    const { x, y } = getPerson(game, 'bartender').position;
    getPlayer(game).position = { x, y: y + 2.5 };
    const shelf = page.locator('#inventory .shelf');
    const talk = async () => {
        await expect(page.locator('#prompt')).toContainText('Talk');
        await page.keyboard.press(INTERACT.code);
        await expect(box).toBeVisible();
    };
    await talk();
    await expect(box.locator('button')).toHaveText([/^Fancy/, /^1Buy/, /^2Goodbye/]);
    await page.waitForTimeout(400);
    await page.screenshot({ path: testInfo.outputPath('smallTalk.png') });
    await page.keyboard.press('Digit2');
    await expect(box).toBeHidden();
    await expect(shelf).toBeHidden();
    for (const key of ['Digit1', INTERACT.code]) {
        await talk();
        await page.keyboard.press(key);
        await expect(shelf).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(shelf).toBeHidden();
    }
    await talk();
    await page.keyboard.press('ArrowUp');
    await expect(box.locator('[data-current=true]')).toContainText('Fancy');
});

test('walking away or saying goodbye ends it, and the menu never opens over it', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const box = page.locator('#choice');
    const { x, y } = getPerson(game, 'tailor').position;
    const player = getPlayer(game);
    const talk = async () => {
        player.position = { x, y: y + 2 };
        await expect(page.locator('#prompt')).toContainText('Talk');
        await page.keyboard.press(INTERACT.code);
        await expect(box).toBeVisible();
    };
    await talk();
    await box.getByText('Goodbye').click();
    await expect(box).toBeHidden();
    await talk();
    await page.keyboard.press('Escape');
    await expect(box).toBeHidden();
    await expect(page.locator('#menu')).toBeHidden();
    await talk();
    player.position = { x: 0, y: 0 };
    await expect(box).toBeHidden();
});

test('the terminal shows what the game goes by', async ({ page }) => {
    await page.goto('/?renderer=flat');
    for (const [name, id] of [
        ['collision', '#collision'],
        ['hitbox', '#hitboxes'],
    ] as const) {
        const overlay = page.locator(id);
        await expect(overlay).toBeHidden();
        await runCommand(page, `debug ${name}`);
        await expect(overlay).toBeVisible();
        expect(await runCommand(page, 'debug')).toContain(`${name} (on)`);
        await runCommand(page, `debug ${name}`);
        await expect(overlay).toBeHidden();
    }
    // The key is the same switch.
    await page.keyboard.press('F9');
    expect(await runCommand(page, 'debug')).toContain('hitbox (on)');
});
