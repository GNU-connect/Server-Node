export abstract class IShuttleClient {
  abstract fetch(): Promise<string>;
}
