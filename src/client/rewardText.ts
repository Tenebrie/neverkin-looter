import type { Reward } from '../sim/collection.ts';
import { createScrapIcon } from './scrapIcon.ts';

/** What a reward is, with an icon in front. */
function describeReward(reward: Reward): (Node | string)[] {
    switch (reward.type) {
        case 'scrap':
            return [createScrapIcon(), `${reward.amount}`];
    }
}

/** Several rewards, one after the other. */
export const createRewardText = (rewards: readonly Reward[]): HTMLElement[] =>
    rewards.map((reward) => {
        const element = document.createElement('span');
        element.className = 'reward';
        element.append(...describeReward(reward));
        return element;
    });
