import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ShuttleTimetable } from './shuttle-timetable.entity';
import { IShuttleRepository, ShuttleTimetableUpsert } from './shuttle.repository.interface';

@Injectable()
export class ShuttleRepository implements IShuttleRepository {
  constructor(
    @InjectRepository(ShuttleTimetable)
    private readonly repository: Repository<ShuttleTimetable>,
  ) {}

  async save(shuttles: ShuttleTimetableUpsert[]): Promise<void> {
    await this.repository.upsert(shuttles, ['routeName']);
  }
}
