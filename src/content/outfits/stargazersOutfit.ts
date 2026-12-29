import { defineImplicit, defineOutfit } from '../defineOutfit.ts';
import { burstTouching, listOrbitingStars, STAR_COUNT } from '../orbitingStars.ts';
import { galaOutfit } from './galaOutfit.ts';

/** The light of old stars, some warm and some as blue as the little planets of their rings. */
const STARLIGHT = { hot: 0xffe9bd, main: 0x9fd4f5, deep: 0x1a2348 };

/** As astral damage has it. */
const MOONLIGHT = { hot: 0xfff4e0, main: 0xb6b4ff, deep: 0x1b1f6a };

/** From a planetarium that kept its shows going long after anyone remembered who paid for the power. */
export const stargazersOutfit = defineOutfit({
    name: 'Stargazer’s',
    look: 'Fine gilded brass and midnight blue, with tiny glowing points of light like stars.',
    follows: galaOutfit,
    pieces: {
        stargazersOrrery: {
            name: 'Orrery',
            wornOn: 'head',
            alt: 'A crown made of three thin, wide brass rings, tilted against one another, open and empty in the middle, with four small round planets of coloured glass threaded on them like beads.',
            wornModel: { name: 'orrery', color: 0xb8924a, trim: 0x6fb7d6 },
            picture: { style: 'facetedFantasy', seed: 7, size: 512 },
            implicit: defineImplicit({
                pieces: 4,
                // Of each star. They are back so soon that about one bursts every second in a fight.
                ...{ value: 14, isFlat: true },
                describe: (damage) =>
                    `${STAR_COUNT} stars orbit around you\nEach explodes when it touches an enemy, for ${damage} [[Astral]] damage, and grows back`,
                vfx: {
                    orbit: { style: 'orbitingStar', theme: MOONLIGHT, list: listOrbitingStars },
                },
                react: { update: (ctx) => burstTouching(ctx, ctx.value) },
            }),
        },
        stargazersMantle: {
            name: 'Mantle',
            wornOn: 'torso',
            alt: 'A fitted midnight-blue velvet bodice under a short capelet that covers the shoulders, scattered with tiny glowing stars, with gilded edges and a brass crescent moon for a clasp.',
            wornModel: { name: 'starMantle', color: 0x1a2348, trim: 0xb8924a },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        stargazersAstrolabeBelt: {
            name: 'Astrolabe Belt',
            wornOn: 'waist',
            alt: 'A wide dark blue leather belt with gilded edges, closed into a ring, with a big round golden compass in place of a buckle, its face engraved with circles and stars.',
            wornModel: { name: 'emitterBelt', color: 0x1a2348, trim: 0xb8924a },
            picture: { style: 'facetedFantasy', seed: 22, size: 512 },
        },
        stargazersGloves: {
            name: 'Gloves',
            wornOn: 'hands',
            alt: 'A pair of long, slim midnight-blue silk gloves that reach over the elbow, with a gilded edge and fine lines of a star chart glowing on the back of each hand.',
            wornModel: { name: 'operaGloves', color: 0x1a2348, trim: 0xb8924a },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        stargazersSkirt: {
            name: 'Skirt',
            wornOn: 'legs',
            alt: 'A long, flowing midnight-blue silk skirt, open at one side, with glowing stars that grow denser towards its gilded hem.',
            wornModel: { name: 'starSkirt', color: 0x1a2348, trim: 0xb8924a },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        stargazersCaparison: {
            name: 'Caparison',
            wornOn: 'back',
            alt: 'A saddle cloth of midnight-blue velvet with a small padded saddle on top, its skirts falling in soft folds on both sides, scattered with glowing stars, with a wide gilded hem and brass tassels.',
            wornModel: { name: 'starCaparison', color: 0x1a2348, trim: 0xb8924a },
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        stargazersSlippers: {
            name: 'Slippers',
            wornOn: 'feet',
            alt: 'A pair of soft midnight-blue velvet ankle boots with gently pointed toes, gilded seams and a tiny brass star at each ankle.',
            wornModel: { name: 'softBoots', color: 0x1a2348, trim: 0xb8924a },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        stargazersHoofRings: {
            name: 'Hoof Rings',
            wornOn: 'hooves',
            alt: 'Two round brass bangles standing upright side by side, open and empty in the middle, each made of three thin rings tilted against one another, with one small blue glass planet on the outermost ring.',
            wornModel: { name: 'hoofRibbons', color: 0x8f713c, trim: 0x6fb7d6 },
            picture: { style: 'facetedFantasy', seed: 7, size: 512 },
            // Only to look at. Each pair of hooves leaves its own.
            implicit: defineImplicit({
                ...{ pieces: 4, value: 0, isFlat: false },
                describe: () => 'Your hooves leave a trail of stars behind you',
                vfx: { mark: { style: 'starSteps', theme: STARLIGHT } },
            }),
        },
    },
});
