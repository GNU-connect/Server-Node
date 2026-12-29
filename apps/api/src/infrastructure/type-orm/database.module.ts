import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import * as path from 'path';
import { Env } from '../../config/env';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService<Env, true>) => ({
        type: 'postgres',
        host: configService.get('DB_HOST', { infer: true }),
        port: configService.get('DB_PORT', { infer: true }),
        username: configService.get('DB_USERNAME', { infer: true }),
        password: configService.get('DB_PASSWORD', { infer: true }),
        database: configService.get('DB_DATABASE', { infer: true }),
        synchronize: false,
        entities: [path.join(__dirname, '../../**/*.entity{.ts,.js}')],
        logging:
          configService.get('NODE_ENV', { infer: true }) === 'production'
            ? ['error', 'warn']
            : 'all',
        logger: 'advanced-console',
        maxQueryExecutionTime: 1000, // 롱 쿼리 로그 출력 시간
        retryAttempts: 5,
        retryDelay: 1000,
        extra: {
          max: 10, // 최대 커넥션 수 (default: 10)
          min: 1, // 최소 커넥션 수 (default: 0)
          connectionTimeoutMillis: 3000, // 커넥션 타임아웃 시간 (default: 0ms, 무제한)
          idleTimeoutMillis: 30000, // 유휴 커넥션 유지 시간 (default: 10000ms)
          query_timeout: 2000, // 쿼리 타임아웃 시간 (default: 0ms, 무제한)
          statement_timeout: 1800, // 스테이트먼트 타임아웃 시간 (default: 0ms, 무제한)
        },
      }),
    }),
  ],
  controllers: [],
  providers: [],
})
export class DatabaseModule {}
