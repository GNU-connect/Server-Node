import type { ShuttleTimetable } from './shuttle-timetable.entity';

export type ShuttleTimetableUpsert = Omit<ShuttleTimetable, 'id'>;

export abstract class IShuttleRepository {
  abstract save(shuttles: ShuttleTimetableUpsert[]): Promise<void>;
}
