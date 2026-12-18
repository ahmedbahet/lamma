'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useContext, type ReactNode } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { payments } from '@lamma/api-client';
import { load, paymentAmount, paymentCopy } from '@lamma/localization';
import { Button, Card, EmptyState, ErrorState, Skeleton, Toast } from '@lamma/ui';
import type {
  ChangeRenewal,
  MockPaymentAction,
  PaymentOrder,
  PaymentProduct,
} from '@lamma/validation';
import { clientId, useOnline } from '../messaging/common';
import { LocaleContext } from '../shell';
import './payments.css';

type Screen = keyof typeof paymentCopy.en.title;
const screens: Screen[] = ['plus', 'checkout', 'orders', 'billing'];
export const billingKey = ['payments', 'billing'] as const;
const orderKey = (id: string) => ['payments', 'order', id] as const;

function useCopy() {
  const locale = useContext(LocaleContext);
  return { locale, c: paymentCopy[locale], t: load(locale).t };
}

type Read = { isPending: boolean; error: Error | null; refetch: () => unknown };
export function PaymentRead({ query, children }: { query: Read; children: ReactNode }) {
  const { t, c } = useCopy();
  const online = useOnline();
  if (query.error) {
    const denied = query.error.message === 'DENIED' || query.error.message === 'NOT_FOUND';
    return (
      <ErrorState label={t('retry')} retry={() => void query.refetch()}>
        {denied ? t('denied') : t('error')}
      </ErrorState>
    );
  }
  if (query.isPending) {
    return online ? <Skeleton label={t('loading')} /> : <EmptyState>{t('offline')}</EmptyState>;
  }
  return children ?? <EmptyState>{c.unavailable}</EmptyState>;
}

function PaymentFeedback({
  mutation,
  retry,
}: {
  mutation: { isPending: boolean; isSuccess: boolean; error: Error | null };
  retry: () => unknown;
}) {
  const { c, t } = useCopy();
  const online = useOnline();
  if (mutation.isPending) return <p role="status">{t('loading')}</p>;
  if (mutation.isSuccess) return <Toast>{c.success}</Toast>;
  if (!mutation.error) return null;
  if (['DENIED', 'NOT_FOUND'].includes(mutation.error.message)) {
    return <p role="alert">{t('denied')}</p>;
  }
  return online ? (
    <ErrorState label={t('retry')} retry={() => void retry()}>
      {t('error')}
    </ErrorState>
  ) : (
    <p role="alert">{t('offline')}</p>
  );
}

export function PaymentsPage({
  screen,
  enabled,
  product,
  orderId,
}: {
  screen: Screen;
  enabled: boolean;
  product?: PaymentProduct;
  orderId?: string;
}) {
  const { c } = useCopy();
  return (
    <section className="payments-page">
      <h1>{c.title[screen]}</h1>
      {enabled ? (
        <>
          <nav aria-label={c.navigation}>
            {screens.map((item) => (
              <Link
                key={item}
                href={'/' + item}
                aria-current={item === screen ? 'page' : undefined}
              >
                {c.title[item]}
              </Link>
            ))}
          </nav>
          {screen === 'plus' && <Plus />}
          {screen === 'checkout' &&
            (orderId ? (
              <MockCheckout id={orderId} />
            ) : (
              <Checkout product={product ?? 'credits_100'} />
            ))}
          {screen === 'orders' && <Orders selected={orderId} />}
          {screen === 'billing' && <Billing />}
        </>
      ) : (
        <EmptyState>{c.unavailable}</EmptyState>
      )}
    </section>
  );
}

const catalogOptions = {
  queryKey: ['payments', 'catalog'],
  queryFn: payments.catalog,
  retry: false,
};

function checkoutHref(product: PaymentProduct) {
  return '/checkout?' + new URLSearchParams({ product });
}

