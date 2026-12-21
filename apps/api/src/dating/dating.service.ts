import { createHmac } from 'node:crypto';
import { featureEnabled } from '@lamma/config';
import type { database, Transaction } from '@lamma/database';
import { allows, mayUseFeature } from '@lamma/permissions';
import {
  lockSpeedDatingMembership,
  retireSpeedDatingAccess,
} from '../social-rooms/social-rooms.repository';
import {
  datingEnrollment,
  datingCard,
  datingDiscovery,
  datingAccepted,
  datingCrushSlots,
  datingMatchList,
  datingPreferencesInput,
  datingProfileInput,
  type DatingConsent,
  type DatingCrushInput,
  type DatingInteractionInput,
  type DatingPreferencesInput,
  type DatingProfileInput,
  type PageQuery,
} from '@lamma/validation';
import type { AgeAssuranceProvider } from './age-assurance';
import { enrollmentState } from './dating.policy';
import { crushSlots, updateCrushSlot } from './crushes.repository';
import { datingCandidates, type DatingCandidate } from './discovery.repository';
import {
  datingAccount,
  eligiblePhotoIds,
  lockDatingAccount,
  readDatingPreferences,
  readDatingProfile,
  recordAssurance,
  saveDatingPreferences,
  saveDatingProfile,
  setEnrollment,
} from './dating.repository';
import {
  closeDatingMatch,
  createDatingMatch,
  datingMatches,
  lockDatingPair,
  ownDatingMatch,
  readDatingNotice,
  registerInteraction,
} from './matches.repository';

export class DatingService {
  constructor(
    readonly db: ReturnType<typeof database>,
    readonly provider: AgeAssuranceProvider | null,
  ) {}

  async chatMatch(tx: Transaction, id: string, matchId: string, check = true) {
    const existing = await ownDatingMatch(tx, matchId, id);
    if (!existing) throw Error('NOT_FOUND');
    const peerId = existing.lowId === id ? existing.highId : existing.lowId;
    await lockDatingPair(tx, id, peerId);
    const match = await ownDatingMatch(tx, matchId, id);
    if (!match) throw Error('NOT_FOUND');
    if (check) {
      if (match.closedAt) throw Error('NOT_FOUND');
      const now = new Date();
      await this.requireCandidate(tx, id, peerId, now);
      const actor = await datingAccount(tx, id);
      const peer = await datingAccount(tx, peerId);
      if (
        !actor?.datingEnrollment ||
        !peer?.datingEnrollment ||
        !mayUseFeature(actor, 'messages') ||
        !mayUseFeature(peer, 'messages') ||
        match.createdAt < actor.datingEnrollment.optedInAt ||
        match.createdAt < peer.datingEnrollment.optedInAt
      )
        throw Error('NOT_FOUND');
    }
    return match;
  }

  requireFeature() {
    if (!featureEnabled('dating') || !this.provider) throw Error('NOT_FOUND');
    return this.provider;
  }

  private async account(db: Transaction, id: string, now: Date) {
    const provider = this.requireFeature();
    const account = await datingAccount(db, id);
    if (!account) throw Error('DENIED');
    return { account, state: enrollmentState(account, provider.name, now) };
  }

  async enrollment(id: string) {
    const { state } = await this.account(this.db, id, new Date());
    return this.view(state);
  }

  async assure(id: string) {
    const provider = this.requireFeature();
    return this.db.$transaction(async (tx) => {
      await lockDatingAccount(tx, id);
      const now = new Date();
      const { account, state } = await this.account(tx, id, now);
      if (
        !state.allowed ||
        !account.profile ||
        !(await provider.passes(account.profile.birthDate, now))
      )
        throw Error('DENIED');
      if (!state.assurancePassed) await recordAssurance(tx, id, provider.name, now);
      return this.view({ ...state, assurancePassed: true, eligible: state.safetyAcknowledged });
    });
  }

