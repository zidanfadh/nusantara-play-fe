#!/usr/bin/env node
/**
 * Phase 32: end-to-end run of PROT uploads in the browser against the LOCAL backend, the LOCAL database and the LOCAL
 * MinIO (never AWS). NOT part of `pnpm test`. Setup: tests/e2e-local/README.md ("Uploads (Phase 32)").
 *
 *   node tests/e2e-local/uploads-local.e2e.mjs --mode=presigned|legacy [--no-screens]
 *
 * --mode must match how both servers were started (start-backend.ps1 / start-frontend.ps1 -UploadMode).
 * Flow: a kurator creates a DRAFT with a photo, a video and a PDF through the form (progress, cancel + retry, an error)
 * → storage state → a pakar sees the files → admin publishes → public URLs → admin moves it back to REVISI.
 * Every URL is local (checked). Nothing secret is printed.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

const env = (name, fallback) => process.env[name] ?? fallback;
const FRONTEND = env('E2E_FRONTEND', 'http://localhost:3001');
const BACKEND = env('E2E_BACKEND', 'http://localhost:3000/api');
const MINIO = env('E2E_MINIO', 'http://127.0.0.1:9000');
const BUCKET = env('E2E_BUCKET', 'nusantara-play-dev');
const DB_CONTAINER = env('E2E_DB_CONTAINER', 'nusantara-dev-db');
const DB_NAME = env('E2E_DB_NAME', 'nusantara_play_dev');
const MINIO_CONTAINER = env('E2E_MINIO_CONTAINER', 'nusantara-dev-minio');
const CHROME = env('E2E_CHROME', 'C:/Program Files/Google/Chrome/Application/chrome.exe');
const SCREENS = env('E2E_SCREENS', 'D:/dev-cache/screens/phase-32');
const SCRATCH = env('E2E_SCRATCH', 'D:/dev-cache/tmp/phase-32/uploads-e2e');
const PW_DIR = env('PLAYWRIGHT_CORE_DIR', 'D:/dev-cache/tools/pw');

for (const url of [FRONTEND, BACKEND, MINIO]) {
  const host = new URL(url).hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') throw new Error(`Refusing to run against a non-local URL: ${url}`);
}
if (!/_(dev|test)$/.test(DB_NAME)) throw new Error('Refusing to touch a database that is not a local _dev/_test one');

const args = process.argv.slice(2);
const MODE = (args.find((a) => a.startsWith('--mode=')) ?? '--mode=presigned').slice(7);
if (MODE !== 'presigned' && MODE !== 'legacy') throw new Error('--mode=presigned|legacy');
const wantScreens = !args.includes('--no-screens');
const { chromium } = createRequire(join(PW_DIR, 'package.json'))('playwright-core');
mkdirSync(SCREENS, { recursive: true });
mkdirSync(SCRATCH, { recursive: true });

const RUN = `${Date.now().toString(36)}${randomBytes(2).toString('hex')}`;
const PASSWORD = `Rahasia-${RUN}-unggah`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
let current = '';
function check(condition, label) {
  results.push({ scenario: current, label, ok: Boolean(condition) });
  console.log(`  ${condition ? 'PASS' : 'FAIL'}  ${label}`);
  return Boolean(condition);
}

const sql = (query) =>
  execFileSync('docker', ['exec', '-i', DB_CONTAINER, 'psql', '-U', 'postgres', '-d', DB_NAME, '-v', 'ON_ERROR_STOP=1', '-tAc', query], {
    encoding: 'utf8',
  }).trim();
const lit = (v) => `'${String(v).replace(/'/g, "''")}'`;

/** Does the object exist in the local bucket (regardless of who may read it)? Local-only credentials. */
function objectExists(key) {
  try {
    execFileSync('docker', ['exec', '-e', 'MC_CONFIG_DIR=/tmp/mc', MINIO_CONTAINER, 'sh', '-c',
      `mc alias set l http://127.0.0.1:9000 localminio localminio-dev-only >/dev/null && mc stat "l/${BUCKET}/${key}" >/dev/null 2>&1`]);
    return true;
  } catch {
    return false;
  }
}
const keyOf = (url) => {
  const u = new URL(url);
  const prefix = `/${BUCKET}/`;
  return u.pathname.startsWith(prefix) ? decodeURIComponent(u.pathname.slice(prefix.length)) : null;
};
/** The stored media values of a record (the entity's transformer saves each array as a JSON string in jsonb). */
function storedValues(protId) {
  const row = JSON.parse(sql(`SELECT json_build_object('f', "fotoKegiatan", 'v', "videoKegiatan", 'd', dokumen_kurikulum)::text FROM prot WHERE id = ${lit(protId)}`));
  const list = (v) => (typeof v === 'string' ? JSON.parse(v) : v) ?? [];
  return [...list(row.f), ...list(row.v), ...list(row.d)];
}
const anonymous = async (url) => (await fetch(url)).status;

