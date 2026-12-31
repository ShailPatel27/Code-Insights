import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { imports } from '../data/packs';
import { analyze } from '../detection/functionResolver';
import { missingPackage } from '../playground/runner';

suite('Pillow', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, attribute = false) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), attribute, resultType });
  }
  entry('PIL.Image.open', 'PIL.ImageFile.ImageFile');
  entry('PIL.ImageFile.ImageFile.convert', 'PIL.Image.Image');
  entry('PIL.Image.Image.size', undefined, true);
  entry('PIL.Image.new', 'PIL.Image.Image');
  entry('PIL.ImageDraw.Draw', 'PIL.ImageDraw.ImageDraw');
  entry('PIL.ImageDraw.ImageDraw.line');

  test('tracks the decoded image and converted pixels inside a context manager', () => {
    const code = 'from PIL import Image as I\nwith I.open(stream) as img:\n    print(img.convert("L").size)';
    const keys = analyze(code, index).map(m => m.key);
    assert.ok(keys.includes('PIL.ImageFile.ImageFile.convert'));
    assert.ok(keys.includes('PIL.Image.Image.size'));
  });

  test('tracks drawing contexts through module aliases', () => {
    const code = 'from PIL import Image, ImageDraw as D\nimg = Image.new("L", (8, 8))\nd = D.Draw(img)\nd.line((0, 0, 3, 3))';
    assert.ok(analyze(code, index).some(m => m.key === 'PIL.ImageDraw.ImageDraw.line'));
  });

  test('uses PIL for pack discovery and pillow for installation', () => {
    assert.ok(imports('from PIL import Image').has('PIL'));
    assert.ok(imports('import PIL.Image as I').has('PIL'));
    assert.equal(missingPackage("No module named 'PIL.Image'"), 'pillow');
    assert.equal(missingPackage("No module named 'olefile'"), 'olefile');
  });
});
