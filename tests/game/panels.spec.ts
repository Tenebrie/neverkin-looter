import type { Locator, Page } from '@playwright/test';
import { INTERACT } from '../../src/client/bindings.ts';
import { content } from '../../src/content/gameContent.ts';
import type { Game } from '../../src/server/game.ts';
import { giveBuff } from '../../src/sim/buffs.ts';
import { getActorDef } from '../../src/sim/content.ts';
import { expect, layOut, readPosition, runCommand, test } from './fixtures.ts';
import { SKILLED_LEVEL } from '../support/skilledLevel.ts';

// What lies over what, and when panels open, close and hold the game up.
test.use({ spawns: false, changes: { levels: { ...content.levels, start: SKILLED_LEVEL } } });

const getPlayer = (game: Game) => {
    const player = game.world.actors.find(
        (actor) => getActorDef(content, actor).team === 'players',
    );
    if (!player) throw new Error('Nobody plays');
    return player;
};
const middleOf = async (element: Locator) => {
    const box = await element.boundingBox();
    if (!box) throw new Error('Not on the page');
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
/** Whether this is on top at its own middle, and at a few places around that. */
const isOnTop = (element: Locator) =>
    element.evaluate((one) => {
        const { left, top, width, height } = one.getBoundingClientRect();
        // It lets the pointer through, which only looks at what takes it.
        const html = one as HTMLElement;
        html.style.pointerEvents = 'auto';
        const parts = [0.1, 0.3, 0.5, 0.7, 0.9];
        const isIt = parts.every((x) =>
            parts.every((y) => {
                const at = document.elementFromPoint(left + width * x, top + height * y);
                return at !== null && one.contains(at);
            }),
        );
        html.style.pointerEvents = '';
        return isIt;
    });
const startAsWarden = async (page: Page, game: Game) => {
    await page.goto('/?renderer=flat');
    await runCommand(page, 'class warden');
    await expect.poll(() => getPlayer(game).kind).toBe('warden');
    return getPlayer(game);
};
/** Walks up to someone and opens what they have. */
async function openAt(page: Page, game: Game, keeper: string, offer: string) {
    const person = game.world.plainEntities.find(({ kind }) => kind === keeper);
    if (!person) throw new Error(`No ${keeper}`);
    getPlayer(game).position = { x: person.position.x, y: person.position.y + 2.5 };
    // Not that of whoever was in reach before.
    await expect.poll(async () => (await readPosition(page)).x).toBeCloseTo(person.position.x, 1);
    await expect(page.locator('#prompt')).toContainText('Talk');
    await page.keyboard.press(INTERACT.code);
    await page.locator('#choice').getByText(offer).click();
    await expect(page.locator('#inventory .beside')).toBeVisible();
}

test('tooltips lie over the buffs, and over the list of skills', async ({ page, game }) => {
    const briar = await startAsWarden(page, game);
    giveBuff(content, briar, 'chilled', briar.id);
    await expect(page.locator('#buffs .buff').first()).toBeVisible();
    const slot = page.locator('#skill-bar .slot[data-skill]').first();
    await slot.hover();
    await expect(slot.locator('.tooltip')).toBeVisible();
    expect(await isOnTop(slot.locator('.tooltip'))).toBe(true);

    await page.keyboard.press('KeyK');
    const places = page.locator('#skill-menu .place[data-skill]');
    for (const place of [places.first(), places.nth(2)]) {
        await place.locator('.tile').hover();
        await expect(place.locator('.tooltip')).toBeVisible();
        expect(await isOnTop(place.locator('.tooltip'))).toBe(true);
    }
});

test('no tooltip of the skill bar stays open once the skills open', async ({ page, game }) => {
    await startAsWarden(page, game);
    const slot = page.locator('#skill-bar .slot[data-skill="sapflow"]');
    const tooltip = slot.locator('.tooltip');
    await slot.hover();
    await slot.click({ button: 'middle' });
    await tooltip.locator('.keyword').first().click();
    await expect(page.locator('#keyword-stack .explanation')).toHaveCount(1);
    await page.mouse.move(40, 300);
    await page.keyboard.press('Escape');
    await expect(page.locator('#keyword-stack .explanation')).toHaveCount(0);
    await page.keyboard.press('KeyK');
    await expect(page.locator('#skill-menu')).toBeVisible();
    await expect(tooltip).toBeHidden();
});

test('the skills hold the game up, and what is arranged there shows at once', async ({
    page,
    game,
}) => {
    const briar = await startAsWarden(page, game);
    await page.keyboard.press('KeyK');
    await page.waitForFunction(() => window.game?.paused);
    const { tick } = game.world;
    const menu = page.locator('#skill-menu');
    await menu.locator('.entry[data-skill="hoofboxing"] .texts .name').click();
    const { x, y } = await middleOf(menu.locator('.place[data-position="1"]'));
    await page.mouse.click(x, y);
    const slot = page.locator('#skill-bar .slot[data-position="1"]');
    await expect(slot).toHaveAttribute('data-skill', 'hoofboxing', { timeout: 500 });
    expect(game.world.tick).toBe(tick);
    await page.keyboard.press('KeyK');
    await expect.poll(() => game.world.tick).toBeGreaterThan(tick + 5);
    expect(briar.chosenSkills?.[1]).toBe('hoofboxing');
    await expect(slot).toHaveAttribute('data-skill', 'hoofboxing');
});

test('nothing on the ground can be pointed at through a panel', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    const player = getPlayer(game);
    /** Lays an item under the middle of this, in the flat view with 32 pixels to a unit. */
    const layUnder = async (panel: Locator) => {
        const at = await middleOf(panel);
        const { x, y } = player.position;
        game.world.drops = [];
        const spot = { x: x + (at.x - 640) / 32, y: y + (at.y - 360) / 32 };
        // It lays the first one a unit to the right.
        layOut(game, player.id, [{ kind: 'pointedHat' }], { x: spot.x - 1, y: spot.y });
        const label = page.locator('.drop-label');
        await expect(label).toBeVisible();
        await page.mouse.move(at.x, at.y);
        await page.mouse.move(at.x + 2, at.y - 2);
        await page.waitForTimeout(200);
        return label;
    };
    const check = async (panel: Locator) => {
        await expect(panel).toBeVisible();
        const label = await layUnder(panel);
        await expect(label).not.toHaveClass(/pointed-at/);
        await expect(page.locator('#ground-tooltip')).toBeHidden();
    };
    // Without a panel there, it can be.
    const ground = await layUnder(page.locator('canvas').first());
    await expect(ground).toHaveClass(/pointed-at/);

    await check(page.locator('#skill-bar .slot').first());
    await page.keyboard.press('KeyI');
    await check(page.locator('#inventory .bag'));
    await check(page.locator('#character'));
    await page.keyboard.press('KeyI');
    game.world.drops = [];
    await openAt(page, game, 'clerk', 'Open my locker');
    await check(page.locator('#inventory .locker'));
    await page.keyboard.press('Escape');
    game.world.drops = [];
    await openAt(page, game, 'curioDealer', 'Buy & Sell');
    await check(page.locator('#inventory .shelf'));
});

