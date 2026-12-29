import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.preprocess(value => value || undefined, z.coerce.number().int().positive().default(3000)),
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive(),
  DB_USERNAME: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  DB_DATABASE: z.string().min(1),
  SENTRY_NODE_DSN: z.string().optional(),
});

export type Env = z.infer<typeof schema>;
export const validate = (config: Record<string, unknown>) => schema.parse(config);