async function rawApi(path, { token, method = 'POST', body } = {}) {
  const res = await fetch(`${BACKEND}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

/**
 * An API call as `who` (an account) or anonymously. start-backend.ps1 issues 20-second access tokens (for the login
 * run), so a 401 means "expired": log in again once and retry.
 */
async function api(path, { as: who, method = 'POST', body } = {}) {
  let res = await rawApi(path, { token: who?.token, method, body });
  if (res.status === 401 && who) {
    const login = await rawApi('/auth/login', { body: { email: who.email, password: PASSWORD } });
    who.token = login.body?.accessToken;
    res = await rawApi(path, { token: who.token, method, body });
  }
  return res;
}

async function account(label, role) {
  const email = `e2e-up-${RUN}-${label}@example.test`;
  const reg = await rawApi('/auth/register', { body: { email, password: PASSWORD, full_name: `E2E ${label}` } });
  if (reg.status !== 201) throw new Error(`register ${label}: ${reg.status}`);
  const id = sql(`SELECT id FROM users WHERE email = ${lit(email)}`);
  sql(`UPDATE users SET role = ${lit(role)} WHERE id = ${lit(id)}; UPDATE user_credentials SET email_verified_at = now() WHERE user_id = ${lit(id)}`);
  const login = await rawApi('/auth/login', { body: { email, password: PASSWORD } });
  if (login.status !== 200) throw new Error(`login ${label}: ${login.status}`);
  return { email, id, token: login.body.accessToken };
}

// Small files with real signatures (the presigned confirm checks the first bytes).
function files() {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(600 * 1024)]);
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypmp42'), randomBytes(3 * 1024 * 1024)]);
  const pdf = Buffer.from('%PDF-1.4\n% e2e test document\n%%EOF\n');
  const fake = Buffer.from('<html><body>not an image</body></html>');
  const out = {
    photo: join(SCRATCH, 'foto-kegiatan.png'),
    video: join(SCRATCH, 'video-kegiatan.mp4'),
    pdf: join(SCRATCH, 'kurikulum.pdf'),
    fake: join(SCRATCH, 'bukan-gambar.png'),
  };
  writeFileSync(out.photo, png);
  writeFileSync(out.video, mp4);
  writeFileSync(out.pdf, pdf);
  writeFileSync(out.fake, fake);
  return out;
}

let browser;
async function newPage(width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('theme', 'light');
    } catch {}
  });
  // Nothing may leave this machine.
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (route) => route.abort());
  return { ctx, page: await ctx.newPage() };
}

const go = (page, path) => page.goto(`${FRONTEND}${path}`, { waitUntil: 'domcontentloaded' });
async function fillStable(page, selector, value) {
  for (let i = 0; i < 5; i += 1) {
    await page.locator(selector).fill(value);
    await sleep(150);
    if ((await page.locator(selector).inputValue()) === value) return;
    await page.waitForLoadState('load').catch(() => {});
  }
  throw new Error(`could not fill ${selector}`);
}
async function uiLogin(page, email) {
  await go(page, '/login');
  await page.waitForLoadState('load').catch(() => {});
  await fillStable(page, '#email', email);
  await fillStable(page, '#password', PASSWORD);
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20_000 });
}

/** The upload requests of the current mode (to slow or fail them). */
const uploadPattern = MODE === 'presigned' ? `${MINIO}/${BUCKET}` : `${FRONTEND}/backend-api/prot/*/*`;

async function fillForm(page, name) {
  await go(page, '/prot/create');
  await page.locator('input[name="nama"]').waitFor({ timeout: 20_000 });
  await page.waitForLoadState('load').catch(() => {});
  await fillStable(page, 'input[name="nama"]', name);
  await page.locator('#prot-target-usia').selectOption('SEMUA_USIA');
  const province = page.locator('select').filter({ hasText: /Aceh/i }).first();
  await province.waitFor({ timeout: 20_000 });
  await province.selectOption({ index: 1 });
  const kab = page.locator('select').filter({ hasText: /Kab|Kota/i }).last();
  await page.waitForFunction(
    () => [...document.querySelectorAll('select')].some((s) => /Kab|Kota/i.test(s.textContent ?? '') && s.options.length > 1),
    null,
    { timeout: 20_000 },
  );
  await kab.selectOption({ index: 1 });
}

async function shot(page, name) {
  if (wantScreens) await page.screenshot({ path: join(SCREENS, `${name}.png`), fullPage: false });
}

async function main() {
  const f = files();
  const owner = await account('kurator', 'kurator_daerah');
  const pakar = await account('pakar', 'pakar');
  const admin = await account('admin', 'admin_kpoti');
  const created = [];

  // ---------------------------------------------------------------------------------------- 1. form, desktop
  current = `1 ${MODE}: create a DRAFT with photo + video + PDF through the form (1440x900)`;
  console.log(`\nScenario ${current}`);
  const { ctx, page } = await newPage(1440, 900);
  await uiLogin(page, owner.email);
  await fillForm(page, `E2E UNGGAH ${MODE} ${RUN}`);
  await page.locator('input[aria-label="Unggah foto kegiatan"]').setInputFiles(f.photo);
  await page.locator('input[aria-label="Unggah video kegiatan"]').setInputFiles(f.video);
  await page.locator('input[aria-label="Unggah dokumen PDF"]').setInputFiles(f.pdf);
  // Slow the file transfer a little so the progress state can be seen and photographed.
  await ctx.route(uploadPattern, async (route) => {
    await sleep(1200);
    await route.continue();
  });
  await page.locator('button[type="submit"]', { hasText: 'Simpan' }).click();
  await page.locator('[data-upload-panel]').waitFor({ timeout: 20_000 });
  await page.locator('[data-upload-item="uploading"]').first().waitFor({ timeout: 20_000 });
  await shot(page, `upload-progress-1440-${MODE}`);
  check(true, 'the upload panel shows per-file progress while uploading');
  await page.waitForURL(/\/prot\/[0-9a-f-]{36}$/, { timeout: 60_000 });
  const protId = new URL(page.url()).pathname.split('/').pop();
  created.push(protId);
  check(Boolean(protId), 'all three files uploaded, then the detail page opened');
  await ctx.unroute(uploadPattern);

  const values = storedValues(protId);
  check(values.length === 3, `three media values stored (${values.length})`);

  if (MODE === 'presigned') {
    check(values.every((v) => v.startsWith(`pending/prot/${protId}/`)), 'stored as private keys pending/prot/<id>/…');
    for (const key of values) {
      check((await anonymous(`${MINIO}/${BUCKET}/${key}`)) === 403, `anonymous GET of ${key.split('/').pop()} → 403`);
    }
    // The owner's page shows them through short-lived presigned URLs that load.
    await page.reload({ waitUntil: 'load' });
    const src = await page.locator('img[src*="X-Amz-Signature"]').first().getAttribute('src').catch(() => null);
    check(Boolean(src) && (await anonymous(src)) === 200, 'owner page: the photo loads from a presigned URL');
  } else {
    check(values.every((v) => v.startsWith(`${MINIO}/${BUCKET}/prot/`)), 'legacy: stored as public URLs under prot/ (as before Phase 32)');
    for (const url of values) check((await anonymous(url)) === 200, `legacy: ${url.split('/').pop()} public at once (unchanged legacy behaviour)`);
  }
  await ctx.close();

  // ---------------------------------------------------------------------------------------- 2. reviewer sees them
  current = `2 ${MODE}: the pakar sees the files`;
  console.log(`\nScenario ${current}`);
  check((await api(`/prot/${protId}/submit-kurasi`, { as: owner, body: {} })).status === 201, 'submitted for review');
  const queue = await api('/verifikasi/queue?limit=100', { as: pakar, method: 'GET' });
  const entry = (queue.body?.data ?? []).find((q) => q.prot_id === protId);
  check(Boolean(entry), 'the record is in the review queue');
  const queuedUrls = [...(entry?.prot?.fotoKegiatan ?? []), ...(entry?.prot?.videoKegiatan ?? []), ...(entry?.prot?.dokumenKurikulum ?? [])];
  check(queuedUrls.length === 3 && !queuedUrls.some((u) => u.startsWith('pending/')), 'queue entry carries viewable URLs, never raw keys');
  check((await api(`/verifikasi/queue/${entry.id}/pick`, { as: pakar })).status === 201, 'pakar picked it');
  const asPakar = await api(`/prot/${protId}`, { as: pakar, method: 'GET' });
  const pakarUrls = [...asPakar.body.fotoKegiatan, ...asPakar.body.videoKegiatan, ...asPakar.body.dokumenKurikulum];
  let allLoad = true;
  for (const url of pakarUrls) allLoad = allLoad && (await anonymous(url)) === 200;
  check(allLoad, `pakar: every file loads (${pakarUrls.length})`);
  if (MODE === 'presigned') check(pakarUrls.every((u) => u.includes('X-Amz-Signature=') && /X-Amz-Expires=(\d+)/.exec(u)[1] <= 900), 'pakar: presigned GETs of at most 15 minutes');
  check((await api(`/prot/${protId}`, { method: 'GET' })).status === 404, 'anonymous: the unpublished record does not exist');
  const review = await api(`/verifikasi/${protId}/review`, { as: pakar, body: { status: 'APPROVED', catatan: 'Uji Phase 32' } });
  check(review.status === 201, `approved (${review.status})`);

  // ---------------------------------------------------------------------------------------- 3. publish
  current = `3 ${MODE}: publish`;
  console.log(`\nScenario ${current}`);
  const published = await api(`/verifikasi/prot/${protId}/publish`, { as: admin, body: {} });
  check(published.status === 201 && published.body.status === 'ARSIP_NASIONAL', `published (${published.status})`);
  const pub = await api(`/prot/${protId}`, { method: 'GET' });
  const publicUrls = [...pub.body.fotoKegiatan, ...pub.body.videoKegiatan, ...pub.body.dokumenKurikulum];
  check(publicUrls.length === 3 && publicUrls.every((u) => !u.includes('X-Amz') && keyOf(u)?.startsWith('prot/')), 'public API: plain public URLs under prot/');
  for (const url of publicUrls) check((await anonymous(url)) === 200, `public GET ${keyOf(url)} → 200`);
  if (MODE === 'presigned') {
    for (const key of values) check(!objectExists(key), `private copy gone: ${key.split('/').pop()}`);
  }
  const { ctx: c3, page: p3 } = await newPage(1440, 900);
  await go(p3, `/prot/${protId}`);
  await p3.locator('img').first().waitFor({ timeout: 20_000 }).catch(() => {});
  await shot(p3, `published-detail-1440-${MODE}`);
  await c3.close();

  // ---------------------------------------------------------------------------------------- 4. back to REVISI
  current = `4 ${MODE}: admin moves it back to REVISI`;
  console.log(`\nScenario ${current}`);
  const back = await api(`/admin/prot/${protId}/revisi`, { as: admin, body: { reason: 'Uji Phase 32: kembali ke revisi' } });
  check(back.status === 200 && back.body.changed === true, `moved to REVISI (${back.status})`);
  const afterValues = storedValues(protId);
  if (MODE === 'presigned') {
    check(afterValues.every((v) => v.startsWith(`pending/prot/${protId}/`)), 'stored as private keys again');
    for (const url of publicUrls) check((await anonymous(url)) === 404, `old public URL ${keyOf(url)} → 404`);
    for (const key of afterValues) check((await anonymous(`${MINIO}/${BUCKET}/${key}`)) === 403, `private again: ${key.split('/').pop()} → 403`);
  } else {
    check(JSON.stringify(afterValues) === JSON.stringify(values), 'legacy URLs stay as they were (not moved; the hidden-media denylist covers them)');
    for (const url of publicUrls) check((await anonymous(url)) === 200, `legacy file still public: ${keyOf(url)} (documented)`);
  }
  check((await api(`/prot/${protId}`, { method: 'GET' })).status === 404, 'anonymous: the record is gone from public view');

  // ---------------------------------------------------------------------------------------- 5. errors, cancel, retry (phone)
  current = `5 ${MODE}: error, cancel and retry in the panel (390x844)`;
  console.log(`\nScenario ${current}`);
  const { ctx: c5, page: p5 } = await newPage(390, 844);
  await uiLogin(p5, owner.email);
  await fillForm(p5, `E2E UNGGAH GAGAL ${MODE} ${RUN}`);
  await p5.locator('input[aria-label="Unggah foto kegiatan"]').setInputFiles([f.photo, f.fake]);
  await p5.locator('input[aria-label="Unggah dokumen PDF"]').setInputFiles(f.pdf);
  let failNext = MODE === 'legacy'; // legacy has no signature check: make one transfer fail on the network instead
  await c5.route(uploadPattern, async (route) => {
    await sleep(1500);
    if (failNext && route.request().url().includes('foto-kegiatan') && route.request().postDataBuffer()?.includes('bukan-gambar')) {
      failNext = false;
      await route.abort('connectionreset');
      return;
    }
    await route.continue();
  });
  await p5.locator('button[type="submit"]', { hasText: 'Simpan' }).click();
  await p5.locator('[data-upload-item="uploading"]').first().waitFor({ timeout: 20_000 });
  await shot(p5, `upload-progress-390-${MODE}`);
  // Cancel while the PDF is still waiting / running, after the first photo.
  await p5.locator('[data-upload-item="done"]').first().waitFor({ timeout: 30_000 });
  await p5.locator('[data-upload-item="error"]').first().waitFor({ timeout: 30_000 });
  await p5.getByRole('button', { name: 'Batalkan' }).click();
  await p5.locator('button', { hasText: /^Coba lagi/ }).waitFor({ timeout: 20_000 });
  const errorText = await p5.locator('[data-upload-item="error"] p').first().textContent();
  check(
    MODE === 'presigned' ? /tidak sesuai dengan jenisnya/.test(errorText ?? '') : /Koneksi terputus/.test(errorText ?? ''),
    `Indonesian reason shown: "${(errorText ?? '').slice(0, 70)}…"`,
  );
  check((await p5.locator('[data-upload-item="cancelled"]').count()) >= 1, 'Batalkan stops the remaining files');
  await shot(p5, `upload-error-390-${MODE}`);
  const failedId = sql(`SELECT id FROM prot WHERE nama = ${lit(`E2E UNGGAH GAGAL ${MODE} ${RUN}`)}`);
  created.push(failedId);
  await c5.unroute(uploadPattern);
  await p5.locator('button', { hasText: /^Coba lagi/ }).click();
  if (MODE === 'presigned') {
    // The cancelled PDF uploads; the file with the wrong contents is refused again, so the panel stays.
    await p5.locator('[data-upload-panel] button', { hasText: /tanpa file yang gagal/ }).waitFor({ timeout: 30_000 });
    check((await p5.locator('[data-upload-item="done"]').count()) === 2, 'retry: the cancelled file uploaded (2 done)');
    check((await p5.locator('[data-upload-item="error"]').count()) === 1, 'the file with the wrong contents stays refused');
  } else {
    // Legacy: the network failure and the cancelled file both go through on retry, then the record opens.
    await p5.waitForURL(/\/prot\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    check(storedValues(failedId).length === 3, 'retry: the failed and the cancelled file uploaded, then the record opened');
  }
  await shot(p5, `upload-retry-390-${MODE}`);
  await c5.close();

  // Desktop error screenshot.
  const { ctx: c6, page: p6 } = await newPage(1440, 900);
  await uiLogin(p6, owner.email);
  await fillForm(p6, `E2E UNGGAH GAGAL2 ${MODE} ${RUN}`);
  await p6.locator('input[aria-label="Unggah foto kegiatan"]').setInputFiles(f.fake);
  if (MODE === 'legacy') await c6.route(uploadPattern, (route) => route.abort('connectionreset'));
  await p6.locator('button[type="submit"]', { hasText: 'Simpan' }).click();
  await p6.locator('[data-upload-item="error"]').first().waitFor({ timeout: 30_000 });
  await shot(p6, `upload-error-1440-${MODE}`);
  created.push(sql(`SELECT id FROM prot WHERE nama = ${lit(`E2E UNGGAH GAGAL2 ${MODE} ${RUN}`)}`));
  await c6.close();

  return { created, users: [owner.id, pakar.id, admin.id] };
}

browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: [`--disk-cache-dir=${SCRATCH}/chrome-cache`],
  env: { ...process.env, TEMP: 'D:/dev-cache/tmp', TMP: 'D:/dev-cache/tmp' },
});
const started = Date.now();
let cleanup = null;
try {
  cleanup = await main();
} catch (error) {
  check(false, `stopped: ${error.message.split('\n')[0]}`);
} finally {
  await browser.close();
}
if (cleanup) {
  // Leave no test data behind (objects are removed by the bucket cleanup below).
  const ids = cleanup.created.filter(Boolean).map(lit).join(', ');
  const users = cleanup.users.map(lit).join(', ');
  const keys = sql(`SELECT coalesce(string_agg(object_key, ' '), '') FROM media_uploads WHERE record_id IN (${ids})`).split(' ').filter(Boolean);
  const urls = cleanup.created.filter(Boolean).flatMap((id) => storedValues(id));
  const toDelete = [...keys, ...urls.map((u) => (u.startsWith('http') ? keyOf(u) : u)).filter(Boolean)];
  for (const key of new Set(toDelete)) {
    try {
      execFileSync('docker', ['exec', '-e', 'MC_CONFIG_DIR=/tmp/mc', MINIO_CONTAINER, 'sh', '-c',
        `mc alias set l http://127.0.0.1:9000 localminio localminio-dev-only >/dev/null && mc rm --force "l/${BUCKET}/${key}" >/dev/null 2>&1 || true`]);
    } catch {}
  }
  sql(`DELETE FROM media_uploads WHERE record_id IN (${ids}); DELETE FROM verifikasi WHERE prot_id IN (${ids}); DELETE FROM verifikasi_queue WHERE prot_id IN (${ids}); DELETE FROM audit_logs WHERE entity_id::text IN (${ids}); DELETE FROM prot WHERE id IN (${ids}); DELETE FROM users WHERE id IN (${users})`);
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed in ${Math.round((Date.now() - started) / 1000)} s (${MODE})`);
process.exitCode = failed.length ? 1 : 0;
