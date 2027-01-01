import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { analyze } from '../detection/functionResolver';

suite('Pygame', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, bases?: string[]) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), bases, resultType });
  }

  function hits(code: string) {
    return analyze(code, index).map(m => m.key);
  }

  entry('pygame.Surface', 'pygame.Surface');
  entry('pygame.Surface.get_rect', 'pygame.Rect');
  entry('pygame.Rect.move', 'pygame.Rect');
  entry('pygame.Rect.colliderect');
  entry('pygame.event.get');
  entry('pygame.event.Event.type');
  index.get('pygame.event.Event.type')!.attribute = true;
  entry('pygame.mixer_music.play');

  test('tracks off-screen surfaces through rectangle operations', () => {
    const code = 'import pygame as pg\ns = pg.Surface((8, 8))\ns.get_rect().move(2, 4).colliderect(other)';
    assert.ok(hits(code).includes('pygame.Rect.colliderect'));
  });

  test('recognizes event attributes only for event iterables', () => {
    const start = 'import pygame as pg\n';
    assert.ok(hits(start + 'for e in pg.event.get():\n    print(e.type)').includes('pygame.event.Event.type'));
    assert.ok(!hits(start + 'for e in other:\n    print(e.type)').includes('pygame.event.Event.type'));
  });

  test('resolves music controls through both supported import paths', () => {
    for (const code of ['import pygame as pg\npg.mixer.music.play()', 'from pygame.mixer import music\nmusic.play()']) {
      assert.ok(hits(code).includes('pygame.mixer_music.play'));
    }
  });
});
