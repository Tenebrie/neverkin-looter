// From where the picture of an item is drawn: the same for everything that goes in a slot, so that an
// item's `image.alt` only says what the thing is.
//
// None mentions whoever would wear it. The model draws them, however invisible they are said to be.

/** By the first slot that an item goes in. Those not listed have an angle that suits their alt. */
const VIEWS: Readonly<Record<string, string>> = {
    head: 'Seen straight from the front, upright, symmetrical, not tilted.',
    hands:
        'Exactly two matching pieces, a left and a right one, side by side with a small gap between them, ' +
        'both upright with the cuffs at the top and the fingers pointing straight down, seen straight ' +
        'from the front.',
    feet:
        'Exactly two matching shoes, a left and a right one, standing close side by side on the ground, seen ' +
        'from the side and turned slightly towards the viewer, both toes pointing right.',
    hooves:
        'Exactly two matching pieces standing upright side by side, seen from the front and turned slightly ' +
        'to the side, at eye level.',
    torso:
        'A garment hanging upright and straight as on a tailor’s stand that can’t be seen, seen straight from the ' +
        'front, symmetrical, not tilted.',
    legs:
        'A garment hanging upright and straight, the waist at the top, full length, seen straight from the ' +
        'front, symmetrical, not tilted.',
    back:
        'A piece of tack on its own, in a three-quarter view from the side, its front end pointing right. Its top is a ' +
        'smooth round arch, open and empty underneath, whose near side is seen in full while the far ' +
        'side peeks out behind.',
};

/** The view that goes before an item's description, if its slot has one. */
export const getImageView = (wornOn: string | readonly string[]): string | undefined =>
    VIEWS[[wornOn].flat()[0] ?? ''];
