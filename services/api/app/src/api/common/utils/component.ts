import { BasicCard, ListCard, SimpleText, TextCard } from '../interfaces/response/fields/component';
import { Button, ListItem, Thumbnail } from '../interfaces/response/fields/etc';

// SimpleText 생성 함수
export function createSimpleText(text: string): SimpleText {
  return {
    simpleText: {
      text,
    },
  };
}

// BasicCard 생성 함수
export function createBasicCard(
  title?: string,
  description?: string,
  thumbnail?: Thumbnail,
  buttons?: Array<Button>,
): BasicCard {
  return {
    basicCard: {
      title,
      description,
      thumbnail,
      buttons,
    },
  };
}

// ListCard 생성 함수
export function createListCard(
  header: ListItem,
  items: Array<ListItem>,
  buttons?: Array<Button>,
): ListCard {
  return {
    listCard: {
      header,
      items,
      buttons,
    },
  };
}

// TextCard 생성 함수
export function createTextCard(
  title?: string,
  description?: string,
  buttons?: Array<Button>,
): TextCard {
  return {
    textCard: {
      title,
      description,
      buttons,
    },
  };
}
