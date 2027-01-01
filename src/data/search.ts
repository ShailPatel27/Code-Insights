import type { SymbolInfo } from './insightsLoader';

// Only identifiers and search phrases ship here. Documentation stays in its pack.
export const tasks: [string, string][] = [
  ['remove duplicates from a list keep order unique values', 'dict.fromkeys set'],
  ['remove duplicate rows from a dataframe', 'pandas.DataFrame.drop_duplicates pandas.DataFrame.duplicated'],
  [
    'combine two dataframes on a common column key join tables',
    'pandas.merge pandas.DataFrame.merge pandas.DataFrame.join',
  ],
  ['combine dataframes stack append rows concatenate tables', 'pandas.concat'],
  ['read csv file into dataframe table', 'pandas.read_csv csv.DictReader csv.reader'],
  ['write dataframe save csv file', 'pandas.DataFrame.to_csv csv.writer'],
  ['read excel spreadsheet workbook', 'pandas.read_excel openpyxl.load_workbook'],
  ['replace fill missing null nan values dataframe', 'pandas.DataFrame.fillna pandas.Series.fillna'],
  ['drop rows missing null values dataframe', 'pandas.DataFrame.dropna'],
  ['group dataframe rows aggregate by column', 'pandas.DataFrame.groupby'],
  ['rename columns dataframe', 'pandas.DataFrame.rename'],
  ['filter rows dataframe condition', 'pandas.DataFrame.query'],
  ['sort rows dataframe by column', 'pandas.DataFrame.sort_values'],
  ['parse date string convert timestamp', 'datetime.datetime.strptime pandas.to_datetime'],
  ['format date as string', 'datetime.datetime.strftime time.strftime'],
  ['get current date time now', 'datetime.datetime.now datetime.date.today time.time'],
  ['pause wait seconds delay sleep', 'time.sleep asyncio.sleep'],
  ['measure execution time benchmark code', 'time.perf_counter timeit.timeit'],
  [
    'run tasks concurrently async parallel',
    'asyncio.gather asyncio.create_task concurrent.futures.ThreadPoolExecutor',
  ],
  ['sort list descending reverse order by key', 'sorted list.sort'],
  ['reverse list order in place', 'list.reverse reversed'],
  ['sort list reverse order', 'sorted list.sort'],
  ['count frequency occurrences items list', 'collections.Counter list.count'],
  ['flatten nested list', 'itertools.chain.from_iterable'],
  ['split list chunks groups batch', 'itertools.batched'],
  ['iterate list with index loop', 'enumerate'],
  ['pair two lists together', 'zip'],
  ['copy nested dictionary list', 'copy.deepcopy'],
  ['read dictionary key default missing', 'dict.get'],
  ['join strings list separator', 'str.join'],
  ['split string words delimiter', 'str.split'],
  ['strip remove whitespace text', 'str.strip'],
  ['replace substring text', 'str.replace re.sub'],
  ['find all matches regex pattern', 're.findall re.finditer'],
  ['parse json string dictionary', 'json.loads json.load'],
  ['serialize dictionary json string', 'json.dumps json.dump'],
  ['open file', 'open pathlib.Path.open'],
  ['read text file contents', 'pathlib.Path.read_text open'],
  ['write text file save', 'pathlib.Path.write_text open'],
  ['find files recursively folder pattern', 'pathlib.Path.rglob glob.glob'],
  ['check file exists path', 'pathlib.Path.exists os.path.exists'],
  ['create folder directory', 'pathlib.Path.mkdir os.makedirs'],
  ['read environment variable default', 'os.getenv dotenv.load_dotenv'],
  ['random integer range', 'random.randint random.randrange'],
  ['random sample choose list item', 'random.choice random.sample'],
  ['shuffle list random order', 'random.shuffle'],
  ['calculate average mean numbers array', 'statistics.mean numpy.mean'],
  ['standard deviation array', 'statistics.stdev numpy.std'],
  ['create array filled zeros matrix', 'numpy.zeros'],
  ['reshape matrix array dimensions', 'numpy.reshape numpy.ndarray.reshape'],
  ['multiply matrices dot product', 'numpy.matmul numpy.dot'],
  ['solve system linear equations', 'numpy.linalg.solve'],
  ['plot line chart graph', 'matplotlib.pyplot.plot seaborn.lineplot'],
  ['plot bar chart graph', 'matplotlib.pyplot.bar seaborn.barplot'],
  ['plot histogram distribution', 'matplotlib.pyplot.hist seaborn.histplot'],
  ['plot scatter graph points', 'matplotlib.pyplot.scatter seaborn.scatterplot'],
  ['resize image scale', 'PIL.Image.Image.resize cv2.resize'],
  ['read open image file', 'PIL.Image.open cv2.imread'],
  ['send http get request fetch url api', 'requests.get httpx.get'],
  ['send http post request json', 'requests.post httpx.post'],
  ['connect database sqlite sql', 'sqlite3.connect sqlalchemy.create_engine'],
  [
    'validate json data schema model',
    'pydantic.BaseModel.model_validate pydantic.BaseModel.model_validate_json',
  ],
  ['split train test dataset machine learning', 'sklearn.model_selection.train_test_split'],
  ['create tensor from data', 'torch.tensor tensorflow.constant'],
  ['create aws service client', 'boto3.client'],
  ['parse integer string java', 'java.lang.Integer.parseInt'],
  ['round number java', 'java.lang.Math.round'],
];

