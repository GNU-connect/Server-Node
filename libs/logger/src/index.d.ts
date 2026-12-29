import { DynamicModule } from '@nestjs/common';

export interface LoggerModuleOptions {
  /** 로그 접두에 쓰이는 앱 이름 (예: 'connect-gnu') */
  appName: string;
}

export declare class LoggerModule {
  static forRoot(options: LoggerModuleOptions): DynamicModule;
}
