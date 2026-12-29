import { z } from 'zod';

// 여기에 없는 키는 .env에 적어도 process.env에 들어가지 않는다
const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  // `PORT=`처럼 비어 있으면 0이 아니라 기본값을 쓴다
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