function Plus() {
  const { c, locale } = useCopy();
  const query = useQuery(catalogOptions);
  return (
    <>
      <p>{c.intro}</p>
      <PaymentRead query={query}>
        <div className="payment-plans">
          {query.data?.items
            .filter(({ product }) => product !== 'credits_100')
            .map((plan) => (
              <Card key={plan.product}>
                <h2>{c.products[plan.product]}</h2>
                <p className="payment-price">
                  <bdi>{paymentAmount(plan.amount, locale)}</bdi>
                </p>
                <Link className="button" href={checkoutHref(plan.product)}>
                  {c.products[plan.product]}
                </Link>
              </Card>
            ))}
        </div>
      </PaymentRead>
      <Card>
        <ul className="payment-benefits">
          {Object.values(c.benefits).map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      </Card>
    </>
  );
}

function Checkout({ product }: { product: PaymentProduct }) {
  const { c, locale } = useCopy();
  const query = useQuery(catalogOptions);
  const selected = query.data?.items.find((item) => item.product === product);
  const router = useRouter();
  const online = useOnline();
  const checkout = useMutation({
    mutationFn: payments.checkout,
    onSuccess: ({ order, checkoutUrl }) => {
      if (!checkoutUrl) return router.replace('/orders?order=' + order.id);
      const local = new URL(checkoutUrl);
      if (local.pathname === '/checkout' && local.searchParams.get('mockOrder') === order.id) {
        return router.replace('/checkout?mockOrder=' + order.id);
      }
      router.replace('/orders?order=' + order.id);
    },
  });
  return (
    <PaymentRead query={query}>
      {selected && (
        <Card>
          <h2>{c.products[product]}</h2>
          <p className="payment-price">
            <bdi>{paymentAmount(selected.amount, locale)}</bdi>
          </p>
          <p>{c.mock}</p>
          <Button
            disabled={!online || checkout.isPending}
            onClick={() => checkout.mutate({ product, requestId: clientId() })}
          >
            {c.continue}
          </Button>
          <PaymentFeedback
            mutation={checkout}
            retry={() => checkout.variables && checkout.mutate(checkout.variables)}
          />
        </Card>
      )}
    </PaymentRead>
  );
}

function useSimulate(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (outcome: MockPaymentAction['outcome']) => payments.simulate(id, { outcome }),
    onSuccess: (order) => {
      client.setQueryData(orderKey(id), order);
      void client.invalidateQueries({ queryKey: ['payments'] });
      void client.invalidateQueries({ queryKey: ['economy'] });
      void client.invalidateQueries({ queryKey: ['profile'] });
    },
  });
}

function MockCheckout({ id }: { id: string }) {
  const { c } = useCopy();
  const order = useQuery({
    queryKey: orderKey(id),
    queryFn: () => payments.order(id),
    retry: false,
  });
  const online = useOnline();
  const simulation = useSimulate(id);
  const router = useRouter();
  return (
    <PaymentRead query={order}>
      {order.data && (
        <Card>
          <OrderInfo order={order.data} />
          <p>{c.mock}</p>
          {order.data.status === 'PENDING' ? (
            <div className="payment-actions">
              {(['paid', 'failed', 'canceled'] as const).map((outcome) => (
                <Button
                  key={outcome}
                  disabled={!online || simulation.isPending}
                  onClick={() =>
                    simulation.mutate(outcome, {
                      onSuccess: () => router.replace('/orders?order=' + id),
                    })
                  }
                >
                  {{ paid: c.pay, failed: c.fail, canceled: c.cancel }[outcome]}
                </Button>
              ))}
            </div>
          ) : (
            <Link href={'/orders?order=' + id}>{c.title.orders}</Link>
          )}
          <PaymentFeedback
            mutation={simulation}
            retry={() =>
              simulation.variables &&
              simulation.mutate(simulation.variables, {
                onSuccess: () => router.replace('/orders?order=' + id),
              })
            }
          />
        </Card>
      )}
    </PaymentRead>
  );
}

function OrderInfo({ order }: { order: PaymentOrder }) {
  const { c, locale } = useCopy();
  return (
    <>
      <h2>{c.products[order.product]}</h2>
      <p className="payment-status" role="status">
        {c.states[order.status]}
      </p>
      <dl className="payment-facts">
        <div>
          <dt>{c.order}</dt>
          <dd>
            <bdi>{order.id}</bdi>
          </dd>
        </div>
        {order.refundedAmount > 0 && (
          <div>
            <dt>{c.refunded}</dt>
            <dd>
              <bdi>{paymentAmount(order.refundedAmount, locale)}</bdi>
            </dd>
          </div>
        )}
      </dl>
      <p className="payment-price">
        <bdi>{paymentAmount(order.amount, locale)}</bdi>
      </p>
      {order.receiptIssuedAt && <p>{c.receipts}</p>}
    </>
  );
}

function SelectedOrder({ id }: { id: string }) {
  const { c } = useCopy();
  const online = useOnline();
  const query = useQuery({
    queryKey: orderKey(id),
    queryFn: () => payments.order(id),
    retry: false,
    refetchInterval: ({ state }) =>
      state.data?.paidAt &&
      !state.data.receiptIssuedAt &&
      Date.now() - Date.parse(state.data.paidAt) < 60_000
        ? 5000
        : false,
  });
  const simulation = useSimulate(id);
  return (
    <PaymentRead query={query}>
      {query.data && (
        <Card>
          <OrderInfo order={query.data} />
          {query.data.status === 'PENDING' && (
            <Link href={'/checkout?mockOrder=' + id}>{c.continue}</Link>
          )}
          {['PAID', 'PARTIALLY_REFUNDED', 'DISPUTED'].includes(query.data.status) && (
            <Button
              disabled={!online || simulation.isPending}
              onClick={() => simulation.mutate('refund')}
            >
              {c.refund}
            </Button>
          )}
          <PaymentFeedback mutation={simulation} retry={() => simulation.mutate('refund')} />
        </Card>
      )}
    </PaymentRead>
  );
}

