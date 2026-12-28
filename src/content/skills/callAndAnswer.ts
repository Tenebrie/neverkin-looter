import { BEAT, BEATS_IN_BAR } from '../../sim/api.ts';
import { getPart, PHRASE, playsFountain } from '../actors/fountainDiva/divaParts.ts';
import type { Voice } from '../actors/fountainDiva/divaStage.ts';
import {
    CONES,
    EARSHOT,
    getHome,
    getSpeakerSpot,
    LATECOMERS,
    VOICES,
} from '../actors/fountainDiva/divaStage.ts';
import { defineWarnedAttack } from '../defineSkill.ts';
import { getWarnedDamage } from '../warnedAttacks.ts';

const NOTES = 4;

/**
 * Goes from each voice to one next to it, so that the next safe place is always one step away. Once in a song it may
 * stay with the same one, so that no song is a single note. It begins with one of those that are `answering`, so that no
 * song is in vain.
 */
export function composeCall(random: () => number, answering: readonly Voice[] = VOICES): Voice[] {
    const first = answering[Math.floor(random() * answering.length)] ?? 'middle';
    let at = VOICES.indexOf(first);
    let hasStayed = false;
    return Array.from({ length: NOTES }, (_, note) => {
        if (note > 0) {
            const steps = (hasStayed ? [-1, 1] : [-1, 0, 1]).filter(
                (step) => VOICES[at + step] !== undefined,
            );
            const step = steps[Math.floor(random() * steps.length)] ?? 0;
            hasStayed ||= step === 0;
            at += step;
        }
        return VOICES[at] ?? 'middle';
    });
}

/**
 * The chorus of the diva. In one bar she sings four notes, each to one of her loudspeakers, and in the next they answer in
 * the same order and fill their thirds of the stage. Then there are two bars to fight in. A broken one doesn't answer.
 */
export const callAndAnswer = defineWarnedAttack({
    theme: { hot: 0xfff0fb, main: 0xff5cc0, deep: 0x5a1a8a },
    vfx: { pose: 'sing', explosion: 'blare' },

    ...PHRASE,
    moveFactor: 0,
    area: { range: EARSHOT, arc: Math.PI * 2 },
    hitsAllAround: true,
    values: { damage: getWarnedDamage(2, { ofBoss: true, times: 3 }) },
    canUse: (self) => getPart(self) === 'chorus' && !playsFountain(self),
    async execute(ctx) {
        const { user } = ctx;
        const home = getHome(user);
        if ((ctx.stacks['divaSpeakersUp'] ?? 0) === 0) {
            for (const voice of VOICES) ctx.summon('loudspeaker', getSpeakerSpot(home, voice));
            for (const { x, y } of LATECOMERS)
                ctx.summon('browser', { x: home.x + x, y: home.y + y });
            ctx.give(user, 'divaSpeakersUp');
        }
        const isThere = (voice: Voice) =>
            ctx
                .friends(getSpeakerSpot(home, voice), 0.5)
                .some(({ kind }) => kind === 'loudspeaker');
        const answer = async (voice: Voice) => {
            const slice = CONES[voice];
            await ctx.telegraph(home, EARSHOT, BEAT * BEATS_IN_BAR, { slice });
            if (isThere(voice)) ctx.explode(home, EARSHOT, ctx.values.damage, { slice });
        };
        await ctx.waitForBeat(BEATS_IN_BAR);
        for (const voice of composeCall(() => ctx.random(), VOICES.filter(isThere))) {
            if (isThere(voice)) void answer(voice);
            await ctx.wait(BEAT);
        }
    },
});
