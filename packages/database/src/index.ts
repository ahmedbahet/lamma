import { PrismaClient } from './generated/client';
import { PrismaPg } from '@prisma/adapter-pg';
export function database(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL required');
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, connectionTimeoutMillis: 5000 }),
  });
}
