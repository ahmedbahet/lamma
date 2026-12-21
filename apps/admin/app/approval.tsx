import { staffApproval, type Approval } from '@lamma/validation';
import { staffRoles } from '@lamma/permissions';
import { staffLabels } from '@lamma/localization';
import { staffRows } from '@lamma/validation';
import { staffRequest } from '@lamma/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
export function ApprovalForm({
  locale,
  section,
  reviewId,
}: {
  locale: string;
  section: string;
  reviewId?: string;
}) {
  const client = useQueryClient();
  const t = (k: string) => staffLabels[k]?.[locale === 'en' ? 1 : 0] ?? k;
  const mutation = useMutation({
    mutationFn: async (input: Approval) => {
      const rows = await staffRequest('approval', staffRows, staffApproval.parse(input));
      if (rows.length) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(
          new Blob([JSON.stringify(rows)], { type: 'application/json' }),
        );
        a.download = 'account-status.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['staff'] }),
  });
  return (
    <>
      {reviewId ? (
        <button
          disabled={mutation.isPending}
          onClick={() => {
            if (window.confirm(t('confirm'))) mutation.mutate({ id: reviewId });
          }}
        >
          {t('review')}
        </button>
      ) : (
        <>
          {section === 'staff' && (
            <button
              disabled={mutation.isPending}
              onClick={() => mutation.mutate({ id: uuid(), proposal: { op: 'export' } })}
            >
              {t('export')}
            </button>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                target = String(f.get('target'));
              mutation.mutate({
                id: uuid(),
                proposal:
                  section === 'staff'
                    ? { op: 'role', target, role: f.get('role') as (typeof staffRoles)[number] }
                    : { op: 'adjust', target, amount: Number(f.get('amount')) },
              });
            }}
          >
            <label>
              {t('target')}
              <input name="target" required />
            </label>
            {section === 'staff' ? (
              <select aria-label={t('role')} name="role">
                {staffRoles.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            ) : (
              <label>
                {t('adjust')}
                <input type="number" name="amount" required />
              </label>
            )}
            <button disabled={mutation.isPending} type="submit">
              {t('submit')}
            </button>
          </form>
        </>
      )}
      {mutation.isError && <p role="alert">{t('failed')}</p>}
      {mutation.isSuccess && <p role="status">{t('submitted')}</p>}
    </>
  );
}
function uuid() {
  const id = crypto.randomUUID();
  const timestamp = Date.now().toString(16).padStart(12, '0');
  return timestamp.slice(0, 8) + '-' + timestamp.slice(8) + '-7' + id.slice(15);
}
