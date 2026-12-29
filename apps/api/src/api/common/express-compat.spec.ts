import { Controller, Get, INestApplication, Query, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Type } from 'class-transformer';
import { IsInt, IsOptional } from 'class-validator';
import * as request from 'supertest';

class SampleQueryDto {
  @Type(() => Number)
  @IsInt()
  campusId: number;

  @IsOptional()
  keyword?: string;
}

@Controller('compat')
class CompatController {
  @Get('query')
  query(@Query() query: SampleQueryDto) {
    return { campusId: query.campusId, type: typeof query.campusId, keyword: query.keyword };
  }
}

describe('Express 호환 (쿼리 파싱)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [CompatController] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(() => app.close());

  it('스칼라 쿼리가 DTO에서 숫자로 변환된다', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/compat/query')
      .query({ campusId: 3, keyword: '학식' })
      .expect(200);

    expect(res.body).toEqual({ campusId: 3, type: 'number', keyword: '학식' });
  });

  it('숫자가 아닌 값은 400이다', async () => {
    await request(app.getHttpServer()).get('/api/compat/query?campusId=abc').expect(400);
  });

  it('필수 쿼리가 없으면 400이다', async () => {
    await request(app.getHttpServer()).get('/api/compat/query').expect(400);
  });
});
