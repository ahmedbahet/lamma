import { featureEnabled } from '@lamma/config';
import { paymentOrderId, paymentProduct } from '@lamma/validation';
import { PaymentsPage } from '../../../features/payments/page';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ product?: string; mockOrder?: string }>;
}) {
  const query = await searchParams;
  return (
    <PaymentsPage
      screen="checkout"
      enabled={featureEnabled('payments')}
      product={paymentProduct.safeParse(query.product).data}
      orderId={paymentOrderId.safeParse(query.mockOrder).data}
    />
  );
}
