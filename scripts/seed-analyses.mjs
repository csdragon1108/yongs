import fs from 'node:fs';
import vm from 'node:vm';

const dataJs = fs.readFileSync('web/data.js', 'utf8');
const bizJs = fs.readFileSync('web/business.js', 'utf8');
const resJs = fs.readFileSync('web/research.js', 'utf8');

function normalizeDate(s) {
  return String(s || '').trim().replaceAll('.', '-');
}

function fmtNum(x, d = 1) {
  if (x == null || !Number.isFinite(x)) return '—';
  return x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}

function pct(x) {
  if (x == null || !Number.isFinite(x)) return '—';
  return (x > 0 ? '+' : '') + fmtNum(x, 1) + '%';
}

function revisions([old, mid, now]) {
  if (![old, mid, now].every(Number.isFinite) || !old || !mid) return { d30: null, d60: null, name: '미확인', pass: false };
  const d30 = 100 * (now / mid - 1), d60 = 100 * (now / old - 1);
  return { d30, d60 };
}

function stripTags(s) {
  return String(s || '').replace(/<[^>]+>/g, '').trim();
}

function buildMarketSeeds(m) {
  const ctx = { location: { search: '?market=' + m }, URLSearchParams, console, fmt: fmtNum };
  vm.runInNewContext(dataJs + ';\n' + bizJs + ';\n' + resJs + ';\nif(kr)koreaData();\nglobalThis.__out={kr,db,estimates,currentPE,business,localViews,ratings,info,releases,companyViews,listKR,metricValue};', ctx);
  const { kr, db, estimates, currentPE, business, localViews, ratings, info, releases, companyViews, listKR, metricValue } = ctx.__out;
  const tickers = kr ? listKR : Object.keys(db);
  const records = [];

  for (const t of tickers) {
    const rows = db[t].rows;
    const latestRow = rows.at(-1);
    const e = estimates[t];
    const rev = revisions(e.est);
    const [scores, pe, , , biz, val, event, extraRef] = ratings[t];
    const [summary, opinion, next] = companyViews[t];
    const lv = kr ? localViews[t] : null;
    const forecastText = kr
      ? ((t === '034020' || t === '003490' || e.refs)
          ? (lv?.forecast || '')
          : '2027년 예상 EPS는 ' + fmtNum(e.est[2], 0) + '원으로 1개월 전 대비 ' + pct(rev.d30) + ', 3개월 전 대비 ' + pct(rev.d60) + '입니다. ' + (lv?.forecast || ''))
      : 'FY2027 예상 EPS $' + fmtNum(e.est[2], 2) + ' (30일 전 대비 ' + pct(rev.d30) + ', 60일 전 대비 ' + pct(rev.d60) + ').';

    const finText = info[t]?.[2] || '';
    const valText = (pe == null ? '선행 PER 미확인. ' : '선행 PER ' + fmtNum(pe, 2) + '배. ') + (val || '');
    const notes = [forecastText.trim(), biz || '', finText, valText.trim(), event || ''];
    const analysisDate = normalizeDate((kr && lv?.analysisDate) || '2026-12-15');
    const basisQuarter = normalizeDate(latestRow.date);
    const k = business[t];
    const sector = k?.sector || lv?.sector || '';
    const kpiSummary = stripTags(k?.read || '');
    const kpis = (k?.metrics || []).slice(0, 12).map(([name, type, vals]) => ({
      name,
      value: metricValue(vals.at(-1), type),
      note: ''
    }));

    const seenUrls = new Set();
    const sources = [];
    const addSrc = (label, url) => {
      if (typeof url === 'string' && /^https:\/\//.test(url) && !seenUrls.has(url)) {
        seenUrls.add(url);
        sources.push({ label, url });
      }
    };
    if (latestRow.url) addSrc(kr ? 'DART 최근 분기 공시' : 'SEC 최근 분기 공시', latestRow.url);
    if (kr && lv?.ir) addSrc('IR / 실적발표 자료', lv.ir);
    if (!kr && releases[t]) addSrc('IR 실적발표 원문', releases[t]);
    if (!kr && extraRef) addSrc('외부 리서치 참고', extraRef);
    if (kr && Array.isArray(e.refs)) {
      for (const ref of e.refs.slice(0, 3)) addSrc(ref[1] || '참고 자료', ref[0]);
    }

    const analysis = {
      status: 'analyzed',
      analysisDate,
      basisQuarter,
      sector,
      scores,
      summary,
      opinion,
      next,
      risks: event || '',
      notes,
      kpiSummary,
      kpis,
      sources
    };
    records.push({ market: m, ticker: t, analysis });
  }
  return records;
}

const all = [...buildMarketSeeds('kr'), ...buildMarketSeeds('us')];
const sqlEsc = s => "'" + String(s).replaceAll("'", "''") + "'";
const now = '2026-12-28T00:00:00.000Z';
const lines = [
  '-- Idempotent migration of existing 17 curated stock analyses (9 KR + 8 US) into D1 analyses table.',
  '-- INSERT OR IGNORE preserves any user-edited analyses already saved in D1.'
];
for (const { market, ticker, analysis } of all) {
  lines.push(
    `INSERT OR IGNORE INTO analyses (market, ticker, status, analysis_date, basis_quarter, data, rev, updated_at) VALUES (${sqlEsc(market)}, ${sqlEsc(ticker)}, ${sqlEsc(analysis.status)}, ${sqlEsc(analysis.analysisDate)}, ${sqlEsc(analysis.basisQuarter)}, ${sqlEsc(JSON.stringify(analysis))}, 1, ${sqlEsc(now)});`
  );
}
fs.writeFileSync('drizzle/0004_seed_analyses.sql', lines.join('\n') + '\n');
console.log(`Generated drizzle/0004_seed_analyses.sql with ${all.length} migrated analyses.`);
