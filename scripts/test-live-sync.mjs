import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';

const mod = await import('data:text/javascript;base64,' + Buffer.from(fs.readFileSync('dist/server/index.js')).toString('base64'));
const raw = new DatabaseSync(':memory:');
for (const f of fs.readdirSync('drizzle').sort()) raw.exec(fs.readFileSync('drizzle/' + f, 'utf8'));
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

const openEnv = { DB, ALLOW_OPEN_ACCESS: '1', AUTOMATION_TOKEN: 'secret-token' };
const fetchApi = async (path, opts = {}, env = openEnv) => {
  const r = await mod.default.fetch(new Request('https://example.test' + path, opts), env);
  return { status: r.status, data: await r.json() };
};

// 1. Auth checks: open access + automation token
assert.equal((await fetchApi('/api/automation')).status, 401);
assert.equal((await fetchApi('/api/automation', { headers: { Authorization: 'Bearer secret-token' } })).status, 200);

// 2. Live quotes (KR + US including bare NYSE symbol CRM)
const krQ = await fetchApi('/api/quotes?market=kr&symbols=000660,068270');
assert.equal(krQ.status, 200);
assert.equal(krQ.data.rows.length, 2);
const usQ = await fetchApi('/api/quotes?market=us&symbols=ANET,PLTR,CRM');
assert.equal(usQ.status, 200);
assert.deepEqual(usQ.data.rows.map(r => r.t).sort(), ['ANET', 'CRM', 'PLTR']);

// 3. Live daily bars sync (/api/bars)
const krBars = await fetchApi('/api/bars?market=kr&symbols=000660,068270&since=2026-12-15');
assert.equal(krBars.status, 200);
assert(krBars.data.bars['000660'].length >= 4, 'KR bars should sync recent days');
assert(krBars.data.bars['068270'].at(-1).t > '2026-12-15');

const usBars = await fetchApi('/api/bars?market=us&symbols=ANET,PLTR&since=2026-12-15');
assert.equal(usBars.status, 200);
assert(usBars.data.bars['ANET'].at(-1).t > '2026-12-15');

// 4. Autocomplete stock search (/api/search)
const sKr = await fetchApi('/api/search?market=kr&q=' + encodeURIComponent('삼성전자'));
assert.equal(sKr.status, 200);
assert(sKr.data.items.some(x => x.code === '005930'));
const sUs = await fetchApi('/api/search?market=us&q=NVDA');
assert.equal(sUs.status, 200);
assert(sUs.data.items.some(x => x.code === 'NVDA'));

// 5. ETF support in /api/company
for (const [m, t] of [['us', 'QQQ'], ['kr', '069500']]) {
  const etf = await fetchApi('/api/company?market=' + m + '&ticker=' + t);
  assert.equal(etf.status, 200, `ETF ${t} should load`);
  assert.equal(etf.data.securityType, 'etf');
  assert(etf.data.bars.length > 102, `ETF ${t} should have daily bars`);
}

// 6. Frontend logic: applyFreshBars, interactive chart + plan lines, R/R persistence, position sizing, personal memos, theme toggle
const read = f => fs.readFileSync('web/' + f + '.js', 'utf8');
const init = [read('data'), read('business'), read('heat-data'), read('research'), read('sync').split('(async()=>')[0], read('app')].join(';\n');
const store = new Map();
const els = {};
let docTheme = 'light';
const ctx = {
  assert, console, URLSearchParams,
  krBarsData: krBars.data.bars,
  krQuotesData: krQ.data.rows,
  location: { search: '?market=kr' },
  localStorage: {
    getItem: k => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v))
  },
  clearTimeout() {},
  setTimeout() {},
  document: {
    hidden: true,
    documentElement: {
      setAttribute(k, v) { if (k === 'data-theme') docTheme = v; },
      getAttribute(k) { return k === 'data-theme' ? docTheme : null; }
    },
    addEventListener() {},
    getElementById(id) {
      return els[id] ??= { value: '', replaceChildren() {}, setAttribute() {}, select() {}, focus() {}, children: [] };
    }
  }
};

vm.runInNewContext(init + `;
  // Test applyFreshBars + live quotePosition after >7 day gap
  assert(applyFreshBars('068270', krBarsData['068270']));
  assert(market['068270'].at(-1).t > '2026-12-15');
  const q68 = krQuotesData.find(x => x.t === '068270');
  const livePos = quotePosition('068270', q68, liveHistory.get('068270'));
  if (q68.status === 'OPEN') {
    assert(livePos && Number.isFinite(livePos.ts), 'Live intraday position should compute after bar sync');
  }

  // Test interactive chart: KR integer ticks, plan overlay lines, short <60 series safety, span/view switch
  const chartHtml = renderInteractiveChart('000660');
  assert(chartHtml.includes('id="mainChartSvg"'), 'Interactive chart SVG expected');
  assert(chartHtml.includes('목표') && chartHtml.includes('진입') && chartHtml.includes('손절'), 'Plan lines should render on chart');
  assert(!/\\.00</.test(chartHtml), 'KR interactive chart should format integers');
  const origTech = technical['000660'];
  technical['000660'] = origTech.slice(-25);
  assert(renderInteractiveChart('000660').includes('<svg'), 'Short <60 technical series must not crash');
  technical['000660'] = origTech;
  setChartSpan(120); assert.equal(chartSpan, 120);
  setChartView(2); assert.equal(chartView, 2);

  // Test Buy Watch filter (index 5)
  filter = 5; render();
  assert(shown.every(isBuyWatch), 'Filter 5 must show only buy-watch stocks');
  filter = 0; render();

  // Test R/R plan persistence + reset + position sizing
  chosen = '068270'; detailTab = 'trade'; detail();
  rrEdit('entry', '210000');
  rrEdit('target', '260000');
  rrEdit('manual', '200000');
  assert(rrReadStore()['068270'].entry === '210000');
  rrEditSizing('budget', '10000000');
  rrEditSizing('riskPct', '2');
  const sizingHtml = sizingStatsHTML(rrPlans.get('068270'));
  assert(sizingHtml.includes('20주'), 'Expected 20 shares: ' + sizingHtml);
  assert(sizingHtml.includes('+1,000,000원'), 'Expected +1,000,000 profit');
  assert(sizingHtml.includes('−200,000원'), 'Expected -200,000 loss');
  rrReset();
  assert(!rrReadStore()['068270'], 'Reset must clear saved plan');

  // Test Personal Trade Memos + Quick Tags + rail dot
  onMemoInput('20일선 지지 확인 후 1차 진입');
  toggleMemoTag('분할 매수');
  assert.equal(getMemo('068270').text, '20일선 지지 확인 후 1차 진입');
  assert.deepEqual(getMemo('068270').tags, ['분할 매수']);
  assert($('list').innerHTML.includes('memo-dot'), 'Saved memo must show dot on watchlist rail');

  // Test Light / Dark theme toggle
  toggleTheme();
  assert.equal(document.documentElement.getAttribute('data-theme'), 'dark');
  toggleTheme();
  assert.equal(document.documentElement.getAttribute('data-theme'), 'light');

  // Test 3 detail tabs
  setDetailTab('analysis');
  assert($('detail').innerHTML.includes('종합 스코어카드'));
  setDetailTab('financial');
  assert($('detail').innerHTML.includes('5분기 실적 추이'));
  setDetailTab('trade');
  assert($('detail').innerHTML.includes('기술적 차트'));
`, ctx);

console.log('Live sync, search, ETF, interactive chart, R/R sizing, personal memos, and theme tests passed.');
