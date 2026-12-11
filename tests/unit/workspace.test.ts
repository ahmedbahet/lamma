import { expect, it } from 'vitest';
import manifest from '../../package.json';
import config from '../../tsconfig.base.json';
it('keeps the development and verification commands available under strict TypeScript', () => {
  expect(config.compilerOptions.strict).toBe(true);
  for (const command of [
    'dev',
    'lint',
    'typecheck',
    'build',
    'test',
    'test:integration',
    'test:e2e',
    'db:generate',
    'db:migrate',
    'db:seed',
  ])
    expect(manifest.scripts).toHaveProperty(command);
});
