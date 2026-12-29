'use strict';
const { utilities, WinstonModule } = require('nest-winston');
const winston = require('winston');

/**
 * 앱 공통 로거. 동적 모듈이라 @Module 데코레이터가 필요 없고, 따라서 빌드 단계도 필요 없다.
 * 레벨은 환경과 관계없이 silly다(기존 두 앱의 동작 그대로).
 */
class LoggerModule {
  static forRoot({ appName }) {
    return {
      module: LoggerModule,
      imports: [
        WinstonModule.forRoot({
          transports: [
            new winston.transports.Console({
              level: 'silly',
              format: winston.format.combine(
                winston.format.timestamp(),
                utilities.format.nestLike(appName, { prettyPrint: true }),
              ),
            }),
          ],
        }),
      ],
    };
  }
}

module.exports = { LoggerModule };
