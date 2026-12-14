const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const Updates = require('../src/updates.js');
const Bundle = require('../src/bundle.js');

const api = 'https://api.github.com/repos/simonmcschubert/thornkeep';
const revision = 'a'.repeat(40);
const tree = 'b'.repeat(40);
const target = { revision, tree };
const commit = { sha: revision, commit: { tree: { sha: tree } } };

function github(t, routes) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    calls.push(url);
    assert.ok(Object.hasOwn(routes, url), 'Unexpected download ' + url);
    const data = routes[url];
    return data instanceof Response ? data : Response.json(data);
  });
  return calls;
}

test('stable pins a published release tag and experimental follows main', async (t) => {
  const calls = github(t, {
    [api + '/releases/latest']: { tag_name: 'v1.2.3', draft: false, prerelease: false },
    [api + '/commits/tags%2Fv1.2.3']: commit,
    [api + '/commits/main']: commit,
  });
  assert.deepEqual(await Updates.resolve('stable'), { ...target, label: 'Stable v1.2.3' });
  assert.deepEqual(await Updates.resolve('experimental'), { ...target, label: 'Experimental' });
  assert.deepEqual(calls, [api + '/releases/latest', api + '/commits/tags%2Fv1.2.3', api + '/commits/main']);
});

test('missing release never switches the player to experimental', async (t) => {
  github(t, { [api + '/releases/latest']: new Response(null, { status: 404 }) });
  await assert.rejects(Updates.resolve('stable'), /No public stable release/);
});

test('rejects a pre-release even if returned as latest', async (t) => {
  github(t, { [api + '/releases/latest']: { tag_name: 'v1.0.0', prerelease: true } });
  await assert.rejects(Updates.resolve('stable'), /Invalid stable release/);
});

function downloads(t, paths, corrupt = false) {
  const routes = {};
  const entries = paths.map((path) => {
    const data = readFileSync(resolve(__dirname, '..', path));
    const sha = createHash('sha1')
      .update('blob ' + data.length + '\0')
      .update(data)
      .digest('hex');
    routes['https://raw.githubusercontent.com/simonmcschubert/thornkeep/' + revision + '/' + path] =
      new Response(corrupt ? 'wrong data' : data);
    return { path, type: 'blob', sha };
  });
  routes[api + '/git/trees/' + tree + '?recursive=1'] = { sha: tree, tree: entries };
  return github(t, routes);
}

test('a pinned download produces the same portable file as a local build', async (t) => {
  const paths = [];
  function read(path, encoding = 'utf8') {
    paths.push(path);
    return readFileSync(resolve(__dirname, '..', path), encoding);
  }
  const expected = Bundle.assemble(read('index.html'), read);
  // The updater stores the whole portable build as JSON in localStorage.
  assert.ok(JSON.stringify({ ...target, html: expected }).length < 5 * 1024 * 1024);
  const markup = expected.split('<script>')[0];
  assert.doesNotMatch(markup, /<script defer src=|<link rel="stylesheet"|src="assets\//);
  downloads(t, paths);
  assert.equal(await Updates.download(target), expected);
});

test('rejects a changed blob or incomplete update before installation', async (t) => {
  downloads(t, ['index.html'], true);
  await assert.rejects(Updates.download(target), /Verification failed for index.html/);
  t.mock.restoreAll();
  downloads(t, ['index.html']);
  await assert.rejects(Updates.download(target), /Missing game file/);
});
