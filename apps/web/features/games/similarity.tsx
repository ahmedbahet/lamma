'use client';
import { useContext, useState } from 'react';
import { gameCopy, load } from '@lamma/localization';
import { Button } from '@lamma/ui';
import { LocaleContext } from '../shell';

export function SimilaritySummary({
  summary,
  shareAllowed = false,
}: {
  summary: { matched: number; different: number; declined: number };
  shareAllowed?: boolean;
}) {
  const locale = useContext(LocaleContext);
  const c = gameCopy[locale];
  const { t } = load(locale);
  const [status, setStatus] = useState('');
  const lines = [
    `${c.sameAnswers} ${summary.matched}`,
    `${c.differentAnswers} ${summary.different}`,
    `${c.skippedQuestions} ${summary.declined}`,
  ];
  return (
    <>
      <h3>{c.compatibilitySummary}</h3>
      <ul>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {shareAllowed && (
        <Button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText([c.compatibilitySummary, ...lines].join('\n'));
              setStatus(c.copied);
            } catch {
              setStatus(t('error'));
            }
          }}
        >
          {c.copySummary}
        </Button>
      )}
      <p role="status">{status}</p>
    </>
  );
}
