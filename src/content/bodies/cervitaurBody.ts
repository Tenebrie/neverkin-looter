import { defineBody } from '../defineItem.ts';

/**
 * A person from the waist up, and a deer below. No legs to wear anything on, but four hooves for two
 * pairs of boots, and a back that can carry a saddle.
 */
export const cervitaurBody = defineBody({
    size: { width: 10, height: 9 },
    icon:
        'M62 28 A20 20 0 1 0 102 28 A20 20 0 1 0 62 28 Z ' +
        'M74 48 L90 48 L94 56 L112 64 L118 100 L108 104 L102 80 L102 112 Q112 118 140 118 ' +
        'L200 116 Q230 116 232 136 L236 126 L238 134 Q236 150 226 160 L222 206 L212 206 ' +
        'L210 166 L198 166 L196 206 L186 206 L186 164 L150 166 L142 206 L132 206 L132 166 ' +
        'L126 206 L116 206 L114 162 Q78 158 66 128 L66 80 L60 104 L50 100 L56 64 L70 56 Z',
    slots: [
        {
            name: 'head',
            label: 'Hat',
            takes: 'head',
            at: { x: 2.4, y: 0 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'torso',
            label: 'Chest',
            takes: 'torso',
            at: { x: 2.4, y: 2.2 },
            size: { width: 2, height: 3 },
        },
        {
            name: 'waist',
            label: 'Belt',
            takes: 'waist',
            at: { x: 2.4, y: 5.4 },
            size: { width: 2, height: 1 },
        },
        {
            name: 'mainHand',
            label: 'Main hand',
            takes: 'weapon',
            at: { x: 0, y: 0.4 },
            size: { width: 2, height: 4 },
        },
        {
            name: 'offHand',
            label: 'Off hand',
            takes: 'weapon',
            at: { x: 0, y: 4.8 },
            size: { width: 2, height: 4 },
        },
        {
            name: 'hands',
            label: 'Gloves',
            takes: 'hands',
            at: { x: 4.8, y: 0.4 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'back',
            label: 'Back',
            takes: 'back',
            at: { x: 5.2, y: 3.4 },
            size: { width: 4, height: 2 },
        },
        {
            name: 'frontHooves',
            label: 'Front hooves',
            takes: 'feet',
            at: { x: 4.6, y: 6.4 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'hindHooves',
            label: 'Hind hooves',
            takes: 'feet',
            at: { x: 7.6, y: 6.4 },
            size: { width: 2, height: 2 },
        },
    ],
});
