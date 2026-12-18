import {
  chatDetail,
  chatDone,
  chatId,
  chatKey,
  chatList,
  chatListQuery,
  chatPreferenceIntent,
  chatReceipt,
  createGroupChat,
  groupChatIntent,
  messageAck,
  messageIntent,
  messagePage,
  messagePageQuery,
  messageRequestIntent,
  messageSend,
  coinPurchase,
  type CoinPurchase,
  invitationRoom,
  forwardMessage,
  chatSearchPage,
  chatSearchQuery,
  messageReport,
  type MessageReportInput,
  openDirectChat,
  type ChatListQuery,
  type ChatPreferenceIntent,
  type ChatReceipt,
  type CreateGroupChat,
  type GroupChatIntent,
  type MessageIntent,
  type MessagePageQuery,
  type MessageRequestIntent,
  type MessageSend,
  type OpenDirectChat,
} from '@lamma/validation';
import { call } from './profiles';

const path = (id: string) => 'chats/' + chatId.parse(id);
const query = (values: object) =>
  new URLSearchParams(
    Object.entries(values).flatMap(([key, value]) =>
      value === undefined ? [] : [[key, String(value)]],
    ),
  ).toString();

export const chats = {
  list: (input: Partial<ChatListQuery>) =>
    call('chats?' + query(chatListQuery.parse(input)), chatList),
  detail: (id: string) => call(path(id), chatDetail),
  messages: (id: string, input: Partial<MessagePageQuery> = {}) =>
    call(path(id) + '/messages?' + query(messagePageQuery.parse(input)), messagePage),
  send: (id: string, input: MessageSend) =>
    call(path(id) + '/messages', messageAck, messageSend.parse(input)),
  sendGift: (id: string, input: CoinPurchase) =>
    call(path(id) + '/gifts', messageAck, coinPurchase.parse(input)),
  joinInvitation: (id: string, messageId: string) =>
    call(path(id) + '/messages/' + chatId.parse(messageId) + '/join', invitationRoom, {}),
  report: (id: string, messageId: string, input: MessageReportInput) =>
    call(
      path(id) + '/messages/' + chatId.parse(messageId) + '/report',
      chatDone,
      messageReport.parse(input),
    ),
  searchHistory: (id: string, input: { query: string; before?: number }) =>
    call(path(id) + '/search', chatSearchPage, chatSearchQuery.parse(input)),
  forward: (id: string, messageId: string, input: { destinationId: string; clientId: string }) =>
    call(
      path(id) + '/messages/' + chatId.parse(messageId) + '/forward',
      messageAck,
      forwardMessage.parse(input),
    ),
  open: (input: OpenDirectChat) => call('chats/direct', chatKey, openDirectChat.parse(input)),
  create: (input: CreateGroupChat) => call('chats/groups', chatKey, createGroupChat.parse(input)),
  group: (id: string, input: GroupChatIntent) =>
    call(path(id) + '/group', chatDone, groupChatIntent.parse(input)),
  request: (id: string, input: MessageRequestIntent) =>
    call(path(id) + '/request', chatDone, messageRequestIntent.parse(input)),
  change: (id: string, messageId: string, input: MessageIntent) =>
    call(path(id) + '/messages/' + chatId.parse(messageId), chatDone, messageIntent.parse(input)),
  preferences: (id: string, input: ChatPreferenceIntent) =>
    call(path(id) + '/preferences', chatDone, chatPreferenceIntent.parse(input)),
  acknowledge: (id: string, input: ChatReceipt) =>
    call(path(id) + '/receipts', chatDone, chatReceipt.parse(input)),
};
