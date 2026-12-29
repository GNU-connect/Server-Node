import { Injectable } from '@nestjs/common';
import { BatchJob } from '../batch-job.interface';
import { IShuttleClient } from './shuttle.client.interface';
import { ShuttleParser } from './shuttle.parser';
import { IShuttleRepository } from './shuttle.repository.interface';

@Injectable()
export class ShuttleJob implements BatchJob {
  readonly name = 'shuttle';

  constructor(
    private readonly client: IShuttleClient,
    private readonly parser: ShuttleParser,
    private readonly repository: IShuttleRepository,
  ) {}

  async run(): Promise<void> {
    const raw = await this.client.fetch();
    const page = this.parser.parse(raw);
    const collectedAt = new Date();

    await this.repository.save(
      page.timetables.map(({ routeName, timetable }) => ({
        routeName,
        timetable,
        updatedAt: page.updatedAt,
        lastSuccessAt: collectedAt,
      })),
    );
  }
}