function Orders({ selected }: { selected?: string }) {
  const { c, locale } = useCopy();
  const online = useOnline();
  const query = useInfiniteQuery({
    queryKey: ['payments', 'orders'],
    queryFn: ({ pageParam }) => payments.orders(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    retry: false,
  });
  const orders = query.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <>
      {selected && <SelectedOrder key={selected} id={selected} />}
      <p>{c.receiptHint}</p>
      <PaymentRead query={query}>
        {orders.length ? (
          <ul className="payment-history">
            {orders.map((order) => (
              <li key={order.id}>
                <Link
                  href={'/orders?order=' + order.id}
                  aria-current={selected === order.id ? 'true' : undefined}
                >
                  <span>
                    {c.products[order.product]} · {c.states[order.status]}
                  </span>
                  <bdi>{paymentAmount(order.amount, locale)}</bdi>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState>{c.empty}</EmptyState>
        )}
      </PaymentRead>
      {query.hasNextPage && (
        <Button disabled={!online || query.isFetching} onClick={() => void query.fetchNextPage()}>
          {c.more}
        </Button>
      )}
    </>
  );
}

function Billing() {
  const { c, locale } = useCopy();
  const online = useOnline();
  const client = useQueryClient();
  const query = useQuery({ queryKey: billingKey, queryFn: payments.billing, retry: false });
  const billing = query.data;
  const update = useMutation({
    mutationFn: (input: ChangeRenewal | boolean) =>
      typeof input === 'boolean' ? payments.appearance(input) : payments.renewal(input),
    onSuccess: (data) => {
      client.setQueryData(billingKey, data);
      void client.invalidateQueries({ queryKey: ['profile'] });
    },
  });
  return (
    <PaymentRead query={query}>
      {billing && (
        <>
          <Card>
            <h2>{c.membership[billing.status]}</h2>
            {billing.plan && <p>{c.products[billing.plan]}</p>}
            {billing.through && (
              <p>
                {c.through}{' '}
                <bdi>
                  {new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
                    new Date(billing.through),
                  )}
                </bdi>
              </p>
            )}
            {billing.plan && !billing.renews && billing.status !== 'EXPIRED' && (
              <p>{c.renewalStopped}</p>
            )}
            <div className="payment-actions">
              <Link className="button" href={billing.plan ? checkoutHref(billing.plan) : '/plus'}>
                {billing.plan ? c.renew : c.title.plus}
              </Link>
              {billing.plan && (
                <Button
                  disabled={!online || update.isPending}
                  onClick={() => update.mutate({ enabled: !billing.renews, requestId: clientId() })}
                >
                  {billing.renews ? c.stopRenewing : c.resumeRenewing}
                </Button>
              )}
            </div>
          </Card>
          {billing.benefits.includes('exclusive_profile_themes') && (
            <Button
              disabled={!online || update.isPending}
              onClick={() => update.mutate(!billing.appearance)}
            >
              {billing.appearance ? c.hideAppearance : c.applyAppearance}
            </Button>
          )}
          <PaymentFeedback
            mutation={update}
            retry={() => update.variables !== undefined && update.mutate(update.variables)}
          />
          {billing.benefits.includes('advanced_statistics') && <Stats />}
        </>
      )}
    </PaymentRead>
  );
}

function Stats() {
  const { c, locale } = useCopy();
  const query = useQuery({
    queryKey: ['payments', 'stats'],
    queryFn: payments.stats,
    retry: false,
  });
  const stats = query.data;
  return (
    <Card>
      <h2>{c.stats.title}</h2>
      <PaymentRead query={query}>
        {stats && (
          <dl className="payment-facts">
            <div>
              <dt>{c.stats.matches}</dt>
              <dd>{stats.ratedMatches.toLocaleString(locale)}</dd>
            </div>
            <div>
              <dt>{c.stats.entries}</dt>
              <dd>{stats.ratingEntries.toLocaleString(locale)}</dd>
            </div>
            {stats.highestCurrentRating !== null && (
              <div>
                <dt>{c.stats.rating}</dt>
                <dd>{stats.highestCurrentRating.toLocaleString(locale)}</dd>
              </div>
            )}
          </dl>
        )}
      </PaymentRead>
    </Card>
  );
}
