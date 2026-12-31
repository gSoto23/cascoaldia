// From this computer, through the internet, like a phone. node measure.mjs <address> <what fill.mjs printed>
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
const [, , API, file] = process.argv;
const { phones, managers, people } = JSON.parse(readFileSync(file));
let failedAll = 0;
const call = async (path, { token, cookie, body, raw, method } = {}) => {
  const started = performance.now();
  const r = await fetch(API + path, {
    method: method ?? (body || raw ? 'POST' : 'GET'),
    headers: {
      ...(token && { 'x-link': token }),
      ...(cookie && { cookie, origin: new URL(API).origin }),
      ...(body && { 'content-type': 'application/json' }),
      ...(raw && { 'content-type': 'image/jpeg' }),
    },
    ...(body && { body: JSON.stringify(body) }),
    ...(raw && { body: raw }),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => undefined);
  const size = r ? (await r.arrayBuffer().catch(() => new ArrayBuffer(0))).byteLength : 0;
  return { status: r?.status ?? 0, ms: performance.now() - started, size };
};
const at = (s, p) => Math.round(s[Math.ceil(s.length * p) - 1] ?? 0);
async function run(name, together, calls) {
  const started = performance.now(),
    answers = [],
    queue = calls.values();
  await Promise.all(
    Array.from({ length: together }, async () => {
      for (const one of queue) answers.push(await one());
    }),
  );
  const s = (performance.now() - started) / 1000,
    t = answers.map((a) => a.ms).sort((a, b) => a - b);
  const bad = answers.filter(({ status }) => status < 200 || status > 299);
  failedAll += bad.length;
  console.log(
    `${new Date().toISOString().slice(11, 19)} ${name}: ${answers.length} in ${s.toFixed(1)}s, ${Math.round(answers.length / s)}/s, half ${at(t, 0.5)}, 95% ${at(t, 0.95)}, worst ${at(t, 1)} ms, ${Math.round((answers.find((a) => a.size)?.size ?? 0) / 1024)} KB, failed ${bad.length}${bad.length ? ' (' + [...new Set(bad.map((b) => b.status))] + ')' : ''}`,
  );
  // More of the same would only hurt.
  if (bad.length > answers.length * 0.1) throw new Error(`too many failures in: ${name}`);
}
const gate = (p, path) => `/carga-${p.company}/api/gate-access/${path}`;
const ids = new Set();
// Always "passed": the others send a mail.
const entry = (personId) => {
  const id = randomUUID();
  ids.add(id);
  return {
    id,
    personId,
    passed: true,
    reasons: [],
    scannedAt: new Date().toISOString(),
    listMadeAt: new Date().toISOString(),
  };
};
const scan = (p, n) => {
  const all = people[p.company],
    one = entry(all[n % all.length]);
  return () => call(gate(p, 'entries'), { token: p.token, body: { entries: [one] } });
};
const scans = (n, list = phones) =>
  Array.from({ length: n }, (_, i) => scan(list[i % list.length], i));
const list = (p) => () => call(gate(p, 'list'), { token: p.token });
const big = phones.filter((p) => p.company === 1),
  small = phones.filter((p) => p.company !== 1);
try {
  await run(
    'health, network only',
    1,
    Array.from({ length: 15 }, () => () => call('/api/health')),
  );
  await run('scan, one by one', 1, scans(20));
  await run('list 500 people, one by one', 1, small.slice(0, 8).map(list));
  await run('list 5000 people, one by one', 1, big.slice(0, 5).map(list));
  for (const [together, n] of [
    [50, 1500],
    [200, 3000],
    [400, 3000],
    [800, 4000],
  ])
    await run(`scans, ${together} at once`, together, scans(n));
  await run(
    'the same scan three times',
    300,
    phones.slice(0, 300).flatMap((p, n) => {
      const s = scan(p, n + 7);
      return [s, s, s];
    }),
  );
  const kept = phones.slice(0, 60).map((p) => {
    const all = people[p.company];
    const entries = Array.from({ length: 200 }, (_, n) => entry(all[n % all.length]));
    return () => call(gate(p, 'entries'), { token: p.token, body: { entries } });
  });
  await run('60 phones send 200 scans each', 60, kept);
  await run('lists of 500, 20 at once', 20, small.slice(0, 200).map(list));
  const cookies = [];
  for (const m of managers) {
    const r = await fetch(`${API}/carga-${m.company}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: { origin: new URL(API).origin, 'content-type': 'application/json' },
      body: JSON.stringify({ email: m.email, password: m.password }),
    });
    if (!r.ok) throw new Error(`sign in ${r.status}`);
    cookies.push(
      r.headers
        .getSetCookie()
        .map((c) => c.split(';')[0])
        .join('; '),
    );
  }
  const open = (n, screen) => () => call(`/carga-${n + 1}/api/${screen}`, { cookie: cookies[n] });
  for (const screen of [
    'people',
    'people?view=pending&size=10',
    'people?search=sofia',
    'people/badges',
    'entries',
    'reports/people?search=sofia',
  ]) {
    await run(
      `${screen}, 5000 people`,
      1,
      [0, 0, 0].map((n) => open(n, screen)),
    );
    await run(
      `${screen}, 500 people, 9 at once`,
      9,
      Array.from({ length: 45 }, (_, n) => open(1 + (n % 2), screen)),
    );
  }
  // Photos: 24 invented, sent as a phone sends them, then a list of 50 asked by 20 screens.
  const picture = await sharp({
    create: {
      width: 800,
      height: 1000,
      channels: 3,
      noise: { type: 'gaussian', mean: 128, sigma: 12 },
    },
  })
    .jpeg({ quality: 85 })
    .toBuffer();
  const mine = people[2].slice(0, 24);
  await run(
    `photos sent, 6 at once (${Math.round(picture.length / 1024)} KB)`,
    6,
    mine.map(
      (p) => () =>
        call(`/carga-2/api/people/${p}/photo`, { cookie: cookies[1], raw: picture, method: 'PUT' }),
    ),
  );
  await run(
    'small photos, 50 at once',
    50,
    Array.from({ length: 1000 }, (_, n) => open(1, `people/${mine[n % 24]}/photo/small`)),
  );
  // A shift change.
  let more = true;
  const others = Array.from({ length: 12 }, async (_, n) => {
    for (let i = n; more; i += 12)
      await (n < 8 ? list(small[i % small.length]) : open(i % 3, 'people'))();
  });
  await run('scans, 200 at once, with lists and screens', 200, scans(3000)).finally(() => {
    more = false;
  });
  await Promise.all(others);
} catch (error) {
  console.log('STOPPED', error.message);
  process.exitCode = 1;
}
console.log('unique scans sent', ids.size, 'failed', failedAll);
