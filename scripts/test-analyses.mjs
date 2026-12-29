import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';

const mod = await import('data:text/javascript;base64,' + Buffer.from(fs.readFileSync('dist/server/index.js')).toString('base64'));
const raw = new DatabaseSync(':memory:');
for (const f of fs.readdirSync('drizzle').filter(x => x.endsWith('.sql')).sort()) {
  raw.exec(fs.readFileSync('drizzle/' + f, 'utf8'));
}
const DB = {
  prepare: s => make(s, []),
  async batch(ps) {
    raw.exec('BEGIN');
    try { const a = await Promise.all(ps.map(p => p.run())); raw.exec('COMMIT'); return a; }
    catch (e) { raw.exec('ROLLBACK'); throw e; }
  }
};
function make(s, a) {
  return {
    bind: (...v) => make(s, v),
    async run() { return { meta: raw.prepare(s).run(...a) }; },
    async all() { return { results: raw.prepare(s).all(...a) }; }
  };
}

const host = 'https://example.test';
const env = { DB, ALLOW_OPEN_ACCESS: '1', ADMIN_TOKEN: 'test-admin-secret-999' };
const api = async (path, opts = {}) => {
  const r = await mod.default.fetch(new Request(host + path, opts), env);
  return { status: r.status, data: await r.json() };
};

// 1. Existing 17 curated analyses migrated cleanly into D1
const krAll = await api('/api/analysis?market=kr');
assert.equal(krAll.status, 200);
assert.equal(krAll.data.authRequired, true);
assert.equal(Object.keys(krAll.data.analyses).length, 9);
assert.equal(krAll.data.analyses['000660'].status, 'analyzed');
assert.deepEqual(krAll.data.analyses['000660'].scores, [23, 19, 22, 15, 6]);
assert.equal(krAll.data.analyses['000660'].basisQuarter, '2026-09-30');

const usAll = await api('/api/analysis?market=us');
assert.equal(usAll.status, 200);
assert.equal(Object.keys(usAll.data.analyses).length, 8);
assert.equal(usAll.data.analyses.ANET.status, 'analyzed');
assert.deepEqual(usAll.data.analyses.ANET.scores, [23, 18, 23, 13, 7]);

// 2. Management API rejects unauthenticated & wrong-token mutations
const sampleEdit = {
  market: 'kr',
  ticker: '000660',
  expectedRev: 1,
  analysis: {
    status: 'analyzed',
    analysisDate: '2026-12-28',
    basisQuarter: '2026-09-30',
    sector: '메모리 · HBM',
    scores: [24, 19, 22, 16, 7],
    summary: 'HBM4 전환과 서버 DRAM 수요가 수익성을 뒷받침합니다.',
    opinion: '직접 편집 테스트 의견입니다.',
    next: '4분기 HBM4 출하 비중 확인',
    risks: '고객사 설비투자 둔화 및 경쟁 심화',
    notes: ['실적 근거', '사업 근거', '재무 근거', '밸류 근거', '리스크 근거'],
    kpiSummary: 'DRAM 매출 비중 확대',
    kpis: [{ name: 'DRAM 매출', value: '78.2조', note: '전사 74.8%' }],
    sources: [{ label: 'IR 발표', url: 'https://news.skhynix.com/en/q3-2026-business-results/' }]
  }
};

assert.equal((await api('/api/analysis', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json', Origin: host },
  body: JSON.stringify(sampleEdit)
})).status, 401, 'Unauthenticated PUT must be blocked when ADMIN_TOKEN is set');

assert.equal((await api('/api/analysis', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer wrong-token' },
  body: JSON.stringify(sampleEdit)
})).status, 401, 'Wrong token PUT must be blocked');

assert.equal((await api('/api/analysis?market=kr&ticker=000660', { method: 'DELETE' })).status, 401);
assert.equal((await api('/api/analysis/verify', { method: 'POST', headers: { Authorization: 'Bearer wrong' } })).status, 401);
assert.equal((await api('/api/analysis/verify', { method: 'POST', headers: { Authorization: 'Bearer test-admin-secret-999' } })).status, 200);

// 3. Authenticated PUT saves to D1, increments rev, enforces optimistic lock, and persists on reload
const saved = await api('/api/analysis', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-admin-secret-999' },
  body: JSON.stringify(sampleEdit)
});
assert.equal(saved.status, 200);
assert.equal(saved.data.analysis.rev, 2);
assert.equal(saved.data.analysis.summary, sampleEdit.analysis.summary);
assert.deepEqual(saved.data.analysis.scores, [24, 19, 22, 16, 7]);

// Stale expectedRev must return 409 Conflict
assert.equal((await api('/api/analysis', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-admin-secret-999' },
  body: JSON.stringify(sampleEdit)
})).status, 409);

// Snapshot readback (simulating PC/mobile reconnect) preserves updated D1 analysis
const snap = await api('/api/snapshot?market=kr');
assert.equal(snap.status, 200);
assert.equal(snap.data.analyses['000660'].rev, 2);
assert.equal(snap.data.analyses['000660'].summary, sampleEdit.analysis.summary);

