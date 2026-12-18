'use client';

import { useContext, type ReactNode } from 'react';
import Link from 'next/link';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { economy } from '@lamma/api-client';
import { economyCopy, load, paymentCopy } from '@lamma/localization';
import { Button, Card, EmptyState, ErrorState, Skeleton, Toast } from '@lamma/ui';
import type { CosmeticCode, ObjectiveView } from '@lamma/validation';
import { LocaleContext } from '../shell';
import { clientId, useOnline } from '../messaging/common';
import { useBalances } from './balance';
import './economy.css';

type Screen = keyof typeof economyCopy.en.titles;
const screens: Screen[] = ['store', 'wallet', 'rewards', 'missions', 'inventory'];

function useCopy() {
  const locale = useContext(LocaleContext);
  return { c: economyCopy[locale], t: load(locale).t, locale };
}

export function CosmeticPreview({ code }: { code: CosmeticCode }) {
  return (
    <span className="cosmetic-preview" data-cosmetic={code} aria-hidden="true">
      <span />
    </span>
  );
}

type ReadQuery = { isPending: boolean; error: Error | null; refetch: () => unknown };
type WriteState = { isPending: boolean; isSuccess: boolean; error: Error | null };

export function EconomyRead({
  query,
  empty,
  children,
}: {
  query: ReadQuery;
  empty?: boolean;
  children?: ReactNode;
}) {
  const { c, t } = useCopy();
  if (query.error) {
    return (
      <ErrorState label={t('retry')} retry={() => void query.refetch()}>
        {query.error.message === 'DENIED' ? t('denied') : t('error')}
      </ErrorState>
    );
  }
  if (query.isPending) return <Skeleton label={t('loading')} />;
  return empty ? <EmptyState>{c.empty}</EmptyState> : <>{children}</>;
}

export function EconomyFeedback({
  mutation,
  retry,
  success,
}: {
  mutation: WriteState;
  retry?: () => void;
  success?: string;
}) {
  const { c, t } = useCopy();
  if (mutation.isPending) return <p role="status">{t('loading')}</p>;
  if (mutation.isSuccess) return <Toast>{success ?? c.success}</Toast>;
  if (!mutation.error) return null;
  const code = mutation.error.message;
  if (code === 'DENIED' || code === 'NOT_FOUND') return <p role="alert">{t('denied')}</p>;
  if (code === 'INSUFFICIENT_COINS') return <p role="alert">{c.funds}</p>;
  if (code === 'PRICE_CHANGED') return <p role="alert">{c.changed}</p>;
  if (['ALREADY_OWNED', 'CONFLICT', 'IDEMPOTENCY_CONFLICT'].includes(code))
    return <p role="alert">{c.unavailable}</p>;
  return retry ? (
    <ErrorState label={t('retry')} retry={retry}>
      {t('error')}
    </ErrorState>
  ) : (
    <p role="alert">{t('error')}</p>
  );
}

export function EconomyPage({
  screen,
  paymentsEnabled = false,
}: {
  screen: Screen;
  paymentsEnabled?: boolean;
}) {
  const { c } = useCopy();
  const ScreenContent = {
    store: Store,
    wallet: Wallet,
    rewards: Rewards,
    missions: Missions,
    inventory: Inventory,
  }[screen];
  return (
    <section className="economy-page">
      <h1>{c.titles[screen]}</h1>
      <div className="economy-tabs" role="navigation" aria-label={c.titles.wallet}>
        {screens.map((item) => (
          <Link aria-current={item === screen ? 'page' : undefined} key={item} href={'/' + item}>
            {c.titles[item]}
          </Link>
        ))}
      </div>
      <ScreenContent paymentsEnabled={paymentsEnabled} />
    </section>
  );
}

function Balances({ includeCredits = false }: { includeCredits?: boolean }) {
  const { c, locale } = useCopy();
  const balance = useBalances();
  return (
    <EconomyRead query={balance}>
      {balance.data && (
        <dl className="economy-balances">
          <div>
            <dt>{c.coins}</dt>
            <dd>{balance.data.earnedCoins.toLocaleString(locale)}</dd>
          </div>
          {includeCredits && (
            <div>
              <dt>{c.credits}</dt>
              <dd>{balance.data.purchasedCredits.toLocaleString(locale)}</dd>
            </div>
          )}
        </dl>
      )}
    </EconomyRead>
  );
}

