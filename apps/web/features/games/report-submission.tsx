import { useState } from 'react';
import { chatCopy, gameCopy } from '@lamma/localization';
import { reportReason, type VisibleSubmission } from '@lamma/validation';
import { Button } from '@lamma/ui';

export function ReportSubmission({ locale, submission, disabled, send }: {
  locale: keyof typeof gameCopy; submission: VisibleSubmission; disabled: boolean;
  send: (submission: VisibleSubmission, reason: (typeof reportReason.options)[number]) => void;
}) {
  const [reason, setReason] = useState<(typeof reportReason.options)[number]>('other');
  const c = chatCopy[locale];
  return <details><summary className="flex min-h-11 items-center">{gameCopy[locale].reportSubmission}</summary>
    <form onSubmit={(event) => { event.preventDefault(); if (!disabled) send(submission, reason); }}>
      <label>{c.reportReason}<select className="min-h-11" value={reason} onChange={(event) => setReason(reportReason.parse(event.target.value))}>
        {reportReason.options.map((value) => <option key={value} value={value}>{c[value]}</option>)}
      </select></label>
      <Button type="submit" disabled={disabled}>{gameCopy[locale].reportSubmission}</Button>
    </form>
  </details>;
}
