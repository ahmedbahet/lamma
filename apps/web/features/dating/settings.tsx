'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { dating, profiles } from '@lamma/api-client';
import { Button, Card } from '@lamma/ui';
import {
  compatibilityInput,
  datingGender,
  datingPreferencesInput,
  datingProfileInput,
  datingPrompt,
  datingRegion,
  datingSafetyVersion,
  type DatingPreferencesInput,
  type DatingProfileInput,
} from '@lamma/validation';
import { useOnline } from '../messaging/common';
import { DatingFeedback, DatingRead, datingRoute, useDatingAction, useDatingCopy } from './common';

type Enrollment = Awaited<ReturnType<typeof dating.enrollment>>;

export function Onboarding({ status }: { status: Enrollment }) {
  const { c } = useDatingCopy();
  const online = useOnline();
  const [synthetic, setSynthetic] = useState(false);
  const [agree, setAgree] = useState(false);
  const assurance = useDatingAction(dating.assure);
  const consent = useDatingAction(dating.consent, () => setAgree(false));
  return (
    <div className="dating-stack">
      {!status.assurancePassed && (
        <Card>
          <div className="dating-form">
            <label className="dating-check">
              <input
                type="checkbox"
                checked={synthetic}
                onChange={(e) => setSynthetic(e.target.checked)}
              />
              {c.mock}
            </label>
            <Button
              disabled={!online || !synthetic || assurance.isPending}
              onClick={() => assurance.mutate()}
            >
              {c.assure}
            </Button>
            <DatingFeedback
              pending={assurance.isPending}
              error={assurance.error}
              retry={() => assurance.mutate()}
            />
          </div>
        </Card>
      )}
      <Card>
        <div className="dating-form">
          {status.assurancePassed && <p role="status">{c.assured}</p>}
          <h2>{c.rules}</h2>
          <ul className="list-disc ps-5">
            <li>{c.ruleAdult}</li>
            <li>{c.ruleInfo}</li>
            <li>{c.ruleConsent}</li>
            <li>{c.ruleHelp}</li>
          </ul>
          {status.eligible ? (
            <div className="dating-actions">
              <Link className="dating-link" href={datingRoute('profile')}>
                {c.profile}
              </Link>
              <Link className="dating-link" href={datingRoute('preferences')}>
                {c.preferences}
              </Link>
              <Button
                className="dating-secondary"
                disabled={!online || consent.isPending}
                onClick={() => consent.mutate({ optedIn: false })}
              >
                {c.withdraw}
              </Button>
            </div>
          ) : (
            <>
              <label className="dating-check">
                <input
                  type="checkbox"
                  checked={agree}
                  onChange={(e) => setAgree(e.target.checked)}
                />
                {c.agree}
              </label>
              <Button
                disabled={!online || !agree || !status.assurancePassed || consent.isPending}
                onClick={() =>
                  consent.mutate({ optedIn: true, safetyVersion: datingSafetyVersion })
                }
              >
                {c.join}
              </Button>
            </>
          )}
          <DatingFeedback
            pending={consent.isPending}
            error={consent.error}
            saved={consent.isSuccess}
          />
        </div>
      </Card>
    </div>
  );
}

function GalleryPreview({ id, index }: { id: string; index: number }) {
  const { c, number } = useDatingCopy();
  const source = useQuery({
    queryKey: ['dating', 'gallery-photo', id],
    queryFn: () => profiles.link(id, 'thumbnail'),
    staleTime: 45_000,
  });
  return source.data ? (
    <Image unoptimized src={source.data.url} alt="" width={48} height={48} />
  ) : (
    <span>
      {c.photoLabel} {number(index + 1)}
    </span>
  );
}

type ProfileFields = Omit<DatingProfileInput, 'interests' | 'games' | 'prompts'> & {
  interests: string;
  games: string;
  promptAnswers: Partial<Record<(typeof datingPrompt.options)[number], string>>;
};
const tags = (value: string) =>
  value
    .split(/[,،]/u)
    .map((tag) => tag.trim())
    .filter(Boolean);

