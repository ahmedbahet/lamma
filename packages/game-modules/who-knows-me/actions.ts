import { z } from 'zod';
import { answer } from '../egyptian-trivia/actions';
export const action = z.union([answer, z.strictObject({ skip: z.literal(true) })]);
