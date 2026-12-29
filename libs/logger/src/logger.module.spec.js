'use strict';
require('reflect-metadata');
const { NestFactory } = require('@nestjs/core');
const { WINSTON_MODULE_NEST_PROVIDER } = require('nest-winston');
const { LoggerModule } = require('./index');

describe('LoggerModule.forRoot', () => {
  let app;
  let lines;

  beforeEach(() => {
    lines = [];
    // winston Console transport는 process.stdout으로 쓴다.
    jest.spyOn(process.stdout, 'write').mockImplementation(chunk => {
      lines.push(String(chunk));
      return true;
    });
  });

  afterEach(async () => {
    await app?.close();
    jest.restoreAllMocks();
  });

  async function boot(appName) {
    app = await NestFactory.createApplicationContext(LoggerModule.forRoot({ appName }), {
      logger: false,
    });
    return app.get(WINSTON_MODULE_NEST_PROVIDER);
  }

  // winston은 스트림으로 쓰므로 한 틱 기다려야 출력이 잡힌다.
  const flush = () => new Promise(resolve => setTimeout(resolve, 50));

  it('주어진 appName을 로그 접두로 쓴다', async () => {
    const logger = await boot('connect-gnu-batch');
    logger.log('hello', 'Ctx');
    await flush();
    const output = lines.join('\n');
    expect(output).toContain('[connect-gnu-batch]');
    expect(output).toContain('hello');
  });

  it('appName이 다르면 접두도 다르다', async () => {
    const logger = await boot('connect-gnu');
    logger.log('hello', 'Ctx');
    await flush();
    const output = lines.join('\n');
    expect(output).toContain('[connect-gnu]');
    expect(output).not.toContain('connect-gnu-batch');
  });

  it('silly 레벨까지 출력한다(debug, verbose 포함)', async () => {
    const logger = await boot('connect-gnu');
    logger.debug('dbg-message', 'Ctx');
    logger.verbose('verb-message', 'Ctx');
    await flush();
    const output = lines.join('\n');
    expect(output).toContain('dbg-message');
    expect(output).toContain('verb-message');
  });
});