  async consent(id: string, input: DatingConsent) {
    this.requireFeature();
    return this.db.$transaction(async (tx) => {
      if (!input.optedIn) await lockSpeedDatingMembership(tx);
      await lockDatingAccount(tx, id);
      const now = new Date();
      const { state } = await this.account(tx, id, now);
      if (input.optedIn && (!state.allowed || !state.assurancePassed)) throw Error('DENIED');
      await setEnrollment(tx, id, now, input.optedIn ? input.safetyVersion : undefined);
      if (!input.optedIn) await retireSpeedDatingAccess(tx, id);
      return this.view({
        ...state,
        optedIn: input.optedIn,
        safetyAcknowledged: input.optedIn,
        eligible: input.optedIn,
      });
    });
  }

  async requireEligible(db: Transaction, id: string, now: Date) {
    const { account, state } = await this.account(db, id, now);
    if (!state.eligible) throw Error('DENIED');
    return account;
  }

  async discover(id: string, query: PageQuery, link: (owner: string, asset: string) => string) {
    const provider = this.requireFeature();
    const now = new Date();
    return this.db.$transaction(async (tx) => {
      const actor = await this.requireEligible(tx, id, now);
      const rows = await datingCandidates(tx, id, provider.name, now, query);
      const items = [];
      for (const row of rows.slice(0, query.limit)) {
        if (!allows(actor, 'dating', { ownerId: row.id, blocked: false })) continue;
        items.push(await this.card(tx, row, link));
      }
      return datingDiscovery.parse({
        items,
        nextCursor: rows.length > query.limit ? (items.at(-1)?.id ?? null) : null,
      });
    });
  }

  async requireCandidate(db: Transaction, id: string, candidateId: string, now: Date) {
    const provider = this.requireFeature();
    const actor = await this.requireEligible(db, id, now);
    const [candidate] = await datingCandidates(
      db,
      id,
      provider.name,
      now,
      { limit: 1 },
      candidateId,
    );
    if (!candidate || !allows(actor, 'dating', { ownerId: candidateId, blocked: false }))
      throw Error('NOT_FOUND');
    return candidate;
  }

  async card(
    tx: Transaction,
    row: DatingCandidate,
    link: (owner: string, asset: string) => string,
  ) {
    const { photoIds, ...card } = row;
    const photos = await eligiblePhotoIds(tx, row.id, photoIds);
    return datingCard.parse({
      ...card,
      photos: photos.map((asset) => link(row.id, asset)),
      illustrative: true,
    });
  }

  async authorizePhoto(id: string, owner: string, asset: string) {
    const candidate = await this.requireCandidate(this.db, id, owner, new Date());
    if (
      !candidate.photoIds.includes(asset) ||
      !(await eligiblePhotoIds(this.db, owner, [asset])).length
    )
      throw Error('NOT_FOUND');
  }

  async interact(id: string, input: DatingInteractionInput) {
    this.requireFeature();
    return this.db.$transaction(async (tx) => {
      const ids = await lockDatingPair(tx, id, input.targetId);
      await this.requireCandidate(tx, id, input.targetId, new Date());
      if (await registerInteraction(tx, id, input)) await createDatingMatch(tx, ids);
      return datingAccepted.parse({ accepted: true });
    });
  }

  async crushes(id: string) {
    this.requireFeature();
    const actor = await this.requireEligible(this.db, id, new Date());
    return datingCrushSlots.parse({
      occupied: await crushSlots(this.db, id, actor.datingEnrollment!.optedInAt),
    });
  }

