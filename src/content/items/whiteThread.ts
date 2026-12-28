import { defineThread } from '../defineThread.ts';

export const whiteThread = defineThread({
    on: 'common',
    worth: 3,
    drop: 10,
    flavor: 'It wants to be part of something',
    seed: 1,
});
