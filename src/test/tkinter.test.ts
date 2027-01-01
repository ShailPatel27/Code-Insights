import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { analyze } from '../detection/functionResolver';

suite('Tkinter and CustomTkinter', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, bases?: string[]) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), bases, resultType });
  }

  function hits(code: string) {
    return analyze(code, index).map(m => m.key);
  }

  entry('tkinter.ttk.Button', 'tkinter.ttk.Button', ['tkinter.Pack']);
  entry('tkinter.Pack.pack');
  entry('tkinter.ttk.Button.invoke');
  entry('tkinter.filedialog.askopenfilename');
  entry('customtkinter.CTkButton', 'customtkinter.CTkButton', ['customtkinter.CTkBaseClass', 'tkinter.Misc']);
  entry('customtkinter.CTkBaseClass.grid');
  entry('tkinter.Misc.after');

  test('distinguishes the themed button from its inherited layout method', () => {
    const keys = hits('from tkinter import ttk\nb = ttk.Button(parent)\nb.pack()\nb.invoke()');
    assert.ok(keys.includes('tkinter.Pack.pack'));
    assert.ok(keys.includes('tkinter.ttk.Button.invoke'));
  });

  test('follows inherited methods across widget libraries', () => {
    const start = 'import customtkinter as ctk\nb = ctk.CTkButton(parent)\n';
    const keys = hits(start + 'b.grid(row=0)\nb.after(100, callback)');
    assert.ok(keys.includes('customtkinter.CTkBaseClass.grid'));
    assert.ok(keys.includes('tkinter.Misc.after'));
    assert.ok(!hits(start + 'b = other\nb.grid()').includes('customtkinter.CTkBaseClass.grid'));
  });

  test('resolves file dialogs re-exported by CustomTkinter', () => {
    for (const code of ['import customtkinter as ctk\nctk.filedialog.askopenfilename()',
                        'from customtkinter import filedialog as fd\nfd.askopenfilename()']) {
      assert.ok(hits(code).includes('tkinter.filedialog.askopenfilename'));
    }
  });
});
