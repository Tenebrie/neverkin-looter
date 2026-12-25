import { defineThread } from '../defineThread.ts';

export const whiteThread = defineThread({
    on: 'common',
    drop: 5,
    flavor: 'It wants to be part of something.',
    seed: 1,
});
