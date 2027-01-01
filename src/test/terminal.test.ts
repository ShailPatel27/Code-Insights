import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { imports } from '../data/packs';
import { analyze } from '../detection/functionResolver';
import { missingPackage } from '../playground/runner';

suite('Rich, Click, Typer and tqdm', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, attribute = false) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), attribute, resultType });
  }

  test('follows a Click group and a Typer application through command decorators', () => {
    entry('click.group');
    entry('click.Group');
    entry('click.Group.command');
    entry('click.option');
    entry('typer.Typer', 'typer.Typer');
    entry('typer.Typer.command');
    const keys = analyze([
      'import click as c',
      'import typer',
      '@c.group()',
      'def cli(): pass',
      '@cli.command()',
      '@c.option("--name")',
      'def greet(name): pass',
      'app = typer.Typer()',
      '@app.command()',
      'def show(): pass',
    ].join('\n'), index).map(m => m.key);
    for (const name of ['click.group', 'click.Group.command', 'click.option', 'typer.Typer.command']) {assert.ok(keys.includes(name), name);}
  });

  test('recognizes captured Rich output and progress bar context managers', () => {
    entry('rich.console.Console', 'rich.console.Console');
    entry('rich.console.Console.capture', 'rich.console.Capture');
    entry('rich.console.Capture.get');
    entry('tqdm.auto.tqdm', 'tqdm.auto.tqdm');
    entry('tqdm.auto.tqdm.update');
    const code = 'from rich.console import Console\nfrom tqdm.auto import tqdm\nwith Console().capture() as log:\n    print("hi")\nlog.get()\nwith tqdm(total=2) as bar:\n    bar.update(1)';
    const keys = analyze(code, index).map(m => m.key);
    assert.ok(keys.includes('rich.console.Capture.get'));
    assert.ok(keys.includes('tqdm.auto.tqdm.update'));
  });

  test('detects each package for import and installation', () => {
    for (const name of ['rich', 'click', 'typer', 'tqdm']) {
      assert.ok(imports('import ' + name).has(name));
      assert.equal(missingPackage("No module named '" + name + "'"), name);
    }
  });
});
