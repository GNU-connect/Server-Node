import { z } from 'zod';

// 여기에 없는 키는 .env에 적어도 process.env에 들어가지 않는다
const schema = z.object({
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive(),
  DB_USERNAME: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  DB_DATABASE: z.string().min(1),
});

export type Env = z.infer<typeof schema>;
export const validate = (config: Record<string, unknown>) => schema.parse(config);
