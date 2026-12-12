import { z } from 'zod';
export const pageQuery = z.strictObject({
  cursor: z.uuidv7().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type PageQuery = z.infer<typeof pageQuery>;
export const paginated = <T extends z.ZodType>(item: T) =>
  z.strictObject({ items: z.array(item), nextCursor: z.uuidv7().nullable() });
export const pageParameters = [
  { name: 'cursor', in: 'query', required: false, schema: z.toJSONSchema(z.uuidv7()) },
  {
    name: 'limit',
    in: 'query',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: 50, default: 20 },
  },
];
