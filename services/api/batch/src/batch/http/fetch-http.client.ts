import { Injectable, Logger } from '@nestjs/common';
import {
  HttpClient,
  HttpRequestOptions,
  RetryOptions,
} from './http-client.interface';
import { delay } from '../utils/delay';
import { HttpRequestError } from './error/http-request.error';

const DEFAULT_RETRIES = 3;
const DEFAULT_RETRY_DELAY_MS = 1000;
const DEFAULT_TIMEOUT_MS = 10000;
const DEFAULT_RETRY_ON_STATUSES = [429, 500, 502, 503, 504];

@Injectable()
export class FetchHttpClient implements HttpClient {
  private readonly logger = new Logger(FetchHttpClient.name);

  /** 응답 헤더까지만 재시도한다. 본문은 호출한 쪽에서 읽으므로 본문 읽기 실패는 재시도하지 않는다. */
  async request(
    url: string,
    options: HttpRequestOptions = {},
  ): Promise<Response> {
    return this.execute(url, options, (response) => Promise.resolve(response));
  }

  /** 본문까지 읽어 반환한다. 본문을 읽다 연결이 끊겨도 재시도하고, 타임아웃도 본문 읽기까지 적용한다. */
  async getText(
    url: string,
    options: HttpRequestOptions = {},
  ): Promise<string> {
    return this.execute(url, options, (response) => response.text());
  }

  private async execute<T>(
    url: string,
    options: HttpRequestOptions,
    read: (response: Response) => Promise<T>,
  ): Promise<T> {
    const retryOptions = this.getRetryOptions(options.retry);
    let lastError: unknown;

    for (let attempt = 0; attempt <= retryOptions.retries; attempt += 1) {
      try {
        return await this.attempt(url, options, retryOptions.timeoutMs, read);
      } catch (error) {
        lastError = error;

        // 호출자가 직접 취소한 요청은 재시도하지 않는다. 내부 타임아웃은 외부 signal과 무관하므로 그대로 재시도한다.
        if (
          options.signal?.aborted ||
          !this.shouldRetry(error, retryOptions) ||
          attempt === retryOptions.retries
        ) {
          throw this.toHttpRequestError(error);
        }
      }

      this.logger.warn(
        `${url} 요청 실패 (${attempt + 1}/${retryOptions.retries + 1}번째 시도), ${retryOptions.retryDelayMs}ms 후 재시도합니다. 오류: ${this.toLogString(lastError)}`,
      );

      await delay(retryOptions.retryDelayMs);
    }

    throw this.toHttpRequestError(lastError);
  }

  /** 한 번 요청하고 read로 결과를 만든다. 타임아웃은 read가 끝날 때까지 유지된다. */
  private async attempt<T>(
    url: string,
    options: HttpRequestOptions,
    timeoutMs: number,
    read: (response: Response) => Promise<T>,
  ): Promise<T> {
    const { signal, ...fetchOptions } = options;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    const abortListener = () => controller.abort();
    signal?.addEventListener('abort', abortListener, { once: true });

    try {
      const response = await fetch(url, {
        ...fetchOptions,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new HttpRequestError(
          `HTTP request failed with status ${response.status}`,
          response.status,
        );
      }

      return await read(response);
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', abortListener);
    }
  }

  private getRetryOptions(retry?: RetryOptions): Required<RetryOptions> {
    const retries = retry?.retries ?? DEFAULT_RETRIES;
    const retryDelayMs = retry?.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
    const timeoutMs = retry?.timeoutMs ?? DEFAULT_TIMEOUT_MS;

    if (!Number.isInteger(retries) || retries < 0) {
      throw new HttpRequestError('Invalid retry.retries: must be >= 0');
    }
    if (retryDelayMs < 0) {
      throw new HttpRequestError('Invalid retry.retryDelayMs: must be >= 0');
    }
    if (timeoutMs <= 0) {
      throw new HttpRequestError('Invalid retry.timeoutMs: must be > 0');
    }

    return {
      retries,
      retryDelayMs,
      timeoutMs,
      retryOnStatuses: retry?.retryOnStatuses ?? DEFAULT_RETRY_ON_STATUSES,
    };
  }

  /** 상태 코드 오류는 지정한 상태만, 네트워크 오류와 본문 읽기 실패(terminated 등)는 항상 재시도한다. */
  private shouldRetry(
    error: unknown,
    retryOptions: Required<RetryOptions>,
  ): boolean {
    if (error instanceof HttpRequestError && error.status !== undefined) {
      return retryOptions.retryOnStatuses.includes(error.status);
    }

    return true;
  }

  private toHttpRequestError(error: unknown): HttpRequestError {
    if (error instanceof HttpRequestError) {
      return error;
    }

    if (error instanceof Error) {
      return new HttpRequestError(error.message, undefined, error);
    }

    return new HttpRequestError('HTTP request failed', undefined, error);
  }

  private toLogString(error: unknown): string {
    return error instanceof Error
      ? (error.stack ?? error.message)
      : String(error);
  }
}
