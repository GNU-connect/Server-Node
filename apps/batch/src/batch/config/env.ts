import { z } from 'zod';

const schema = z.object({
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive(),
  DB_USERNAME: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  DB_DATABASE: z.string().min(1),
});

export type Env = z.infer<typeof schema>;
export const validate = (config: Record<string, unknown>) => schema.parse(config);
