import { pageView } from '@lamma/event-contracts';
type PageView = ReturnType<typeof pageView.parse>;
export function track(event: PageView, send: (event: PageView) => void) {
  send(pageView.parse(event));
}
