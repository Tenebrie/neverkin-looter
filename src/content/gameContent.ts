import type { Content } from '../sim/api.ts';
import { actors } from './allActors.ts';
import { bodies } from './allBodies.ts';
import { auction } from './auctionRules.ts';
import { classes } from './allClasses.ts';
import { affixes } from './allAffixes.ts';
import { buffs } from './allBuffs.ts';
import { collectionTable } from './collectionTable.ts';
import { damageTypes } from './damageTypes.ts';
import { pairShapes } from './pairShapes.ts';
import { dropTable } from './dropTable.ts';
import { entities } from './allEntities.ts';
import { forms } from './allForms.ts';
import { PRESENCE, words } from './gameWords.ts';
import { glossary } from './glossary.ts';
import { items } from './allItems.ts';
import { outfits } from './allOutfits.ts';
import { getOutfitImplicits } from './defineOutfit.ts';
import { itemTags } from './itemTags.ts';
import { levelTable } from './levelTable.ts';
import { powerWorth } from './powerWorth.ts';
import { props } from './allProps.ts';
import { unitRanks } from './monsterPacks.ts';
import { rareNames } from './rareNames.ts';
import { ribbonTies } from './ribbons.ts';
import { tarotTies } from './tarotCards.ts';
import { rift } from './riftContent.ts';
import { skills } from './allSkills.ts';
import { tilesets } from './allPlaces.ts';
import { town } from './town.ts';
import { tradeTable } from './tradeTable.ts';
import { weaponKinds } from './weaponKinds.ts';

export const content = {
    room: town,
    actors,
    classes,
    bodies,
    forms,
    skills,
    buffs,
    entities,
    props,
    items,
    itemTags,
    presence: PRESENCE,
    words,
    affixes,
    implicits: getOutfitImplicits(outfits),
    rareNames,
    weaponKinds,
    damageTypes,
    pairShapes,
    powerWorth,
    glossary,
    rift,
    tilesets,
    unitRanks,
    ties: { ...ribbonTies, ...tarotTies },
    loot: dropTable,
    trade: tradeTable,
    collection: collectionTable,
    levels: levelTable,
    auction,
} satisfies Content;
