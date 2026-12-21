import {
  supportAttachmentLink, gameId, supportCreate, supportCreated, supportCursor, supportDetail, supportList, supportReply,
  moderationAppealInput, moderationDone, myModerationDecisionsView,
  suspendedAppealInput, suspendedDecisionQuery,
  type SupportCreate, type SupportReply, type ModerationAppealInput,
} from '@lamma/validation';
import { call } from './profiles';

function cursorQuery(cursor?: string) {
  const value = supportCursor.parse({ cursor }).cursor;
  return value ? '?cursor=' + encodeURIComponent(value) : '';
}

export const support = {
  tickets: (cursor?: string) => call('support/tickets' + cursorQuery(cursor), supportList),
  create: (input: SupportCreate) => call('support/tickets', supportCreated, supportCreate.parse(input)),
  ticket: (id: string, cursor?: string) => call('support/tickets/' + gameId.parse(id) + cursorQuery(cursor), supportDetail),
  reply: (id: string, input: SupportReply) => call('support/tickets/' + gameId.parse(id), supportCreated, supportReply.parse(input)),
  attachment: (id: string, asset: string) => call(
    'support/tickets/' + gameId.parse(id) + '/attachments/' + gameId.parse(asset) + '/link', supportAttachmentLink,
  ),
  decisions: (cursor?: string) => call('moderation/decisions' + cursorQuery(cursor), myModerationDecisionsView),
  appeal: (id: string, input: ModerationAppealInput) =>
    call('moderation/decisions/' + gameId.parse(id) + '/appeal', moderationDone, moderationAppealInput.parse(input)),
  suspendedDecisions: (phone: string, password: string, cursor?: string) =>
    call('moderation/decisions/suspended', myModerationDecisionsView, suspendedDecisionQuery.parse({ phone, password, cursor })),
  suspendedAppeal: (id: string, phone: string, password: string, appeal: ModerationAppealInput) =>
    call('moderation/decisions/' + gameId.parse(id) + '/suspended-appeal', moderationDone,
      suspendedAppealInput.parse({ phone, password, appeal })),
};
