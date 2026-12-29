import { Injectable } from '@nestjs/common';
import { IHttpClient } from '../../http/http-client.interface';
import type { NoticeCategory } from './notice-category.entity';
import { INoticeClient } from './notice.client.interface';

const UNIVERSITY_SITE = 'main';

@Injectable()
export class NoticeClient implements INoticeClient {
  constructor(private readonly httpClient: IHttpClient) {}

  /** 게시판 첫 페이지를 가져온다. site는 학교 공지면 main, 학과 공지면 학과 영문 이름이다. */
  async fetch(
    category: Pick<NoticeCategory, 'mi' | 'bbsId'>,
    site: string = UNIVERSITY_SITE,
  ): Promise<string> {
    return this.httpClient.getText(
      `https://www.gnu.ac.kr/${site}/na/ntt/selectNttList.do?mi=${category.mi}&bbsId=${category.bbsId}`,
    );
  }
}
