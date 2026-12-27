import { describe, expect, it } from 'vitest';
import { content as gameContent } from '../content/gameContent.ts';
import type { Content } from '../sim/content.ts';
import { createCharacterStage } from './characterStage.ts';

const look = { color: 0xffffff, light: { color: 0xffffff, intensity: 1, range: 1 } };
const shape = {
    ...{ radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, height: 2 },
    ...{ slots: [{ name: 'head', accepts: 'hat' }], size: { width: 1, height: 1 } },
};
const content = {
    room: { width: 40, height: 40 },
    actors: {},
    classes: {
        mage: { name: 'Mage', team: 'players', skills: [], bodies: ['small'], look },
    },
    bodies: { small: { ...shape, name: 'Small' } },
    skills: {},
    items: { hat: { name: 'Hat', shape: ['#'], wornModel: { name: 'hat', color: 1 } } },
    levels: { thresholds: [100], worth: { ordinary: 1, ranks: {} } },
} as unknown as Content;

describe('the figure of a character', () => {
    it('is there with a class and body that the client knows', () => {
        const stage = createCharacterStage(content);
        expect(stage.view({ isNew: true, class: 'mage', body: 'small' }, 0, 0).actors).toHaveLength(
            1,
        );
    });
    it.each([
        ['class', { isNew: true, class: 'gone' }],
        ['body', { isNew: true, class: 'mage', body: 'gone' }],
    ])('is left out, without an error, with a %s that the client does not know', (_, figure) => {
        const stage = createCharacterStage(content);
        expect(() => stage.view(figure, 0, 0)).not.toThrow();
        expect(stage.view(figure, 0, 0).actors).toEqual([]);
    });
    it('comes without items whose kind is gone', () => {
        const stage = createCharacterStage(content);
        const worn = [
            { kind: 'gone', slots: ['head'] },
            { kind: 'hat', slots: ['head'] },
        ];
        const view = stage.view({ isNew: true, class: 'mage', worn }, 0, 0);
        expect(view.actors[0]?.worn).toHaveLength(1);
    });
    it('comes with items in a slot that its body does not have', () => {
        const stage = createCharacterStage(content);
        const worn = [{ kind: 'hat', slots: ['tail'] }];
        expect(() => stage.view({ isNew: true, class: 'mage', worn }, 0, 0)).not.toThrow();
    });
    it('gets an id of its own each time, below those in the game', () => {
        const stage = createCharacterStage(content);
        const ids = ['female', 'male', 'female'].map(
            (gender) =>
                stage.view({ isNew: true, class: 'mage', gender: gender as 'male' }, 0, 0).actors[0]
                    ?.id,
        );
        expect(new Set(ids).size).toBe(3);
        expect(ids.every((id) => (id ?? 0) < 0)).toBe(true);
    });
    it('leaves nobody behind when another is shown, however long either was there', () => {
        const stage = createCharacterStage(content);
        for (let time = 0; time < 6; time += 0.5) {
            const gender = time % 2 < 1 ? 'female' : 'male';
            const isNew = time < 3;
            expect(stage.view({ isNew, class: 'mage', gender }, 0, time).actors).toHaveLength(1);
        }
    });
    it('shows everyone whole, such as in all of a dress', () => {
        const stage = createCharacterStage(gameContent);
        for (const kind of Object.keys(gameContent.classes)) {
            const [actor] = stage.view({ isNew: true, class: kind }, 0, 0).actors;
            expect(actor?.dress?.worn ?? 1, kind).toBe(1);
        }
    });
    it('stays as far from the camera, whoever it is', () => {
        const stage = createCharacterStage(gameContent);
        const views = Object.keys(gameContent.classes).map(
            (kind) => stage.view({ isNew: true, class: kind }, 0, 0).camera,
        );
        expect(new Set(views).size).toBe(1);
    });
});
