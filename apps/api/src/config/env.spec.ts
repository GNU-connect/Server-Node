import { validate } from './env';

describe('api 환경변수 검증', () => {
  const db = {
    DB_HOST: '127.0.0.1',
    DB_PORT: '54322',
    DB_USERNAME: 'postgres',
    DB_PASSWORD: 'postgres',
    DB_DATABASE: 'postgres',
  };

  it('포트를 숫자로 바꾸고 기본값을 채운다', () => {
    expect(validate(db)).toMatchObject({ NODE_ENV: 'development', PORT: 3000, DB_PORT: 54322 });
  });

  it('PORT가 빈 값이면 기본 포트를 쓴다', () => {
    expect(validate({ ...db, PORT: '' }).PORT).toBe(3000);
  });

  it('SENTRY_NODE_DSN을 결과에 남긴다', () => {
    expect(validate({ ...db, SENTRY_NODE_DSN: 'dsn' }).SENTRY_NODE_DSN).toBe('dsn');
  });

  it.each(Object.keys(db))('%s가 없으면 실패한다', key => {
    expect(() => validate({ ...db, [key]: undefined })).toThrow(key);
  });

  it.each(Object.keys(db))('%s가 빈 값이면 실패한다', key => {
    expect(() => validate({ ...db, [key]: '' })).toThrow(key);
  });
});
