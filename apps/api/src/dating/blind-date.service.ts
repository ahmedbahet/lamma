import { createHmac } from 'node:crypto';
import { Inject } from '@nestjs/common';
import type { Transaction } from '@lamma/database';
import {
  blindDateView,
  compatibilityQuestionnaire,
  type BlindDateInput,
  type CompatibilityInput,
} from '@lamma/validation';
import { pair } from '../friendships/friendships.repository';
import { DatingService } from './dating.service';
import { lockDatingAccount } from './dating.repository';
import { createDatingMatch, datingPairMatch, lockDatingPair } from './matches.repository';
import { blindGameView, playBlindRound, startBlindGame } from './blind-game';
import {
  advanceBlindSession,
  blindMessages,
  blindSession,
  canQueueBlindDate,
  createBlindSession,
  finishBlindSession,
  joinBlindSession,
  lockBlindQueue,
  lockBlindSession,
  questionnaire,
  recordBlindCommand,
  recordBlindMessage,
  recordBlindReport,
  waitForBlindDate,
  type BlindSession,
} from './blind-date.repository';

type PhotoLink = (owner: string, asset: string) => string;
const deadline = (now: Date, seconds: number) => new Date(now.getTime() + seconds * 1000);

export class BlindDateService {
  constructor(@Inject(DatingService) readonly dating: DatingService) {}

  compatibility(id: string, input?: CompatibilityInput) {
    this.dating.requireFeature();
    return this.dating.db.$transaction(async (tx) => {
      if (input) await lockDatingAccount(tx, id);
      await this.dating.requireEligible(tx, id, new Date());
      return compatibilityQuestionnaire.parse(await questionnaire(tx, id, input));
    });
  }

  private async candidate(db: Transaction, id: string, target: string, now: Date) {
    try {
      return await this.dating.requireCandidate(db, id, target, now);
    } catch (error) {
      if (error instanceof Error && ['DENIED', 'NOT_FOUND'].includes(error.message)) return null;
      throw error;
    }
  }

  async queue(id: string, link: PhotoLink) {
    this.dating.requireFeature();
    await this.dating.db.$transaction(async (tx) => {
      await lockDatingAccount(tx, id);
      const prior = await blindSession(tx, id);
      if (
        prior &&
        prior.expiresAt <= new Date() &&
        prior.participants.some((p) => p.userId === id && p.active)
      ) {
        await lockBlindSession(tx, prior.id);
        const current = await blindSession(tx, id, prior.id);
        if (current && current.expiresAt <= new Date())
          await finishBlindSession(tx, prior.id, 'CLOSED');
      }
    });
    return this.dating.db.$transaction(async (tx) => {
      await lockBlindQueue(tx);
      const now = new Date();
      await this.dating.requireEligible(tx, id, now);
      if (!(await canQueueBlindDate(tx, id))) throw Error('DENIED');
      const current = await blindSession(tx, id);
      if (current?.participants.some((p) => p.userId === id && p.active))
        return this.view(tx, current, id, link);
      for (const waiting of await waitForBlindDate(tx, now)) {
        const partner = waiting.participants[0]?.userId;
        if (!partner || partner === id || !(await this.candidate(tx, id, partner, now))) continue;
        const ids = pair(id, partner);
        if (await datingPairMatch(tx, ids)) continue;
        await lockDatingPair(tx, id, partner);
        await lockBlindSession(tx, waiting.id);
        const live = await blindSession(tx, partner, waiting.id);
        const time = new Date();
        if (
          live?.stage === 'QUEUED' &&
          live.expiresAt > time &&
          (await this.candidate(tx, id, partner, time)) &&
          !(await datingPairMatch(tx, ids))
        ) {
          const joined = await joinBlindSession(
            tx,
            waiting.id,
            id,
            startBlindGame(time),
            deadline(time, 120),
          );
          return this.view(tx, joined, id, link);
        }
        break;
      }
      await lockDatingAccount(tx, id);
      const time = new Date();
      await this.dating.requireEligible(tx, id, time);
      if (!(await canQueueBlindDate(tx, id))) throw Error('DENIED');
      return this.view(tx, await createBlindSession(tx, id, deadline(time, 300)), id, link);
    });
  }

  async status(id: string, link: PhotoLink) {
    this.dating.requireFeature();
    return this.dating.db.$transaction(async (tx) => {
      await this.dating.requireEligible(tx, id, new Date());
      return this.view(tx, await blindSession(tx, id), id, link);
    });
  }

