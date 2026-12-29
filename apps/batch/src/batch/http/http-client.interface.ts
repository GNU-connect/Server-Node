export interface RetryOptions {
  retries?: number;
  retryDelayMs?: number;
  timeoutMs?: number;
  retryOnStatuses?: number[];
}

export interface HttpRequestOptions extends RequestInit {
  retry?: RetryOptions;
}

export abstract class IHttpClient {
  abstract request(url: string, options?: HttpRequestOptions): Promise<Response>;
  abstract getText(url: string, options?: HttpRequestOptions): Promise<string>;
}
