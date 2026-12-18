import { featureEnabled } from '@lamma/config';
import { paymentOrderId } from '@lamma/validation';
import { PaymentsPage } from '../../../features/payments/page';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const { order } = await searchParams;
  return (
    <PaymentsPage
      screen="orders"
      enabled={featureEnabled('payments')}
      orderId={paymentOrderId.safeParse(order).data}
    />
  );
}
