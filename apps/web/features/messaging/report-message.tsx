'use client';

import { useMutation } from '@tanstack/react-query';
import { chats } from '@lamma/api-client';
import { Button, Toast } from '@lamma/ui';
import { messageReport, messageReportReason, type MessageReportInput } from '@lamma/validation';
import { ChatFeedback, useChatCopy } from './common';

export function ReportMessage({
  chatId,
  messageId,
  disabled,
}: {
  chatId: string;
  messageId: string;
  disabled: boolean;
}) {
  const c = useChatCopy();
  const report = useMutation({
    mutationFn: (input: MessageReportInput) => chats.report(chatId, messageId, input),
  });
  if (report.isSuccess) return <Toast>{c.reportSent}</Toast>;
  return (
    <details>
      <summary>{c.report}</summary>
      <form
        className="chat-layout"
        onSubmit={(event) => {
          event.preventDefault();
          const input = messageReport.safeParse({
            reason: new FormData(event.currentTarget).get('reason'),
          });
          if (input.success && !disabled) report.mutate(input.data);
        }}
      >
        <label className="chat-row">
          {c.reportReason}
          <select name="reason" required defaultValue="">
            <option value="" disabled>
              {c.reportReason}
            </option>
            {messageReportReason.options.map((reason) => (
              <option key={reason} value={reason}>
                {c[reason]}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" disabled={disabled || report.isPending}>
          {c.report}
        </Button>
      </form>
      <ChatFeedback
        failure={report.error}
        retry={() => {
          if (!disabled && report.variables) report.mutate(report.variables);
        }}
      />
    </details>
  );
}