  async act(id: string, input: BlindDateInput, link: PhotoLink, secret: string) {
    this.dating.requireFeature();
    const { sessionId } = input;
    return this.dating.db.$transaction(async (tx) => {
      const initial = await blindSession(tx, id, sessionId);
      if (!initial) throw Error('NOT_FOUND');
      const other = initial.participants.find(({ userId }) => userId !== id)?.userId;
      if (other) await lockDatingPair(tx, id, other);
      else await lockDatingAccount(tx, id);
      await lockBlindSession(tx, sessionId);
      const session = await blindSession(tx, id, sessionId);
      const seat = session?.participants.find(({ userId }) => userId === id)?.seat;
      if (!session || !seat) throw Error('NOT_FOUND');
      const fingerprint = createHmac('sha256', secret)
        .update(JSON.stringify(['blind-date', id, input]))
        .digest('hex');
      if (!(await recordBlindCommand(tx, id, input, fingerprint)))
        return this.view(tx, session, id, link);
      if (input.action === 'REPORT') await recordBlindReport(tx, sessionId, id, input.reason);
      if (input.action === 'REPORT' || input.action === 'EXIT')
        return this.view(tx, await finishBlindSession(tx, sessionId, 'CLOSED'), id, link);

      const now = new Date();
      if (session.stage !== 'PLAYING') throw Error('CONFLICT');
      if (!other || session.expiresAt <= now || !(await this.candidate(tx, id, other, now)))
        return this.view(tx, await finishBlindSession(tx, sessionId, 'CLOSED'), id, link);
      if (input.action === 'SAY') {
        if (session.turn !== 4) throw Error('CONFLICT');
        await recordBlindMessage(tx, sessionId, id, input.phrase);
        return this.view(tx, session, id, link);
      }
      if (session.turn !== input.turn) throw Error('CONFLICT');
      const next = playBlindRound(session.game, seat, session.turn, input.choice, now);
      if (!next.outcome) {
        const expiresAt =
          next.turn === session.turn
            ? session.expiresAt
            : deadline(now, next.turn === 4 ? 300 : 60);
        const updated = await advanceBlindSession(tx, sessionId, next.state, next.turn, expiresAt);
        return this.view(tx, updated, id, link);
      }
      const ids = pair(id, other);
      const existing = next.outcome.shareAllowed && (await datingPairMatch(tx, ids));
      const reveal = next.outcome.shareAllowed && (!existing || !existing.closedAt);
      if (reveal && !existing) await createDatingMatch(tx, ids, now);
      const finished = await finishBlindSession(
        tx,
        sessionId,
        reveal ? 'REVEALED' : 'CLOSED',
        next.outcome.summary ?? undefined,
      );
      return this.view(tx, finished, id, link);
    });
  }

  private async view(tx: Transaction, session: BlindSession | null, id: string, link: PhotoLink) {
    if (!session) return blindDateView.parse({ stage: 'NONE' });
    const sessionId = session.id;
    const closed = () => blindDateView.parse({ sessionId, stage: 'CLOSED' });
    const now = new Date();
    if (session.stage === 'CLOSED' || (session.stage !== 'REVEALED' && session.expiresAt <= now))
      return closed();
    if (session.stage === 'QUEUED') return blindDateView.parse({ sessionId, stage: 'QUEUED' });
    const other = session.participants.find(({ userId }) => userId !== id);
    const own = session.participants.find(({ userId }) => userId === id);
    const candidate = other && (await this.candidate(tx, id, other.userId, now));
    if (!own || !other || !candidate) return closed();
    if (session.stage === 'REVEALED') {
      const match = await datingPairMatch(tx, pair(id, other.userId));
      if (!match || match.closedAt) return closed();
      return blindDateView.parse({
        sessionId,
        stage: 'REVEALED',
        profile: await this.dating.card(tx, candidate, link),
        summary: session.result,
      });
    }
    const { ar, en, social } = blindGameView(session.game, own.seat);
    return blindDateView.parse({
      sessionId,
      stage: 'PLAYING',
      turn: session.turn,
      expiresAt: session.expiresAt.toISOString(),
      controls: social.controls,
      prompt: ar && en ? { ar, en } : null,
      options: social.options ?? [],
      summary: social.summary ?? null,
      messages: session.turn === 4 ? await blindMessages(tx, sessionId, id) : [],
    });
  }
}
