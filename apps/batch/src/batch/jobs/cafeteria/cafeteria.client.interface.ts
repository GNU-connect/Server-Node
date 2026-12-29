import type { Cafeteria } from './cafeteria.entity';

export abstract class ICafeteriaClient {
  abstract fetch(
    cafeteria: Pick<Cafeteria, 'type' | 'restSeq' | 'mi' | 'schSysId'>,
  ): Promise<string>;
}