function ProfileForm({ profile }: { profile: DatingProfileInput | null }) {
  const { c, labels, region, locale } = useDatingCopy();
  const online = useOnline();
  const gallery = useQuery({
    queryKey: ['dating', 'gallery'],
    queryFn: async () => profiles.photos((await profiles.get()).username),
  });
  const form = useForm<ProfileFields>({
    defaultValues: {
      biography: profile?.biography ?? '',
      gender: profile?.gender,
      region: profile?.region,
      showRegion: profile?.showRegion ?? false,
      language: profile?.language ?? locale,
      interests: profile?.interests.join(', ') ?? '',
      games: profile?.games.join(', ') ?? '',
      promptAnswers: Object.fromEntries(
        profile?.prompts.map(({ key, answer }) => [key, answer]) ?? [],
      ),
      photoIds: profile?.photoIds ?? [],
    },
  });
  const selected = form.watch('photoIds');
  const save = useDatingAction((values: ProfileFields) => {
    const { promptAnswers, interests, games, ...fields } = values;
    return dating.saveProfile(
      datingProfileInput.parse({
        ...fields,
        interests: tags(interests),
        games: tags(games),
        prompts: datingPrompt.options.flatMap((key) => {
          const answer = promptAnswers[key]?.trim();
          return answer ? [{ key, answer }] : [];
        }),
      }),
    );
  });
  return (
    <Card>
      <form className="dating-form" onSubmit={form.handleSubmit((values) => save.mutate(values))}>
        <label>
          {c.bio}
          <textarea dir="auto" rows={3} maxLength={500} {...form.register('biography')} />
        </label>
        <div className="dating-fields">
          <label>
            {c.gender}
            <select required defaultValue={profile?.gender ?? ''} {...form.register('gender')}>
              <option value="" disabled>
                {c.gender}
              </option>
              {datingGender.options.map((key) => (
                <option key={key} value={key}>
                  {labels.gender[key]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {c.region}
            <select required defaultValue={profile?.region ?? ''} {...form.register('region')}>
              <option value="" disabled>
                {c.region}
              </option>
              {datingRegion.options.map((key) => (
                <option key={key} value={key}>
                  {region(key)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="dating-check">
          <input type="checkbox" {...form.register('showRegion')} />
          {c.showRegion}
        </label>
        <label>
          {c.language}
          <select {...form.register('language')}>
            {Object.entries(labels.languages).map(([key, label]) => (
              <option value={key} key={key} lang={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          {c.interests}
          <input dir="auto" {...form.register('interests')} />
        </label>
        <label>
          {c.games}
          <input dir="auto" {...form.register('games')} />
        </label>
        <fieldset className="dating-stack">
          <legend>{c.prompts}</legend>
          {datingPrompt.options.map((key) => (
            <label key={key}>
              {labels.prompt[key]}
              <input
                dir="auto"
                maxLength={160}
                {...form.register(`promptAnswers.${key}` as const)}
              />
            </label>
          ))}
        </fieldset>
        <fieldset className="dating-gallery dating-stack">
          <legend>{c.photos}</legend>
          <p>{c.photosHelp}</p>
          <DatingRead query={gallery} empty={gallery.data?.length === 0 ? c.noPhotos : undefined}>
            {gallery.data?.map(({ assetId }, index) => (
              <label className="dating-check" key={assetId}>
                <input
                  type="checkbox"
                  aria-label={c.photoLabel + ' ' + (index + 1)}
                  checked={selected.includes(assetId)}
                  disabled={!selected.includes(assetId) && selected.length >= 6}
                  onChange={(e) =>
                    form.setValue(
                      'photoIds',
                      e.target.checked
                        ? [...selected, assetId]
                        : selected.filter((id) => id !== assetId),
                    )
                  }
                />
                <GalleryPreview id={assetId} index={index} />
              </label>
            ))}
          </DatingRead>
          <Link className="dating-link" href="/profile/me">
            {c.gallery}
          </Link>
        </fieldset>
        <div className="dating-actions">
          <Button type="submit" disabled={!online || save.isPending}>
            {c.save}
          </Button>
          <Link className="dating-link" href={datingRoute('preferences')}>
            {c.preferences}
          </Link>
        </div>
        <DatingFeedback
          pending={save.isPending}
          error={save.error}
          saved={save.isSuccess}
          retry={() => save.mutate(form.getValues())}
        />
      </form>
    </Card>
  );
}

export function ProfileEditor() {
  const query = useQuery({ queryKey: ['dating', 'profile'], queryFn: dating.profile });
  return (
    <DatingRead query={query}>
      {query.data !== undefined && <ProfileForm profile={query.data} />}
    </DatingRead>
  );
}

function PreferencesForm({ preferences }: { preferences: DatingPreferencesInput | null }) {
  const { c, labels, region } = useDatingCopy();
  const online = useOnline();
  const form = useForm<DatingPreferencesInput>({
    defaultValues: preferences ?? {
      minAge: 18,
      maxAge: 40,
      genders: [],
      regions: [],
      discoverable: false,
    },
  });
  const save = useDatingAction((values: DatingPreferencesInput) =>
    dating.savePreferences(datingPreferencesInput.parse(values)),
  );
  return (
    <Card>
      <form className="dating-form" onSubmit={form.handleSubmit((values) => save.mutate(values))}>
        <div className="dating-fields">
          <label>
            {c.minAge}
            <input
              type="number"
              min={18}
              max={120}
              required
              {...form.register('minAge', { valueAsNumber: true })}
            />
          </label>
          <label>
            {c.maxAge}
            <input
              type="number"
              min={18}
              max={120}
              required
              {...form.register('maxAge', { valueAsNumber: true })}
            />
          </label>
        </div>
        <fieldset className="dating-stack">
          <legend>{c.interestedIn}</legend>
          {datingGender.options.map((key) => (
            <label className="dating-check" key={key}>
              <input type="checkbox" value={key} {...form.register('genders')} />
              {labels.gender[key]}
            </label>
          ))}
        </fieldset>
        <label>
          {c.regions}
          <select multiple {...form.register('regions')}>
            {datingRegion.options.map((key) => (
              <option key={key} value={key}>
                {region(key)}
              </option>
            ))}
          </select>
          <span className="dating-muted">{c.regionsHelp}</span>
        </label>
        <label className="dating-check">
          <input type="checkbox" {...form.register('discoverable')} />
          {c.discoverable}
        </label>
        <div className="dating-actions">
          <Button type="submit" disabled={!online || save.isPending}>
            {c.save}
          </Button>
          <Link className="dating-link" href={datingRoute('discover')}>
            {c.discover}
          </Link>
        </div>
        <DatingFeedback
          pending={save.isPending}
          error={save.error}
          saved={save.isSuccess}
          retry={() => save.mutate(form.getValues())}
        />
      </form>
    </Card>
  );
}

export function PreferencesEditor() {
  const { c } = useDatingCopy();
  const profile = useQuery({ queryKey: ['dating', 'profile'], queryFn: dating.profile });
  const query = useQuery({
    queryKey: ['dating', 'preferences'],
    queryFn: dating.preferences,
    enabled: !!profile.data,
  });
  return (
    <DatingRead query={profile}>
      {!profile.data ? (
        <Card>
          <p>{c.prepare}</p>
          <Link className="dating-link" href={datingRoute('profile')}>
            {c.profile}
          </Link>
        </Card>
      ) : (
        <DatingRead query={query}>
          {query.data !== undefined && <PreferencesForm preferences={query.data} />}
        </DatingRead>
      )}
    </DatingRead>
  );
}

export function Summary({
  result,
}: {
  result: { matched: number; different: number; declined: number };
}) {
  const { c, number } = useDatingCopy();
  return (
    <dl className="dating-summary">
      <div>
        <dt>{c.matchCount}</dt>
        <dd>{number(result.matched)}</dd>
      </div>
      <div>
        <dt>{c.differences}</dt>
        <dd>{number(result.different)}</dd>
      </div>
      <div>
        <dt>{c.skipped}</dt>
        <dd>{number(result.declined)}</dd>
      </div>
    </dl>
  );
}

function Questionnaire({ data }: { data: Awaited<ReturnType<typeof dating.compatibility>> }) {
  const { c, labels, number } = useDatingCopy();
  const online = useOnline();
  const form = useForm<{ answer: Record<string, string> }>({
    defaultValues: {
      answer: Object.fromEntries(
        data.answers.map(({ question, value }) => [question, String(value)]),
      ),
    },
  });
  const save = useDatingAction(({ answer }: { answer: Record<string, string> }) =>
    dating.saveCompatibility(
      compatibilityInput.parse({
        answers: data.questions.flatMap((question) =>
          answer[question] ? [{ question, value: Number(answer[question]) }] : [],
        ),
      }),
    ),
  );
  return (
    <div className="dating-stack">
      <Card>
        <form className="dating-form" onSubmit={form.handleSubmit((values) => save.mutate(values))}>
          <p>{c.questionnaire}</p>
          {data.questions.map((key) => (
            <label key={key}>
              {labels.questions[key]}
              <select
                defaultValue={form.getValues(`answer.${key}` as const) ?? ''}
                {...form.register(`answer.${key}` as const)}
              >
                <option value="">{c.noAnswer}</option>
                <option value="1">
                  {number(1)} · {c.disagree}
                </option>
                {[2, 3, 4].map((value) => (
                  <option key={value} value={value}>
                    {number(value)}
                  </option>
                ))}
                <option value="5">
                  {number(5)} · {c.agreeScale}
                </option>
              </select>
            </label>
          ))}
          <Button type="submit" disabled={!online || save.isPending}>
            {c.save}
          </Button>
          <DatingFeedback
            pending={save.isPending}
            error={save.error}
            saved={save.isSuccess}
            retry={() => save.mutate(form.getValues())}
          />
        </form>
      </Card>
      {data.latestResult && (
        <Card>
          <div className="dating-stack">
            <h2>{c.recentResult}</h2>
            <Summary result={data.latestResult} />
          </div>
        </Card>
      )}
    </div>
  );
}

export function Compatibility() {
  const query = useQuery({ queryKey: ['dating', 'compatibility'], queryFn: dating.compatibility });
  return <DatingRead query={query}>{query.data && <Questionnaire data={query.data} />}</DatingRead>;
}