function Store({ paymentsEnabled }: { paymentsEnabled: boolean }) {
  const { c, locale } = useCopy();
  const online = useOnline();
  const client = useQueryClient();
  const catalog = useQuery({
    queryKey: ['economy', 'catalog'],
    queryFn: economy.catalog,
    retry: false,
  });
  const inventory = useQuery({
    queryKey: ['economy', 'inventory'],
    queryFn: economy.inventory,
    retry: false,
  });
  const buy = useMutation({
    mutationFn: economy.purchase,
    onSuccess: () => void client.invalidateQueries({ queryKey: ['economy'] }),
    onError: (error) => {
      if (error.message === 'PRICE_CHANGED')
        void client.invalidateQueries({ queryKey: ['economy', 'catalog'] });
    },
  });
  const owned = new Set(inventory.data?.items.map(({ productId }) => productId));
  return (
    <>
      <Balances />
      <EconomyRead query={catalog} empty={catalog.data?.items.length === 0}>
        <div className="economy-grid">
          {catalog.data?.items.map((product) => {
            const text = c.products[product.code];
            const purchased = owned.has(product.id);
            return (
              <Card key={product.id} className="economy-card">
                <CosmeticPreview code={product.code} />
                <small>{c.kinds[product.kind]}</small>
                <h2>{text.name}</h2>
                <p>{text.description}</p>
                <p className="economy-price">
                  {product.amount.toLocaleString(locale)} {c.coins}
                </p>
                <Button
                  aria-label={c.buy + ' ' + text.name}
                  disabled={purchased || !online || buy.isPending}
                  onClick={() =>
                    buy.mutate({
                      productId: product.id,
                      priceVersion: product.priceVersion,
                      requestId: clientId(),
                    })
                  }
                >
                  {purchased ? c.owned : c.buy}
                </Button>
              </Card>
            );
          })}
        </div>
      </EconomyRead>
      <EconomyFeedback
        mutation={buy}
        retry={buy.variables && online ? () => buy.mutate(buy.variables!) : undefined}
      />
      <Card className="economy-plus">
        <h2>{c.plus}</h2>
        {paymentsEnabled ? <StorePaymentLinks /> : <p>{c.comingSoon}</p>}
      </Card>
    </>
  );
}

function StorePaymentLinks() {
  const { locale } = useCopy();
  const { title } = paymentCopy[locale];
  return (
    <div className="economy-tabs">
      <Link href="/plus">{title.plus}</Link>
      <Link href="/checkout">{title.checkout}</Link>
      <Link href="/orders">{title.orders}</Link>
      <Link href="/billing">{title.billing}</Link>
    </div>
  );
}

function Wallet() {
  const { c, t, locale } = useCopy();
  const history = useInfiniteQuery({
    queryKey: ['economy', 'history'],
    queryFn: ({ pageParam }) => economy.history(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor,
    retry: false,
  });
  const movements = history.data?.pages.flatMap(({ items }) => items) ?? [];
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <>
      <Balances includeCredits />
      <h2>{c.history}</h2>
      <EconomyRead query={history} empty={!movements.length}>
        <ul className="economy-ledger">
          {movements.map((move) => (
            <li key={move.id}>
              <span>
                <strong>{c.reasons[move.reason]}</strong>
                <time dateTime={move.createdAt}>{dates.format(new Date(move.createdAt))}</time>
              </span>
              <span>
                <bdi>
                  {new Intl.NumberFormat(locale, { signDisplay: 'always' }).format(move.amount)}
                </bdi>{' '}
                {move.currency === 'EARNED_COINS' ? c.coins : c.credits}
              </span>
            </li>
          ))}
        </ul>
        {history.hasNextPage && (
          <Button
            disabled={history.isFetchingNextPage}
            onClick={() => void history.fetchNextPage()}
          >
            {history.isFetchingNextPage ? t('loading') : c.more}
          </Button>
        )}
      </EconomyRead>
    </>
  );
}