test('the locker closes as soon as one sets off, with the bag that came with it', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    await openAt(page, game, 'clerk', 'Open my locker');
    const from = { ...getPlayer(game).position };
    await page.keyboard.down('KeyS');
    await expect(page.locator('#inventory')).toBeHidden();
    await page.keyboard.up('KeyS');
    const { x, y } = getPlayer(game).position;
    expect(Math.hypot(x - from.x, y - from.y)).toBeLessThan(2);

    // A bag that was open before stays.
    await page.keyboard.press('KeyI');
    await openAt(page, game, 'clerk', 'Open my locker');
    await page.keyboard.down('KeyS');
    await expect(page.locator('#inventory .beside')).toBeHidden();
    await page.keyboard.up('KeyS');
    await expect(page.locator('#inventory .bag')).toBeVisible();
});

test('what was picked up is marked in the bag until it is pointed at', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    const player = getPlayer(game);
    player.inventory = {
        // With a hat on, the next one goes into the bag.
        worn: { head: { id: game.world.nextId++, kind: 'pointedHat' } },
        bag: [{ item: { id: game.world.nextId++, kind: 'softBoots' }, x: 0, y: 0, turns: 0 }],
    };
    await page.waitForFunction(() => {
        const { world, playerId } = window.game ?? {};
        const own = world?.actors.find(({ id }) => id === playerId);
        return own?.inventory?.bag.length === 1;
    });
    const bag = page.locator('#inventory .bag');
    await page.keyboard.press('KeyI');
    await bag.locator('.item').hover({ force: true });
    await page.keyboard.press('KeyI');
    const { x, y } = player.position;
    layOut(game, player.id, [{ kind: 'pointedHat' }], { x: x - 1, y });
    await expect(page.locator('#prompt')).toContainText('Pick up');
    await page.keyboard.press(INTERACT.code);
    await expect.poll(() => player.inventory?.bag.length).toBe(2);
    await page.mouse.move(5, 5);
    await page.keyboard.press('KeyI');
    await expect(bag.locator('.item[data-new]')).toHaveCount(1);
    const fresh = bag.locator('.item[data-item="pointedHat"]');
    await expect(fresh).toHaveAttribute('data-new');
    const before = await fresh.boundingBox();
    await fresh.hover({ force: true });
    await expect(bag.locator('.item[data-new]')).toHaveCount(0);
    expect(await fresh.boundingBox()).toEqual(before);
});
