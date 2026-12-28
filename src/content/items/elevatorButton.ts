import { listRaises } from '../../sim/api.ts';
import { defineMemento } from '../defineMemento.ts';

export const elevatorButton = defineMemento(
    {
        name: 'Elevator Button',
        icon: 'M5 1 L19 1 L19 23 L5 23 Z M12 5 A7 7 0 1 0 12 19 A7 7 0 1 0 12 5 Z M12 7.5 L16 13 L13.5 13 L13.5 16.5 L10.5 16.5 L10.5 13 L8 13 Z',
        effect: 'Raises an affix of your choice by one [[tier]], and keeps its roll',
        flavor: 'The elevator is long gone, and so is the building. The Bloom only ever understood the arrow.',
        image: {
            alt: 'The call button of an old elevator, torn off its wall: a thick, upright rectangular plate of scratched brass with a screw in each corner, and one big round button in its middle with an arrow pointing up on it that glows warm orange, two short cut wires hanging out at the bottom.',
            style: 'facetedFantasy',
            seed: 3,
            size: 512,
        },
    },
    { picks: 'affix', worth: 12, drop: 1, dropsFrom: 3, sound: 'gain', plan: listRaises },
);
