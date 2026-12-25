import { defineThread } from '../defineThread.ts';

export const blueThread = defineThread({
    on: 'magic',
    drop: 4,
    flavor: 'It holds better than it should.',
    seed: 1,
});
