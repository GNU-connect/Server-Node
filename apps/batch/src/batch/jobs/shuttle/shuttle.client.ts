import { Injectable } from '@nestjs/common';
import { IHttpClient } from '../../http/http-client.interface';
import { IShuttleClient } from './shuttle.client.interface';

const SHUTTLE_TIMETABLE_URL =
  'https://www.gnu.ac.kr/main/cm/cntnts/cntntsView.do?mi=1358&cntntsId=1194';

@Injectable()
export class ShuttleClient implements IShuttleClient {
  constructor(private readonly httpClient: IHttpClient) {}

  async fetch(): Promise<string> {
    return this.httpClient.getText(SHUTTLE_TIMETABLE_URL);
  }
}
