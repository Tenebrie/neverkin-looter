import { createFlames, createFrost, createIce } from './effects/ailmentMarks.ts';
import type * as THREE from 'three/webgpu';
import type { AreaView, EffectStyle, EffectView, LockOnView, View } from '../renderer.ts';
import { createAfterimage } from './effects/afterimageEffect.ts';
import { createBloom, createMend } from './effects/bloomEffect.ts';
import {
    createDrops,
    createMoons,
    createPin,
    createStuckSpears,
    createRegrowth,
    createSprouts,
    createSpiral,
    createStars,
    createVerdict,
    createWisps,
} from './effects/buffMarks.ts';
import { createCard } from './effects/cardEffect.ts';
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
import { createFlourish } from './effects/flourishEffect.ts';
import { createShatter } from './effects/shatterEffect.ts';
import { createHeartBurst } from './effects/heartBurstEffect.ts';
import { createHearts } from './effects/heartsEffect.ts';
import { createBoop, createBoxing, createHooves, createKick } from './effects/hoovesEffects.ts';
import { createImpact } from './effects/impactEffect.ts';
import { createLeap } from './effects/leapEffect.ts';
import { createLeech } from './effects/leechEffect.ts';
import { createLevelUp } from './effects/levelUpEffect.ts';
import { createLightning } from './effects/lightningEffect.ts';
import {
    createBubble,
    createEmbers,
    createFumes,
    createHalo,
    createStatic,
    createStones,
    createTwins,
} from './effects/modifierMarks.ts';
import { createNova } from './effects/novaEffect.ts';
import { createPop } from './effects/popEffect.ts';
import { createPartyHat } from './effects/partyHatMark.ts';
import { createQuills, createQuillShot } from './effects/quillEffects.ts';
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
    createPirouette,
    createSnip,
    createTiedRibbon,
    createUnravel,
    createWideLash,
} from './effects/ribbonEffects.ts';
import { createBrambles, createRoots } from './effects/rootEffects.ts';
import { createSlam } from './effects/slamEffect.ts';
import { createSlash } from './effects/slashEffect.ts';
import { createShot } from './effects/shotEffect.ts';
import { createSpearThrow, createThrust, jab, lunge } from './effects/spearEffects.ts';
import { createSpores } from './effects/sporeEffect.ts';
import { createThrow } from './effects/throwEffect.ts';
import { createWarp } from './effects/warpEffect.ts';
import { createWindfall } from './effects/windfallEffect.ts';
import { createReveal } from './effects/revealEffect.ts';
import { createAreas, createLockOnMarks } from './groundMarks.ts';
import { rgb } from './instances.ts';
import { createLooks } from './looks/allLooks.ts';
import { createThornBody } from './looks/elementLook.ts';
import type { Wave } from './postProcessing.ts';
import { createSilkArcs, createSilkLines } from './silkRibbons.ts';
import type { Hands } from './stage.ts';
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

interface Start {
    /** Something random, to make each one look different. */
    seed: number;
    /** Lower if it begins together with many others, so that they don't add up to plain white. */
    share: number;
    /** Smaller together with many others. Large see-through shapes on top of each other are slow. */
    scale: number;
}

/** Turns renderer-neutral effects into light, particles and moving shapes. */
export function createEffects(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const stage = createStage(scene, camera);
    const looks = createLooks(stage);
    const areaShapes = stage.layer(createAreas(scene));
    const lockOnMarks = stage.layer(createLockOnMarks(scene));
    const silk = {
        lines: stage.layer(createSilkLines(scene)),
        arcs: stage.layer(createSilkArcs(scene)),
    };
    const styles: Record<EffectStyle, Effect> = {
        charge: createCharge(stage),
        slash: createSlash(stage, looks),
        claw: createClaw(stage),
        throw: createThrow(stage),
        nova: createNova(stage),
        fire: createExplosion(stage, fire),
        void: createExplosion(stage, crystal),
        burst: createExplosion(stage, burst),
        pop: createPop(stage),
        curse: createExplosion(stage, curse),
        moonburst: createExplosion(stage, moonburst),
        orb: createOrb(stage),
        card: createCard(stage),
        thrownCard: createThrownCard(stage),
        cardRing: createCardRing(stage),
        stuckCards: createStuckCards(stage),
        lyingCard: createLyingCard(stage),
        cardHome: createCardHome(stage),
        flourish: createFlourish(stage),
        wisps: createWisps(stage),
        verdict: createVerdict(stage),
        moons: createMoons(stage),
        pin: createPin(stage),
        spears: createStuckSpears(stage),
        roots: createRoots(stage),
        brambles: createBrambles(stage),
        drops: createDrops(stage),
        sprouts: createSprouts(stage),
        regrowth: createRegrowth(stage),
        stars: createStars(stage),
        spiral: createSpiral(stage),
        embers: createEmbers(stage),
        fumes: createFumes(stage),
        twins: createTwins(stage),
        static: createStatic(stage),
        halo: createHalo(stage),
        stones: createStones(stage),
        bubble: createBubble(stage),
        frost: createFrost(stage),
        ice: createIce(stage),
        flames: createFlames(stage),
        partyHat: createPartyHat(stage),
        lightning: createLightning(stage),
        thrust: createThrust(stage, looks, jab),
        lunge: createThrust(stage, looks, lunge),
        spear: createSpearThrow(stage),
        thorn: createShot(stage, looks, ({ tone }) => ({ body: createThornBody(stage, tone) })),
        shot: createShot(stage, looks),
        kick: createKick(stage),
        boop: createBoop(stage),
        quills: createQuills(stage),
        quillShot: createQuillShot(stage),
        spores: createSpores(stage),
        hooves: createHooves(stage),
        boxing: createBoxing(stage),
        leap: createLeap(stage),
        bloom: createBloom(stage),
        mend: createMend(stage),
        leech: createLeech(stage),
        impact: createImpact(stage, looks),
        blow: createImpact(stage, looks, true),
        death: createDeath(stage),
        slam: createSlam(stage),
        warp: createWarp(stage),
        hearts: createHearts(stage),
        heartBurst: createHeartBurst(stage),
        windfall: createWindfall(stage),
        reveal: createReveal(stage),
        levelUp: createLevelUp(stage),
        shatter: createShatter(stage),
        afterimage: createAfterimage(stage),
        ribbon: createTiedRibbon(stage, silk),
        homecoming: createHomecoming(stage, silk),
        partner: createPartner(stage),
        lash: createLash(stage, silk),
        wideLash: createWideLash(stage, silk),
        needle: createNeedle(stage, silk),
        pirouette: createPirouette(stage, silk),
        glissade: createGlissade(stage, silk),
        curtain: createCurtain(stage, silk),
        unravel: createUnravel(stage, silk),
        snip: createSnip(stage, silk),
    };
    let running = new Map<number, Draw | undefined>();

    const showArea = ({ position, facing, radius, arc, color, opacity }: AreaView) =>
        areaShapes.add([position.x, position.y, radius, facing], [arc, opacity, 0, 0], rgb(color));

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
        ): { shake: number; waves: Wave[] } {
            const seconds = stage.beginFrame(now, focus, hands);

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
                    : styles[style](effect, {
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
