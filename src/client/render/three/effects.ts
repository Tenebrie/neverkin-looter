import { createFlames, createFrost, createIce } from './effects/ailmentMarks.ts';
import type { Mix } from '../mixes.ts';
import type * as THREE from 'three/webgpu';
import type {
    AreaView,
    EffectStyle,
    EffectView,
    FlightView,
    FlyingStyle,
    LockOnView,
    SharedStyle,
    View,
} from '../renderer.ts';
import { getCustomStyle, isFlyingStyle } from '../renderer.ts';
import { createAfterimage } from './effects/afterimageEffect.ts';
import { createBloom, createMend } from './effects/bloomEffect.ts';
import {
    createDrops,
    createMoons,
    createRegrowth,
    createSprouts,
    createVerdict,
    createWisps,
} from './effects/buffMarks.ts';
import { createCard } from './effects/cardEffect.ts';
import { createGlare } from './effects/blindedMark.ts';
import { createLantern } from './effects/lanternMark.ts';
import { createSpiral, createStars } from './effects/headMarks.ts';
import { createStatic } from './effects/shockedMark.ts';
import { createNetLine, createNetPulse, createNetStar } from './effects/starNetEffects.ts';
import { createPin, createStuckSpears } from './effects/stuckSpearMarks.ts';
import { createCharge } from './effects/chargeEffect.ts';
import { createClaw } from './effects/clawEffect.ts';
import { createDeath } from './effects/deathEffect.ts';
import {
    burst,
    createExplosion,
    crystal,
    curse,
    fire,
    moonburst,
} from './effects/explosionEffect.ts';
import { createEvade } from './effects/evadeEffect.ts';
import { createShatter } from './effects/shatterEffect.ts';
import { createHeartBurst } from './effects/heartBurstEffect.ts';
import { createHearts } from './effects/heartsEffect.ts';
import { createBoxing, createHooves, createKick, createShove } from './effects/hoovesEffects.ts';
import { createImpact } from './effects/impactEffect.ts';
import { createLostAir } from './effects/lostAirMark.ts';
import { createLeech } from './effects/leechEffect.ts';
import { createLevelUp } from './effects/levelUpEffect.ts';
import { createLightning } from './effects/lightningEffect.ts';
import {
    createBubble,
    createEmbers,
    createFumes,
    createHalo,
    createStones,
    createTwins,
} from './effects/modifierMarks.ts';
import { createNova } from './effects/novaEffect.ts';
import { createPop } from './effects/popEffect.ts';
import { createPartyHat } from './effects/partyHatMark.ts';
import { createQuills } from './effects/quillEffects.ts';
import { createRollingTin } from './effects/rollingTinEffect.ts';
import { createOrb } from './effects/orbEffect.ts';
import {
    createCardHome,
    createCardRing,
    createLyingCard,
    createStuckCards,
    createThrownCard,
} from './effects/heldCardEffects.ts';
import { createPartner } from './effects/partnerEffect.ts';
import {
    createCurtain,
    createGlissade,
    createHomecoming,
    createLash,
    createNeedle,
    createRibbonSnap,
    createSnip,
    createTiedRibbon,
    createUnravel,
    createBurn,
    createShed,
} from './effects/ribbonEffects.ts';
import { createBrambles, createRoots } from './effects/rootEffects.ts';
import { createSapStrike } from './effects/sapStrikeEffect.ts';
import { createSlam } from './effects/slamEffect.ts';
import { createSlash } from './effects/slashEffect.ts';
import { createBlare } from './effects/blareEffect.ts';
import { createGeyser } from './effects/geyserEffect.ts';
import { createAirburst } from './effects/airburstEffect.ts';
import { createMuzzle } from './effects/muzzleEffect.ts';
import { createPellets } from './effects/pelletsEffect.ts';
import { createShot } from './effects/shotEffect.ts';
import { createSpearThrow, createThrust, jab, lunge } from './effects/spearEffects.ts';
import { createOrbitingStar, createStarburst } from './effects/orbitingStarEffects.ts';
import { createStarSteps } from './effects/starStepsMark.ts';
import { createSpores } from './effects/sporeEffect.ts';
import { createThrow } from './effects/throwEffect.ts';
import { createWarp } from './effects/warpEffect.ts';
import { createWindfall } from './effects/windfallEffect.ts';
import { createReveal } from './effects/revealEffect.ts';
import type { Contacts } from './contacts.ts';
import { getEmission } from './flightEnds.ts';
import type { FlightLevel } from './flightLevels.ts';
import { createFlightLevel } from './flightLevels.ts';
import { createAreas, createLockOnMarks, describeAreaShape } from './groundMarks.ts';
import { rgb } from './instances.ts';
import type { LightMap } from './lightMap.ts';
import type { Paving } from './pavingJoints.ts';
import { createLooks } from './looks/allLooks.ts';
import { createLightBody } from './looks/elementLook.ts';
import { createSilkArcs, createSilkLines, createSilkWhips } from './silkRibbons.ts';
import { skillEffects } from './skillEffects.ts';
import { createStarTrails } from './starTrails.ts';
import type { Hands } from './stage.ts';
import type { Stage } from './stage.ts';
import { createStage, easeOut } from './stage.ts';