function Objectives({ items }: { items: ObjectiveView[] }) {
  const { c, locale } = useCopy();
  const online = useOnline();
  const client = useQueryClient();
  const claim = useMutation({
    mutationFn: economy.claim,
    onSuccess: () => void client.invalidateQueries({ queryKey: ['economy'] }),
  });
  return (
    <>
      <ul className="economy-task-list">
        {items.map((item) => {
          const name = c.objectives[item.code];
          return (
            <li key={item.id}>
              <Card className="economy-task">
                <div>
                  <h3>{name}</h3>
                  <p>
                    {item.xp.toLocaleString(locale)} {c.xp} · {item.coins.toLocaleString(locale)}{' '}
                    {c.coins}
                  </p>
                  <progress value={item.progress} max={item.goal} aria-label={name} />
                  <bdi>
                    {item.progress.toLocaleString(locale)} / {item.goal.toLocaleString(locale)}
                  </bdi>
                </div>
                <Button
                  aria-label={c.claim + ' ' + name}
                  disabled={!online || item.claimed || claim.isPending || item.progress < item.goal}
                  onClick={() => claim.mutate({ objectiveId: item.id, period: item.period })}
                >
                  {item.claimed ? c.claimed : c.claim}
                </Button>
              </Card>
            </li>
          );
        })}
      </ul>
      <EconomyFeedback
        mutation={claim}
        retry={claim.variables && online ? () => claim.mutate(claim.variables!) : undefined}
      />
    </>
  );
}

function Rewards() {
  const { c, locale } = useCopy();
  const query = useQuery({
    queryKey: ['economy', 'rewards'],
    queryFn: economy.rewards,
    retry: false,
  });
  const rank = query.data?.experience;
  return (
    <EconomyRead query={query}>
      {rank && (
        <Card className="economy-rank">
          <h2>
            {c.level} {rank.level.toLocaleString(locale)}
          </h2>
          <p>
            {rank.xp.toLocaleString(locale)} {c.xp}
          </p>
          {rank.nextLevelXp !== null && (
            <p>
              {c.nextLevel} {(rank.nextLevelXp - rank.xp).toLocaleString(locale)} {c.xp}
            </p>
          )}
        </Card>
      )}
      <h2>{c.achievements}</h2>
      {query.data?.items.length ? (
        <Objectives items={query.data.items} />
      ) : (
        <EmptyState>{c.empty}</EmptyState>
      )}
    </EconomyRead>
  );
}

function Missions() {
  const query = useQuery({
    queryKey: ['economy', 'missions'],
    queryFn: economy.missions,
    retry: false,
  });
  return (
    <EconomyRead query={query} empty={query.data?.items.length === 0}>
      {query.data && <Objectives items={query.data.items} />}
    </EconomyRead>
  );
}

function Inventory() {
  const { c } = useCopy();
  const online = useOnline();
  const client = useQueryClient();
  const key = ['economy', 'inventory'] as const;
  const query = useQuery({ queryKey: key, queryFn: economy.inventory, retry: false });
  const equip = useMutation({
    mutationFn: economy.equip,
    onSuccess: (data) => client.setQueryData(key, data),
  });
  return (
    <>
      <EconomyRead query={query} empty={query.data?.items.length === 0}>
        <div className="economy-grid">
          {query.data?.items.map((item) => (
            <Card key={item.id} className="economy-card">
              <CosmeticPreview code={item.code} />
              <small>{item.equipped ? c.equipped : c.kinds[item.kind]}</small>
              <h2>{c.products[item.code].name}</h2>
              <Button
                aria-pressed={item.equipped}
                disabled={!online || equip.isPending}
                onClick={() =>
                  equip.mutate({ kind: item.kind, inventoryId: item.equipped ? null : item.id })
                }
              >
                {item.equipped ? c.remove : c.equip}
              </Button>
            </Card>
          ))}
        </div>
      </EconomyRead>
      <EconomyFeedback
        mutation={equip}
        retry={equip.variables && online ? () => equip.mutate(equip.variables!) : undefined}
      />
    </>
  );
}
