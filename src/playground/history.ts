import type { Result } from './runner';

export type Experiment = {
  id: string;
  key: string;
  code: string;
  time: number;
  status: Result['status'];
  ms: number;
};

export function remember(previous: Experiment[], latest: Experiment) {
  let same = 0,
    bytes = 0;
  const rows: Experiment[] = [];
  for (const row of [latest, ...previous]) {
    if (row.key === latest.key && ++same > 20) {
      continue;
    }
    bytes += Buffer.byteLength(JSON.stringify(row)) + 1;
    if (rows.length >= 100 || bytes > 1024 * 1024) {
      break;
    }
    rows.push(row);
  }
  return rows;
}
