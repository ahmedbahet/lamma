import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
it('limits CI to pull requests and main pushes and runs every required check', () => {
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8').replaceAll('\r', '');
  expect(workflow.split('on:\n', 2)[1]?.split('permissions:', 1)[0]).toBe(
    '  pull_request:\n  push:\n    branches: [main]\n',
  );
  for (const script of [
    'lint',
    'typecheck',
    'test',
    'test:integration',
    'test:health',
    'test:e2e',
    'build',
  ]) {
    expect(workflow).toContain('run: pnpm ' + script + '\n');
  }
});
