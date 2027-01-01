import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, rm, lstat, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { StringDecoder } from 'node:string_decoder';

export const maxCode = 65536;
const outputLimit = 256 * 1024;
const packages = ['numpy', 'pandas', 'matplotlib', 'seaborn', 'scikit-learn', 'mediapipe', 'opencv-contrib-python', 'ultralytics', 'langchain', 'langchain-core', 'langgraph', 'langgraph-sdk', 'langsmith', 'pydantic', 'pydantic-core', 'pydantic-settings', 'starlette', 'fastapi', 'streamlit', 'psycopg2-binary', 'psycopg[binary]', 'sqlalchemy[asyncio]', 'openai', 'anthropic', 'google-genai', 'google-genai[local-tokenizer]', 'ollama', 'httpx2', 'aiosqlite', 'shapely', 'django', 'requests', 'httpx', 'python-dotenv', 'pyyaml', 'pytest', 'flask', 'jinja2', 'torch', 'keras', 'tensorflow', 'openpyxl', 'xlsxwriter', 'pillow', 'scipy', 'polars', 'xgboost', 'lightgbm', 'catboost', 'transformers', 'datasets', 'sentence-transformers', 'rich', 'click', 'typer', 'tqdm', 'pymongo', 'redis', 'selenium', 'playwright', 'aiohttp', 'websockets', 'sympy', 'networkx', 'statsmodels', 'customtkinter', 'pygame', 'PyQt6', 'torchvision', 'torchaudio', 'boto3', 'tokenizers', 'sentencepiece', 'dask[dataframe,distributed]', 'pyspark', 'ipywidgets', 'plotly[express]', 'anywidget', 'hypothesis', 'olefile', 'pyarrow', 'lxml', 'html5lib', 'beautifulsoup4', 'cssselect'];
export function distributionName(name: string) {
  if (name === 'dask' || name === 'distributed') {return 'dask[dataframe,distributed]';}
  if (name === 'sentence_transformers') {return 'sentence-transformers';}
  if (name === 'plotly') {return 'plotly[express]';}
  if (name === 'bson' || name === 'gridfs') {return 'pymongo';}
  if (name === 'PIL') {return 'pillow';}
  if (name === 'bs4') {return 'beautifulsoup4';}
  if (name === 'google_genai') {return 'google-genai';}
  if (name === 'sklearn') {return 'scikit-learn';}
  if (name === 'pydantic_core') {return 'pydantic-core';}
  if (name === 'pydantic_settings') {return 'pydantic-settings';}
  if (name === 'langgraph_sdk') {return 'langgraph-sdk';}
  if (name === 'langchain_core') {return 'langchain-core';}
  if (name === 'sqlalchemy') {return 'sqlalchemy[asyncio]';}
  if (name === 'psycopg') {return 'psycopg[binary]';}
  if (name === 'psycopg2') {return 'psycopg2-binary';}
  if (name === 'yaml') {return 'pyyaml';}
  if (name === 'dotenv') {return 'python-dotenv';}
  if (name === 'cv2') {return 'opencv-contrib-python';}
  return name;
}

