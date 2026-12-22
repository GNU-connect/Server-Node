import { ShuttleTimetable } from 'src/api/public/shuttles/domain/entities/shuttle-timetable.entity';

export abstract class IShuttleTimetableRepository {
  abstract findAll(): Promise<ShuttleTimetable[]>;

  abstract findByRouteName(routeName: string): Promise<ShuttleTimetable | null>;
}
