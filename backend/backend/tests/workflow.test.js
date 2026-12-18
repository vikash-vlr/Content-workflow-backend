// End-to-end workflow test: registration -> submit -> review -> publish, with RBAC checks.
// Uses a throw-away SQLite *file* (real database), never in-memory storage.
const os = require('os');
const path = require('path');
const fs = require('fs');
const test = require('node:test');
const assert = require('node:assert/strict');

const dbFile = path.join(os.tmpdir(), `kb-test-${Date.now()}.sqlite`);
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.SQLITE_PATH = dbFile;
process.env.DATABASE_URL = '';
process.env.ADMIN_EMAIL = 'admin@test.com';
process.env.ADMIN_PASSWORD = 'Admin@123';

const app = require('../src/app');
const { initDatabase, ensureAdmin } = require('../src/bootstrap');
const { sequelize } = require('../src/models');

let server, base;
const state = {};

async function api(method, url, { token, body } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

test.before(async () => {
  await initDatabase();
  await ensureAdmin();
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  server.close();
  await sequelize.close();
  fs.rmSync(dbFile, { force: true });
});

test('health check reports a connected database', async () => {
  const r = await api('GET', '/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.data.database, 'connected');
});

test('APIs are protected: no token -> 401, bad token -> 401', async () => {
  assert.equal((await api('GET', '/api/articles/published')).status, 401);
  assert.equal((await api('GET', '/api/articles/mine', { token: 'abc' })).status, 401);
});

test('registration always creates a CONTRIBUTOR (role escalation ignored)', async () => {
  const r = await api('POST', '/api/auth/register', {
    body: { name: 'Alice', email: 'alice@test.com', password: 'secret1', role: 'ADMIN' },
  });
  assert.equal(r.status, 201);
  assert.equal(r.data.user.role, 'CONTRIBUTOR');
  state.alice = r.data.token;

  const b = await api('POST', '/api/auth/register', {
    body: { name: 'Bob', email: 'bob@test.com', password: 'secret1' },
  });
  state.bob = b.data.token;

  const dup = await api('POST', '/api/auth/register', {
    body: { name: 'Alice', email: 'alice@test.com', password: 'secret1' },
  });
  assert.equal(dup.status, 409);
});

test('login works for admin and rejects wrong passwords', async () => {
  const bad = await api('POST', '/api/auth/login', {
    body: { email: 'admin@test.com', password: 'nope' },
  });
  assert.equal(bad.status, 401);
  const ok = await api('POST', '/api/auth/login', {
    body: { email: 'admin@test.com', password: 'Admin@123' },
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.user.role, 'ADMIN');
  state.admin = ok.data.token;
});

test('contributor creates an article -> stored as PENDING (client cannot force APPROVED)', async () => {
  const r = await api('POST', '/api/articles', {
    token: state.alice,
    body: { title: 'Deploy guide', content: 'Step one, step two, step three.', status: 'APPROVED' },
  });
  assert.equal(r.status, 201);
  assert.equal(r.data.article.status, 'PENDING');
  state.articleId = r.data.article.id;
});

test('PENDING article is hidden from the published list and from other users', async () => {
  const pub = await api('GET', '/api/articles/published', { token: state.bob });
  assert.equal(pub.data.articles.length, 0);

  const other = await api('GET', `/api/articles/${state.articleId}`, { token: state.bob });
  assert.equal(other.status, 404);

  const own = await api('GET', `/api/articles/${state.articleId}`, { token: state.alice });
  assert.equal(own.status, 200);

  const mine = await api('GET', '/api/articles/mine', { token: state.alice });
  assert.equal(mine.data.articles[0].status, 'PENDING');
});

test('role-based access control on APIs', async () => {
  const id = state.articleId;
  assert.equal((await api('PATCH', `/api/articles/${id}/approve`, { token: state.alice })).status, 403);
  assert.equal((await api('GET', '/api/articles/review', { token: state.alice })).status, 403);
  assert.equal((await api('POST', '/api/articles', { token: state.admin, body: { title: 'abc', content: 'x'.repeat(20) } })).status, 403);
  assert.equal((await api('GET', '/api/articles/mine', { token: state.admin })).status, 403);
});

test('admin sees the review queue and approves -> article becomes published', async () => {
  const queue = await api('GET', '/api/articles/review?status=PENDING', { token: state.admin });
  assert.equal(queue.data.articles.length, 1);

  const r = await api('PATCH', `/api/articles/${state.articleId}/approve`, { token: state.admin });
  assert.equal(r.status, 200);
  assert.equal(r.data.article.status, 'APPROVED');

  const pub = await api('GET', '/api/articles/published', { token: state.bob });
  assert.equal(pub.data.articles.length, 1);
  const view = await api('GET', `/api/articles/${state.articleId}`, { token: state.bob });
  assert.equal(view.status, 200);
});

test('a reviewed article cannot be reviewed again; approved articles are locked', async () => {
  const again = await api('PATCH', `/api/articles/${state.articleId}/reject`, { token: state.admin });
  assert.equal(again.status, 409);
  const edit = await api('PUT', `/api/articles/${state.articleId}`, {
    token: state.alice,
    body: { title: 'Changed title', content: 'Changed content here.' },
  });
  assert.equal(edit.status, 409);
});

test('rejection flow: rejected stays hidden, author can fix and resubmit', async () => {
  const c = await api('POST', '/api/articles', {
    token: state.alice,
    body: { title: 'Draft notes', content: 'too short but valid text' },
  });
  const id = c.data.article.id;

  const rej = await api('PATCH', `/api/articles/${id}/reject`, {
    token: state.admin,
    body: { reason: 'Needs more detail' },
  });
  assert.equal(rej.data.article.status, 'REJECTED');
  assert.equal(rej.data.article.rejectionReason, 'Needs more detail');

  const pub = await api('GET', '/api/articles/published', { token: state.bob });
  assert.equal(pub.data.articles.length, 1); // still only the approved one

  const fix = await api('PUT', `/api/articles/${id}`, {
    token: state.alice,
    body: { title: 'Draft notes v2', content: 'Now with plenty more detail.' },
  });
  assert.equal(fix.data.article.status, 'PENDING');
  assert.equal(fix.data.article.rejectionReason, null);

  // someone else cannot edit it
  const hack = await api('PUT', `/api/articles/${id}`, {
    token: state.bob,
    body: { title: 'Hacked title', content: 'Hacked content here.' },
  });
  assert.equal(hack.status, 404);
});

test('validation errors return 400', async () => {
  const r = await api('POST', '/api/articles', { token: state.alice, body: { title: 'a', content: 'b' } });
  assert.equal(r.status, 400);
});
