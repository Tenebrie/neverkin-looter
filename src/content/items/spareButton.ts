import { defineAffixAdder } from '../defineAffixAdder.ts';

export const spareButton = defineAffixAdder({
    name: 'Spare Button',
    icon:
        'M12 2 A10 10 0 1 0 12 22 A10 10 0 1 0 12 2 Z ' +
        'M9 7.4 A1.6 1.6 0 1 0 9 10.6 A1.6 1.6 0 1 0 9 7.4 Z M15 7.4 A1.6 1.6 0 1 0 15 10.6 A1.6 1.6 0 1 0 15 7.4 Z ' +
        'M9 13.4 A1.6 1.6 0 1 0 9 16.6 A1.6 1.6 0 1 0 9 13.4 Z M15 13.4 A1.6 1.6 0 1 0 15 16.6 A1.6 1.6 0 1 0 15 13.4 Z',
    effect: 'Adds a random affix to a magic item. The third one makes it rare.',
    flavor: 'It came in a tiny bag with something else. It has decided that this is the something else.',
    image: {
        alt: 'One large round coat button with four holes, seen from the front. It is bright sky blue and glossy, with a thick raised rim, and yellow thread is sewn through its holes. It floats in the air, without any shadow.',
        size: 512,
    },
    on: 'magic',
    drop: 4,
});