// 4. Adding a new stock automatically creates an unanalyzed D1 slot without touching existing analyses
await api('/api/watch', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: host },
  body: JSON.stringify({ mode: 'import', lists: { kr: { extra: ['005930'], out: [], labels: { '005930': '삼성전자' } } } })
});
const slotCheck = await api('/api/analysis?market=kr&ticker=005930');
assert.equal(slotCheck.status, 200);
assert.equal(slotCheck.data.analysis.status, 'unanalyzed');
assert.equal(slotCheck.data.analysis.scores, null);

// Ensure endpoint also creates slot idempotently and never overwrites analyzed ticker
await api('/api/analysis/ensure', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: host },
  body: JSON.stringify({ market: 'kr', ticker: '000660' })
});
assert.equal((await api('/api/analysis?market=kr&ticker=000660')).data.analysis.summary, sampleEdit.analysis.summary);

// 5. Verifiable live fundamentals & consensus API (KR + US, no AI API)
const fKr = await api('/api/fundamentals?market=kr&ticker=000660');
assert.equal(fKr.status, 200);
assert(fKr.data.latestQuarter >= '2026-09-30', 'KR fundamentals should return latest actual quarter');
assert(fKr.data.quarters.length >= 4);
assert(fKr.data.consensus.priceTargetMean > 0 || fKr.data.consensus.forwardPER > 0);

const fUs = await api('/api/fundamentals?market=us&ticker=ANET');
assert.equal(fUs.status, 200);
assert(fUs.data.latestQuarter >= '2026-09-30', 'US fundamentals should return latest actual quarter');
assert(fUs.data.quarters.length >= 4);

// 6. Frontend logic: stale-analysis alert without overwriting opinions, unanalyzed stock UI, AI JSON parser
const read = f => fs.readFileSync('web/' + f + '.js', 'utf8');
const init = [read('data'), read('business'), read('heat-data'), read('research'), read('sync').split('(async()=>')[0], read('app')].join(';\n');
const els = {};
const ctx = {
  assert, console, URLSearchParams,
  snapData: snap.data,
  location: { search: '?market=kr&ticker=000660' },
  localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
  clearTimeout() {}, setTimeout() {},
  document: {
    hidden: true,
    documentElement: { setAttribute() {}, getAttribute() { return 'light'; } },
    addEventListener() {},
    getElementById(id) {
      return els[id] ??= { value: '', hidden: false, classList: { toggle() {} }, children: [], replaceChildren() {}, setAttribute() {}, showModal() {}, close() {} };
    }
  }
};

vm.runInNewContext(init + `;
  // Hydrate D1 analyses snapshot
  sfHydrateAnalyses(snapData);
  applyAnalysisScores();
  assert.equal(getAnalysis('000660').summary, 'HBM4 전환과 서버 DRAM 수요가 수익성을 뒷받침합니다.');
  assert.equal(last('000660').score, 88);
  assert.equal(needsAnalysisUpdate('000660'), false);

  // Simulate newer verified quarter arriving automatically -> MUST flag stale, MUST NOT overwrite opinion!
  liveFundamentals.set('000660', { latestQuarter: '2026-12-31', quarters: [], consensus: { forwardPER: 3.3 }, sourceUrl: 'https://m.stock.naver.com/domestic/stock/000660/finance/quarter' });
  assert.equal(needsAnalysisUpdate('000660'), true);
  assert.equal(getAnalysis('000660').opinion, '직접 편집 테스트 의견입니다.');
  chosen = '000660'; detailTab = 'analysis'; render();
  assert($('detail').innerHTML.includes('분석 갱신 필요'), 'Stale banner should appear');
  assert($('detail').innerHTML.includes('직접 편집 테스트 의견입니다.'), 'Existing opinion must stay untouched');
  assert($('list').innerHTML.includes('갱신필요'), 'Rail should show stale indicator');

  // New added stock shows unanalyzed state cleanly
  state.extra.push('005930');
  chosen = '005930'; setDetailTab('analysis'); render();
  assert.equal(getAnalysis('005930').status, 'unanalyzed');
  assert($('detail').innerHTML.includes('미분석'));
  assert($('detail').innerHTML.includes('직접 분석 작성'));
  assert($('list').innerHTML.includes('미분석'));

  // AI prompt builder + GPT/Gemini fenced JSON parser
  const prompt = buildAiPrompt('005930');
  assert(prompt.includes('005930') && prompt.includes('basisQuarter'));
  const parsed = parseAiAnalysisJSON('분석 결과입니다:\\n\`\`\`json\\n{"scores":[21,17,22,15,6],"summary":"메모리 반등 기대","opinion":"AI 생성 테스트 의견","next":"HBM 납품 확인","risks":"환율 변동","notes":["a","b","c","d","e"],"kpiSummary":"파운드리 수율","kpis":[{"name":"DS 매출","value":"30조","note":"회복"}],"sources":[{"label":"DART","url":"https://dart.fss.or.kr/test"},{"label":"bad","url":"javascript:alert(1)"}]}\\n\`\`\`');
  assert.deepEqual(parsed.scores, [21, 17, 22, 15, 6]);
  assert.equal(parsed.summary, '메모리 반등 기대');
  assert.equal(parsed.sources.length, 1, 'Unsafe non-https URL must be stripped');
  assert.equal(parsed.sources[0].url, 'https://dart.fss.or.kr/test');
`, ctx);

console.log('D1 analyses migration, auth protection, unanalyzed slots, stale alerts, fundamentals API, and AI JSON workflow passed.');
