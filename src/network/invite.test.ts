import { expect, it } from 'vitest';
import { getInviteLinks } from './invite';

it('puts message and room link in the chat apps without losing characters', () => {
  const url = 'https://example.org/gioco/?room=PU-4K9M';
  const { whatsapp, telegram } = getInviteLinks('Ti sfido & vinco! È ora', url);
  expect(new URL(whatsapp).searchParams.get('text')).toBe(`Ti sfido & vinco! È ora ${url}`);
  expect(new URL(telegram).searchParams.get('url')).toBe(url);
  expect(new URL(telegram).searchParams.get('text')).toBe('Ti sfido & vinco! È ora');
});
