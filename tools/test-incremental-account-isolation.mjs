import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// Chromium supplies the real IndexedDB engine. Device state, network and auth
// services are fixtures only; apiClient's request and retry logic is real.
async function browserScenario(journal, sync) {
  const nativeFetch = window.fetch.bind(window);
  const report = [];
  const check = (condition, message) => {
    if (!condition) throw new Error(message);
    report.push(message);
    void nativeFetch('/progress', { method: 'POST', body: message });
  };
  const fakeToken = subject => `eyJhbGciOiJub25lIn0.${btoa(JSON.stringify({ sub: subject, exp: 4102444800 })).replace(/=+$/, '')}.fictional`;
  const AUTH = 'dc_online_auth_supabase_v1';
  const select = (owner, nasAlias = null) => {
    window.__dc_primary_auth_user_id = owner;
    if (owner) localStorage.setItem(AUTH, JSON.stringify({ authProvider: 'supabase', supabaseUserId: owner, supabaseAccessToken: fakeToken(owner) }));
    else localStorage.removeItem(AUTH);
    journal.setIncrementalJournalAccount(owner, nasAlias);
  };
  const add = (value, id = 'shared', scope) => journal.recordIncrementalChange({ entityType: 'profile', entityId: id, payload: { value }, updatedAt: 10 }, scope);
  const values = rows => rows.map(entry => entry.payload.value).sort().join(',');
  const rows = owner => journal.listIncrementalChanges(owner);
  const pending = (provider, scope) => journal.listUnsyncedIncrementalChanges(provider, scope);
  const deferred = () => {
    let release;
    const done = new Promise(resolve => { release = resolve; });
    return { done, release };
  };
  const sends = [];
  let intercept;
  let refresh;
  window.__testRefresh = async () => ({ data: { session: refresh ? await refresh() : null } });
  window.fetch = async (url, init) => {
    const path = new URL(url).pathname;
    const authorization = new Headers(init.headers).get('authorization');
    const subject = authorization ? JSON.parse(atob(authorization.split('.')[1])).sub : null;
    if (path.endsWith('/status')) return Response.json({ capabilities: { incremental: true } });
    if (path.includes('/incremental') && init.method === 'POST' || path.endsWith('/cloud-storage/upload')) {
      const body = JSON.parse(init.body);
      sends.push({ subject, path, values: values(body.changes || JSON.parse(body.content).changes) });
      if (intercept) return intercept();
      return Response.json({ ok: true });
    }
    if (path.includes('/incremental')) {
      if (intercept) return intercept();
      return Response.json({ changes: [] });
    }
    throw new Error(`Unexpected fixture request: ${path}`);
  };
  const provider = 'google_drive';
  try {
    check((await journal.readQuarantinedIncrementalJournal()).length === 0, 'Quarantine lookup leaves a fresh install empty');
    await new Promise((resolve, reject) => {
      const request = indexedDB.open('dc-incremental-backup-v1', 1);
      request.onupgradeneeded = () => {
        const changes = request.result.createObjectStore('changes', { keyPath: 'key' });
        changes.put({ key: 'profile:shared', entityType: 'profile', entityId: 'shared', op: 'upsert', revision: 'v1', updatedAt: 1, payload: { value: 'legacy' } });
        request.result.createObjectStore('meta', { keyPath: 'key' }).put({ key: 'synced:google_drive:profile:shared', value: { revision: 'v1' } });
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => { request.result.close(); resolve(); };
    });

    select(null);
    const guest = journal.captureIncrementalJournalScope();
    await add('guest');
    window.__testOnline = true;
    check((await sync.flushIncrementalRemoteSyncForProvider(provider)).attempted === 0 && sends.length === 0, 'Guest rows remain local even online');
    select('fixture-A');
    const aFirstScope = journal.captureIncrementalJournalScope();
    const localCaptureBeforeSwitch = add('A');
    select('fixture-B');
    const bScope = journal.captureIncrementalJournalScope();
    await Promise.all([localCaptureBeforeSwitch, add('B')]);
    check(values(await rows()) === 'B' && values(await rows(aFirstScope)) === 'A', 'Writes started under A retain A through switch to B with the same entity key');
    check(values(await rows(guest)) === 'guest', 'Guest data does not enter the account journal');
    check(values(await journal.readQuarantinedIncrementalJournal()) === 'legacy', 'V1 rows remain explicitly recoverable without attribution');
    check(values((await journal.exportIncrementalJournal()).changes) === 'B', 'Normal account export omits guest and legacy rows');

    await sync.flushIncrementalRemoteSyncForProvider(provider);
    select('fixture-A');
    const aScope = journal.captureIncrementalJournalScope();
    check(sends.length === 1 && sends[0].subject === 'fixture-B' && sends[0].values === 'B', 'Transport sends only B and uses B bearer');
    check(values(await pending(provider, aScope)) === 'A' && (await pending(provider, bScope)).length === 0, 'Acquittements are isolated by account');
    check(values(await pending('onedrive', bScope)) === 'B', 'Different destinations maintain separate acquittements');
    check(!journal.isIncrementalJournalScopeCurrent(aFirstScope), 'A–B–A invalidates the first A generation');

    window.__testOnline = false;
    await add('A-offline', 'offline');
    await sync.flushIncrementalRemoteSyncForProvider(provider);
    select(null);
    await add('guest-after-logout', 'logout');
    check(sends.length === 1 && values(await rows()) === 'guest,guest-after-logout', 'Offline logout keeps A pending and opens the former guest namespace');
    select('fixture-A');
    window.__testOnline = true;
    await sync.flushIncrementalRemoteSyncForProvider(provider);
    check(sends[1].values === 'A,A-offline' && sends[1].subject === 'fixture-A', 'Returning to A sends retained work without B or guest changes');

    await add('A-pending', 'pending');
    const oldRequest = deferred();
    const releaseResponse = deferred();
    intercept = async () => { oldRequest.release(); await releaseResponse.done; return Response.json({ ok: true }); };
    const flushA = sync.flushIncrementalRemoteSyncForProvider(provider);
    await oldRequest.done;
    select('fixture-B');
    await add('B-new', 'new');
    releaseResponse.release();
    const lateA = await flushA;
    intercept = null;
    check(lateA.synced === 0 && values(await pending(provider, bScope)) === 'B-new', 'A late upload receipt cannot acknowledge any row after switch to B');
    select('fixture-A');
    check(values(await pending(provider, journal.captureIncrementalJournalScope())) === 'A-pending', 'A can retry the upload with the late receipt');

    const countBefore = sends.length;
    localStorage.setItem(AUTH, JSON.stringify({ authProvider: 'supabase', supabaseUserId: 'fixture-A', supabaseAccessToken: fakeToken('fixture-B') }));
    const mismatched = await sync.flushIncrementalRemoteSyncForProvider(provider);
    check(mismatched.synced === 0 && sends.length === countBefore, 'Actual apiClient rejects a bearer for B before sending A bytes');

    select('fixture-A');
    let refreshStarted = deferred();
    const releaseRefresh = deferred();
    refresh = async () => { refreshStarted.release(); return releaseRefresh.done; };
    intercept = () => Response.json({ error: 'synthetic 401' }, { status: 401 });
    const retryA = sync.flushIncrementalRemoteSyncForProvider(provider);
    await refreshStarted.done;
    select('fixture-B');
    releaseRefresh.release({ access_token: fakeToken('fixture-B'), user: { id: 'fixture-B' } });
    const switched = await retryA;
    intercept = null;
    refresh = null;
    check(switched.synced === 0 && sends.length === countBefore + 1 && sends.at(-1).subject === 'fixture-A', 'Actual apiClient stops a 401 retry after refresh switches from A to B');

    select('fixture-A');
    const checkpointA = journal.captureIncrementalJournalScope();
    await add('A-late-write', 'late');
    const pullStarted = deferred();
    const releasePull = deferred();
    intercept = async () => { pullStarted.release(); await releasePull.done; return Response.json({ changes: [{ payload: { value: 'remote-A' } }] }); };
    const pullA = sync.fetchRemoteIncrementalChanges(provider);
    await pullStarted.done;
    select('fixture-B');
    releasePull.release();
    check((await pullA).length === 0, 'A remote read in flight does not return A deltas into B');
    intercept = null;
    await journal.markIncrementalCheckpoint({ throughUpdatedAt: 10, provider }, checkpointA);
    check(values(await rows()) === 'B,B-new', 'An obsolete A checkpoint cannot compact B');
    const checkpointB = journal.captureIncrementalJournalScope();
    await journal.markIncrementalCheckpoint({ throughUpdatedAt: 9, provider }, checkpointB);
    check(values(await rows()) === 'B,B-new', 'Compaction retains active rows newer than the checkpoint cutoff');
    await journal.markIncrementalCheckpoint({ throughUpdatedAt: 10, provider }, checkpointB);
    check((await rows()).length === 0 && values(await rows(checkpointA)).includes('A-late-write'), 'A valid B checkpoint compacts B only');
    check(values(await journal.readQuarantinedIncrementalJournal()) === 'legacy', 'Scoped compaction leaves legacy quarantine unchanged');

    select('fixture-A');
    const beforeNasAlias = journal.captureIncrementalJournalScope();
    const oldTransportRows = await pending(provider, beforeNasAlias);
    select('fixture-A', 'fixture-nas-A');
    check(journal.isIncrementalJournalScopeCurrent(beforeNasAlias), 'A bridge alias change leaves the local generation valid for the same owner');
    check(!await journal.markIncrementalProviderSynced(provider, oldTransportRows, beforeNasAlias), 'A stale transport alias cannot acknowledge rows for the same owner');
    localStorage.setItem('dc_nas_access_token_v1', fakeToken('fixture-nas-A'));
    await sync.flushIncrementalRemoteSyncForProvider('founder_nas');
    check(sends.at(-1).subject === 'fixture-nas-A' && sends.at(-1).path === '/account/incremental-changes', 'Existing NAS bearer alias is accepted only when linked to A by the active session');
    localStorage.setItem('dc_nas_access_token_v1', fakeToken('fixture-nas-B'));
    const previousSends = sends.length;
    const r2Rejected = await sync.flushIncrementalRemoteSyncForProvider('cloud_r2');
    check(r2Rejected.synced === 0 && sends.length === previousSends, 'R2 wrapper propagates bearer guard to the actual apiClient');
    localStorage.setItem('dc_nas_access_token_v1', fakeToken('fixture-nas-A'));
    await sync.flushIncrementalRemoteSyncForProvider('cloud_r2');
    check(sends.at(-1).path === '/account/cloud-storage/upload' && sends.at(-1).values.includes('A-pending'), 'R2 wrapper sends the authenticated A journal');
    await nativeFetch('/report', { method: 'POST', body: JSON.stringify({ report }) });
  } catch (error) {
    await nativeFetch('/report', { method: 'POST', body: JSON.stringify({ report, error: error.stack || String(error) }) });
  }
}

const r2Unused = '() => { throw new Error("R2 direct fixture: unexpected operation"); }';
const stubs = {
  serverConfig: 'export const getNasApiUrl = () => "http://127.0.0.1"; export const isNasDataSyncEnabled = () => false; export const isNasProviderEnabled = () => false;',
  nasApi: 'export const nasRestoreSession = async () => null;',
  supabaseClient: 'export const supabase = { auth: { getSession: async () => ({ data: { session: null } }), refreshSession: () => window.__testRefresh() } };',
  authSessionGuard: 'export const isFreshSupabaseAccessToken = () => true; export const isJwtFresh = () => true;',
  offlineFirstRuntime: 'export const initOfflineFirstRuntime = () => {}; export const shouldAttemptRemoteWork = () => window.__testOnline === true;',
  storagePlans: 'export const loadStoragePrefs = () => ({ selectedDestination: "google_drive" });',
  directR2BackupApi: [
    'export const getDirectR2Usage = async () => ({ premium: true });',
    'export const isDirectR2PremiumWriteAllowed = usage => usage?.premium === true;',
    'export const isDirectR2BackupId = () => false;',
    ...['createDirectR2Backup','deleteDirectR2Backup','downloadDirectR2Backup','emptyDirectR2Trash','createDirectR2StorageCheckout','verifyDirectR2StorageCheckout','getDirectR2BillingStatus','listDirectR2Backups','restoreDirectR2Backup'].map(name => `export const ${name} = ${r2Unused};`),
  ].join('\n'),
};
const checkout = fileURLToPath(new URL('../', import.meta.url));
const bundled = await build({
  bundle: true, write: false, platform: 'browser',
  stdin: { resolveDir: checkout, contents: `import * as journal from './src/lib/incrementalBackupJournal';
    import * as sync from './src/lib/incrementalRemoteSync';
    (${browserScenario.toString()})(journal, sync);` },
  plugins: [{ name: 'local-fixtures', setup(builder) {
    builder.onResolve({ filter: /^\.\// }, args => Object.hasOwn(stubs, args.path.slice(2)) ? { path: args.path.slice(2), namespace: 'stub' } : null);
    builder.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({ contents: stubs[args.path] }));
  } }],
});
const temp = await mkdtemp(join(tmpdir(), 'mss-incremental-account-test-'));
let reportOutcome;
const received = new Promise(resolve => { reportOutcome = resolve; });
let latestProgress = "Chromium has not initialized the test page";
const localRequests = [];
const server = createServer((request, response) => {
  localRequests.push(`${request.method} ${request.url}`);
  if (request.method === 'POST' && request.url === '/progress') {
    let body = '';
    request.on('data', chunk => { body += chunk; });
    request.on('end', () => { latestProgress = body; response.writeHead(204).end(); });
  } else if (request.method === 'POST' && request.url === '/report') {
    let body = '';
    request.on('data', chunk => { body += chunk; });
    request.on('end', () => { reportOutcome(JSON.parse(body)); response.writeHead(204).end(); });
  } else if (request.url === '/test.js') {
    response.writeHead(200, { 'Content-Type': 'application/javascript' }).end(bundled.outputFiles[0].text);
  } else {
    response.writeHead(200, { 'Content-Type': 'text/html' }).end(`<!doctype html><script>window.addEventListener('error', event => { const request = new XMLHttpRequest(); request.open('POST', '/report'); request.send(JSON.stringify({ report: [], error: event.message })); });</script><script src="/test.js"></script>`);
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = spawn(process.env.CHROMIUM_BIN || 'chromium', [
  '--headless=new', '--no-sandbox', '--no-first-run', '--disable-gpu', '--disable-dev-shm-usage', '--disable-background-networking', '--no-proxy-server',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', `--user-data-dir=${temp}`,
  `http://127.0.0.1:${server.address().port}/`,
], { stdio: 'ignore' });
const closed = new Promise(resolve => browser.once('close', resolve));
let timer;
try {
  const result = await Promise.race([
    received,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`Chromium test timed out after: ${latestProgress} (${localRequests.join(', ')})`)), 20000); }),
    closed.then(code => { throw new Error(`Chromium exited before reporting: ${code}`); }),
    new Promise((_, reject) => browser.once('error', reject)),
  ]);
  for (const proof of result.report) console.log(`OK ${proof}`);
  assert.equal(result.error, undefined, result.error);
  console.log(`PASS ${result.report.length} account isolation assertions in Chromium`);
} finally {
  clearTimeout(timer);
  server.closeAllConnections();
  server.close();
  browser.kill();
  await closed;
  await rm(temp, { recursive: true, force: true, maxRetries: 3 });
}
