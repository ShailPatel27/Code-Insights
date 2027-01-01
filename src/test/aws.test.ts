import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { analyze } from '../detection/functionResolver';

suite('Boto3', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, bases?: string[]) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), bases, resultType });
  }

  function hits(code: string) {
    return analyze(code, index).map(m => m.key);
  }

  entry('boto3.client');
  entry('boto3.resource');
  entry('boto3.Session', 'boto3.Session');
  entry('boto3.Session.client');
  entry('boto3.client.s3.list_buckets');
  entry('boto3.client.bedrock_runtime.invoke_model');
  entry('boto3.client.s3.exceptions');
  index.get('boto3.client.s3.exceptions')!.attribute = true;
  entry('boto3.client.secretsmanager.list_secrets');
  entry('boto3.resource.dynamodb.Table', 'boto3.resource.dynamodb.Table');
  entry('boto3.resource.dynamodb.Table.get_item');

  test('keeps service methods separate across client assignments', () => {
    const code = 'import boto3 as aws\nc = aws.client("s3")\nc.list_buckets()\nc = aws.client("secretsmanager")\nc.list_buckets()\nc.list_secrets()';
    assert.equal(hits(code).filter(k => k.endsWith('.list_buckets')).length, 1);
    assert.ok(hits(code).includes('boto3.client.secretsmanager.list_secrets'));
  });

  test('recognizes literal service names on sessions', () => {
    const code = 'from boto3 import Session\ns = Session()\ns.client(service_name="s3").list_buckets()';
    assert.ok(hits(code).includes('boto3.client.s3.list_buckets'));
    assert.ok(!hits(code.replace('"s3"', 'name')).includes('boto3.client.s3.list_buckets'));
  });

  test('tracks resource handles', () => {
    const code = 'import boto3\nt = boto3.resource("dynamodb").Table("example")\nt.get_item(Key=key)';
    assert.ok(hits(code).includes('boto3.resource.dynamodb.Table.get_item'));
  });

  test('handles hyphenated services and reordered keyword arguments', () => {
    const code = 'import boto3\nc = boto3.client(region_name=region, service_name="bedrock-runtime")\nc.invoke_model()';
    assert.ok(hits(code).includes('boto3.client.bedrock_runtime.invoke_model'));
  });

  test('recognizes descriptor inspection without loading resource data', () => {
    const code = 'import boto3\nc = boto3.client("s3")\nprint(type(c).exceptions)';
    assert.ok(hits(code).includes('boto3.client.s3.exceptions'));
  });
});
