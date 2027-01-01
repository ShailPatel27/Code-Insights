import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { analyze } from '../detection/functionResolver';
import { missingPackage } from '../playground/runner';

suite('Spreadsheet libraries', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, attribute = false) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), attribute, resultType });
  }
  entry('openpyxl.Workbook', 'openpyxl.Workbook');
  entry('openpyxl.Workbook.active', 'openpyxl.worksheet.worksheet.Worksheet', true);
  entry('openpyxl.worksheet.worksheet.Worksheet.cell', 'openpyxl.cell.cell.Cell');
  entry('openpyxl.cell.cell.Cell.value', undefined, true);
  entry('xlsxwriter.Workbook', 'xlsxwriter.Workbook');
  entry('xlsxwriter.Workbook.add_worksheet', 'xlsxwriter.worksheet.Worksheet');
  entry('xlsxwriter.worksheet.Worksheet.write');

  test('tracks a cell through the active sheet and sheet names, excluding ranges', () => {
    const code = 'from openpyxl import Workbook as Book\nbook = Book()\nsheet = book.active\n';
    const hasValue = (expr: string) => analyze(code + expr, index).some(m => m.key === 'openpyxl.cell.cell.Cell.value');
    assert.ok(hasValue('sheet["A1"].value = 12'));
    assert.ok(hasValue('book["Sheet"]["$B$2"].value'));
    assert.ok(hasValue('sheet.cell(1, 1).value'));
    assert.ok(!hasValue('sheet["A1:B2"].value'));
    assert.ok(!hasValue('sheet[1].value'));
  });

  test('tracks XlsxWriter context managers and worksheet results', () => {
    const code = 'import xlsxwriter as x\nwith x.Workbook(buffer) as book:\n    sheet = book.add_worksheet()\n    sheet.write("A1", 1)';
    assert.ok(analyze(code, index).some(m => m.key === 'xlsxwriter.worksheet.Worksheet.write'));
  });

  test('suggests the spreadsheet packages', () => {
    for (const name of ['openpyxl', 'xlsxwriter'])
      {assert.equal(missingPackage("No module named '" + name + "'"), name);}
  });
});
