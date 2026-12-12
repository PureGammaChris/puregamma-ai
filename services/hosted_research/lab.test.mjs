import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { createContext, runInContext } from 'node:vm';

const script = readFileSync(new URL('./lab.js', import.meta.url), 'utf8');

function element() {
  return {
    children: [],
    dataset: {},
    setAttribute() {},
    append(...children) { this.children.push(...children); },
    replaceChildren() { this.children = []; },
  };
}

function openLab() {
  const elements = new Map();
  const requests = [];
  function getElementById(id) {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  }
  const context = createContext({
    document: { createElement: element, getElementById },
    fetch(path) {
      if (path === '/research-lab/status') {
        return Promise.resolve({ ok: true, json: async () => ({ hosted: false }) });
      }
      return new Promise(resolve => requests.push({ path, resolve }));
    },
  });
  runInContext(script, context);
  return {
    getElementById,
    requests,
    select(source) {
      return getElementById('choices').children.find(button => button.dataset.key === source).onclick();
    },
    snapshotDigest() { return runInContext('snapshot.digest', context); },
  };
}

function evidence(release, digest) {
  return { ok: true, json: async () => ({
    repo: 'fixture/releases',
    url: 'https://example.invalid/releases',
    observed: 1797033600,
    digest,
    items: [{ n: 1, release, excerpt: 'Public update' }],
  }) };
}

const latestDigest = 'a'.repeat(64);

for (const [outcome, response] of [
  ['success', evidence('old release', 'b'.repeat(64))],
  ['failure', { ok: false, status: 503 }],
]) {
  test(`returning to Spot ignores an earlier Spot ${outcome}`, async () => {
    const lab = openLab();
    const switched = lab.select('ccxt');
    const reopened = lab.select('spot');
    assert.deepEqual(lab.requests.map(request => request.path), [
      '/research-lab/evidence/spot',
      '/research-lab/evidence/ccxt',
      '/research-lab/evidence/spot',
    ]);

    const [firstSpot, ccxt, latestSpot] = lab.requests;
    ccxt.resolve(evidence('CCXT release', 'c'.repeat(64)));
    latestSpot.resolve(evidence('new release', latestDigest));
    await Promise.all([switched, reopened]);
    const latestMetadata = lab.getElementById('meta').textContent;
    assert.match(latestMetadata, /aaaaaaaaaa/);

    firstSpot.resolve(response);
    await setImmediate();
    const rendered = lab.getElementById('feed').children;
    assert.deepEqual(rendered.map(row => row.children[0].textContent), ['[1]　new release']);
    assert.equal(lab.getElementById('meta').textContent, latestMetadata);
    assert.equal(lab.snapshotDigest(), latestDigest);
  });
}
