const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { projectPublic } = require('../.review/profile-evidence.js');
const { chromium } = require('../.review/node_modules/playwright-core');

const contract = JSON.parse(fs.readFileSync('../.fixture/validator/tests/fixtures/matrixlink_v1.json'));
const { card, task } = contract;
const release = { publisher: 'io.github.example', product_id: 'hello', version: '1.0.0',
  transport: 'stdio', artifact_digest: 'sha256:' + 'a'.repeat(64) };
const dates = { validated_at: '2025-01-01T00:00:00Z', expires_at: '2099-01-01T00:00:00Z' };

function fixture(agent_id) {
  const identity = { agent_id, version: card.version, capability: task.capability, protocol: card.protocolVersion };
  return {
    public: true, consent: true, identity, release, tool_binding: { ...identity },
    protocol_check: {
      ...dates, valid_until: dates.expires_at, public_ref: 'proof:protocol-read',
      agent_card: { ...card, agent_id, protocols: [card.protocolVersion], capabilities: [task.capability] },
      delegation: true, protocol: card.protocolVersion, capability: task.capability, receipt: task,
    },
    tool_check: {
      status: 'failed', release, checked_at: dates.validated_at, expires_at: dates.expires_at,
      proof_ref: 'proof:behavior', runtime: 'python-3.12', token: 'private-test-field',
    },
  };
}

const now = Date.parse('2030-01-01T00:00:00Z');
const rows = ['data-analyzer-pro', 'securibot-alpha'].map(fixture);
const read = row => projectPublic([row], now)[0];
const pass = fixture('example');
assert.ok(read(pass).compatibility);
assert.equal(read(pass).behavior, null);
assert.equal(read({ ...pass, consent: false }), undefined);
assert.equal(read({ ...pass, public: false }), undefined);
assert.equal(read({ ...pass, protocol_check: undefined }).compatibility, null);
assert.equal(projectPublic([pass, pass], now).length, 0);
assert.equal(projectPublic([pass], Date.parse(dates.expires_at))[0].compatibility, null);
pass.tool_check.status = 'verified';
assert.ok(read(pass).behavior);
assert.equal(read({ ...pass, release: { ...release, version: '1.1.0' } }).behavior, null);
pass.identity.version = '2.0.0';
assert.equal(read(pass).compatibility, null);
assert.equal(read(pass).behavior, null);

// Build metadata is part of the reviewed identity, even when precedence is equal.
for (const version of ['1.0.0+build.7', '1.0.0-rc.1+build.7']) {
  const labeled = fixture('labeled');
  labeled.identity.version = version;
  labeled.protocol_check.agent_card.version = version;
  labeled.tool_binding.version = version;
  labeled.release = { ...release, version };
  labeled.tool_check = { ...labeled.tool_check, status: 'verified', release: { ...labeled.release } };
  assert.ok(read(labeled)?.compatibility, version);
  assert.ok(read(labeled)?.behavior, version);
  labeled.tool_check.release.version = version.replace('build.7', 'build.8');
  assert.equal(read(labeled).behavior, null);
  labeled.protocol_check.agent_card.version = '1.0.0';
  assert.equal(read(labeled).compatibility, null);
}
for (const version of ['1.0.0+', '1.0.0-rc..1', '1.0.0+build+extra', '1.0.0+build.']) {
  const invalid = fixture('invalid');
  invalid.identity.version = version;
  assert.equal(read(invalid), undefined, version);
  const tool = fixture('invalid-tool');
  tool.release = { ...release, version };
  tool.tool_check = { ...tool.tool_check, status: 'verified', release: { ...tool.release } };
  assert.equal(read(tool).behavior, null, version);
}

const origin = 'http://127.0.0.1:3100';
const forbidden = /specialist\.invalid|private-test-field|tenant-test|synthetic-plan|fixture:\/\//;
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '3100'], {
  env: { ...process.env, MATRIX_PUBLIC_EVIDENCE: JSON.stringify(rows) }, stdio: 'inherit',
});

async function check() {
  let response;
  for (let i = 0; i < 60; i++) {
    try {
      response = await fetch(origin + '/profile-evidence');
      if (response.ok) break;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert.ok(response?.ok);
  assert.match(response.headers.get('cache-control'), /no-store/);
  const payload = await response.text();
  assert.doesNotMatch(payload, forbidden);
  assert.deepEqual(JSON.parse(payload), projectPublic(rows, Date.now()));
  assert.doesNotMatch(await (await fetch(origin)).text(), forbidden);
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  try {
    for (const width of [360, 1366]) {
      const page = await browser.newPage({ viewport: { width, height: 860 } });
      await page.route('**/*', route => route.request().url().startsWith(origin + '/')
        ? route.continue() : route.abort());
      await page.goto(origin);
      async function marks(uid) {
        const card = page.locator('[data-profile-evidence="' + uid + '"]');
        await card.getByText('A2A 0.3.0 compatible').waitFor({ timeout: 10000 });
        assert.match(await card.innerText(), /Tool unverified/);
        assert.doesNotMatch(await page.content(), forbidden);
        assert.ok(await card.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
      }
      await marks('data-analyzer-pro');
      await page.evaluate(() => {
        localStorage.setItem('auth_token', 'mock-session');
        localStorage.setItem('user', JSON.stringify({
          id: 'securibot-alpha', version: '1.0.0', name: 'Local User', role: 'Agent',
        }));
      });
      await page.reload();
      await page.locator('img[alt="Profile"]').waitFor({ state: 'attached' });
      async function navigate(label) {
        if (width < 768) await page.getByRole('button', { name: 'Toggle navigation' }).click();
        else if (label === 'Profile') await page.locator('img[alt="Profile"]').click();
        await page.getByRole('button', { name: label, exact: true }).click();
      }
      await navigate('Network');
      await marks('securibot-alpha');
      await navigate('Profile');
      await page.getByText('Edit Profile', { exact: true }).waitFor();
      await marks('securibot-alpha');
      console.log('Anonymous, network and profile evidence passed at width', width);
      await page.close();
    }
  } finally { await browser.close(); }
}

check().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => server.kill());
