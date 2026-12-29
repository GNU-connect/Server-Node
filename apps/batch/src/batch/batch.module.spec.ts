import 'reflect-metadata';
import { Global, Module, Provider } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { BatchModule } from './batch.module';
import { BatchService } from './batch.service';
import { IHttpClient } from './http/http-client.interface';
import { FetchHttpClient } from './http/fetch-http.client';
import { AcademicCalendar } from './jobs/academic-calendar/academic-calendar.entity';
import { Cafeteria } from './jobs/cafeteria/cafeteria.entity';
import { NoticeCategory } from './jobs/notice/notice-category.entity';
import { ShuttleTimetable } from './jobs/shuttle/shuttle-timetable.entity';
import { ScrapeRun } from './scrape-run/scrape-run.entity';

// BatchModule을 import하는 순간 환경변수 검증이 실행되므로 막는다.
jest.mock('./config/env', () => ({ validate: (config: object) => config }));

/** DB 없이 BatchModule의 provider 연결만 확인한다. 추상 클래스 등록이 빠지면 여기서 실패한다. */
describe('BatchModule', () => {
  const stubs = [
    DataSource,
    ...[AcademicCalendar, Cafeteria, NoticeCategory, ShuttleTimetable, ScrapeRun].map(entity =>
      getRepositoryToken(entity),
    ),
  ].map(token => ({ provide: token, useValue: {} }));

  @Global()
  @Module({ providers: stubs, exports: stubs.map(stub => stub.provide) })
  class StubDatabaseModule {}

  @Module({
    imports: [StubDatabaseModule],
    providers: Reflect.getMetadata('providers', BatchModule) as Provider[],
  })
  class WiringModule {}

  it('모든 provider의 의존성이 해결된다', async () => {
    jest.spyOn(BatchService.prototype, 'onApplicationBootstrap').mockResolvedValue(undefined);

    const app = await NestFactory.createApplicationContext(WiringModule, {
      logger: false,
      abortOnError: false,
    });

    expect(app.get(IHttpClient)).toBeInstanceOf(FetchHttpClient);
    await app.close();
  });
});
