import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ShuttleTimetable } from 'src/api/public/shuttles/domain/entities/shuttle-timetable.entity';
import { IShuttleTimetableRepository } from 'src/api/public/shuttles/infrastructure/shuttle-timetable.repository.interface';

@Injectable()
export class ShuttleTimetableRepository implements IShuttleTimetableRepository {
  constructor(
    @InjectRepository(ShuttleTimetable)
    private readonly shuttleTimetableRepository: Repository<ShuttleTimetable>,
  ) {}

  findAll(): Promise<ShuttleTimetable[]> {
    return this.shuttleTimetableRepository.find();
  }

  findByRouteName(routeName: string): Promise<ShuttleTimetable | null> {
    return this.shuttleTimetableRepository.findOneBy({ routeName });
  }
}