  async updateCrush(id: string, input: DatingCrushInput, secret: string) {
    this.requireFeature();
    const fingerprint = createHmac('sha256', secret)
      .update(
        JSON.stringify([
          'dating-crush',
          id,
          input.requestId,
          input.slot,
          input.action === 'SET' ? input.targetId : null,
        ]),
      )
      .digest('hex');
    return this.db.$transaction(async (tx) => {
      const now = new Date();
      const ids = input.action === 'SET' ? await lockDatingPair(tx, id, input.targetId) : null;
      if (!ids) await lockDatingAccount(tx, id);
      const actor = await this.requireEligible(tx, id, now);
      if (input.action === 'SET') {
        await this.requireCandidate(tx, id, input.targetId, now);
        const target = await datingAccount(tx, input.targetId);
        if (
          !target ||
          !allows(actor, 'crushes', { ownerId: target.id, blocked: false }) ||
          !allows(target, 'crushes', { ownerId: actor.id, blocked: false })
        )
          throw Error('NOT_FOUND');
      }
      const mutual = await updateCrushSlot(
        tx,
        id,
        input,
        actor.datingEnrollment!.optedInAt,
        fingerprint,
      );
      if (mutual && ids) await createDatingMatch(tx, ids);
      return datingAccepted.parse({ accepted: true });
    });
  }

  async matches(id: string, query: PageQuery, likesOnly = false) {
    const provider = this.requireFeature();
    const now = new Date();
    return this.db.$transaction(async (tx) => {
      const actor = await this.requireEligible(tx, id, now);
      const rows = await datingMatches(tx, id, query, likesOnly);
      const page = rows.slice(0, query.limit);
      const items = [];
      for (const match of page) {
        const [partner] = await datingCandidates(
          tx,
          id,
          provider.name,
          now,
          { limit: 1 },
          match.partnerId,
        );
        if (!partner || !allows(actor, 'dating', { ownerId: partner.id, blocked: false })) continue;
        items.push({
          id: match.id,
          partner: { id: partner.id, displayName: partner.displayName },
          matchedAt: match.createdAt.toISOString(),
          unread: match.unread,
        });
      }
      return datingMatchList.parse({
        items,
        nextCursor: rows.length > query.limit ? (page.at(-1)?.id ?? null) : null,
      });
    });
  }

  async updateMatch(id: string, matchId: string, close: boolean) {
    this.requireFeature();
    return this.db.$transaction(async (tx) => {
      const match = await ownDatingMatch(tx, matchId, id);
      if (!match) throw Error('NOT_FOUND');
      const partner = match.lowId === id ? match.highId : match.lowId;
      await lockDatingPair(tx, id, partner);
      if (close) await closeDatingMatch(tx, matchId);
      else {
        await this.requireCandidate(tx, id, partner, new Date());
        await readDatingNotice(tx, matchId, id);
      }
      return datingAccepted.parse({ accepted: true });
    });
  }

  async profile(id: string, input?: DatingProfileInput) {
    this.requireFeature();
    return this.db.$transaction(async (tx) => {
      if (input) await lockDatingAccount(tx, id);
      await this.requireEligible(tx, id, new Date());
      if (input) {
        if ((await eligiblePhotoIds(tx, id, input.photoIds)).length !== input.photoIds.length)
          throw Error('INVALID_INPUT');
        return datingProfileInput.parse(await saveDatingProfile(tx, id, input));
      }
      const profile = await readDatingProfile(tx, id);
      if (!profile) return null;
      return datingProfileInput.parse({
        ...profile,
        photoIds: await eligiblePhotoIds(tx, id, profile.photoIds),
      });
    });
  }

  async preferences(id: string, input?: DatingPreferencesInput) {
    this.requireFeature();
    return this.db.$transaction(async (tx) => {
      if (input) await lockDatingAccount(tx, id);
      await this.requireEligible(tx, id, new Date());
      if (!input)
        return datingPreferencesInput.nullable().parse(await readDatingPreferences(tx, id));
      if (!(await readDatingProfile(tx, id))) throw Error('CONFLICT');
      return datingPreferencesInput.parse(await saveDatingPreferences(tx, id, input));
    });
  }

  private view(state: ReturnType<typeof enrollmentState>) {
    return datingEnrollment.parse({
      optedIn: state.optedIn,
      safetyAcknowledged: state.safetyAcknowledged,
      assurancePassed: state.assurancePassed,
      eligible: state.eligible,
    });
  }
}
