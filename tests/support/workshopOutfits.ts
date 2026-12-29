import type { Outfit } from '../../src/content/defineOutfit.ts';
import { defineImplicit, defineOutfit, getOutfitItems } from '../../src/content/defineOutfit.ts';
import type { ClassBodyDef, Content } from '../../src/sim/content.ts';
import { workshopContent } from './workshopContent.ts';

const piece = <Slot extends string>(name: string, wornOn: Slot) => ({ name, wornOn, alt: '' });

const tailors = defineOutfit({
    ...{ name: 'Tailor’s', look: 'Tweed.', stats: { armor: 100, might: 40 } },
    pieces: {
        tailorsThimbles: {
            ...piece('Thimbles', 'hands'),
            implicit: defineImplicit({
                ...{ pieces: 3, value: 7, isFlat: false },
                describe: (value) => `Prick for ${value} while [[unarmed]]`,
            }),
        },
        tailorsCoat: piece('Coat', 'torso'),
        tailorsKilt: piece('Kilt', 'legs'),
        tailorsBlanket: piece('Blanket', 'back'),
        tailorsSlippers: {
            ...piece('Slippers', 'feet'),
            implicit: defineImplicit({
                ...{ pieces: 1, value: 2, isFlat: false, describe: () => 'Walk softly' },
            }),
        },
        tailorsSocks: piece('Socks', 'hooves'),
    },
});
const drapers = defineOutfit({
    ...{ name: 'Draper’s', look: 'Silk.', follows: tailors },
    pieces: { drapersMitts: piece('Mitts', 'hands'), drapersGown: piece('Gown', 'torso') },
});
const bakers = defineOutfit({
    ...{ name: 'Baker’s', look: 'Flour.', stats: { evasion: 100 } },
    pieces: { bakersApron: piece('Apron', 'torso'), bakersMitts: piece('Oven Mitts', 'hands') },
});

/** A line of two outfits, of which the first has two implicits, and one by itself that only evades. The second stands last. */
export const workshopOutfits: Readonly<Record<string, Outfit<string>>> = {
    ...{ tailors, bakers, drapers },
};

const slot = (name: string, takes = name) => ({
    ...{ name, label: name, takes },
    ...{ at: { x: 0, y: 0 }, size: { width: 2, height: 2 } },
});
const body = (name: string, slots: ClassBodyDef['slots']): ClassBodyDef => ({
    ...{ name, slots, size: { width: 2, height: 2 }, height: 2, dodge: 'roll' },
    ...{ radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10 },
});

/** The content of `workshopContent` with these outfits, and a body with two legs, one with four and one with talons. */
export const outfitContent: Content = {
    ...workshopContent,
    items: { ...workshopContent.items, ...getOutfitItems(workshopOutfits) },
    implicits: tailors.implicits,
    bodies: {
        biped: body('Biped', [
            ...[slot('torso'), slot('hands'), slot('legs'), slot('feet')],
            slot('mainHand', 'weapon'),
        ]),
        deer: body('Deer', [
            ...[slot('torso'), slot('hands'), slot('back')],
            ...[slot('front', 'hooves'), slot('hind', 'hooves')],
        ]),
        bird: body('Bird', [
            ...[slot('torso'), slot('hands'), slot('legs')],
            { ...slot('feet', 'talons'), grows: 'talons' },
        ]),
    },
};
