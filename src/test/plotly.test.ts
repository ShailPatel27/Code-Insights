import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { imports } from '../data/packs';
import { analyze } from '../detection/functionResolver';
import { missingPackage } from '../playground/runner';

suite('Plotly', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, attribute = false) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), attribute, resultType });
  }
  entry('plotly.express.scatter', 'plotly.graph_objects.Figure');
  entry('plotly.graph_objects.Figure', 'plotly.graph_objects.Figure');
  entry('plotly.graph_objects.Figure.update_layout', 'plotly.graph_objects.Figure');
  entry('plotly.graph_objects.Figure.layout', 'plotly.graph_objects.Layout', true);
  entry('plotly.graph_objects.Layout.title', 'plotly.graph_objects.layout.Title', true);
  entry('plotly.graph_objects.layout.Title.text', undefined, true);

  test('resolves both graph object import paths', () => {
    for (const path of ['plotly.graph_objects', 'plotly.graph_objs']) {
      for (const code of ['import ' + path + ' as go\ngo.Figure()', 'from ' + path + ' import Figure\nFigure()',
        'import plotly\n' + path + '.Figure()']) {
        assert.ok(analyze(code, index).some(m => m.key === 'plotly.graph_objects.Figure'), code);
      }
    }
  });

  test('follows Plotly Express figures through updates and layout properties', () => {
    const code = 'import plotly.express as px\nfig = px.scatter(x=[1], y=[2])\nfig.update_layout(title="Demo").layout.title.text';
    assert.ok(analyze(code, index).some(m => m.key === 'plotly.graph_objects.layout.Title.text'));
  });

  test('identifies the Plotly pack and optional dependencies', () => {
    assert.ok(imports('import plotly.express as px').has('plotly'));
    assert.equal(missingPackage("No module named 'plotly'"), 'plotly[express]');
    assert.equal(missingPackage('Pandas installation is required if no dataframe is provided.'), 'pandas');
    assert.equal(missingPackage('Plotly Express requires numpy to be installed'), 'numpy');
    assert.equal(missingPackage('Please install anywidget to use the FigureWidget class'), 'anywidget');
  });
});
