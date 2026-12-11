import { inbox, syncPage, noticeIntent, noticeResult, type NoticeIntent } from '@lamma/validation';
import { call } from './profiles';
export const notices = {
  list: (cursor?: string) =>
    call('notifications' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''), inbox),
  update: (data: NoticeIntent) => call('notifications', noticeResult, noticeIntent.parse(data)),
  sync: (since: number) => call('realtime/sync?since=' + since, syncPage),
};