/** How long the mark under whoever we lock on to takes to close in on them. */
const LOCK_ON_SECONDS = 0.22;

/** Draws one frame of an effect. `seconds` is how long the frame took. */
export type Draw = (effect: EffectView, seconds: number) => void;

/**
 * One kind of effect. Called once when an effect begins, for anything that happens only then.
 * Returns how to draw every frame, if there is more to it.
 */
export type Effect = (effect: EffectView, start: Start) => Draw | undefined;

/**
 * One kind of effect in which something flies. What it returns draws each of those in every frame, also for a while
 * after that has ended, see `FlightView`. `seconds` gets less as it dies and is 0 once it has hit something, so that
 * nothing new comes off it.
 */
export type FlyingEffect = (effect: EffectView, start: FlightStart) => DrawFlight;

export type DrawFlight = (flight: FlightView, effect: EffectView, seconds: number) => void;

interface Start {
    /** Something random, to make each one look different. */
    seed: number;
    /** Lower if it begins together with many others, so that they don't add up to plain white. */
    share: number;
    /** Smaller together with many others. Large see-through shapes on top of each other are slow. */
    scale: number;
}

/** The same for something that flies. */
export interface FlightStart extends Start {
    /** Every height on its way goes through this, so that it comes to the body that it hits. */
    getLevel: FlightLevel;
}

