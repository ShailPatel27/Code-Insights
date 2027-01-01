const { literal } = require('./guided.cjs');

// Split only at top-level commas, preserving tuple defaults, strings and annotations.
function defaults(signature) {
  const result = new Map();
  const start = signature.indexOf('(');
  if (start < 0) return result;
  let depth = 0,
    quote = '',
    field = start + 1;
  for (let i = field; i < signature.length; i++) {
    const ch = signature[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if ('([{'.includes(ch)) depth++;
    else if (!depth && (ch === ',' || ch === ')')) {
      const m = /^\s*(\w+)(?:\s*:[^=]+)?\s*=\s*(.+)$/.exec(signature.slice(field, i));
      if (m && m[2].length <= 55 && !/^(?:\.\.\.|…|<.*>)$/.test(m[2].trim())) result.set(m[1], m[2].trim());
      if (ch === ')') break;
      field = i + 1;
    } else if (')]}'.includes(ch)) depth--;
  }
  return result;
}

const tips = {
  'list.sort': {
    key: 'Pass len to sort by length without changing the strings.',
    reverse: 'True puts larger keys first. Items tied on the key keep their original order.',
  },
  sorted: {
    key: 'Use str.casefold to compare words without regard to case.',
    reverse: 'Use True for descending order. The original iterable is left alone.',
  },
  print: {
    sep: 'Use " | " to separate columns or "" to join values directly.',
    end: 'Use "" to keep the next print on the same line.',
  },
  'str.split': {
    sep: 'None collapses runs of whitespace. A literal space preserves empty fields.',
    maxsplit: 'Set 1 to split only at the first separator.',
  },
  'dict.fromkeys': {
    value: 'Every key shares this exact value. Use a comprehension to create separate mutable values.',
  },
  'json.dumps': {
    indent: 'Use 2 for indented output that is easy to read.',
    ensure_ascii: 'False keeps non-ASCII characters readable instead of escaping them.',
  },
  'numpy.array': {
    dtype: 'Use np.float64 for decimal values or np.int64 for whole numbers.',
    ndmin: 'Use 2 to turn a flat sequence into a row matrix.',
  },
  'numpy.mean': {
    axis: 'For a matrix, 0 averages each column and 1 averages each row.',
    keepdims: 'True keeps reduced axes at size one so the result can broadcast back.',
  },
  'pandas.read_csv': {
    sep: 'Use "\\t" for tab-separated data.',
    usecols: 'Pass a list such as ["id", "price"] to read only those columns.',
    dtype: 'Use {"id": str} to preserve leading zeros.',
  },
  'pandas.merge': {
    on: 'Pass the shared key name or a list of column names for a compound key.',
    how: 'Use "left" to keep every row from the first table.',
    validate: 'Use "many_to_one" to reject duplicate lookup keys on the right.',
  },
  'pandas.DataFrame.drop_duplicates': {
    subset: 'Use ["email"] to compare just that column.',
    keep: 'Use "last" to keep the final occurrence or False to discard all repeated values.',
  },
  'matplotlib.pyplot.bar': {
    bottom: 'Pass the heights of the preceding series to stack bars.',
    width: 'Use a smaller width for more space between categories.',
  },
};
tips['pandas.DataFrame.merge'] = tips['pandas.merge'];
const examples = {
  sorted: [
    'Sort words by length',
    'words = ["pear", "fig", "orange"]\nprint(sorted(words, key=len))',
    "['fig', 'pear', 'orange']",
  ],
  'list.sort': [
    'Reverse the order in place',
    'scores = [8, 3, 5]\nscores.sort(reverse=True)\nprint(scores)',
    '[8, 5, 3]',
  ],
  'dict.fromkeys': [
    'Remove duplicates without changing order',
    'items = ["b", "a", "b"]\nprint(list(dict.fromkeys(items)))',
    "['b', 'a']",
  ],
  print: [
    'Separate values with a custom delimiter',
    'print("red", "green", "blue", sep=" | ")',
    'red | green | blue',
  ],
  'str.split': ['Keep the rest of a value intact', 'print("a=b=c".split("=", maxsplit=1))', "['a', 'b=c']"],
  'json.dumps': [
    'Preserve non-ASCII text',
    'import json\nprint(json.dumps({"name": "Zoë"}, ensure_ascii=False))',
    '{"name": "Zoë"}',
  ],
  'numpy.mean': [
    'Average each row',
    'import numpy as np\nx = np.array([[2, 4], [6, 8]])\nprint(np.mean(x, axis=1).tolist())',
    '[3.0, 7.0]',
  ],
  'numpy.array': [
    'Build a row matrix',
    'import numpy as np\nrow = np.array([1, 2, 3], ndmin=2)\nprint(row.shape)',
    '(1, 3)',
  ],
  'pandas.read_csv': [
    'Keep leading zeros in IDs',
    'import pandas as pd\nfrom io import StringIO\nsource = StringIO("id,qty\\n007,3\\n")\nrows = pd.read_csv(source, dtype={"id": str})\nprint(rows["id"].iloc[0])',
    '007',
  ],
  'pandas.merge': [
    'Combine two tables by ID',
    'import pandas as pd\na = pd.DataFrame({"id": [1, 2]})\nb = pd.DataFrame({"id": [2], "name": ["Jo"]})\nresult = pd.merge(a, b, on="id", how="left")\nprint(result["name"].fillna("Unknown").tolist())',
    "['Unknown', 'Jo']",
  ],
  'pandas.DataFrame.drop_duplicates': [
    'Keep the newest value per ID',
    'import pandas as pd\ndf = pd.DataFrame({"id": [1, 1], "qty": [3, 5]})\nlatest = df.drop_duplicates(subset=["id"], keep="last")\nprint(latest["qty"].tolist())',
    '[5]',
  ],
};
function parameterNotes(entry) {
  const values = defaults(entry.signature);
  const controls = new Map((entry.playground?.inputs ?? []).map((f) => [f.name, f]));
  return (name) => {
    const parts = [];
    if (values.has(name)) parts.push('Default ' + values.get(name));
    const choices = controls.get(name)?.options;
    if (choices?.length) {
      const text = choices
        .slice(0, 4)
        .map((x) => literal(x))
        .join(', ');
      if (text.length <= 65) parts.push('Try ' + text);
    }
    const hint = tips[entry.key]?.[name];
    return [parts.join('  ·  '), typeof hint === 'string' ? hint : ''].filter(Boolean).join('\n');
  };
}
module.exports = { defaults, examples, parameterNotes, tips };
