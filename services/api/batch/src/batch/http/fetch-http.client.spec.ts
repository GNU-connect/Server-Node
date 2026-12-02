import { Logger } from '@nestjs/common';
import { FetchHttpClient } from './fetch-http.client';
import { HttpRequestError } from './error/http-request.error';

describe('FetchHttpClient', () => {
  let client: FetchHttpClient;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    client = new FetchHttpClient();
    fetchMock = jest.fn();
    global.fetch = fetchMock;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('재시도가 결정되면 warn 로그를 남긴다', async () => {
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    fetchMock
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce(new Response('ok', { status: 200 }));

    await client.getText('https://example.com', {
      retry: { retries: 1, retryDelayMs: 0 },
    });

    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('1/2번째 시도'),
    );
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('network down'),
    );
  });

  it('재시도할 때마다 시도 횟수가 증가한 warn 로그를 남긴다', async () => {
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    fetchMock
      .mockRejectedValueOnce(new Error('first failure'))
      .mockRejectedValueOnce(new Error('second failure'))
      .mockResolvedValueOnce(new Response('ok', { status: 200 }));

    await client.getText('https://example.com', {
      retry: { retries: 2, retryDelayMs: 0 },
    });

    expect(warnSpy).toHaveBeenCalledTimes(2);
    expect(warnSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('1/3번째 시도'),
    );
    expect(warnSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('2/3번째 시도'),
    );
  });

  it('마지막 시도가 실패해 재시도 없이 종료될 때는 warn 로그를 남기지 않는다', async () => {
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    fetchMock.mockRejectedValueOnce(new Error('network down'));

    await expect(
      client.request('https://example.com', {
        retry: { retries: 0, retryDelayMs: 0 },
      }),
    ).rejects.toThrow(HttpRequestError);

    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('재시도 불가능한 에러는 warn 로그 없이 즉시 실패한다', async () => {
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    fetchMock.mockResolvedValueOnce(new Response('not found', { status: 404 }));

    await expect(
      client.request('https://example.com', {
        retry: { retries: 3, retryDelayMs: 0 },
      }),
    ).rejects.toThrow(HttpRequestError);

    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('성공 응답은 재시도 없이 반환한다', async () => {
    fetchMock.mockResolvedValueOnce(new Response('ok', { status: 200 }));

    const response = await client.request('https://example.com', {
      retry: { retryDelayMs: 0 },
    });

    await expect(response.text()).resolves.toBe('ok');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('네트워크 오류가 발생하면 재시도한다', async () => {
    fetchMock
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce(new Response('ok', { status: 200 }));

    const text = await client.getText('https://example.com', {
      retry: { retries: 1, retryDelayMs: 0 },
    });

    expect(text).toBe('ok');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('500 응답은 재시도한다', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('error', { status: 500 }))
      .mockResolvedValueOnce(new Response('ok', { status: 200 }));

    const text = await client.getText('https://example.com', {
      retry: { retries: 1, retryDelayMs: 0 },
    });

    expect(text).toBe('ok');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('429 응답은 재시도한다', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('rate limited', { status: 429 }))
      .mockResolvedValueOnce(new Response('ok', { status: 200 }));

    const text = await client.getText('https://example.com', {
      retry: { retries: 1, retryDelayMs: 0 },
    });

    expect(text).toBe('ok');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('getText는 본문을 읽다 연결이 끊겨도(terminated) 재시도한다', async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const brokenBody = {
      ok: true,
      status: 200,
      text: jest.fn().mockRejectedValue(new TypeError('terminated')),
    } as unknown as Response;
    fetchMock
      .mockResolvedValueOnce(brokenBody)
      .mockResolvedValueOnce(new Response('ok', { status: 200 }));

    const text = await client.getText('https://example.com', {
      retry: { retries: 1, retryDelayMs: 0 },
    });

    expect(text).toBe('ok');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('getText의 본문 읽기가 재시도 횟수를 넘어 계속 실패하면 오류로 종료한다', async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const brokenBody = () =>
      ({
        ok: true,
        status: 200,
        text: jest.fn().mockRejectedValue(new TypeError('terminated')),
      }) as unknown as Response;
    fetchMock
      .mockResolvedValueOnce(brokenBody())
      .mockResolvedValueOnce(brokenBody());

    await expect(
      client.getText('https://example.com', {
        retry: { retries: 1, retryDelayMs: 0 },
      }),
    ).rejects.toThrow('terminated');

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('getText의 타임아웃은 본문을 읽는 동안에도 적용된다', async () => {
    fetchMock.mockImplementation(
      (_url: string, init: { signal: AbortSignal }) =>
        Promise.resolve({
          ok: true,
          status: 200,
          text: () =>
            new Promise((_resolve, reject) => {
              init.signal.addEventListener('abort', () =>
                reject(new Error('aborted')),
              );
            }),
        } as unknown as Response),
    );

    await expect(
      client.getText('https://example.com', {
        retry: { retries: 0, timeoutMs: 20 },
      }),
    ).rejects.toThrow('aborted');
  });

  it('호출자가 취소한 요청은 본문을 읽다 실패해도 재시도하지 않는다', async () => {
    const callerAbort = new AbortController();
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: jest.fn().mockImplementation(() => {
        callerAbort.abort();
        return Promise.reject(new Error('aborted by caller'));
      }),
    });

    await expect(
      client.getText('https://example.com', {
        signal: callerAbort.signal,
        retry: { retries: 3, retryDelayMs: 0 },
      }),
    ).rejects.toThrow('aborted by caller');

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('404 응답은 재시도하지 않는다', async () => {
    fetchMock.mockResolvedValueOnce(new Response('not found', { status: 404 }));

    await expect(
      client.request('https://example.com', {
        retry: { retries: 3, retryDelayMs: 0 },
      }),
    ).rejects.toThrow(HttpRequestError);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
