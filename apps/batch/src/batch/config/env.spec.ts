import { validate } from './env';

describe('batch 환경변수 검증', () => {
  const db = {
    DB_HOST: '127.0.0.1',
    DB_PORT: '54322',
    DB_USERNAME: 'postgres',
    DB_PASSWORD: 'postgres',
    DB_DATABASE: 'postgres',
  };

  it('DB 포트를 숫자로 바꾼다', () => {
    expect(validate(db).DB_PORT).toBe(54322);
  });

  it.each(Object.keys(db))('%s가 없으면 실패한다', key => {
    expect(() => validate({ ...db, [key]: undefined })).toThrow(key);
  });

  it.each(Object.keys(db))('%s가 빈 값이면 실패한다', key => {
    expect(() => validate({ ...db, [key]: '' })).toThrow(key);
  });
});
