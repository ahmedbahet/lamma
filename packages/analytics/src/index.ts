import { pageView, gameMetric } from '@lamma/event-contracts';
type PageView = ReturnType<typeof pageView.parse>;
type Metric = ReturnType<typeof gameMetric.parse>;
export function track<T>(event: PageView, send: (event: PageView) => T): T;
export function track<T>(event: Metric, send: (event: Metric) => T): T;
export function track<T>(
  event: PageView | Metric,
  send: ((event: PageView) => T) | ((event: Metric) => T),
): T {
  if ('name' in event) return (send as (event: Metric) => T)(gameMetric.parse(event));
  return (send as (event: PageView) => T)(pageView.parse(event));
}
