/** The part of the engine that content may use. Keep it small: everything here is a promise. */
export type { ItemTagDef } from './itemTags.ts';
export type { TrackingDef } from './aiming.ts';
export type { AuctionDef } from './auction.ts';
export type { HeavyTurn } from './heavyTurns.ts';
export {
    brawl,
    chase,
    flank,
    hideBehindFriends,
    inBursts,
    keepDistance,
    surround,
    takeCareFirst,
    weave,
} from './ai.ts';
export { carveDungeon, carveRoom, DUNGEON_ORIGIN, hasStraightWay, isOpen } from './dungeon.ts';
export { turnBy } from './rectangles.ts';
export { joinSentences } from './sentences.ts';
export { createRng, getNextFloat, getRandomInt } from './rng.ts';
export { getPowerFactor, LEVELS_TO_DOUBLE } from './powerCurve.ts';
export { BEAT, BEATS_IN_BAR, TICKS_PER_BEAT } from './beat.ts';
export { COMPOSURE } from './composure.ts';
export { BARRIER, EVASION, RESISTANCE_PAUSE } from './defences.ts';
export { MELEE_REACH } from './thorns.ts';
export { FLAT_STATS } from './stats.ts';
export { ASSIST_SECONDS } from './killCredit.ts';
export { fitsSlot } from './items.ts';
export type { MementoDef } from './crafting.ts';
export {
    getRollShare,
    listAdditions,
    listRaises,
    listReplacements,
    listTurns,
    rollAt,
} from './crafting.ts';
export { defineAffix, getRarity, isUnique, raiseValue, TIER_ODDS } from './affixes.ts';
export type {
    AffixDef,
    AffixPower,
    AffixEffects,
    ImplicitDef,
    RareNames,
    Rarity,
    WearerState,
    WornState,
} from './affixes.ts';
export type { BuffDef, BuildUpOutcome, SelfContext } from './buffs.ts';
export { getHarmLeft } from './buffs.ts';
export type {
    ActorDef,
    ClassBodyDef,
    ClassDef,
    Content,
    DamageTypeDef,
    FormDef,
    GlossaryEntry,
    HealingTypeDef,
    RoomDef,
    SkillCategory,
    SkillDef,
    SkillValues,
    Think,
    WordLimits,
} from './content.ts';
export type { Gender } from './world.ts';
export { HARMFUL_TYPES } from './stats.ts';
export type {
    DamageMix,
    DamageType,
    HarmfulType,
    HealingType,
    Power,
    StatLine,
    StatName,
    StatusStat,
} from './stats.ts';
export type { Deck } from './decks.ts';
export type { Theme } from './theme.ts';
export type { OrbitSpot } from './vfx.ts';
export type { Dungeon, DungeonPlan, DungeonRoom, Passage } from './dungeon.ts';
export type { Cell, RoomPiece, RoomPlan } from './roomPlan.ts';
export type { RoomChoice } from './roomWalk.ts';
export type {
    EntityTier,
    EntityContext,
    EntityControls,
    EntityDef,
    LevelWorth,
    Offer,
    SmallTalk,
    Placement,
    Prop,
    PropDef,
    Talk,
} from './entities.ts';
export type { AffixState, BodyDef, Item, ItemDef, SlotDef } from './items.ts';
export type { FrogPart, GroundRect, TownspersonName, WornModel } from './models.ts';
export type { Surface } from './surfaces.ts';
export type { Mood, PlaceMood } from './mood.ts';
export type { TilesetDef } from './tileset.ts';
export { getSpecialDifficulty } from './rift.ts';
export type {
    PlacedMonster,
    Rift,
    RiftChoice,
    RiftDef,
    RiftDifficulty,
    RiftPlan,
    TrainingDef,
} from './rift.ts';
export type { Pen } from './pens.ts';
export { findFirstLevel } from './monsterDrops.ts';
export type { LootRank, LootTable } from './monsterDrops.ts';
export type { ItemRecipe, RecipeAffix } from './lootQueue.ts';
export type { TradeTable } from './trading.ts';
export type { CollectionDef, CollectionTier, Reward } from './collection.ts';
export { getExperienceFactor, getHighestLevel } from './levels.ts';
export type { LevelTable } from './levels.ts';
export type { Rng } from './rng.ts';
export type { StrikeMaterial } from './strikes.ts';
export type { Fan, ShotWay } from './area.ts';
export { placeOnWay } from './area.ts';
export type { PelletsDef, WeaponDef, WeaponKindDef } from './weapons.ts';
export type { HitsWith, SkillContext } from './abilities.ts';
export { rollUnitSize } from './units.ts';
export type { UnitRankDef } from './units.ts';
export type { Hit } from './combat.ts';
export { getFacing } from './rectangles.ts';
export { ROLL_STOPS_AT } from './movement.ts';
export type { Actor, Vec2 } from './world.ts';
export type { AilmentContext } from './ailments.ts';
export { distanceToLine } from './ties.ts';
export type { TieDef, TieInUse } from './ties.ts';
export type {
    ActorContext,
    AffixContext,
    BuffContext,
    MomentContext,
    TakenDamage,
} from './moments.ts';
export { MOST_VAMPIRISM } from './vampirism.ts';
export type { PairShapes } from './stats.ts';