/** Turns renderer-neutral effects into light, particles and moving shapes. */
export function createEffects(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    light: LightMap,
    getPaving: () => Paving | undefined,
    mixes: readonly Mix[],
) {
    const stage = createStage(scene, camera, light, getPaving);
    const looks = createLooks(stage, mixes);
    const layStars = createStarTrails(stage);
    const areaShapes = stage.layer(createAreas(scene));
    const lockOnMarks = stage.layer(createLockOnMarks(scene));
    const silk = {
        lines: stage.layer(createSilkLines(scene)),
        arcs: stage.layer(createSilkArcs(scene)),
        whips: stage.layer(createSilkWhips(scene)),
        shed: createShed(stage, looks),
        burn: createBurn(looks),
    };
    const styles: {
        [Style in SharedStyle]: Style extends FlyingStyle ? FlyingEffect : Effect;
    } = {
        charge: createCharge(stage),
        slash: createSlash(stage, looks),
        claw: createClaw(stage),
        throw: createThrow(stage),
        nova: createNova(stage, layStars),
        fire: createExplosion(stage, looks, fire),
        void: createExplosion(stage, looks, crystal),
        burst: createExplosion(stage, looks, burst),
        pop: createPop(stage, looks),
        curse: createExplosion(stage, looks, curse),
        moonburst: createExplosion(stage, looks, moonburst),
        orb: createOrb(stage, looks),
        tin: createRollingTin(stage, false),
        tossedTin: createRollingTin(stage, true),
        card: createCard(stage, layStars),
        thrownCard: createThrownCard(stage, layStars),
        cardRing: createCardRing(stage),
        stuckCards: createStuckCards(stage),
        glare: createGlare(stage),
        lostAir: createLostAir(stage),
        lantern: createLantern(stage),
        starSteps: createStarSteps(stage),
        orbitingStar: createOrbitingStar(stage),
        starburst: createStarburst(stage),
        lyingCard: createLyingCard(stage),
        cardHome: createCardHome(stage),
        wisps: createWisps(stage),
        verdict: createVerdict(stage),
        moons: createMoons(stage),
        pin: createPin(stage),
        spears: createStuckSpears(stage),
        roots: createRoots(stage),
        brambles: createBrambles(stage),
        drops: createDrops(stage, looks),
        sprouts: createSprouts(stage),
        regrowth: createRegrowth(stage),
        stars: createStars(stage),
        spiral: createSpiral(stage),
        embers: createEmbers(stage),
        fumes: createFumes(stage),
        twins: createTwins(stage),
        static: createStatic(stage),
        netStar: createNetStar(stage),
        netLine: createNetLine(stage),
        netPulse: createNetPulse(stage),
        halo: createHalo(stage),
        stones: createStones(stage),
        bubble: createBubble(stage),
        frost: createFrost(stage),
        ice: createIce(stage),
        flames: createFlames(stage),
        partyHat: createPartyHat(stage),
        lightning: createLightning(stage, looks),
        thrust: createThrust(stage, looks, jab),
        lunge: createThrust(stage, looks, lunge),
        spear: createSpearThrow(stage, looks),
        thorn: createShot(stage, looks, ({ bright }) => ({
            body: createLightBody(stage, { bright: bright * 1.3, sharp: 1 }),
        })),
        shot: createShot(stage, looks),
        pellets: createPellets(stage, looks),
        muzzle: createMuzzle(stage, looks),
        kick: createKick(stage, looks),
        shove: createShove(stage, looks),
        quills: createQuills(stage),
        quillShot: createQuills(stage),
        spores: createSpores(stage),
        hooves: createHooves(stage),
        boxing: createBoxing(stage, looks),
        bloom: createBloom(stage),
        sapStrike: createSapStrike(stage),
        mend: createMend(stage, looks),
        leech: createLeech(stage),
        impact: createImpact(stage, looks),
        blow: createImpact(stage, looks, true),
        death: createDeath(stage),
        slam: createSlam(stage, looks),
        airburst: createAirburst(stage, looks),
        geyser: createGeyser(stage),
        blare: createBlare(stage),
        warp: createWarp(stage, layStars),
        hearts: createHearts(stage),
        heartBurst: createHeartBurst(stage),
        windfall: createWindfall(stage),
        reveal: createReveal(stage, layStars),
        levelUp: createLevelUp(stage, layStars),
        shatter: createShatter(stage),
        evade: createEvade(stage),
        afterimage: createAfterimage(stage),
        ribbon: createTiedRibbon(stage, silk),
        homecoming: createHomecoming(stage, silk),
        partner: createPartner(stage),
        lash: createLash(stage, silk),
        needle: createNeedle(stage, silk),
        glissade: createGlissade(stage, silk),
        ribbonSnap: createRibbonSnap(stage, silk),
        curtain: createCurtain(stage, silk),
        unravel: createUnravel(stage, silk),
        snip: createSnip(stage, silk),
    };
    const customs = new Map<EffectStyle, Effect>(
        Object.entries(skillEffects).map(([skill, effect]) => [
            getCustomStyle(skill),
            effect.create({ stage, looks, silk, layStars }),
        ]),
    );
    let running = new Map<number, Draw | undefined>();

    const begin = (style: EffectStyle, effect: EffectView, start: Start): Draw | undefined => {
        const custom = customs.get(style);
        if (custom) return custom(effect, start);
        if (!isFlyingStyle(style))
            return styles[style as Exclude<SharedStyle, FlyingStyle>](effect, start);
        const { getLevel, update } = createFlightLevel(stage, effect.user);
        update(effect.aim, 0);
        const drawFlight = styles[style](effect, { ...start, getLevel });
        return (now, seconds) => {
            update(now.aim, seconds);
            for (const flight of now.flights ?? []) {
                drawFlight(flight, now, getEmission(flight.ended) * seconds);
            }
        };
    };

    const showArea = (area: AreaView) =>
        areaShapes.add(...describeAreaShape(area), rgb(area.color));

    /** Closes in on them, turning, when the lock begins, then stays still. When it ends, it shrinks and fades. */
    const showLockOn = ({ position, radius, age, color, fade = 0 }: LockOnView) => {
        const closing = 1 - easeOut(Math.min(1, age / LOCK_ON_SECONDS));
        const leaving = easeOut(fade);
        const reach = ((radius + 0.35) / 0.8) * (1 + closing * 0.7) * (1 - leaving * 0.45);
        const opacity = (1 - closing ** 4) * (1 - leaving);
        lockOnMarks.add(
            [position.x, position.y, reach, -closing * 1.5],
            rgb(color, 1 + closing, opacity),
        );
    };

    return {
        /** `now` is in seconds and never jumps. Returns what else the picture needs. */
        show(
            now: number,
            { focus, areas, effects, lockOn }: Pick<View, 'focus' | 'areas' | 'effects' | 'lockOn'>,
            hands: Hands,
            contacts: Contacts,
        ): ReturnType<Stage['endFrame']> {
            const seconds = stage.beginFrame(now, focus, hands, contacts);

            const starting = new Map<EffectStyle, number>();
            for (const { id, style } of effects) {
                if (!running.has(id)) starting.set(style, (starting.get(style) ?? 0) + 1);
            }
            const next: typeof running = new Map();
            for (const effect of effects) {
                const { id, style } = effect;
                const share = 1 / Math.sqrt(starting.get(style) ?? 1);
                const draw = running.has(id)
                    ? running.get(id)
                    : begin(style, effect, {
                          seed: Math.random() * 20,
                          share,
                          scale: Math.sqrt(share),
                      });
                next.set(id, draw);
                draw?.(effect, seconds);
            }
            running = next;

            for (const area of areas) showArea(area);
            if (lockOn) showLockOn(lockOn);
            return stage.endFrame();
        },
    };
}