const aliases: Record<string, string> = {
  np: 'numpy',
  pd: 'pandas',
  plt: 'matplotlib.pyplot',
  sns: 'seaborn',
  so: 'seaborn.objects',
  mp: 'mediapipe',
  tf: 'tensorflow',
  'tf.keras': 'keras',
  pytorch: 'torch',
  cv: 'cv2',
  df: 'pandas.DataFrame',
  'google.genai': 'google_genai',
  pil: 'PIL',
  bs: 'bs4',
};
const synonyms = new Map(
  Object.entries({
    merge: 'combine',
    merging: 'combine',
    combining: 'combine',
    joining: 'combine',
    join: 'combine',
    concatenate: 'combine',
    deleting: 'remove',
    delete: 'remove',
    removing: 'remove',
    deduplicate: 'duplicate',
    duplicates: 'duplicate',
    dedup: 'duplicate',
    dataframes: 'dataframe',
    tables: 'table',
    lists: 'list',
    strings: 'string',
    columns: 'column',
    rows: 'row',
    files: 'file',
    numbers: 'number',
    dict: 'dictionary',
    convert: 'parse',
    load: 'read',
    reading: 'read',
    directory: 'folder',
    sortby: 'sort',
    averages: 'average',
    graph: 'chart',
    plotting: 'plot',
    picture: 'image',
  }),
);
function words(query: string) {
  return new Set(
    query
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(
        (word) =>
          word.length > 1 &&
          !/^(how|can|the|to|in|as|from|is|of|on|it|by|do|my|with|using|use|two|python|please|and|or|into|for|an|does|want|that|what|should|way|you)$/.test(
            word,
          ),
      )
      .map((word) => synonyms.get(word) ?? word),
  );
}
const intents = tasks.map(([label, keys]) => ({ label, keys: keys.split(' '), tokens: words(label) }));
export type Hit = { label: string; description: string; alwaysShow: true };
export const maxHits = 100;

function expand(input: string) {
  const alias = Object.keys(aliases).find(
    (k) => input.startsWith(k + '.') && !(k === 'tf' && input.startsWith('tf.keras.')),
  );
  return alias ? aliases[alias].toLowerCase() + input.slice(alias.length) : input;
}

export async function search(
  index: ReadonlyMap<string, SymbolInfo>,
  query: string,
  exclude?: string,
  available: (id: string) => boolean = () => false,
  cancelled: () => boolean = () => false,
  recent: string[] = [],
): Promise<Hit[]> {
  const q = expand(query.trim().toLowerCase());
  const found = new Map<string, Hit>();
  const add = (key: string, hint?: string) => {
    if (found.size >= maxHits || key === exclude || found.has(key)) {
      return;
    }
    const info = index.get(key);
    if (!info && !available(key.split('.')[0])) {
      return;
    }
    const description = info
      ? (hint ?? info.language + ' / ' + info.group.replaceAll('_', ' '))
      : 'Download ' + key.split('.')[0] + ' documentation';
    found.set(key, { label: key, description, alwaysShow: true });
  };
  if (!q) {
    for (const key of [
      ...recent,
      'print',
      'len',
      'sorted',
      'dict.fromkeys',
      'collections.Counter',
      'json.loads',
      'pathlib.Path.read_text',
      'numpy.mean',
      'pandas.merge',
      'java.lang.Math.sqrt',
    ]) {
      add(key);
    }
    for (const key of index.keys()) {
      add(key);
      if (found.size >= maxHits) {
        break;
      }
    }
    return [...found.values()];
  }
  const tokens = words(q);
  const terms = q.split(/\s+/);
  // A curated exact match can offer its documentation even on a new installation.
  if (q.includes('.') && terms.length === 1) {
    for (const { keys } of intents) {
      for (const key of keys) {
        if (key.toLowerCase() === q) {
          add(key);
        }
      }
    }
  }
  if (tokens.size >= 2 && terms.length > 1) {
    const ranked = intents
      .map((task) => {
        const n = [...tokens].filter((t) => task.tokens.has(t)).length;
        return { task, score: n >= 2 ? (n * n) / (tokens.size * task.tokens.size) : 0 };
      })
      .sort((a, b) => b.score - a.score);
    for (const { task, score } of ranked.slice(0, 3)) {
      if (score < 0.1 || score < ranked[0].score * 0.6) {
        break;
      }
      for (const k of task.keys) {
        add(k, task.label);
      }
    }
  }
  // Keep just the best matches at each rank, even with every SDK installed.
  const buckets: string[][] = Array.from({ length: 5 }, () => []);
  let i = 0,
    deadline = Date.now() + 10;
  for (const key of index.keys()) {
    if (++i % 2048 === 0 && Date.now() >= deadline) {
      await new Promise<void>((resolve) => setImmediate(resolve));
      if (cancelled()) {
        return [];
      }
      deadline = Date.now() + 10;
    }
    if (key === exclude) {
      continue;
    }
    const name = key.toLowerCase();
    const pos = name.indexOf(terms[0]);
    if (pos < 0 || (terms.length > 1 && !terms.every((term) => name.includes(term)))) {
      continue;
    }
    const rank =
      name === q ? 0 : name.endsWith('.' + q) ? 1 : name.startsWith(q) ? 2 : name.includes('.' + q) ? 3 : 4;
    if (buckets[rank].length < maxHits) {
      buckets[rank].push(key);
    }
  }
  for (const bucket of buckets) {
    for (const key of bucket) {
      add(key);
    }
  }
  return [...found.values()];
}
