import { existsSync } from 'node:fs';
import { database } from '../src/index';
import { productionDefaults } from '@lamma/config';
import { seedGames } from './questions';
if (existsSync('../../.env')) process.loadEnvFile('../../.env');
const db = database();
try {
  await db.$transaction(seedGames);
  await db.featureFlag.createMany({
    data: Object.entries(productionDefaults).map(([key, enabled]) => ({ key, enabled })),
    skipDuplicates: true,
  });
} finally {
  await db.$disconnect();
}