export function missingPackage(stderr: string) {
  if (stderr.includes('pyspark package needs to be installed')) {return 'pyspark';}
  if (stderr.includes('sklearn needs to be installed in order to use this module') ||
      stderr.includes('scikit-learn is required for lightgbm.sklearn')) {return 'scikit-learn';}
  if (stderr.includes('Pandas installation is required if no dataframe is provided')) {return 'pandas';}
  if (stderr.includes('Plotly Express requires numpy to be installed')) {return 'numpy';}
  if (stderr.includes('Please install anywidget to use the FigureWidget class')) {return 'anywidget';}
  if (stderr.includes("The SQLAlchemy asyncio module requires that the Python 'greenlet'")) {return 'sqlalchemy[asyncio]';}
  if (stderr.includes("The module psycopg.types.shapely requires the package 'Shapely'")) {return 'shapely';}
  if (stderr.includes('google.genai.local_tokenizer') && /No module named ['"](?:sentencepiece|google.protobuf)['"]/.test(stderr))
    {return 'google-genai[local-tokenizer]';}
  if (/No module named ['"]google\.genai['"]|cannot import name ['"]genai['"] from ['"]google['"]/.test(stderr) ||
      (/No module named ['"]google['"]/.test(stderr) && /\b(?:from google import genai|(?:import|from) google\.genai)\b/.test(stderr)))
    {return 'google-genai';}
  if (stderr.includes('cssselect does not seem to be installed')) {return 'cssselect';}
  const name = /(?:No module named |Missing optional dependency )['"]([\w.]+)['"]/
    .exec(stderr)?.[1]
    ?.split('.')[0];
  const distribution = name && distributionName(name);
  return distribution && packages.includes(distribution) ? distribution : undefined;
}

// Pass only OS and interpreter discovery settings, never the extension host's full environment.
export function executionEnv() {
  const env: NodeJS.ProcessEnv = { MPLBACKEND: 'Agg', PYTHONUTF8: '1', PIP_DISABLE_PIP_VERSION_CHECK: '1' };
  for (const [key, value] of Object.entries(process.env)) {
    if (
      /^(PATH|HOME|USERPROFILE|HOMEDRIVE|HOMEPATH|SystemRoot|WINDIR|TEMP|TMP|TMPDIR|LANG|LC_ALL|APPDATA|LOCALAPPDATA|PROGRAMDATA|PATHEXT|SYSTEMDRIVE|USER|USERNAME)$/i.test(
        key,
      )
    ) {
      env[key] = value;
    }
  }
  return env;
}

export type Outcome = 'success' | 'failed' | 'stopped' | 'timeout' | 'limit';
export type Result = {
  status: Outcome;
  ms: number;
  stdout: string;
  stderr: string;
  versions: Record<string, string>;
  image?: string;
  missing?: string;
};
type Task = {
  executable: string;
  timeout: number;
  signal: AbortSignal;
  stream: (stdout: string, stderr: string) => void;
} & (
  { install: string } | { language?: string; script: string; code: string; stdin: string; library: string }
);

function killTree(pid: number) {
  if (process.platform === 'win32') {
    const killer = spawn(
      join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe'),
      ['/pid', String(pid), '/t', '/f'],
      { windowsHide: true, stdio: 'ignore' },
    );
    const fallback = () => {
      try {
        process.kill(pid);
      } catch {
        /* already gone */
      }
    };
    killer.once('error', fallback);
    killer.once('exit', (status) => {
      if (status) {
        fallback();
      }
    });
  } else {
    try {
      process.kill(-pid, 'SIGKILL');
    } catch {
      /* already gone */
    }
  }
}

export async function execute(task: Task): Promise<Result> {
  const install = 'install' in task;
  if (
    install
      ? !packages.includes(task.install)
      : !task.code.trim() || task.code.length > maxCode || task.stdin.length > maxCode
  ) {
    throw new Error('Invalid package or snippet. Use up to 65,536 characters each for code and input.');
  }
  const java = !install && task.language === 'java';
  const cwd = await mkdtemp(join(tmpdir(), 'insights-'));
  try {
    const args = java ? ['-Dfile.encoding=UTF-8', 'Main.java'] : ['-X', 'utf8', '-u', '-B'];
    if (install) {
      args.push('-m', 'pip', 'install', '--no-input', task.install);
    } else if (java) {
      await writeFile(join(cwd, 'Main.java'), task.code, { flag: 'wx', mode: 0o600 });
    } else {
      await writeFile(join(cwd, 'example.py'), task.code, { flag: 'wx', mode: 0o600 });
      args.push(task.script);
      const distribution = distributionName(task.library);
      if (packages.includes(distribution)) {
        // Package metadata uses the project name without pip extras.
        args.push(distribution.split('[')[0]);
      }
    }
    const env = executionEnv();
    if (!install && task.library === 'ultralytics') {
      env.YOLO_CONFIG_DIR = cwd;
      env.YOLO_OFFLINE = 'true';
      env.YOLO_AUTOINSTALL = 'false';
    }
    const start = Date.now();
    const result: Result = { status: 'failed', ms: 0, stdout: '', stderr: '', versions: {} };
    if (task.signal.aborted) {
      return { ...result, status: 'stopped' };
    }
    await new Promise<void>((resolve, reject) => {
      const child = spawn(task.executable, args, {
        cwd,
        windowsHide: true,
        detached: process.platform !== 'win32',
        env,
        shell: false,
      });
      let ended = false;
      let bytes = 0;
      let update: NodeJS.Timeout | undefined;
      const stop = (status: Outcome) => {
        if (ended) {
          return;
        }
        ended = true;
        result.status = status;
        if (child.pid) {
          killTree(child.pid);
        }
      };
      const cancel = () => stop('stopped');
      task.signal.addEventListener('abort', cancel, { once: true });
      const timer = setTimeout(() => stop('timeout'), task.timeout);
      const decoders = { stdout: new StringDecoder(), stderr: new StringDecoder() };
      let header = !install && !java;
      function append(channel: 'stdout' | 'stderr', chunk: Buffer) {
        if (ended) {
          return;
        }
        const available = outputLimit - bytes;
        result[channel] += decoders[channel].write(chunk.subarray(0, available));
        bytes += chunk.length;
        if (channel === 'stderr' && header && result.stderr.includes('\n')) {
          header = false;
          const match = /^CI_VERSIONS (.+)\r?\n/.exec(result.stderr);
          if (match) {
            try {
              const versions = JSON.parse(match[1]);
              if (typeof versions.python === 'string') {
                result.versions = versions;
              }
              result.stderr = result.stderr.slice(match[0].length);
            } catch {
              /* preserve diagnostics from nonstandard interpreters */
            }
          }
        }
        if (bytes > outputLimit) {
          stop('limit');
          return;
        }
        update ??= setTimeout(() => {
          update = undefined;
          task.stream(result.stdout, header ? '' : result.stderr);
        }, 80);
      }
      child.stdout.on('data', (chunk) => append('stdout', chunk));
      child.stderr.on('data', (chunk) => append('stderr', chunk));
      child.stdin.on('error', () => {
        /* The process can exit before consuming stdin. */
      });
      child.stdin.end(install ? '' : task.stdin);
      child.once('error', (e) =>
        reject(
          new Error(
            (java
              ? 'Could not start Java. Choose the java executable from JDK 11 or newer. '
              : 'Could not start Python. Choose another interpreter. ') + e.message,
          ),
        ),
      );
      child.once('close', (code) => {
        clearTimeout(timer);
        clearTimeout(update);
        task.signal.removeEventListener('abort', cancel);
        if (!ended) {
          result.status = code === 0 ? 'success' : 'failed';
          result.stdout += decoders.stdout.end();
          result.stderr += decoders.stderr.end();
        }
        result.ms = Date.now() - start;
        resolve();
      });
    });
    if (!install && !java && result.status === 'failed') {
      result.missing = missingPackage(result.stderr);
    }
    if (!install && !java && result.status === 'success') {
      const preview = join(cwd, 'preview.png');
      const info = await lstat(preview).catch(() => undefined);
      if (info?.isFile() && info.size <= 3 * 1024 * 1024) {
        const image = await readFile(preview);
        if (image.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) {
          result.image = image.toString('base64');
        }
      } else if (info) {
        result.stderr += '\nPlot exceeds the 3 MB preview limit.';
      }
    }
    return result;
  } finally {
    await rm(cwd, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
  }
}
