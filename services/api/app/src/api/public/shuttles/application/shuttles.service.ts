import { Injectable, NotFoundException } from '@nestjs/common';
import { ShuttleRouteListResult } from 'src/api/public/shuttles/application/dtos/results/shuttle-route-list-result.dto';
import { ShuttleTimetableResult } from 'src/api/public/shuttles/application/dtos/results/shuttle-timetable-result.dto';
import { IShuttleTimetableRepository } from 'src/api/public/shuttles/infrastructure/shuttle-timetable.repository.interface';

@Injectable()
export class ShuttlesService {
  constructor(private readonly shuttleTimetableRepository: IShuttleTimetableRepository) {}

  public async getRoutes(): Promise<ShuttleRouteListResult> {
    const routes = await this.shuttleTimetableRepository.findAll();
    return {
      routes: routes.map(route => ({
        routeName: route.routeName,
        updatedAt: route.updatedAt,
      })),
    };
  }

  public async getTimetable(routeName: string): Promise<ShuttleTimetableResult> {
    const record = await this.shuttleTimetableRepository.findByRouteName(routeName);

    if (!record) {
      throw new NotFoundException(`'${routeName}' 노선의 시간표를 찾을 수 없습니다.`);
    }

    return {
      routeName: record.routeName,
      timetable: record.timetable as Record<string, string[]>,
      updatedAt: record.updatedAt,
    };
  }
}
