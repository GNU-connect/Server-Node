import type { NoticeCategory } from './notice-category.entity';

export abstract class INoticeClient {
  /** 게시판 첫 페이지를 가져온다. site는 학교 공지면 main, 학과 공지면 학과 영문 이름이다. */
  abstract fetch(category: Pick<NoticeCategory, 'mi' | 'bbsId'>, site?: string): Promise<string>;
}
