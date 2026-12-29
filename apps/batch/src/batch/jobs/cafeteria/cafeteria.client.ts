import { Injectable } from '@nestjs/common';
import { IHttpClient } from '../../http/http-client.interface';
import type { Cafeteria } from './cafeteria.entity';
import { ICafeteriaClient } from './cafeteria.client.interface';

@Injectable()
export class CafeteriaClient implements ICafeteriaClient {
  constructor(private readonly httpClient: IHttpClient) {}

  async fetch(cafeteria: Pick<Cafeteria, 'type' | 'restSeq' | 'mi' | 'schSysId'>): Promise<string> {
    const { type, restSeq, mi, schSysId } = cafeteria;
    let url = `https://www.gnu.ac.kr/${type}/ad/fm/foodmenu/selectFoodMenuView.do?restSeq=${restSeq}&mi=${mi}`;
    if (schSysId) url += `&schSysId=${schSysId}`;

    return this.httpClient.getText(url);
  }
}
