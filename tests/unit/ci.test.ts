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

it('runs all three browser shards sequentially before the build', () => {
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8').replaceAll('\r', '');
  const shards = [...workflow.matchAll(/- run: pnpm test:e2e\n +env:\n +LAMMA_E2E_SHARD: '(\d+)'/g)];
  expect(shards.map((match) => match[1])).toEqual(['1', '2', '3']);
  expect(workflow).toContain("LAMMA_E2E_SHARD: '1'\n        id: first_browser_shard");
  expect(workflow.match(/if: .*?!cancelled\(\).*steps\.first_browser_shard\.outcome == 'failure'/g)).toHaveLength(2);
  expect(workflow).not.toContain('continue-on-error: true');
  expect(workflow.indexOf('run: pnpm build')).toBeGreaterThan(workflow.lastIndexOf('run: pnpm test:e2e'));
});

it('installs the pinned package manager before resolving workspace dependencies', () => {
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
  expect(workflow).toContain('package-manager-cache: false');
  expect(workflow).toMatch(
    /npm install --global .*packageManager[\s\S]+pnpm install --frozen-lockfile/,
  );
});

it('gates private promotion on the exact main revision and staging checks', () => {
  const workflow = readFileSync('.github/workflows/release.yml', 'utf8').replaceAll('\r', '');
  expect(workflow).toContain('on:\n  workflow_dispatch:\n');
  expect(workflow).toContain('branch=main&event=push&head_sha=$GITHUB_SHA');
  expect(workflow).toContain('test "$result" = success');
  expect(workflow).toMatch(/package:[\s\S]+needs: verify/);
  expect(workflow).toMatch(/staging:[\s\S]+needs: package[\s\S]+playwright test/);
  expect(workflow).toMatch(/production:\n {4}needs: \[package, staging\][\s\S]+environment: production/);
});
