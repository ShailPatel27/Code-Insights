import { strict as assert } from 'node:assert';
import { join } from 'node:path';
import { mkdtempSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { suite, test } from 'mocha';
import { answerPreferences, completePythonImports } from '../ai/answers';
import { analyze, analyzeCells, at } from '../detection/functionResolver';
import type { Catalog } from '../data/insightsLoader';
import { ChatStore } from '../ai/chatStore';
import { compact, direct, endpoint, type Provider, providers } from '../ai/providers';

const catalog: Catalog = require('../../scripts/test-data.cjs').load();
const parse = (code: string) => analyze(code, catalog.index);
const keys = (code: string) => parse(code).map((m) => m.key);
suite('Notebook and assistant workflows', () => {
  test('follows notebook order, local offsets, object types and shadowing', () => {
    const cells = analyzeCells([
      'import pandas as pd\nvalues = [3, 1]', 'x = (',
      'df = pd.DataFrame({"x": values})', 'print(df.head())\ny = values.sort()',
      'pd = None', 'pd.DataFrame()',
    ], catalog.index);
    assert.equal(at(cells[2], 8)?.key, 'pandas.DataFrame');
    assert.equal(at(cells[3], 0)?.key, 'print');
    assert.equal(at(cells[3], 10)?.key, 'pandas.DataFrame.head');
    assert.equal(at(cells[3], 29)?.warning?.from, 21);
    assert.deepEqual(cells[5], []);
    assert.deepEqual(analyzeCells(['pd.DataFrame()', 'import pandas as pd'], catalog.index)[0], []);
  });
  test('keeps explanation style independent of length', () => {
    assert.deepEqual(answerPreferences(), answerPreferences('simple', 'short'));
    for (const style of ['simple', 'complex', 'monkey']) {
      const short = answerPreferences(style, 'short');
      const detailed = answerPreferences(style, 'detailed');
      assert.equal(short.detail, 'short');
      assert.equal(detailed.detail, 'detailed');
      assert.equal(short.instruction.split('.')[0], detailed.instruction.split('.')[0]);
      assert.match(short.instruction, /60 words/);
      assert.match(detailed.instruction, /every import/);
    }
    assert.match(answerPreferences('monkey').instruction, /monkey/);
  });
  test('adds missing imports only for recognized Python references', () => {
    assert.equal(completePythonImports('time.sleep(0)'), 'import time\ntime.sleep(0)');
    assert.equal(completePythonImports('sleep(0)'), 'from time import sleep\nsleep(0)');
    const frame = 'from __future__ import annotations\npd.DataFrame(np.zeros(2))';
    const ready = completePythonImports(frame);
    assert.equal(ready, frame.replace('pd.DataFrame', 'import pandas as pd\nimport numpy as np\npd.DataFrame'));
    for (const text of [ready, 'import time\ntime.sleep(0)', 'time = clock\ntime.sleep(1)',
      'def pause(time): time.sleep(0)', '# time.sleep(0)\nprint("pd.DataFrame()")', 'unknown.sleep(0)']) {
      assert.equal(completePythonImports(text), text);
    }
  });
  test('deleting a chat keeps other conversations and branches', () => {
    const store = new ChatStore(mkdtempSync(join(tmpdir(), 'insights-delete-')), 'a'.repeat(64));
    const first = store.commit(store.create('print', false), 'First', 'Answer', 0);
    const branch = store.save(store.branch(first, 2));
    const temp = store.commit(store.create('print', true), 'Temp', 'Answer', 0);
    store.delete(first.id);
    assert.equal(store.get(first.id), undefined);
    assert.equal(store.get(temp.id)?.title, 'Temp');
    store.delete(temp.id);
    assert.deepEqual(store.list().map((chat) => chat.id), [branch.id]);
    assert.deepEqual(store.get(branch.id)?.messages, first.messages);
  });
});

suite('Packaged catalog', () => {
  test('opens every group, including legacy identifiers', function () {
    this.timeout(120000);
    assert.ok(catalog.index.size >= 456638);
    assert.ok([...catalog.index.values()].filter((m) => m.library === 'torch').length >= 9094);
    for (const [library, count] of Object.entries({ asyncio: 802, os: 659, pathlib: 107, random: 83, re: 75, statistics: 38, time: 64, keras: 3317, tensorflow: 7442, seaborn: 238, sklearn: 4456, mediapipe: 876, cv2: 10062, ultralytics: 4920, langchain: 702, langchain_core: 6126, langgraph: 1004, langgraph_sdk: 353, langsmith: 3768, pydantic: 1660, pydantic_core: 282, pydantic_settings: 332, starlette: 622, typing: 211, fastapi: 680, streamlit: 566, psycopg2: 1670, django: 32812 })) {
      assert.ok([...catalog.index.values()].filter((m) => m.library === library).length >= count);
    }
    assert.ok([...catalog.index.values()].filter((m) => m.library === 'pandas').length >= 1754);
    assert.ok([...catalog.index.values()].filter((m) => m.library === 'numpy').length >= 2234);
    assert.ok([...catalog.index.values()].filter((m) => m.library === 'matplotlib').length >= 5561);
    assert.ok([...catalog.index.values()].filter((m) => m.library === 'collections').length >= 217);
    for (const key of catalog.index.keys()) {
      assert.ok(catalog.get(key).example);
    }
    assert.equal(catalog.get('np.random.shuffle').signature, 'random.shuffle(x)');
    assert.equal(catalog.get('python.len').key, 'len');
  });
  test('includes optional controls and zero-argument references', () => {
    const params = catalog.get('matplotlib.pyplot.bar').parameters!;
    for (const key of ['x', 'height', 'width', 'bottom', 'align', 'color', 'label']) {
      assert.ok(params[key]);
    }
    assert.ok(catalog.get('print').parameters?.flush);
    assert.deepEqual(catalog.get('list.reverse').parameters, {});
    assert.equal([...catalog.index.values()].filter((m) => m.language === 'java').length, 8);
  });
  test('each example demonstrates its own hover target', function () {
    this.timeout(300000);
    for (const key of catalog.index.keys()) {
      const entry = catalog.get(key);
      assert.ok(
        analyze(entry.example, catalog.index, entry.language).some((m) => m.key === key),
        key + ' is missing from its example',
      );
    }
  });
  test('all documented names are reachable through the resolver', function () {
    this.timeout(300000);
    for (const key of catalog.index.keys()) {
      const meta = catalog.index.get(key)!;
      const receivers: Record<string, string> = {
        file: "open('demo')",
        generator: '(i for i in [])',
        agen: '(i async for i in source)',
        coroutine: 'async def task(): pass\njob = task()\njob',
        dict_keys: '{}.keys()',
        dict_items: '{}.items()',
      };
      const [root, method] = key.split('.');
      const source = Object.hasOwn(receivers, root)
        ? receivers[root] + '.' + method + '()'
        : meta.language === 'java'
          ? 'class T { void run(){' + key + '();}}'
          : (meta.library === 'base_python' ? '' : 'import ' + meta.library + '\n') +
            key +
            (meta.group === 'constants' || meta.attribute ? '' : '()');
      assert.ok(
        analyze(source, catalog.index, meta.language).some((m) => m.key === key),
        key,
      );
    }
  });
});
suite('Java detection', () => {
  test('recognizes nested calls and static imports, skips strings and comments', () => {
    const code =
      'import static java.lang.Math.max; class T {void run(){ System.out.println(max(Math.abs(-2),java.lang.Integer.parseInt("3"))); String s="Math.max(1,2)"; /* Math.sqrt(2) */ }}';
    const calls = analyze(code, catalog.index, 'java');
    assert.deepEqual(
      calls.map((m) => code.slice(m.from, m.to)),
      ['println', 'max', 'abs', 'parseInt'],
    );
    assert.deepEqual(keys('import java\njava.lang.Math.max(1,2)'), []);
    assert.deepEqual(analyze('class T {void run(){print(2);}}', catalog.index, 'java'), []);
  });
});
suite('Python detection', () => {
  test('tracks HTTP sessions, awaited responses, streams and dotenv aliases', () => {
    // A small fixture also exercises the resolver before these packs are published.
    const index = new Map(catalog.index);
    for (const [key, resultType] of Object.entries({
      'requests.Session': 'requests.Session',
      'requests.Session.get': 'requests.Response',
      'requests.Response.json': undefined,
      'httpx.AsyncClient': 'httpx.AsyncClient',
      'httpx.AsyncClient.get': 'httpx.Response',
      'httpx.Response.text': undefined,
      'httpx.stream': undefined,
      'httpx.Response.iter_bytes': undefined,
      'dotenv.dotenv_values': undefined,
    })) {
      const [library, ...parts] = key.split('.');
      if (!index.has(key)) {index.set(key, {
        library, language: 'python', group: 'core', name: parts.join('.'),
        resultType, attribute: key === 'httpx.Response.text',
      });}
    }
    const found = analyze([
      'import requests as rq',
      'import httpx',
      'from dotenv import dotenv_values as env',
      'settings = env()',
      'with rq.Session() as session:',
      '    data = session.get(url).json()',
      'async def fetch():',
      '    async with httpx.AsyncClient() as client:',
      '        response = await client.get(url)',
      '        return response.text',
      'with httpx.stream("GET", url) as stream:',
      '    chunks = stream.iter_bytes()',
    ].join('\n'), index).map(m => m.key);
    for (const key of ['dotenv.dotenv_values', 'requests.Response.json', 'httpx.Response.text', 'httpx.Response.iter_bytes']) {
      assert.ok(found.includes(key), key);
    }
  });
  test('resolves Django model managers, forms, request fields and URL routes', () => {
    const found = keys([
      'from django.db import models',
      'from django import forms',
      'from django.http import HttpRequest',
      'from django.urls import path',
      'class Product(models.Model):',
      '    title = models.CharField(max_length=80)',
      'class Search(forms.Form):',
      '    q = forms.CharField()',
      'def search(request: HttpRequest):',
      '    form = Search(request.GET)',
      '    if form.is_valid():',
      '        return Product.objects.filter(title="Apple").count()',
      'urlpatterns = [path("search/", search)]',
    ].join('\n'));
    for (const name of [
      'db.models.CharField', 'forms.CharField', 'forms.Form.is_valid', 'http.HttpRequest.GET',
      'db.models.Manager.filter', 'db.models.QuerySet.count', 'urls.path',
    ]) {assert.ok(found.includes('django.' + name), name);}
    assert.ok(!keys('Product.objects.filter()').includes('django.db.models.Manager.filter'));
  });

  test('resolves psycopg2 sessions, cursor contexts, errors and SQL composition', () => {
    const found = keys([
      'import psycopg2 as pg',
      'from psycopg2 import sql, errors, extras',
      'with pg.connect(dsn) as conn:',
      '    with conn.cursor() as cur:',
      '        cur.execute(sql.SQL("SELECT {}").format(sql.Identifier("name")))',
      '        rows = cur.fetchall()',
      '        extras.execute_values(cur, statement, data)',
      'try:',
      '    conn.commit()',
      'except errors.UniqueViolation as err:',
      '    print(err.diag.constraint_name)',
    ].join('\n'));
    for (const name of [
      'connect', 'extensions.connection.cursor', 'extensions.cursor.execute', 'extensions.cursor.fetchall',
      'sql.SQL.format', 'sql.Identifier', 'extras.execute_values', 'errors.UniqueViolation', 'Error.diag',
      'extensions.Diagnostics.constraint_name',
    ]) {assert.ok(found.includes('psycopg2.' + name), name);}
    assert.ok(!keys('cur.execute(query)').includes('psycopg2.extensions.cursor.execute'));
  });

  test('resolves Streamlit widgets, decorators, containers and app tests', () => {
    const found = keys([
      'import streamlit as st',
      'from streamlit.testing.v1 import AppTest',
      '@st.cache_data',
      'def load(): return [1, 2]',
      'city = st.sidebar.selectbox("City", ["Delhi", "Berlin"])',
      'st.session_state["city"] = city',
      'box = st.container()',
      'box.metric("Rows", 2)',
      'st.bottom.button("Save")',
      'at = AppTest.from_string("pass")',
      'at.run()',
    ].join('\n'));
    for (const name of [
      'cache_data', 'sidebar.selectbox', 'session_state', 'container',
      'delta_generator.DeltaGenerator.metric', 'bottom.button', 'testing.v1.AppTest.run',
    ]) {assert.ok(found.includes('streamlit.' + name), name);}
    assert.ok(!keys('st.button("Save")').includes('streamlit.button'));
  });

  test('resolves FastAPI decorators, request aliases and dependency parameters', () => {
    const found = keys([
      'import fastapi as fa',
      'from fastapi.requests import Request as Incoming',
      'from fastapi import APIRouter, Depends, Query, status',
      'from fastapi.testclient import TestClient',
      'app = fa.FastAPI()',
      'router = APIRouter()',
      '@router.post("/items", status_code=status.HTTP_201_CREATED)',
      'async def create(request: Incoming, limit: int = Query(1), user=Depends(current_user)):',
      '    return await request.json()',
      '@app.get("/")',
      'def index(): return {}',
      'app.include_router(router)',
      'with TestClient(app) as client:',
      '    client.get("/")',
      '    with client.websocket_connect("/ws") as session:',
      '        session.send_text("hello")',
    ].join('\n'));
    for (const name of [
      'FastAPI.get', 'APIRouter.post', 'FastAPI.include_router', 'Depends', 'Query',
      'Request.json', 'status.HTTP_201_CREATED', 'testclient.TestClient.get',
    ]) {assert.ok(found.includes('fastapi.' + name), name);}
    assert.ok(found.includes('starlette.testclient.WebSocketTestSession.send_text'));
    assert.ok(!keys('@app.get("/")\ndef index(): pass').includes('fastapi.FastAPI.get'));
  });

  test('resolves typing annotations, protocols, metadata and stream calls', () => {
    const found = keys([
      'import typing as t',
      'from typing import Optional as Maybe, TypeVar, TextIO',
      'T = TypeVar("T", bound=int)',
      'print(T.__bound__)',
      '@t.runtime_checkable',
      'class Named(t.Protocol):',
      '    name: str',
      'class Record(t.TypedDict):',
      '    value: t.NotRequired[Maybe[t.Literal["a", "b"]]]',
      'print(Record.__optional_keys__)',
      'def read(stream: TextIO) -> t.Annotated[str, "line"]:',
      '    return stream.readline()',
    ].join('\n'));
    for (const name of [
      'TypeVar', 'TypeVar.__bound__', 'runtime_checkable', 'Protocol', 'TypedDict', 'NotRequired',
      'Optional', 'Literal', 'TypedDict.__optional_keys__', 'Annotated', 'TextIO.readline',
    ]) {assert.ok(found.includes('typing.' + name), name);}
    assert.ok(!keys('from typing import Optional\nOptional = other\nOptional[int]').includes('typing.Optional'));
  });

  test('resolves Starlette requests and in-process HTTP and WebSocket clients', () => {
    const found = keys([
      'from starlette import status',
      'from starlette.requests import Request as Req',
      'from starlette.responses import JSONResponse',
      'from starlette.testclient import TestClient',
      'async def hello(request: Req):',
      '    print(request.headers.get("accept"), request.query_params.get("q"))',
      '    print(request.url.path)',
      '    return JSONResponse(await request.json(), status_code=status.HTTP_200_OK)',
      'with TestClient(app) as client:',
      '    client.get("/")',
      '    with client.websocket_connect("/echo") as ws:',
      '        ws.send_text("hello")',
      '        print(ws.receive_text())',
    ].join('\n'));
    for (const name of [
      'datastructures.Headers.get', 'datastructures.QueryParams.get', 'datastructures.URL.path',
      'requests.Request.json', 'responses.JSONResponse', 'status.HTTP_200_OK', 'testclient.TestClient.get',
      'testclient.WebSocketTestSession.send_text', 'testclient.WebSocketTestSession.receive_text',
    ]) {assert.ok(found.includes('starlette.' + name), name);}
  });

  test('resolves Pydantic subclasses, validation chains, decorators and errors', () => {
    const found = keys([
      'import pydantic as pd',
      'from pydantic import ValidationError',
      'class Person(pd.BaseModel):',
      '    age: pd.PositiveInt',
      '    @pd.field_validator("age")',
      '    @classmethod',
      '    def check(cls, age): return age',
      'class Student(Person): pass',
      'def export(person: Student): return person.model_dump_json()',
      'try:',
      '    Student.model_validate(data).model_dump()',
      '    Student(age=22).model_copy()',
      'except ValidationError as exc:',
      '    print(exc.errors())',
      'class Names(pd.RootModel[list[str]]): pass',
      'Names.model_validate(["Ada"])',
    ].join('\n'));
    for (const name of [
      'PositiveInt', 'field_validator', 'BaseModel.model_validate', 'BaseModel.model_dump',
      'BaseModel.model_dump_json', 'BaseModel.model_copy', 'ValidationError.errors', 'RootModel.model_validate',
    ]) {assert.ok(found.includes('pydantic.' + name), name);}
    assert.ok(!keys('class Person: pass\nPerson().model_dump()').includes('pydantic.BaseModel.model_dump'));
  });

  test('resolves LangSmith tracing decorators, client aliases and resource methods', () => {
    const found = keys([
      'import langsmith as ls',
      'from langsmith.client import Client as SmithClient',
      '@ls.traceable(enabled=False)',
      'def answer(text): return text',
      'client = SmithClient()',
      'client.list_runs()',
      'client.datasets.list_v2()',
      'run = ls.RunTree(name="demo", inputs={})',
      'run.create_child(name="step").add_metadata({"local": True})',
    ].join('\n'));
    for (const name of [
      'traceable', 'Client.list_runs', 'resources.AsyncDatasetsResource.list_v2',
      'RunTree.create_child', 'RunTree.add_metadata',
    ]) {assert.ok(found.includes('langsmith.' + name), name);}
  });

  test('resolves LangGraph builders, checkpoints, decorators and SDK resources', () => {
    const found = keys([
      'from langgraph.graph import StateGraph as Graph, START, END',
      'from langgraph.checkpoint.memory import MemorySaver',
      'from langgraph.func import task, entrypoint',
      'from langgraph_sdk import get_client',
      '@task',
      'def clean(text): return text.strip()',
      '@entrypoint()',
      'def workflow(text): return clean(text).result()',
      'memory = MemorySaver()',
      'builder = Graph(str).add_node("clean", str.strip)',
      'builder.add_edge(START, "clean").add_edge("clean", END)',
      'app = builder.compile(checkpointer=memory)',
      'app.invoke("hello", config)',
      'app.get_state(config)',
      'memory.get_tuple(config)',
      'client = get_client()',
      'client.threads.search()',
    ].join('\n'));
    for (const name of [
      'langgraph.graph.START', 'langgraph.graph.END', 'langgraph.graph.StateGraph.compile',
      'langgraph.func.task', 'langgraph.func.entrypoint', 'langgraph.graph.state.CompiledStateGraph.invoke',
      'langgraph.graph.state.CompiledStateGraph.get_state', 'langgraph.checkpoint.memory.InMemorySaver.get_tuple',
      'langgraph_sdk.client.ThreadsClient.search',
    ]) {assert.ok(found.includes(name), name);}
  });

  test('resolves LangChain factories, aliases and runnable pipelines', () => {
    const found = keys([
      'from langchain.agents import create_agent',
      'from langchain.chat_models import init_chat_model',
      'from langchain_core.prompts import ChatPromptTemplate as Prompt',
      'from langchain_core.output_parsers import StrOutputParser',
      'prompt = Prompt.from_messages([("human", "{topic}")])',
      'prompt.format_messages(topic="birds")',
      'model = init_chat_model(model_name)',
      'model.bind_tools(tools)',
      'chain = prompt | model | StrOutputParser()',
      'chain.invoke({"topic": "birds"})',
      'agent = create_agent(model, tools)',
      'agent.stream(state)',
    ].join('\n'));
    for (const name of [
      'langchain.chat_models.BaseChatModel.bind_tools', 'langchain.agents.create_agent',
      'langchain_core.prompts.ChatPromptTemplate.format_messages',
      'langchain_core.runnables.RunnableSequence.invoke', 'langchain_core.runnables.Runnable.stream',
    ]) {assert.ok(found.includes(name), name);}
  });

  test('resolves Ultralytics predictions, result indexing and streams', () => {
    const found = keys([
      'from ultralytics import YOLO',
      'from ultralytics.models import YOLO as Detector',
      'model = YOLO(weights)',
      'print(model(image)[0].boxes.xyxy)',
      'results = model.predict(source=image)',
      'print(results[0].masks.xyn)',
      'for result in model.track(source=video, stream=True):',
      '    print(result.boxes.conf)',
      '    result.plot()',
      'Detector(weights).predict(image)[0].summary()',
    ].join('\n'));
    for (const name of [
      'YOLO.__call__', 'YOLO.predict', 'YOLO.track', 'engine.results.Results.boxes',
      'engine.results.Boxes.xyxy', 'engine.results.Masks.xyn', 'engine.results.Boxes.conf',
      'engine.results.Results.plot', 'engine.results.Results.summary',
    ]) {assert.ok(found.includes('ultralytics.' + name), name);}
  });

  test('resolves OpenCV factories, constants and alias imports', () => {
    const found = keys([
      'import cv2 as cv',
      'from cv2 import aruco, VideoCapture',
      'gray = cv.cvtColor(img, cv.COLOR_BGR2GRAY)',
      'cv.ORB_create().detect(gray, None)',
      'aruco.ArucoDetector().detectMarkers(gray)',
      'cv.dnn.readNet(path).forward()',
      'model = cv.ml.KNearest_create()',
      'model.getDefaultK()',
      'cv.aruco_DetectorParameters().adaptiveThreshConstant',
      'def next_frame(camera: VideoCapture):',
      '    return camera.read()',
    ].join('\n'));
    for (const name of [
      'COLOR_BGR2GRAY', 'cvtColor', 'ORB.detect', 'aruco.ArucoDetector.detectMarkers',
      'aruco.DetectorParameters.adaptiveThreshConstant', 'dnn.Net.forward',
      'ml.KNearest.getDefaultK', 'VideoCapture.read',
    ]) {assert.ok(found.includes('cv2.' + name), name);}
  });

  test('resolves MediaPipe task imports, context managers and result fields', () => {
    const found = keys([
      'import mediapipe as mp',
      'from mediapipe.tasks import python',
      'from mediapipe.tasks.python import vision',
      'from mediapipe.tasks.python.vision import HandLandmarker as Hands',
      'options = vision.HandLandmarkerOptions(base_options=python.BaseOptions(model_asset_path=path))',
      'image = mp.Image(image_format=mp.ImageFormat.SRGB, data=pixels)',
      'print(image.width)',
      'with Hands.create_from_options(options) as detector:',
      '    result = detector.detect(image)',
      '    print(result.hand_landmarks)',
    ].join('\n'));
    for (const name of [
      'Image.width', 'ImageFormat.SRGB', 'tasks.BaseOptions', 'tasks.vision.HandLandmarkerOptions',
      'tasks.vision.HandLandmarker.create_from_options', 'tasks.vision.HandLandmarker.detect',
      'tasks.vision.HandLandmarkerResult.hand_landmarks',
    ]) {assert.ok(found.includes('mediapipe.' + name), name);}
  });

  test('resolves scikit-learn aliases, fitted attributes and prediction chains', () => {
    const found = keys([
      'import sklearn.metrics as metrics',
      'from sklearn.linear_model import LinearRegression as LR',
      'from sklearn.pipeline import make_pipeline',
      'from sklearn.preprocessing import StandardScaler',
      'model = LR().fit(X, y)',
      'print(model.coef_)',
      'metrics.mean_squared_error(y, model.predict(X))',
      'make_pipeline(StandardScaler(), LR()).fit(X, y).predict(X)',
      'def transform(scaler: StandardScaler):',
      '    return scaler.transform(X)',
    ].join('\n'));
    for (const name of [
      'linear_model.LinearRegression.fit', 'linear_model.LinearRegression.coef_',
      'linear_model.LinearRegression.predict', 'metrics.mean_squared_error',
      'pipeline.Pipeline.fit', 'pipeline.Pipeline.predict', 'preprocessing.StandardScaler.transform',
    ]) {assert.ok(found.includes('sklearn.' + name), name);}
  });

  test('resolves os.path imports, directory entries and stat fields', () => {
    const found = keys([
      "import os",
      "import os.path as p",
      "from os import stat",
      "from os.path import join",
      "path = join('sample', 'notes.txt')",
      "p.splitext(path)",
      "info = stat(path)",
      "print(info.st_size)",
      "with os.scandir('example') as entries:",
      "    for entry in entries:",
      "        print(entry.name, entry.is_file())",
      "    entries.close()",
      "for item in os.scandir('sample'):",
      "    print(item.stat().st_mode)",
      "print(os.get_terminal_size().columns)",
    ].join('\n'));
    for (const name of [
      'path.join', 'path.splitext', 'stat_result.st_size', 'DirEntry.name', 'DirEntry.is_file',
      'scandir.close', 'DirEntry.stat', 'stat_result.st_mode', 'terminal_size.columns',
    ]) {assert.ok(found.includes('os.' + name), name);}
  });

  test('resolves asyncio contexts, stream pairs and awaited handles', () => {
    const found = keys([
      'import asyncio as aio',
      'from asyncio.queues import Queue',
      'async def main():',
      '    q = Queue()',
      '    await q.put(1)',
      '    async with aio.TaskGroup() as group:',
      '        t = group.create_task(q.get())',
      '    print(t.result())',
      '    reader, writer = await aio.open_connection(host, port)',
      '    await reader.read(1)',
      '    await writer.drain()',
      '    proc = await aio.create_subprocess_exec(cmd)',
      '    await proc.wait()',
      '    async with aio.timeout(1) as timer:',
      '        timer.reschedule(None)',
      '    srv = await aio.start_server(handler, host, port)',
      '    srv.close()',
    ].join('\n'));
    for (const name of [
      'Queue.put', 'TaskGroup.create_task', 'Task.result', 'StreamReader.read', 'StreamWriter.drain',
      'subprocess.Process.wait', 'Timeout.reschedule', 'Server.close',
    ]) {assert.ok(found.includes('asyncio.' + name), name);}
    const pending = keys('import asyncio\njob = asyncio.start_server(handler)\njob.close()');
    assert.ok(!pending.includes('asyncio.Server.close'));
  });

  test('resolves time functions, calendar fields and clock metadata', () => {
    const found = keys([
      'import time as t',
      'from time import time, localtime',
      'print(time())',
      'print(localtime().tm_hour)',
      'info = t.get_clock_info("monotonic")',
      'print(info.resolution)',
      'def year(x: t.struct_time):',
      '    return x.tm_year',
    ].join('\n'));
    for (const name of [
      'time.time', 'time.localtime', 'time.struct_time.tm_hour', 'time.get_clock_info',
      'time.get_clock_info.resolution', 'time.struct_time.tm_year',
    ]) {assert.ok(found.includes(name), name);}
  });

  test('distinguishes standard random generators from NumPy', () => {
    const found = keys([
      'import random as r',
      'import numpy as np',
      'from random import Random, SystemRandom',
      'r.shuffle(x)',
      'np.random.shuffle(x)',
      'Random(3).randint(1, 3)',
      'SystemRandom().choice(x)',
      'def draw(g: Random):',
      '    return g.sample(x, 2)',
    ].join('\n'));
    assert.deepEqual(found.filter((name) => name.endsWith('.shuffle')), [
      'random.shuffle', 'numpy.random.shuffle',
    ]);
    for (const name of ['random.Random.randint', 'random.SystemRandom.choice', 'random.Random.sample']) {
      assert.ok(found.includes(name), name);
    }
  });

  test('follows Seaborn grids, objects and Matplotlib axes', () => {
    const found = keys([
      'import seaborn as sns',
      'import seaborn.objects as so',
      'from seaborn.axisgrid import FacetGrid',
      'sns.scatterplot(x=x, y=y).set_title("Scores")',
      'FacetGrid(df).map(sns.histplot, "x")',
      'so.Plot(df).add(so.Dot()).label(x="Trial")',
    ].join('\n'));
    for (const name of [
      'seaborn.scatterplot', 'matplotlib.axes.Axes.set_title', 'seaborn.FacetGrid.map',
      'seaborn.histplot', 'seaborn.objects.Plot.add', 'seaborn.objects.Plot.label',
    ]) {assert.ok(found.includes(name), name);}
  });

  test('follows Keras aliases, gradients and TensorFlow datasets', () => {
    const found = keys([
      'import tensorflow as tf',
      'from tensorflow.keras import layers',
      'import keras',
      'model = tf.keras.Sequential([layers.Dense(2)])',
      'model.compile(optimizer="adam")',
      'model.fit(x, y)',
      'a = keras.ops.ones((2,))',
      'x = tf.constant([1.0])',
      'x.numpy()',
      'with tf.GradientTape() as tape:',
      '    tape.watch(x)',
      '    y = tf.square(x)',
      'tape.gradient(y, x)',
      'tf.data.Dataset.range(4).batch(2)',
    ].join('\n'));
    for (const name of [
      'keras.Sequential', 'keras.layers.Dense', 'keras.Model.compile', 'keras.Model.fit',
      'keras.ops.ones', 'tensorflow.Tensor.numpy', 'tensorflow.GradientTape.watch',
      'tensorflow.GradientTape.gradient', 'tensorflow.data.Dataset.batch',
    ]) {assert.ok(found.includes(name), name);}
    assert.ok(!found.includes('tensorflow.Tensor'));
  });
  test('resolves tensor operations, functional aliases and layer outputs', () => {
    const found = keys([
      'import torch as t',
      'from torch import nn',
      'import torch.nn.functional as F',
      'x = t.tensor([[1., 2.]], dtype=t.float32)',
      'layer = nn.Linear(2, 3)',
      'y = layer.eval()(x)',
      'loss = F.relu(y).square().mean()',
      'loss.backward()',
      'y[0].shape',
      '(x + 1).reshape(2)',
      'layer.parameters()',
      'def inspect_tensor(z: t.Tensor):',
      '    return z.detach().cpu().numpy()',
    ].join('\n'));
    for (const key of [
      'tensor',
      'float32',
      'nn.Linear',
      'nn.Module.eval',
      'nn.Module.parameters',
      'nn.functional.relu',
      'Tensor.square',
      'Tensor.mean',
      'Tensor.backward',
      'Tensor.shape',
      'Tensor.reshape',
      'Tensor.numpy',
    ]) {
      assert.ok(found.includes('torch.' + key), key);
    }
    assert.deepEqual(keys('import torch\ntorch = custom\ntorch.zeros(2).sum()'), []);
  });
  test('resolves paths, regex matches and fitted distributions', () => {
    const found = keys([
      'from pathlib import Path, PureWindowsPath',
      'import re',
      'import statistics as st',
      'p = Path("docs") / "readme.md"',
      'p.parent.joinpath("index.md").info.is_file()',
      'PureWindowsPath("C:/docs").suffix',
      'for child in p.parent.iterdir():',
      '    child.read_bytes()',
      'for hit in re.finditer("a", "alpha"):',
      '    hit.span()',
      're.compile("a", re.I).search("Alpha").group()',
      'st.NormalDist.from_samples([1, 2, 3]).cdf(2)',
      'st.linear_regression([1, 2], [3, 5]).slope',
    ].join('\n'));
    for (const key of [
      'pathlib.Path.parent',
      'pathlib.types.PathInfo.is_file',
      'pathlib.PurePath.suffix',
      'pathlib.Path.read_bytes',
      're.I',
      're.Match.span',
      're.Match.group',
      'statistics.NormalDist.cdf',
      'statistics.LinearRegression.slope',
    ]) {
      assert.ok(found.includes(key), key);
    }
  });
  test('resolves pandas accessors, grouped selections, windows and properties', () => {
    const source = [
      'import pandas as pd',
      'df = pd.DataFrame({"team": ["a"], "score": [1]})',
      'df.groupby("team")["score"].mean()',
      'df["team"].str.lower().value_counts()',
      'df["score"].rolling(2, win_type="boxcar").sum()',
      'df["score"].rolling(2).sum()',
      'df.iloc[0]',
      'df.shape',
      'df.columns.tolist()',
      'pd.Series(pd.date_range("2025", periods=3)).dt.year',
    ].join('\n');
    const found = keys(source);
    for (const key of [
      'api.typing.SeriesGroupBy.mean',
      'Series.str.lower',
      'Series.value_counts',
      'api.typing.Window.sum',
      'api.typing.Rolling.sum',
      'DataFrame.iloc',
      'DataFrame.shape',
      'Index.tolist',
      'Series.dt.year',
    ]) {
      assert.ok(found.includes('pandas.' + key), key);
    }
    assert.deepEqual(keys('import pandas as pd\npd = other\npd.NA\npd.Series([1]).dt.year'), []);
  });
  test('resolves NumPy ufunc methods, constants, annotations and slices', () => {
    const source = [
      'import numpy as np',
      'from numpy.typing import NDArray',
      'def f(x: NDArray):',
      '    return np.add.reduce(x[1:].flatten()) + np.pi',
      'np.polynomial.Polynomial([1, 2]).deriv()',
      'np.random.default_rng(1).beta(2, 3)',
    ].join('\n');
    const found = keys(source);
    for (const key of [
      'ufunc.reduce',
      'ndarray.flatten',
      'pi',
      'polynomial.polynomial.Polynomial.deriv',
      'random.Generator.beta',
    ]) {
      assert.ok(found.includes('numpy.' + key), key);
    }
    assert.deepEqual(keys('import numpy as np\nnp = other\nnp.add.reduce(x)\nnp.pi'), []);
  });
  for (const [source, expected] of [
    [
      'import numpy as np\nnp.random.shuffle(x)\nnp.sort(x)\nnp.copy(x)',
      ['numpy.random.shuffle', 'numpy.sort', 'numpy.copy'],
    ],
    ['from numpy.random import shuffle\nshuffle(x)', ['numpy.random.shuffle']],
    ['from itertools import batched as chunk\nchunk(items, 2, strict=True)', ['itertools.batched']],
    ['import math as m\nx = m.pi * 2\nm.sin(m.tau)', ['math.pi', 'math.sin', 'math.tau']],
    ['from math import pi as p\nx = p\np = 3\nprint(p, x.hex())', ['math.pi', 'print', 'float.hex']],
    ['from math.integer import comb as choose\nchoose(5, 2)', ['math.integer.comb']],
    ['import math\nmath.inf.is_integer()', ['math.inf', 'float.is_integer']],
    [
      'import matplotlib.pyplot as plt\nfig, ax = plt.subplots()\nax.plot(x, y)\nfig.savefig(path)',
      ['matplotlib.pyplot.subplots', 'matplotlib.axes.Axes.plot', 'matplotlib.figure.Figure.savefig'],
    ],
    [
      'from matplotlib.pyplot import subplots\nfig, axs = subplots(2, 2)\naxs[0, 1].scatter(x,y).set_alpha(0.5)',
      [
        'matplotlib.pyplot.subplots',
        'matplotlib.axes.Axes.scatter',
        'matplotlib.collections.PathCollection.set_alpha',
      ],
    ],
    [
      'import matplotlib.pyplot as plt\nline, = plt.plot(x, y)\nline.set_color("red")\nline = other\nline.set_color("blue")',
      ['matplotlib.pyplot.plot', 'matplotlib.lines.Line2D.set_color'],
    ],
    [
      'from json import JSONDecoder as Reader\ndef parse(r: Reader): return r.raw_decode(text)',
      ['json.JSONDecoder', 'json.JSONDecoder.raw_decode'],
    ],
    [
      'import json as j\ntry:\n    j.loads(text)\nexcept j.JSONDecodeError as err:\n    err.add_note("config")',
      ['json.loads', 'json.JSONDecodeError', 'json.JSONDecodeError.add_note'],
    ],
    [
      'import json\njson.JSONEncoder().encode(data).strip()',
      ['json.JSONEncoder', 'json.JSONEncoder.encode', 'str.strip'],
    ],
    [
      'from collections.abc import Mapping as M\ndef lookup(x: M[str, int]): return x.get("k")',
      ['collections.abc.Mapping', 'collections.abc.Mapping.get'],
    ],
    [
      'import collections as c\nPoint = c.namedtuple("Point", "x y")\np = Point(1, 2)\np._replace(y=3)._asdict()',
      ['collections.namedtuple', 'collections.namedtuple._replace', 'collections.namedtuple._asdict'],
    ],
    [
      'from collections import abc\nclass Flags(abc.Set): pass\nabc = custom\nisinstance(x, abc.Set)',
      ['collections.abc.Set', 'isinstance'],
    ],
    [
      'from collections import defaultdict as D\nd = D(list)\nd.copy().get("k")',
      ['collections.defaultdict', 'collections.defaultdict.copy', 'collections.defaultdict.get'],
    ],
    ['from numpy import (sort as order,\n zeros)\norder(zeros(3))', ['numpy.sort', 'numpy.zeros']],
    ['import numpy.random as r\nr.shuffle(x)', ['numpy.random.shuffle']],
    ['import pandas as pd\npd.sort(x)', []],
    ['# len(x)\n"np.sort(a)"\n"""sorted(items)"""', []],
    ['items=[1]\nitems.sort()\nitems=other()\nitems.sort()', ['list.sort']],
    [
      'import numpy as n\nx=n.arange(4)\nx.sort()\nn.arange(3).reshape(1,3)',
      ['numpy.arange', 'numpy.ndarray.sort', 'numpy.arange', 'numpy.ndarray.reshape'],
    ],
    [
      'import pandas as pd\ndf=pd.read_csv("x")\ndf.head()\ndf["a"].value_counts()',
      ['pandas.read_csv', 'pandas.DataFrame.head', 'pandas.Series.value_counts'],
    ],
    ['def fun(len):\n  len(x)\nlen(y)', ['len']],
    ['foo.array([1]).sort()\nobj.len(x)\nlen = f\nlen(x)', []],
    ['x.sort()\nx=[]\nx.sort()', ['list.sort']],
    ['import numpy as np\nnp = other\nnp.sort(y)', []],
    ['print(len(\n sorted(a)))', ['print', 'len', 'sorted']],
    ['items = (1, 2)\nitems.count(1)\ntuple(items).index(2)', ['tuple.count', 'tuple', 'tuple.index']],
    [
      'a=0xEA\nb=-3e4\na.bit_length()\nb.is_integer()\n(3j).is_integer()',
      ['int.bit_length', 'float.is_integer'],
    ],
    ['b"abc".decode().removeprefix("a")\nbr"a".lower()', ['bytes.decode', 'str.removeprefix', 'bytes.lower']],
    ['import builtins as b\nlen = custom\nlen(x)\nb.len(x)', ['len']],
    ['from builtins import bytes as B\nB(4)[:2].hex()', ['bytes', 'bytes.hex']],
    ['with open(path) as stream:\n    stream.read()', ['open', 'file.read']],
    ['def rows():\n    yield 1\nrows().close()', ['generator.close']],
    ['async def rows():\n    yield 1\nrows().aclose()', ['agen.aclose']],
    ['try:\n    run()\nexcept ValueError as exc:\n    exc.add_note("failed")', ['BaseException.add_note']],
    ['{v for v in x}.difference(y)\n{k: 1 for k in x}.copy()', ['set.difference', 'dict.copy']],
    [
      'from collections import Counter as T\nc = T("a")\nc.most_common()',
      ['collections.Counter', 'collections.Counter.most_common'],
    ],
    [
      'from numpy.random import default_rng as rng\nrng().normal()',
      ['numpy.random.default_rng', 'numpy.random.Generator.normal'],
    ],
    [
      'from pathlib import Path\nPath("test").with_suffix(".py").exists()',
      ['pathlib.Path', 'pathlib.Path.with_suffix', 'pathlib.Path.exists'],
    ],
    [
      'import matplotlib.pyplot as plt\nplt.scatter(x, y)\nplt.show()',
      ['matplotlib.pyplot.scatter', 'matplotlib.pyplot.show'],
    ],
    [
      'import pandas as pd\npd.DataFrame().assign(x=[1]).query("x>0").head()',
      ['pandas.DataFrame', 'pandas.DataFrame.assign', 'pandas.DataFrame.query', 'pandas.DataFrame.head'],
    ],
  ] as [string, string[]][]) {
    test(source.replaceAll('\n', ' / '), () => assert.deepEqual(keys(source), expected));
  }
  test('only the exact name triggers a hover', () => {
    const hits = parse('print(len(items))');
    assert.equal(at(hits, 7)?.key, 'len');
    assert.equal(at(hits, 5), undefined);
    assert.equal(at(hits, 11), undefined);
  });
  test('in-place assignment fix preserves arguments and respects shadowing', () => {
    const code = 'a=[1]\nx=a.sort(reverse=True)\na.sort()\nsorted = other\ny=a.sort()';
    const hits = parse(code);
    assert.equal(hits[0].warning?.replacement, 'sorted(a, reverse=True)');
    assert.ok(!hits[1].warning);
    assert.ok(hits[2].warning && !hits[2].warning.replacement);
    assert.ok(!parse('a=[1]\nx=a.pop()')[0].warning);
    assert.ok(parse('s={1, 2}\nx=s.update({3})')[0].warning);
    assert.ok(!parse('s={1, 2}\nx=s.pop()')[0].warning);
  });
});
suite('Chat checkpoints', () => {
  const root = mkdtempSync(join(tmpdir(), 'insights-'));
  const owner = 'a'.repeat(64);
  test('branches, compaction and temporary chats keep originals intact', () => {
    const store = new ChatStore(root, owner);
    const first = store.commit(store.create('len', false), 'Question', 'Answer', 0);
    const later = store.commit(first, 'More', 'More details', 0);
    const branch = store.commit(store.branch(later, 2), 'Other', 'Other details', 0);
    assert.equal(store.get(later.id)?.messages[3].content, 'More details');
    assert.equal(branch.parent, later.id);
    const temp = store.commit(store.create('len', true), 'temporary question', 'private', 0);
    assert.ok(!new ChatStore(root, owner).get(temp.id));
    assert.ok(!readFileSync(join(root, 'chats-' + owner + '.json'), 'utf8').includes('private'));
    assert.equal(new ChatStore(root, 'b'.repeat(64)).list().length, 0);
    const long = Array(50).fill({ role: 'user', content: 'a'.repeat(1000) });
    const context = compact(long, 'last question', true);
    assert.ok(context.omitted > 0 && context.summary.length < 2000);
    assert.equal(context.messages.at(-1)?.content, 'last question');
    assert.equal(long.length, 50);
  });
  test('imports 0.4 chat history once for the selected account and retains the original file', () => {
    const folder = mkdtempSync(join(tmpdir(), 'insights-upgrade-'));
    const store = new ChatStore(folder, owner);
    const legacy = join(folder, 'chats.json');
    const now = new Date().toISOString();
    const row = {
      id: 'chat-123',
      title: 'Shuffle',
      functionKey: 'np.random.shuffle',
      createdAt: now,
      updatedAt: now,
      messages: [{ role: 'user', content: 'Does it return a copy?', createdAt: now }],
    };
    const original = JSON.stringify({
      chats: [
        row,
        { ...row, id: 'chat-456', functionKey: 'python.sorted' },
        { ...row, id: 'temp-789' },
        { ...row, id: 'expired', updatedAt: new Date(Date.now() - 31 * 86400000).toISOString() },
      ],
    });
    writeFileSync(legacy, original);
    assert.ok(store.legacy);
    assert.equal(store.list().length, 0);
    store.importLegacy();
    store.importLegacy();
    assert.deepEqual(
      store
        .list()
        .map((chat) => catalog.get(chat.functionKey).key)
        .sort(),
      ['numpy.random.shuffle', 'sorted'],
    );
    assert.deepEqual(store.get(row.id)?.messages, row.messages);
    assert.equal(new ChatStore(folder, 'b'.repeat(64)).list().length, 0);
    assert.equal(readFileSync(legacy, 'utf8'), original);
  });
  test('corrupt history cannot be overwritten', () => {
    const file = join(root, 'chats-' + 'c'.repeat(64) + '.json');
    writeFileSync(file, 'broken');
    assert.throws(() => new ChatStore(root, 'c'.repeat(64)).list());
    assert.ok(existsSync(file));
    assert.equal(readFileSync(file, 'utf8'), 'broken');
  });
});
suite('Provider contracts', () => {
  test('custom API only accepts HTTPS without embedded credentials', () => {
    assert.throws(() => endpoint('http://api.example.org'));
    assert.throws(() => endpoint('https://user:secret@api.example.org'));
    assert.equal(endpoint('https://api.example.org/v1/'), 'https://api.example.org/v1/chat/completions');
  });
  for (const provider of Object.keys(providers) as Provider[]) {
    test(provider + ' sends credentials only in headers and reads its response', async () => {
      const mock = {
        openai: { output: [{ content: [{ text: 'yes' }] }] },
        gemini: { candidates: [{ content: { parts: [{ text: 'yes' }] } }] },
        claude: { content: [{ type: 'text', text: 'yes' }] },
        custom: { choices: [{ message: { content: 'yes' } }] },
      };
      const original = global.fetch;
      global.fetch = async (url, init) => {
        assert.ok(!String(url).includes('test_secret'));
        assert.ok(!String(init?.body).includes('test_secret'));
        assert.equal(init?.redirect, 'error');
        assert.ok(JSON.stringify(init?.headers).includes('test_secret'));
        return Response.json(mock[provider]);
      };
      try {
        const text = await direct(
          { provider, key: 'test_secret', model: 'test', url: 'https://example.org/v1' },
          'system',
          [{ role: 'user', content: 'hello' }],
          new AbortController().signal,
        );
        assert.equal(text, 'yes');
      } finally {
        global.fetch = original;
      }
    });
  }
});
