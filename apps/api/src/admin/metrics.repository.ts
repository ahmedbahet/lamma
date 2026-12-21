import type { Transaction } from '@lamma/database';
import type { StaffRows } from '@lamma/validation';
export async function dashboard(tx: Transaction): Promise<StaffRows> {
  await tx.$executeRaw`INSERT INTO staff_metrics(day,metrics) SELECT current_date,metrics FROM staff_metric_source WHERE NOT EXISTS (SELECT 1 FROM staff_metrics WHERE day=current_date AND computed_at>now()-interval '5 minutes') ON CONFLICT(day) DO UPDATE SET metrics=excluded.metrics,computed_at=now()`;
  const [row] = await tx.$queryRaw<
    { metrics: Record<string, number | null> }[]
  >`SELECT metrics FROM staff_metrics WHERE day=current_date`;
  return Object.entries(row?.metrics ?? {}).map(([key, value]) => ({ key, value: value ?? '—' }));
}
