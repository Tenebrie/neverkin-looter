import { describe, expect, it } from 'vitest';
import type { ImageStyle } from './imageStyles.ts';
import { parseSceneSize, pickScenes, planSceneJobs } from './sceneJobs.ts';

const prompts = {
    pier: { look: 'Fog.', pictures: { overview: 'A pier.', boss: 'An organ.' } },
    reef: { look: 'Sun.', pictures: { boss: 'A whale.' } },
};
const style: ImageStyle = { model: 'krea-2', prefix: 'Faceted.', suffix: 'Wide.' };
const size = { width: 1280, height: 720 };

describe('scene jobs', () => {
    it('picks everything, a place or a single picture, in the order of the file', () => {
        expect(pickScenes(prompts, [])).toEqual(['pier-overview', 'pier-boss', 'reef-boss']);
        expect(pickScenes(prompts, ['reef', 'pier-boss'])).toEqual(['pier-boss', 'reef-boss']);
        expect(() => pickScenes(prompts, ['pier', 'pear', 'reef-bos'])).toThrow('pear, reef-bos');
    });

    it('puts the style around what the place shares and what the picture shows', () => {
        const { jobs } = planSceneJobs(prompts, ['pier-boss'], style, size, 1, 3);
        expect(jobs).toEqual([
            {
                kind: 'pier-boss',
                seed: 3,
                prompt: 'Faceted. Fog. An organ. Wide.',
                width: 1280,
                height: 720,
                raw: 'pier-boss-3.png',
            },
        ]);
    });

    it('draws every scene once before any again, and keeps later seeds for black ones', () => {
        const plan = planSceneJobs(prompts, ['pier-boss', 'reef-boss'], style, size, 2, 5);
        expect(plan.jobs.map(({ raw }) => raw)).toEqual([
            'pier-boss-5.png',
            'reef-boss-5.png',
            'pier-boss-6.png',
            'reef-boss-6.png',
        ]);
        expect(plan.spares.map(({ seed }) => seed)).toEqual([7, 7, 8, 8]);
    });

    it('reads sizes in whole blocks of the model', () => {
        expect(parseSceneSize('1280x720')).toEqual(size);
        for (const wrong of ['1280', '1280x700', '0x720', '1280x720x3', 'large']) {
            expect(() => parseSceneSize(wrong)).toThrow('multiples of 16');
        }
    });
});
