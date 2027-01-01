import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { analyze } from '../detection/functionResolver';

suite('PyQt6', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, bases?: string[]) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), bases, resultType });
  }

  function hits(code: string) {
    return analyze(code, index).map(m => m.key);
  }

  entry('PyQt6.QtWidgets.QPushButton', 'PyQt6.QtWidgets.QPushButton',
    ['PyQt6.QtWidgets.QAbstractButton', 'PyQt6.QtWidgets.QWidget']);
  entry('PyQt6.QtWidgets.QWidget.show');
  entry('PyQt6.QtWidgets.QAbstractButton.clicked', 'PyQt6.QtCore.pyqtBoundSignal');
  index.get('PyQt6.QtWidgets.QAbstractButton.clicked')!.attribute = true;
  entry('PyQt6.QtCore.pyqtBoundSignal.connect');
  entry('PyQt6.QtCore.Qt.AlignmentFlag.AlignCenter');
  index.get('PyQt6.QtCore.Qt.AlignmentFlag.AlignCenter')!.attribute = true;
  entry('PyQt6.QtCore.QRect', 'PyQt6.QtCore.QRect');
  entry('PyQt6.QtCore.QRect.center', 'PyQt6.QtCore.QPoint');
  entry('PyQt6.QtCore.QPoint.x');

  test('resolves inherited widget methods and bound signals', () => {
    const code = 'from PyQt6.QtWidgets import QPushButton as Button\nbutton = Button("Save")\nbutton.clicked.connect(save)\nbutton.show()';
    const keys = hits(code);
    assert.ok(keys.includes('PyQt6.QtWidgets.QWidget.show'));
    assert.ok(keys.includes('PyQt6.QtCore.pyqtBoundSignal.connect'));
    assert.ok(keys.includes('PyQt6.QtWidgets.QAbstractButton.clicked'));
  });

  test('recognizes nested enum members and respects shadowing', () => {
    const start = 'from PyQt6.QtCore import Qt\n';
    assert.ok(hits(start + 'Qt.AlignmentFlag.AlignCenter').includes('PyQt6.QtCore.Qt.AlignmentFlag.AlignCenter'));
    assert.ok(!hits(start + 'Qt = other\nQt.AlignmentFlag.AlignCenter').includes('PyQt6.QtCore.Qt.AlignmentFlag.AlignCenter'));
  });

  test('follows Qt value types across method calls', () => {
    assert.ok(hits('from PyQt6 import QtCore as q\nq.QRect(1, 2, 3, 4).center().x()').includes('PyQt6.QtCore.QPoint.x'));
  });
});
