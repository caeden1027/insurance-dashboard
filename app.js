/* Tallgrass dashboard · variant E "Pulse, then stories": variant D with the Overview cut down to the full-size
   Agency pulse (variant A's hero), Wins, Needs attention and Trends & worth watching. Everything else that was on
   the Overview moved to its own tab: Compare offices (new), Leads & pipeline (new), Marketing (was Channels), Book & Carriers, Signals.
   Reads window.DATA (built by build/build_data.py). Hash routes:
   #/  #/signals  #/offices  #/leads  #/marketing (old #/channels links still work)  #/producers  #/book  #/office/OF01
   Signals page and office pages put wins before problems (the user's decision, 2026-12-04); that is the one change
   to signal ordering. The aggregation code (kpis, range, weekly series, channelRows, producerRows, bookTables,
   open leads) is unchanged from dashboard/app.js; only the rendering differs.
   Motion (2026-12-04, after the style reference video): charts build in the first time they scroll into view, the
   headline numbers count up (on a date-range change, from the old value to the new one), and the selected pill in
   the sidebar and on the Signals filters slides to the new choice. Every chart is drawn finished first; motion only
   starts from an earlier state and always ends on the real value. "Reduce motion" turns all of it off. */
(() => {
const D = window.DATA;
const N = D.n;
const START = new Date(D.start + "T00:00:00");
const OFF = D.offices;
const OIDS = OFF.map(o => o.office_id);
const office = Object.fromEntries(OFF.map(o => [o.office_id, o]));
const short = id => office[id] ? office[id].city : id;
const carrierName = Object.fromEntries(D.carriers.map(c => [c.carrier_id, c.carrier_name]));
const staff = Object.fromEntries(D.staff.map(s => [s.staff_id, s]));
const PAID = new Set(D.channels.filter(c => c.is_paid === "1").map(c => c.channel));
const COLORS = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)", "var(--c5)", "var(--c6)", "var(--c7)"];

const state = { range: localStorage.getItem("range") || "30", sig: { type: "attention", office: "" }, sort: {} };

// ------------------------------------------------------------------ dates and ranges
const dayDate = i => new Date(START.getTime() + i * 864e5);
const iso = d => d.toISOString().slice(0, 10);
const fmtDate = s => new Date(s + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const monthIdx = i => D.months.indexOf(iso(dayDate(i)).slice(0, 7));
function range() {
  const len = state.range === "all" ? N : +state.range;
  const a = N - len, b = N - 1;
  const prev = a - len >= 0 ? { a: a - len, b: a - 1 } : null;
  return { a, b, len, prev, mA: monthIdx(a), mB: monthIdx(b) };
}
const rangeText = r => `${fmtDate(iso(dayDate(r.a)))} – ${fmtDate(iso(dayDate(r.b)))}`;
const fmtShort = s => new Date(s + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
const dayIdx = s => Math.max(0, Math.min(N - 1, Math.round((new Date(s + "T00:00:00") - START) / 864e5)));

// ------------------------------------------------------------------ number formats
const nf = (v, d = 0) => (d = typeof d === "number" ? d : 0, v == null) || isNaN(v) ? "–" : v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const money = v => v == null || isNaN(v) ? "–" : Math.abs(v) >= 1e6 ? "$" + nf(v / 1e6, 2) + "M" : Math.abs(v) >= 1e4 ? "$" + nf(v / 1e3, 0) + "k" : "$" + nf(v, 0);
const money2 = v => v == null || isNaN(v) || !isFinite(v) ? "–" : "$" + nf(v, 2);
const pct = (v, d = 1) => v == null || isNaN(v) || !isFinite(v) ? "–" : nf(v * 100, d) + "%";
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fin = v => v != null && isFinite(v);
const cap1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;

// ------------------------------------------------------------------ aggregation (unchanged)
const sumArr = (arr, a, b) => { let s = 0; for (let i = a; i <= b; i++) s += arr[i] || 0; return s; };
const S = (oids, m, a, b) => oids.reduce((t, o) => t + sumArr(D.daily[o][m], a, b), 0);
function weightedMedianResp(oids, a, b) {
  // median of daily medians weighted by leads responded to: a close approximation of the true median
  const pts = [];
  for (const o of oids) for (let i = a; i <= b; i++) { const m = D.daily[o].resp_median[i]; if (m != null) pts.push([m, D.daily[o].resp_n[i]]); }
  pts.sort((x, y) => x[0] - y[0]);
  const tot = pts.reduce((t, p) => t + p[1], 0); let c = 0;
  for (const p of pts) { c += p[1]; if (c >= tot / 2) return p[0]; }
  return null;
}
function kpis(oids, a, b) {
  const g = m => S(oids, m, a, b);
  // "decided" = leads with a yes or no. Open leads (still being worked) stay out of every close rate.
  const leads = g("leads"), decided = g("decided"), bound = g("bound"), spend = g("spend"), due = g("renewals_due"), calls = g("calls");
  const mB = monthIdx(b);
  return {
    leads, decided, open: g("open"), bound, spend, calls,
    contactRate: g("contacted") / leads, quoteRate: g("quoted") / leads, bindRate: decided ? bound / decided : null,
    contacted: g("contacted"), quoted: g("quoted"),
    decContacted: g("contacted") - g("open_contacted"), decQuoted: g("quoted") - g("open_quoted"),
    cpl: spend / leads, nbPremium: g("nb_premium"), newPolicies: g("new_policies"), commission: g("commission"),
    retention: due ? g("renewals_retained") / due : null, renewalsDue: due, rateChange: due ? g("rate_change_sum") / due : null,
    missedRate: g("missed") / calls, sessions: g("sessions"), formRate: g("form_completions") / g("sessions"),
    claims: g("claims"), incurred: g("claims_incurred"), fast5: g("resp_fast") / g("resp_n"),
    resp: weightedMedianResp(oids, a, b),
    pif: oids.reduce((t, o) => t + D.pif[o][mB], 0),
  };
}

// weekly series (Monday weeks) over the whole period, for trend charts
const OFFW = (START.getDay() + 6) % 7;
const W = Math.floor((N - 1 + OFFW) / 7) + 1;
const wkOf = i => Math.floor((i + OFFW) / 7);
const wLabels = Array.from({ length: W }, (_, w) => iso(new Date(START.getTime() + (w * 7 - OFFW) * 864e5)));
const wDays = Array(W).fill(0); for (let i = 0; i < N; i++) wDays[wkOf(i)]++;
function weekly(arr) { const out = Array(W).fill(0); for (let i = 0; i < N; i++) out[wkOf(i)] += arr[i] || 0; return out; }
function wSum(oids, m) { const out = Array(W).fill(0); for (const o of oids) weekly(D.daily[o][m]).forEach((v, w) => out[w] += v); return out; }
const perDay = arr => arr.map((v, w) => v / wDays[w]);
const ratio = (n, d) => n.map((v, w) => d[w] ? v / d[w] : null);
// complete (7-day) weeks, used for the small tile charts so a 1-day final week doesn't read as a drop
const fullW = [...Array(W).keys()].filter(w => wDays[w] === 7);
const lastFullIdx = n => fullW.slice(-n);
const weekDays = w => { const a = Math.max(0, w * 7 - OFFW); return [a, Math.min(N - 1, w * 7 - OFFW + 6)]; };

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLbl = l => MON[+l.slice(5, 7) - 1] + " ’" + l.slice(2, 4);
const monthLong = l => MON[+l.slice(5, 7) - 1] + " " + l.slice(0, 4);
const weekLbl = l => "Week of " + fmtDate(l);
function rangeHi(r) { return [wkOf(r.a), wkOf(r.b)]; }

// ------------------------------------------------------------------ icons (hand-drawn line icons, 24×24)
const P = {
  overview: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  signals: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  channels: '<path d="M4 10v4h3l6 4V6l-6 4H4z"/><path d="M17 9.2a4 4 0 0 1 0 5.6M19.5 7a7 7 0 0 1 0 10"/>',
  producers: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.9-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.5"/><path d="M15.8 14.1c2.3-.2 4.1 1.3 4.7 4.4"/>',
  book: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
  arrow: '<path d="M8 16L16 8M9.5 8H16v6.5"/>',
  right: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  doc: '<path d="M6.5 3.5h8l3.5 3.5v13.5h-11.5z"/><path d="M14.5 3.5V7h3.5M9 12h6M9 15.5h6"/>',
  coins: '<ellipse cx="12" cy="6.5" rx="7" ry="3"/><path d="M5 6.5v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5M5 11.5v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/>',
  shield: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5V9H15"/>',
  userPlus: '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20c.7-3.6 3.3-5.5 6.5-5.5 1.6 0 3 .5 4.1 1.3M18 14v6M15 17h6"/>',
  check: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.2l2.4 2.4 4.8-5"/>',
  tag: '<path d="M3.5 12.5V4.5h8l9 9-8 8-9-9z"/><circle cx="8" cy="9" r="1.4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  star: '<path d="M12 3.8l2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7.9-5.6-4-3.9 5.6-.8z"/>',
  form: '<rect x="4.5" y="3.5" width="15" height="17" rx="3"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4"/>',
  phone: '<path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2z"/>',
  claims: '<path d="M4 15c2.5-6 13.5-6 16 0M12 9V4M4 15h16M12 15v3a2 2 0 0 0 4 0"/>',
  pin: '<path d="M12 21s-6-5.6-6-10.5A6 6 0 0 1 18 10.5C18 15.4 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.2"/>',
  compare: '<path d="M4 20h16"/><rect x="5.5" y="11" width="3" height="6.5" rx="1"/><rect x="10.5" y="5" width="3" height="12.5" rx="1"/><rect x="15.5" y="8.5" width="3" height="9" rx="1"/>',
  funnel: '<path d="M4 5h16l-6 7.5V19l-4-2v-4.5z"/>',
  trendUp: '<path d="M4 16.5l5-5 3.5 3.5L20 7.5"/><path d="M14.5 7.5H20V13"/>',
  ring: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/>',
};
const icon = (k, cls = "ic") => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`;
const METRIC_ICON = { resp: "clock", leads: "userPlus", claims: "claims", form_rate: "form" };

// ------------------------------------------------------------------ initials for the round avatars
const OINIT = (() => {
  const used = new Set(), out = {};
  for (const o of OFF) {
    const words = o.city.split(/\s+/);
    let code = words.length > 1 ? (words[0][0] + words[1][0]).toUpperCase() : null;
    if (!code) {
      const c = o.city.toUpperCase();
      for (const ch of c.slice(1)) if (!"AEIOU".includes(ch) && ch !== c[0] && !used.has(c[0] + ch)) { code = c[0] + ch; break; }
      code = code || c.slice(0, 2);
    }
    used.add(code); out[o.office_id] = code;
  }
  return out;
})();
const initials = name => { const w = String(name).replace(/[^A-Za-z ]/g, " ").trim().split(/\s+/); return ((w[0] || "")[0] + (w.length > 1 ? w[w.length - 1][0] : (w[0] || "")[1] || "")).toUpperCase(); };
const sigInit = s => s.office ? OINIT[s.office] : "ALL";

// ------------------------------------------------------------------ chart engine
// Charts are rendered after layout at their real pixel width, so text in them is never scaled.
let CH = [], GID = 0;
function slot(fn, opt = {}) {
  CH.push(fn);
  const st = [opt.w ? `width:${opt.w}px` : "", opt.h ? `min-height:${opt.h}px` : ""].filter(Boolean).join(";");
  return `<div class="chart${opt.cls ? " " + opt.cls : ""}" data-c="${CH.length - 1}"${st ? ` style="${st}"` : ""}${opt.label ? ` role="img" aria-label="${esc(opt.label)}"` : ""}></div>`;
}
function paintCharts(force) {
  for (const el of document.querySelectorAll("[data-c]")) {
    const w = Math.floor(el.getBoundingClientRect().width), hh = el.classList.contains("grow") ? Math.floor(el.clientHeight) : 0;
    if (!w || (!force && el._w === w && el._h === hh)) continue;
    el._w = w; el._h = hh;
    const out = CH[+el.dataset.c](w, hh);
    el.innerHTML = typeof out === "string" ? out : out.svg;
    el._hv = typeof out === "string" ? null : out.hv || null;
    if (el._hv && !el.hasAttribute("tabindex")) el.setAttribute("tabindex", "0");
    if (!force) motionRepaint(el);
  }
}
function niceStep(span, n) {
  const raw = span / n || 1, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
  const e = 1 + 1e-9;
  return (m <= e ? 1 : m <= 2 * e ? 2 : m <= 2.5 * e ? 2.5 : m <= 5 * e ? 5 : 10) * p;
}
const tw = (s, size = 10.5) => String(s).length * size * 0.6 + 2;
// a callout pill (light fill, dark text), like "Dec · 4.2k trees" in the reference
function pill(x, yBottom, text, opt = {}) {
  const w = tw(text) + 16, h = 20;
  let px = x - w / 2;
  if (opt.min != null) px = Math.max(opt.min, px);
  if (opt.max != null) px = Math.min(opt.max - w, px);
  const fill = opt.fill || "#cde8fb";
  const body = `<rect x="${px.toFixed(1)}" y="${(yBottom - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h}" rx="10" style="fill:${fill}"/><text class="pilltx" x="${(px + w / 2).toFixed(1)}" y="${(yBottom - 6.5).toFixed(1)}" text-anchor="middle">${esc(text)}</text>`;
  // motion: callouts pop in (m-pop); in line charts they wait until the line has drawn up to them (m-wait)
  const m = ` class="m-pop${opt.wait ? " m-wait" : ""}" data-x="${x.toFixed(1)}"${opt.d != null ? ` style="--d:${Math.round(opt.d)}ms"` : ""}`;
  return opt.href ? `<a href="${opt.href}"${m}>${body}</a>` : `<g${m}>${body}</g>`;
}
const TYPE_FILL = { problem: "#f2b7b0", win: "#b4e8d6", expected: "#f1d6a6", trend: "#cde8fb", watch: "#d3d9e1" };
const TYPE_VAR = { problem: "var(--problem)", win: "var(--win)", expected: "var(--expected)", trend: "var(--trend)", watch: "var(--watch)" };
const typeColor = t => TYPE_VAR[t] || "var(--watch)";
function grad(id, color, a1 = .28, a2 = 0) {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${color};stop-opacity:${a1}"/><stop offset="1" style="stop-color:${color};stop-opacity:${a2}"/></linearGradient>`;
}
function segments(values) {
  const out = []; let cur = null;
  values.forEach((v, i) => { if (!fin(v)) { cur = null; return; } if (!cur) out.push(cur = []); cur.push([i, v]); });
  return out;
}
/* X-axis labels. Date labels (weekly / monthly ISO strings) are labelled at month starts, thinned to quarters,
   half-years or years until they have room; anything else falls back to every n-th label. */
function xTicks(L, X, w, pl, y, o = {}) {
  const n = L.length; if (!n) return "";
  const minGap = o.gap || 66;
  let idx, txt;
  if (/^\d{4}-\d{2}/.test(L[0]) && !o.labelFmt0) {
    const mo = l => (l < D.start ? D.start : l).slice(0, 7);
    const starts = L.map((_, i) => i).filter(i => i === 0 || mo(L[i]) !== mo(L[i - 1]));
    const sets = [starts, ...[[1, 4, 7, 10], [1, 7], [1]].map(ms => starts.filter(i => ms.includes(+mo(L[i]).slice(5, 7))))];
    idx = sets.find(st => st.every((i, k) => !k || X(i) - X(st[k - 1]) >= minGap)) || sets[sets.length - 1];
    txt = i => monthLbl(mo(L[i]));
  } else {
    const step = o.all ? 1 : Math.max(1, Math.ceil(n / Math.max(2, Math.floor((w - pl) / minGap))));
    idx = L.map((_, i) => i).filter(i => i % step === 0);
    txt = i => o.labelFmt ? o.labelFmt(L[i]) : L[i];
  }
  return idx.map(i => {
    const t = txt(i), half = tw(t) / 2, x = X(i);
    let anchor = "middle", tx = x;
    if (x - half < pl - 16) { anchor = "start"; tx = x - 3; } else if (x + half > w) { anchor = "end"; tx = x + 3; }
    return `<text x="${tx.toFixed(1)}" y="${y}" text-anchor="${anchor}"${o.hl && o.hl(i) ? ' style="fill:var(--ink)"' : ""}>${esc(t)}</text>`;
  }).join("");
}
const DOTS = id => `<pattern id="${id}" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1" fill="rgba(255,255,255,.13)"/></pattern>`;

/* Line / area chart.
   o: { h, labels, series:[{name, values, color, area, dash, width}], fmt, min, max, pct, hi:[a,b] (selected range),
        bands:[{a,b,type,label,href}], mark:{i, s, text} | "end" | "min" | "max", ticks, labelFmt, tipHead, axis:false, dots, yt } */
function lineChart(w, o) {
  const id = "g" + (++GID);
  const axis = o.axis !== false;
  const h = o.h || 210, pl = axis ? (o.pl ?? 48) : 3, pr = o.pr ?? (axis ? 12 : 3), pt = o.pt ?? (axis ? 18 : 6), pb = axis ? (o.pb ?? 26) : (o.pb ?? 4);
  const L = o.labels, n = L.length, ser = o.series;
  const all = ser.flatMap(s => s.values).filter(fin);
  let lo = o.min ?? 0, hi = o.max ?? (Math.max(...all, 0) * 1.06 || 1);
  if (o.pct && hi > 1 && Math.max(...all) <= 1) hi = 1;
  if (o.min == null && o.autoMin) { lo = Math.min(...all); const pad = (hi - lo) * .15; lo = Math.max(0, lo - pad); }
  const step = niceStep(hi - lo, o.yt || 4);
  if (o.max == null) hi = Math.ceil(hi / step - 1e-9) * step;
  if (o.min == null && o.autoMin) lo = Math.floor(lo / step + 1e-9) * step;
  const X = i => pl + (n < 2 ? 0 : i * (w - pl - pr) / (n - 1));
  const Y = v => pt + (h - pt - pb) * (1 - (v - lo) / (hi - lo || 1));
  const f = o.fmt || (v => nf(v));
  let defs = "", g = "";
  if (o.dots) { defs += DOTS(id + "d"); g += `<rect x="${pl}" y="${pt}" width="${w - pl - pr}" height="${h - pt - pb}" fill="url(#${id}d)"/>`; }
  if (axis) for (let v = lo; v <= hi + step * 1e-6; v += step) {
    g += `<line x1="${pl}" x2="${w - pr}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="rgba(255,255,255,${v === lo ? .12 : .055})"/>`;
    g += `<text x="${pl - 9}" y="${(Y(v) + 3.5).toFixed(1)}" text-anchor="end">${esc(f(v))}</text>`;
  }
  if (o.hi) g += `<rect x="${(X(o.hi[0]) - 3).toFixed(1)}" y="${pt - 4}" width="${Math.max(6, X(o.hi[1]) - X(o.hi[0]) + 6).toFixed(1)}" height="${h - pt - pb + 4}" rx="6" fill="rgba(159,211,247,.08)"/>`;
  for (const b of o.bands || []) {
    const x1 = X(b.a) - (n > 40 ? 2 : 4), x2 = X(b.b) + (n > 40 ? 2 : 4), col = typeColor(b.type);
    g += `<rect x="${x1.toFixed(1)}" y="${pt - 4}" width="${Math.max(4, x2 - x1).toFixed(1)}" height="${h - pt - pb + 4}" rx="4" style="fill:${col}" fill-opacity=".13"/>`;
    g += `<rect x="${x1.toFixed(1)}" y="${pt - 4}" width="${Math.max(4, x2 - x1).toFixed(1)}" height="2" rx="1" style="fill:${col}" fill-opacity=".9"/>`;
    if (b.label) g += pill((x1 + x2) / 2, pt + 18, b.label, { min: pl + 2, max: w - pr - 2, fill: TYPE_FILL[b.type], href: b.href, wait: true });
  }
  if (axis) g += xTicks(L, X, w, pl, h - 7, { labelFmt: o.labelFmt, gap: o.tickGap });
  // the series and their marked points sit in one group behind a clip rectangle, so they can draw in left to right
  let sg_ = "", pg = "";
  ser.forEach((s, k) => {
    const col = s.color || COLORS[k];
    const segs = segments(s.values);
    if (s.area) {
      defs += grad(id + "a" + k, col, s.areaOpacity ?? .26, 0);
      for (const sg of segs) sg_ += `<path d="M${X(sg[0][0]).toFixed(1)},${Y(lo).toFixed(1)}${sg.map(([i, v]) => `L${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join("")}L${X(sg[sg.length - 1][0]).toFixed(1)},${Y(lo).toFixed(1)}Z" fill="url(#${id}a${k})"/>`;
    }
    for (const sg of segs) sg_ += `<path d="${sg.map(([i, v], j) => `${j ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join("")}" fill="none" style="stroke:${col}" stroke-width="${s.width || 2}" stroke-linejoin="round" stroke-linecap="round"${s.dash ? ` stroke-dasharray="${s.dash}"` : ""}/>`;
  });
  // marked point (+ optional callout)
  const marks = [].concat(o.mark || []);
  for (const m0 of marks) {
    const s = ser[m0.s || 0], vals = s.values;
    let i = m0.i;
    if (m0 === "end" || m0.at === "end") { i = vals.length - 1; while (i > 0 && !fin(vals[i])) i--; }
    if (m0.at === "max" || m0.at === "min") {
      const [a, b] = m0.within || [0, vals.length - 1]; i = null;
      for (let j = a; j <= b; j++) if (fin(vals[j]) && (i == null || (m0.at === "max" ? vals[j] > vals[i] : vals[j] < vals[i]))) i = j;
    }
    if (i == null || !fin(vals[i])) continue;
    const col = s.color || COLORS[0];
    sg_ += `<circle cx="${X(i).toFixed(1)}" cy="${Y(vals[i]).toFixed(1)}" r="5" style="fill:${m0.hollow ? "#16202a" : col};stroke:${m0.hollow ? col : "#16202a"}" stroke-width="${m0.hollow ? 2.4 : 2.5}"/>`;
    if (m0.text) {
      const t = typeof m0.text === "function" ? m0.text(L[i], vals[i]) : m0.text;
      const above = Y(vals[i]) - 32 >= 0;
      pg += pill(X(i), above ? Y(vals[i]) - 10 : Y(vals[i]) + 30, t, { min: pl, max: w - pr, fill: m0.fill, wait: true });
    }
  }
  defs += `<clipPath id="${id}c"><rect class="m-clip" x="-20" y="-40" width="${w + 40}" height="${h + 80}" data-w0="${pl + 12}" data-w1="${w + 40}"/></clipPath>`;
  g += `<g clip-path="url(#${id}c)">${sg_}</g>${pg}`;
  g += `<line class="xh" x1="0" x2="0" y1="${pt - 4}" y2="${h - pb}" style="display:none"/>`;
  const legend = o.legend !== false && ser.length > 1 ? `<div class="legend">${ser.map((s, k) => `<span><i class="${s.dash ? "dash" : ""}" style="border-color:${s.color || COLORS[k]}"></i>${esc(s.name)}</span>`).join("")}</div>` : "";
  const tf = o.tipFmt || f;
  return {
    svg: `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${g}</svg>${legend}`,
    hv: o.hover === false ? null : {
      x0: pl, x1: w - pr, y0: pt, idx: px => Math.round((px - pl) / ((w - pl - pr) / Math.max(1, n - 1))), x: X, n,
      head: i => o.tipHead ? o.tipHead(L[i], i) : (o.labelFmt ? o.labelFmt(L[i]) : L[i]),
      // a series can opt out of the tooltip (noTip) or show fuller values there than it draws (tipValues)
      rows: i => ser.map((s, k) => [s, k]).filter(([s]) => !s.noTip).map(([s, k]) => { const v = (s.tipValues || s.values)[i]; return { name: s.name, color: s.color || COLORS[k], dash: !!s.dash, v: fin(v) ? tf(v, i) : "–" }; }),
    },
  };
}

/* Thin rounded bars with faint tracks; highlighted bars in ice, the rest silver-grey; one callout pill. */
function barChart(w, o) {
  const id = "g" + (++GID);
  const v = o.values, L = o.labels, n = v.length;
  const axis = o.axis !== false;
  const h = o.h || 210, pl = axis ? (o.pl ?? 48) : 2, pr = o.pr ?? 8, pt = o.pt ?? 30, pb = axis || o.xLabels ? 24 : 4;
  let lo = 0, hi = o.max ?? (Math.max(...v.filter(fin)) * 1.05 || 1);
  const step = niceStep(hi, o.yt || 4); if (o.max == null) hi = Math.ceil(hi / step - 1e-9) * step;
  const band = (w - pl - pr) / n, bw = Math.max(2, Math.min(o.bw || 14, band * (o.fill || .56)));
  const X = i => pl + band * (i + .5), Y = val => pt + (h - pt - pb) * (1 - (val - lo) / (hi - lo || 1));
  const f = o.fmt || (x => nf(x));
  let defs = `<linearGradient id="${id}i" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c3e6fc"/><stop offset="1" stop-color="#4f9fd8"/></linearGradient>
    <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d2d9e1"/><stop offset="1" stop-color="#5d6874"/></linearGradient>
    <linearGradient id="${id}t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".045"/><stop offset="1" stop-color="#fff" stop-opacity=".02"/></linearGradient>`;
  let g = "";
  if (axis) for (let y = lo; y <= hi + step * 1e-6; y += step) g += `<line x1="${pl}" x2="${w - pr}" y1="${Y(y).toFixed(1)}" y2="${Y(y).toFixed(1)}" stroke="rgba(255,255,255,${y === lo ? .12 : .05})"/><text x="${pl - 9}" y="${(Y(y) + 3.5).toFixed(1)}" text-anchor="end">${esc(f(y))}</text>`;
  const hl = o.hl || (() => false);
  const per = Math.min(70, 520 / n); // motion: bars grow one after another, left to right
  v.forEach((val, i) => {
    const x = X(i) - bw / 2, r = Math.min(bw / 2, 7), d = Math.round(i * per);
    if (band >= 10 && o.tracks !== false) g += `<rect x="${x.toFixed(1)}" y="${pt}" width="${bw.toFixed(1)}" height="${(h - pt - pb).toFixed(1)}" rx="${r}" fill="url(#${id}t)"/>`;
    if (!fin(val)) { if (o.emptyLabel) g += `<text class="m-lbl" style="--d:${d + 300}ms" x="${X(i).toFixed(1)}" y="${(Y(lo) - 8).toFixed(1)}" text-anchor="middle">${esc(o.emptyLabel)}</text>`; return; }
    const y = Y(val), bh = Math.max(bw > 6 ? Math.min(bw, 6) : 2, Y(lo) - y);
    const on = hl(i);
    g += `<rect x="${x.toFixed(1)}" y="${(Y(lo) - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="${r}" fill="url(#${id}${on ? "i" : "s"})" opacity="${o.dim && o.dim(i) ? .4 : on ? 1 : .78}" class="m-bar${on && bw > 5 ? " glowbar" : ""}" style="--d:${d}ms"/>`;
    if (o.valueLabels) g += `<text class="m-lbl" x="${X(i).toFixed(1)}" y="${(Y(lo) - bh - 7).toFixed(1)}" text-anchor="middle" style="fill:var(--ink2);--d:${d + 380}ms">${esc(o.valueLabels(val, i))}</text>`;
  });
  if (o.callout != null && fin(v[o.callout])) { const i = o.callout; g += pill(X(i), Y(v[i]) - 8, o.calloutText(L[i], v[i]), { min: pl, max: w - pr, d: i * per + 620 }); }
  if (axis || o.xLabels) g += xTicks(L, X, w, pl, h - 7, { labelFmt: o.labelFmt, all: o.allLabels, gap: o.tickGap, hl: o.hlLabels ? hl : null });
  g += `<line class="xh" x1="0" x2="0" y1="${pt}" y2="${h - pb}" style="display:none"/>`;
  return {
    svg: `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${g}</svg>`,
    hv: { x0: pl, x1: w - pr, idx: px => Math.floor((px - pl) / band), x: X, n,
      head: i => o.tipHead ? o.tipHead(L[i], i) : L[i], rows: i => [{ name: o.name || "", color: "var(--ice)", v: fin(v[i]) ? (o.tipFmt || f)(v[i], i) : "–" }] },
  };
}

/* Lollipop markers on stems ("Crews in the field" in the reference), with a dashed reference line and tag. */
function lollipop(w, o) {
  const items = o.items, n = items.length;
  // the reference tag ("Median 19.6%", "Max") sits in its own left gutter so it never covers a marker
  const tagW = o.ref ? tw(o.ref.text, 9.5) + 10 : 0;
  const h = o.h || 96, pl = o.ref ? tagW + 6 : (o.pl ?? 8), pr = o.pr ?? 8, pt = o.pt ?? 22, pb = o.labels ? 22 : 6;
  const hi = o.max ?? Math.max(...items.map(x => x.v), o.ref ? o.ref.v : 0) * 1.12;
  const band = (w - pl - pr) / n, X = i => pl + band * (i + .5), Y = v => pt + (h - pt - pb) * (1 - v / (hi || 1));
  let g = "";
  if (o.dots) g += `<defs>${DOTS("ld" + (++GID))}</defs><rect x="${pl}" y="${pt}" width="${w - pl - pr}" height="${h - pt - pb}" fill="url(#ld${GID})"/>`;
  if (o.ref) {
    const y = Y(o.ref.v);
    g += `<line x1="${tagW}" x2="${w - pr}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,.38)" stroke-dasharray="3 4"/>`;
    g += `<rect x="0" y="${(y - 8).toFixed(1)}" width="${tagW.toFixed(1)}" height="16" rx="5" fill="#d8dee6"/><text x="${(tagW / 2).toFixed(1)}" y="${(y + 3.5).toFixed(1)}" text-anchor="middle" style="fill:#16202a;font-size:9.5px;font-weight:600">${esc(o.ref.text)}</text>`;
  }
  const per = Math.min(70, 520 / n); // motion: each stem grows with its marker riding on top, left to right
  items.forEach((it, i) => {
    const x = X(i), y = Y(it.v), col = it.hl ? (o.hlColor || "var(--ice)") : "rgba(214,222,231,.55)", d = Math.round(i * per);
    g += `<line class="m-stem" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${(h - pb).toFixed(1)}" y2="${y.toFixed(1)}" style="stroke:${col};--d:${d}ms" stroke-width="2" stroke-linecap="round"/>`;
    g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${it.hl ? 6 : 4.5}" style="fill:${it.hl ? (o.hlColor || "var(--ice)") : "#dfe6ee"};stroke:#17212b;--d:${d}ms;--ty:${(h - pb - y).toFixed(1)}px" stroke-width="2" class="m-head${it.hl ? " glowdot" : ""}"/>`;
    if (o.labels) g += `<text x="${x.toFixed(1)}" y="${h - 6}" text-anchor="middle"${it.hl ? ' style="fill:var(--ink)"' : ""}>${esc(it.label)}</text>`;
    if (it.hl && it.callout) g += pill(x, y - 11, it.callout, { min: pl, max: w - pr, fill: o.hlFill, d: d + 700 });
  });
  g += `<line class="xh" x1="0" x2="0" y1="${pt}" y2="${h - pb}" style="display:none"/>`;
  return {
    svg: `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${g}</svg>`,
    hv: { x0: pl, x1: w - pr, idx: px => Math.floor((px - pl) / band), x: X, n, head: i => items[i].tip || items[i].label, rows: i => [{ name: o.name || "", color: "var(--ice)", v: o.fmt(items[i].v) }] },
  };
}

const SWEEP = 1250; // ms, the gauge and ring sweep in style.css (.m-arc)
const sweepAt = q => Math.max(0, Math.round(SWEEP * (1 - Math.cbrt(1 - Math.min(1, q))) - 40));
/* Half-circle gauge with a tick ring ("Grade A rate 91% · ALL STANDS"). */
function gauge(w, o) {
  const id = "g" + (++GID);
  const h = o.h || Math.round(w * .6), cx = w / 2, cy = h - 16, R = Math.min(w / 2 - 22, h - 34);
  const v = Math.max(0, Math.min(1, o.value));
  const pt = (r, t) => [cx - r * Math.cos(Math.PI * t), cy - r * Math.sin(Math.PI * t)];
  const arc = (r, t0, t1) => { const [x0, y0] = pt(r, t0), [x1, y1] = pt(r, t1); return `M${x0.toFixed(1)},${y0.toFixed(1)}A${r},${r} 0 0 1 ${x1.toFixed(1)},${y1.toFixed(1)}`; };
  let g = `<defs><linearGradient id="${id}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#5ea9e0"/><stop offset="1" stop-color="#c6e7fc"/></linearGradient></defs>`;
  const T = 44;
  for (let k = 0; k <= T; k++) {
    const t = k / T, long = k % 5 === 0, [x0, y0] = pt(R + 11, t), [x1, y1] = pt(R + (long ? 19 : 15), t);
    g += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${t <= v ? "rgba(159,211,247,.75)" : "rgba(255,255,255,.17)"}" stroke-width="${long ? 1.4 : 1}" stroke-linecap="round"${t <= v ? ` class="m-tick" style="--d:${sweepAt(t / v)}ms"` : ""}/>`;
  }
  g += `<path d="${arc(R, 0, 1)}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="12" stroke-linecap="round"/>`;
  if (v > 0) g += `<path class="m-arc" d="${arc(R, 0, 1)}" pathLength="1" stroke-dasharray="1 2" stroke-dashoffset="${(1 - Math.max(.005, v)).toFixed(4)}" fill="none" stroke="url(#${id})" stroke-width="12" stroke-linecap="round" style="filter:drop-shadow(0 0 8px rgba(120,190,240,.45))"/>`;
  // optional marker for the prior period's value, on the same scale
  if (o.prior != null && isFinite(o.prior)) { const [px, py] = pt(R, Math.max(0, Math.min(1, o.prior))); g += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4" fill="#16202a" stroke="#e9eff6" stroke-width="1.8"><title>${esc(o.priorText || "Prior period")}</title></circle>`; }
  g += `<text class="m-num" x="${cx}" y="${cy - 10}" text-anchor="middle" style="font-size:${o.big || 28}px;font-weight:300;fill:var(--ink);letter-spacing:-.02em">${esc(o.text)}</text>`;
  if (o.cap) g += `<text x="${cx}" y="${cy + 8}" text-anchor="middle" style="font-size:9px;letter-spacing:.12em;fill:var(--mute)">${esc(o.cap)}</text>`;
  if (o.ends) { const [a0, b0] = pt(R, 0), [a1] = pt(R, 1); g += `<text x="${a0}" y="${b0 + 15}" text-anchor="middle">${esc(o.ends[0])}</text><text x="${a1}" y="${b0 + 15}" text-anchor="middle">${esc(o.ends[1])}</text>`; }
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${g}</svg>`;
}

/* Concentric ring chart ("Species mix"): one ring per part, outermost first. */
function ringChart(size, o) {
  const c = size / 2, sw = 9, gap = 6;
  let g = "";
  o.parts.forEach((p, k) => {
    const r = c - 8 - k * (sw + gap);
    g += `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="rgba(255,255,255,.06)" stroke-width="${sw}"/>`;
    const t0 = 225, t1 = 225 + Math.max(1.5, Math.min(359.4, p.v * 360));
    const pt = t => [c + r * Math.sin(t * Math.PI / 180), c - r * Math.cos(t * Math.PI / 180)];
    const [x0, y0] = pt(t0), [x1, y1] = pt(t1);
    if (p.v > 0) g += `<path class="m-arc" d="M${x0.toFixed(1)},${y0.toFixed(1)}A${r},${r} 0 ${t1 - t0 > 180 ? 1 : 0} 1 ${x1.toFixed(1)},${y1.toFixed(1)}" pathLength="1" stroke-dasharray="1 2" stroke-dashoffset="0" fill="none" style="stroke:${p.color};--d:${k * 150}ms" stroke-width="${sw}" stroke-linecap="round"/>`;
  });
  g += `<text class="m-num" x="${c}" y="${c + 4}" text-anchor="middle" style="font-size:22px;font-weight:300;fill:var(--ink)">${esc(o.center)}</text>`;
  g += `<text x="${c}" y="${c + 19}" text-anchor="middle" style="font-size:8.5px;letter-spacing:.16em;fill:var(--mute)">${esc(o.cap)}</text>`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${g}</svg>`;
}

/* Dumbbell rows: before (hollow) → since (filled), on a shared % scale. */
function dumbbell(w, o) {
  const items = o.items, rowH = o.compact ? 16 : 40, pt = o.compact ? 6 : 4, pl = 4, pr = o.compact ? 4 : 40;
  const h = pt + items.length * rowH + (o.compact ? 2 : 18);
  const lo = o.lo ?? .7, hi = o.hi ?? 1, X = v => pl + (w - pl - pr) * (v - lo) / (hi - lo);
  let g = "";
  if (!o.compact) for (let v = lo; v <= hi + 1e-6; v += .1) g += `<line x1="${X(v).toFixed(1)}" x2="${X(v).toFixed(1)}" y1="${pt}" y2="${h - 16}" stroke="rgba(255,255,255,.05)"/><text x="${X(v).toFixed(1)}" y="${h - 3}" text-anchor="middle">${pct(v, 0)}</text>`;
  items.forEach((it, k) => {
    const y = pt + k * rowH + (o.compact ? rowH / 2 : 26);
    if (!o.compact) g += `<text x="${pl}" y="${y - 11}" style="fill:var(--ink2);font-size:11px">${esc(it.label)}</text>`;
    // motion: the filled "since" dot slides from the "before" dot to where retention is now, row after row
    const d = k * 110, fromRight = X(it.a) >= X(it.b);
    g += `<line class="m-dline" x1="${X(it.b).toFixed(1)}" x2="${X(it.a).toFixed(1)}" y1="${y}" y2="${y}" stroke="rgba(232,135,124,.5)" stroke-width="2" style="--d:${d}ms;transform-origin:${fromRight ? "100%" : "0%"} 50%"/>`;
    g += `<circle cx="${X(it.a).toFixed(1)}" cy="${y}" r="${o.compact ? 3.5 : 4.5}" fill="#16202a" stroke="#c9d3de" stroke-width="2"/>`;
    g += `<circle class="m-slide" cx="${X(it.b).toFixed(1)}" cy="${y}" r="${o.compact ? 3.5 : 5}" style="fill:var(--problem);stroke:#16202a;--d:${d}ms;--tx:${(X(it.a) - X(it.b)).toFixed(1)}px" stroke-width="2"/>`;
    if (!o.compact) g += `<text class="m-lbl" x="${(X(it.b) - 10).toFixed(1)}" y="${y + 3.5}" text-anchor="end" style="fill:var(--ink);--d:${d + 600}ms">${pct(it.b, 1)}</text><text x="${(X(it.a) + 10).toFixed(1)}" y="${y + 3.5}">${pct(it.a, 1)}</text>`;
  });
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${g}</svg>`;
}

function segBar(frac, cls = "") {
  let s = "";
  for (let j = 0; j < 10; j++) { const f = Math.max(0, Math.min(1, frac * 10 - j)); s += `<i style="--j:${j}">${f > 0 ? `<b class="${f >= 1 ? "full" : ""}" style="width:${(f * 100).toFixed(1)}%"></b>` : ""}</i>`; }
  return `<div class="seg ${cls}" role="img" aria-label="${pct(frac)}">${s}</div>`;
}

// ------------------------------------------------------------------ table (sortable)
function table(id, cols, rows, opt = {}) {
  // cols: [{k, label, fmt, cls, l(left)}]; rows: objects. Sortable by clicking a header.
  const st = state.sort[id] || opt.sort || null;
  if (st) rows = [...rows].sort((x, y) => { const a = x[st.k], b = y[st.k]; return (a == null) - (b == null) || (typeof a === "string" ? a.localeCompare(b) : a - b) * st.dir; });
  return `<div class="scroll"><table data-tid="${id}"><thead><tr>${cols.map(c => `<th class="${c.l ? "l" : ""}" data-k="${c.k}" tabindex="0" aria-sort="${st && st.k === c.k ? (st.dir > 0 ? "ascending" : "descending") : "none"}">${c.label}${st && st.k === c.k ? `<span class="sa">${st.dir > 0 ? "▲" : "▼"}</span>` : ""}</th>`).join("")}</tr></thead>
  <tbody>${rows.map(r => `<tr class="${opt.href ? "click " : ""}${opt.rowCls ? opt.rowCls(r) || "" : ""}"${opt.href ? ` data-href="${opt.href(r)}" tabindex="0"` : ""}>${cols.map(c => `<td class="${c.l ? "l " : ""}${c.cls ? c.cls(r) || "" : ""}">${c.fmt ? c.fmt(r[c.k], r) : esc(r[c.k])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

// ------------------------------------------------------------------ signals: wording and ordering (wins before problems everywhere)
const typeLabel = { problem: "Needs attention", win: "Win", expected: "Expected / seasonal", trend: "Trend", watch: "Worth watching", info: "Info", holiday: "Holiday" };
function sigWhen(s) { return s.start ? `${fmtDate(s.start)}${s.status === "recovered" || s.status === "ended" ? " → " + fmtDate(s.end) : " → now"}` : "Whole period"; }
const attention = s => ["problem", "win", "trend", "expected", "watch"].includes(s.type);
const TYPE_RANK = { win: 0, problem: 1, trend: 2, expected: 3, watch: 4, info: 5, holiday: 6 };
const live = s => ["ongoing", "persistent", "new level", "trend"].includes(s.status);
const sigOrder = (a, b) => live(b) - live(a) || TYPE_RANK[a.type] - TYPE_RANK[b.type] || (b.start || "0").localeCompare(a.start || "0");

const placeName = s => s.office ? short(s.office) : "Company-wide";
const placeHTML = s => s.office ? `<a href="#/office/${s.office}">${esc(short(s.office))}</a>` : `Company-wide${s.spread ? ` <span class="sep">·</span> ${esc(s.spread)}` : ""}`;
function shortTitle(s, trim) {
  let t = s.title;
  const m = t.match(/^([^:]+):\s+(.*)$/);
  if (m && (m[1] === short(s.office) || m[1] === "Company-wide")) t = cap1(m[2]);
  if (trim) t = t.replace(/\s*\([^()]*→[^()]*\)$/, "");
  return t;
}
function statusText(s) {
  const st = cap1(s.status);
  if (s.status === "ongoing" || s.status === "new level") return `${st} since ${fmtDate(s.start)}`;
  if (s.status === "persistent") return "Persistent · whole period";
  if (s.status === "trend") return "Trend · 2025 → 2026";
  return `${st} · ${fmtShort(s.start)} → ${fmtDate(s.end)}`;
}
const carrierOf = s => { const c = D.carriers.find(c => s.title.includes(c.carrier_name)); return c ? c.carrier_name : null; };
const channelOf = s => (s.metric.split(" · ")[1] || "").trim();
function whoOf(s) {
  if (s.kind === "producer") { const p = staff[s.producer]; return { av: initials(p.name), lbl: "Producer", nm: p.name }; }
  if (s.kind === "retention") { const c = carrierOf(s); return c ? { av: initials(c), lbl: "Carrier", nm: c } : null; }
  if (["cpl", "pacing", "new_channel"].includes(s.kind)) { const c = channelOf(s); return { av: initials(c), lbl: "Channel", nm: c }; }
  if (s.kind === "weekly") return { svg: METRIC_ICON[s.metric_key] || "signals", lbl: "Metric", nm: s.metric };
  if (s.kind === "rate_trend") { const p = channelOf(s); return { av: initials(p), lbl: "Product line", nm: p }; }
  return null;
}
const whoHTML = (s, w) => w ? `<span class="av t-${s.type}">${w.svg ? icon(w.svg, "") : esc(w.av)}</span><div><div class="lbl">${esc(w.lbl)}</div><div class="nm">${esc(w.nm)}</div></div>` : "";

// big before → during → after numbers: the first number large, words after it small
function bigVal(str) {
  const m = String(str).match(/^([^\d~$+−-]*?)([~$+−-]?\$?[\d][\d.,]*)(%|×)?(.*)$/);
  if (!m) return `<b class="v word">${esc(str)}</b>`;
  const pre = m[1].trim(), rest = m[4].trim();
  const unit = m[3] || (/^\/(day|wk|mo)\b/.test(rest) || /^min\b/.test(rest) ? rest.split(/\s/)[0] : "");
  const rest2 = unit && unit !== m[3] ? rest.slice(unit.length).trim() : rest;
  return `<b class="v">${pre ? `<span class="u" style="margin:0 4px 0 0">${esc(pre)}</span>` : ""}${esc(m[2])}${unit ? `<span class="u">${esc(unit)}</span>` : ""}</b>${rest2 ? `<span class="rest">${esc(rest2)}</span>` : ""}`;
}
function bdaCells(s) {
  if (s.kind === "producer") return [["Office median", s.before.replace(/^team\s+/, "")], ["This producer", s.during, 1]];
  if (s.kind === "rate_trend") {
    const a = s.before.match(/^(.*?) kept at (.*) increase$/), b = s.during.match(/^(.*?) kept at (.*) increase$/);
    if (a && b) return [[`At ${a[2]} rise`, a[1] + " kept"], [`At ${b[2]} rise`, b[1] + " kept", 1]];
  }
  if (s.kind === "retention_dips") return [["Dips", s.before], ["Impact", s.during, 1]];
  const out = [["Before", s.before], [!s.after && live(s) ? "Now" : s.kind === "new_channel" ? "Since launch" : "During", s.during, 1]];
  if (s.after) out.push(["After", s.after]);
  return out;
}
const ARR = `<span class="arr" aria-hidden="true">${icon("right", "")}</span>`;
// the dips signal's two numbers are a count and its impact, not a before → after, so no arrow between them
const bdaHTML = s => `<div class="bda">${bdaCells(s).map(([l, v, now]) => `<div class="cell${now ? " now" : ""}"><span class="lab">${esc(l)}</span>${bigVal(v)}</div>`).join(s.kind === "retention_dips" ? '<span class="arr sp"></span>' : ARR)}</div>`;
const bdaInline = s => bdaCells(s).map(([, v, now]) => now ? `<strong>${esc(v)}</strong>` : esc(v)).join(`<span class="arrow">→</span>`);

// ------------------------------------------------------------------ signal visuals
function sigFmt(u) { return u === "%" ? (v => pct(v, 0)) : u === "$" ? (v => "$" + nf(v)) : (v => nf(v, v < 10 ? 1 : 0)); }
function sigLine(s, w, mode) {
  const c = s.chart, f = sigFmt(c.unit), monthly = c.labels[0].length === 7;
  const vals = c.values, [a, b] = c.hi;
  const mean = (i0, i1) => { const xs = vals.slice(i0, i1 + 1).filter(fin); return xs.reduce((t, x) => t + x, 0) / (xs.length || 1); };
  const down = mean(a, b) < mean(0, a - 1);
  const col = typeColor(s.type);
  const head = l => monthly ? monthLong(l) : weekLbl(l);
  const tipFmt = v => f(v) + (c.unit && c.unit !== "%" && c.unit !== "$" ? (c.unit === "min" ? " min" : c.unit) : "");
  if (mode === "spark" || mode === "mini") return lineChart(w, { h: mode === "mini" ? 62 : 44, axis: false, labels: c.labels, series: [{ name: s.metric, values: vals, color: col, area: true, areaOpacity: .22, width: 1.8 }], bands: [{ a, b, type: s.type }], tipHead: head, tipFmt, pct: c.unit === "%", pt: 6 });
  const full = mode === "full";
  return lineChart(w, {
    h: full ? 200 : 116, pl: full ? 46 : 38, pt: full ? 30 : 12, pb: full ? 26 : 22, yt: full ? 4 : 2, ticks: full ? 5 : 3,
    labels: c.labels, tipHead: head, tipFmt, pct: c.unit === "%", tickGap: full ? 66 : 58,
    fmt: c.unit === "%" ? (v => pct(v, 0)) : c.unit === "$" ? (v => "$" + nf(v)) : (v => nf(v, Number.isInteger(v) ? 0 : 1)),
    series: [{ name: s.metric, values: vals, color: col, area: true, areaOpacity: full ? .24 : .2 }],
    bands: [{ a, b, type: s.type }],
    mark: { at: down ? "min" : "max", within: [a, b], text: full ? (l, v) => `${monthly ? monthLbl(l) : fmtShort(l)} · ${tipFmt(v)}` : null, fill: TYPE_FILL[s.type] },
  });
}
function producerPeers(s) {
  // every producer in the office with 100+ decided leads over the whole period (the same peer set the signal uses)
  const rows = D.staff.filter(p => p.role === "Producer" && p.office_id === s.office && D.producerDaily[p.staff_id]).map(p => {
    const d = D.producerDaily[p.staff_id], dec = d.decided.reduce((t, x) => t + x, 0), b = d.bound.reduce((t, x) => t + x, 0);
    return { id: p.staff_id, name: p.name, dec, rate: dec ? b / dec : 0 };
  }).filter(x => x.dec >= 100 || x.id === s.producer).sort((x, y) => y.rate - x.rate);
  const peers = rows.filter(x => x.id !== s.producer).map(x => x.rate).sort((x, y) => x - y), m = peers.length;
  const med = m ? (m % 2 ? peers[(m - 1) / 2] : (peers[m / 2 - 1] + peers[m / 2]) / 2) : null;
  return { rows, med };
}
function producerLolli(s, w, mode) {
  const { rows, med } = producerPeers(s);
  const me = rows.find(x => x.id === s.producer);
  return lollipop(w, {
    h: mode === "spark" ? 44 : mode === "full" ? 190 : 116, pt: mode === "spark" ? 6 : 30, labels: mode !== "spark", dots: mode !== "spark",
    items: rows.map(x => ({ label: initials(x.name), v: x.rate, hl: x.id === s.producer, tip: `${x.name} · ${nf(x.dec)} decided leads`, callout: mode === "spark" ? null : `${me.name.split(" ")[0]} · ${pct(x.rate)}` })),
    ref: med != null && mode !== "spark" ? { v: med, text: `Median ${pct(med)}` } : null,
    hlColor: s.type === "problem" ? "var(--problem)" : "var(--win)", hlFill: TYPE_FILL[s.type], name: "Bind rate", fmt: v => pct(v), max: Math.max(...rows.map(x => x.rate)) * 1.25,
  });
}
const BANDS = ["≤5%", "5–10%", "10–20%", ">20%"];
function rateBars(s, w, mode) {
  const p = channelOf(s), hb = (s.during.match(/kept at (.*) increase$/) || [])[1];
  const vals = BANDS.map(b => { const xs = D.rateBands.filter(x => x[1] === p && x[2] === b), due = xs.reduce((t, x) => t + x[3], 0); return due >= 30 ? xs.reduce((t, x) => t + x[4], 0) / due : null; });
  const dues = BANDS.map(b => D.rateBands.filter(x => x[1] === p && x[2] === b).reduce((t, x) => t + x[3], 0));
  const spark = mode === "spark" || mode === "mini", mini = mode === "mini";
  return barChart(w, {
    values: vals, labels: BANDS, h: mini ? 112 : spark ? 44 : mode === "full" ? 190 : 116, pt: mini ? 20 : spark ? 6 : 24, axis: !spark, xLabels: mini, hlLabels: mini, pl: spark ? 2 : 40, max: 1, yt: 2,
    bw: mini ? 12 : spark ? 10 : 16, fill: .4, allLabels: true, emptyLabel: spark && !mini ? null : "–", fmt: v => pct(v, 0), hl: i => BANDS[i] === hb, tracks: !spark || mini,
    valueLabels: mini ? (v => pct(v, 0)) : spark ? null : (v, i) => BANDS[i] === hb ? "" : pct(v, 1),
    callout: spark ? null : BANDS.indexOf(hb), calloutText: (l, v) => `${pct(v, 1)} kept`,
    name: "Kept", tipHead: (l, i) => `${l} rate increase · ${nf(dues[i])} renewals`, tipFmt: v => pct(v, 1) + " kept",
  });
}
function dipItems(s) { return s.items.map(x => ({ label: x.title.replace(/ retention fell to .*$/, ""), a: parseFloat(x.before) / 100, b: parseFloat(x.during) / 100 })); }
function sigVisual(s, mode) {
  const lbl = `${s.metric}: ${s.before} → ${s.during}${s.after ? " → " + s.after : ""}`;
  if (s.chart) return slot(w => sigLine(s, w, mode), { label: lbl, h: mode === "spark" ? 44 : undefined });
  if (s.kind === "producer") return slot(w => producerLolli(s, w, mode), { label: lbl });
  if (s.kind === "rate_trend") return slot(w => rateBars(s, w, mode), { label: lbl });
  if (s.kind === "retention_dips" && s.items) return slot(w => dumbbell(w, { items: dipItems(s), compact: mode === "spark" || mode === "mini" }), { label: lbl });
  return "";
}
function sigCaption(s) {
  if (s.chart) { const monthly = s.chart.labels[0].length === 7; return `${s.metric}, ${monthly ? "by month" : "by week"} · shaded = when it happened`; }
  if (s.kind === "producer") return `Bind rate over the whole period, every ${short(s.office)} producer with 100+ decided leads · dashed = median of the others`;
  if (s.kind === "rate_trend") return "Renewals kept, by size of the rate increase · all offices, 2025 + 2026 · – = under 30 renewals";
  if (s.kind === "retention_dips") return "Retention before (hollow) → since the dip (filled), each carrier / product pair";
  return "";
}

// where on the dashboard the evidence for a signal lives
function evId(s, ctx) {
  if (s.kind === "retention") return "ev-book";
  if (s.kind === "producer") return "ev-producers";
  if (["cpl", "pacing", "new_channel"].includes(s.kind)) return "ev-channels";
  if (s.kind === "weekly") return ctx === "overview" ? "ev-leads" : { leads: "ev-leads", resp: "ev-resp", claims: "ev-claims", form_rate: "ev-form" }[s.metric_key] || "ev-leads";
  if (s.kind === "rate_trend") return "ev-bands";
  return null;
}
const EV_NAME = { "ev-book": "Retention by carrier", "ev-producers": "the producer table", "ev-channels": "the channel table", "ev-leads": "Leads per day", "ev-resp": "Speed to lead", "ev-claims": "Claims per week", "ev-form": "Quote-form rate", "ev-bands": "Book & Carriers", "ev-carriers": "Retention by carrier" };
const EV_NAME_SIG = { "ev-book": "retention by carrier", "ev-producers": "producer table", "ev-channels": "channel table", "ev-leads": "leads chart", "ev-resp": "speed-to-lead chart", "ev-claims": "claims chart", "ev-form": "quote-form chart" };
function evTarget(s, here) {
  // [href, full description, arrow]: where on the dashboard the numbers behind a signal live
  if (s.kind === "retention_dips") return [`#/signals?id=${s.id}`, `All ${s.items.length} dips`, "right"];
  if (s.kind === "rate_trend") return [`#/book?ev=${s.id}`, "See it in Book & Carriers", "right"];
  if (!s.office) return here === "leads" ? [`#/leads?ev=${s.id}`, "See it in leads per day", "down"] : [`#/leads?ev=${s.id}`, "Evidence in Leads & pipeline", "right"];
  if (here === s.office) return [`#/office/${s.office}?ev=${s.id}`, `See it in ${EV_NAME[evId(s)]}`, "down"];
  if (here === "signals") return [`#/office/${s.office}?ev=${s.id}`, `See it in ${short(s.office)}'s ${EV_NAME_SIG[evId(s)]}`, "right"];
  return [`#/office/${s.office}?ev=${s.id}`, `Evidence in ${short(s.office)}`, "right"];
}
function evLink(s, here, compact) {
  const [href, text, arr] = evTarget(s, here);
  const short2 = compact && s.kind !== "retention_dips" ? "Evidence" : text;
  return `<a class="ev" href="${href}"${short2 !== text ? ` aria-label="${esc(text)}" title="${esc(text)}"` : ""}>${esc(short2)} ${icon(arr, "ar-" + arr)}</a>`;
}

// ------------------------------------------------------------------ story cards (the "work order" card)
function storyCard(s, i, here) {
  const who = whoOf(s);
  return `<article class="story glass t-${s.type} rise" style="--i:${i}" id="st-${s.id}">
    <div class="st-top"><div class="kicker"><span class="tdot"></span><span>${typeLabel[s.type]}</span><span class="sep">·</span>${placeHTML(s)}</div>
      <a class="iconbtn" href="#/signals?id=${s.id}" title="Open on the Signals page" aria-label="Open “${esc(shortTitle(s, true))}” on the Signals page">${icon("arrow", "ar-arrow")}</a></div>
    <h3 class="st-title"><a href="#/signals?id=${s.id}">${esc(shortTitle(s, true))}</a></h3>
    <div class="who">${who ? whoHTML(s, who) : ""}</div>
    ${bdaHTML(s)}
    ${sigVisual(s, "card") || "<div></div>"}
    <ul class="ctx">${(s.context || []).slice(0, 2).map(c => `<li>${esc(c)}</li>`).join("")}</ul>
    <div class="st-foot"><span class="pill p-${s.type}">${esc(statusText(s))}</span>${evLink(s, here, true)}</div>
  </article>`;
}
// medium card for the second tier (expected, trends, worth watching): the whole card is one link
function miniTitle(s) {
  if (s.kind === "rate_trend") { const m = s.title.match(/^([^:]+):\s*(.*)$/); if (m) return [m[1], cap1(m[2])]; }
  if (s.kind === "retention_dips") { const m = s.title.match(/^(.*?)\s*\((.*)\)$/); if (m) return [m[1], cap1(m[2])]; }
  return [shortTitle(s, true), ""];
}
function miniCard(s, i) {
  const [t, sub] = miniTitle(s);
  const when = s.start ? `since ${fmtShort(s.start)}` : s.status === "trend" ? "2025 → 2026" : "whole period";
  return `<a class="mini glass t-${s.type} rise" style="--i:${i}" href="#/signals?id=${s.id}" aria-label="${esc(s.title)}: ${esc(bdaCells(s).map(c => c[1]).join(" → "))}">
    <div class="k"><span class="tdot"></span><span>${esc(placeName(s))}</span><span class="sep">·</span><span>${esc(when)}</span>${s.status === "new level" ? `<span class="pill p-${s.type} sm">new level</span>` : ""}</div>
    <div class="t">${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ""}</div>
    ${bdaHTML(s).replace('class="bda"', 'class="bda sm"')}
    <div class="mchart">${sigVisual(s, "mini")}${s.kind === "retention_dips" ? `<div class="chart-cap">Retention before (ring) → since the dip (dot), one line per pair</div>` : ""}</div>
  </a>`;
}
function storyRow(s, i) {
  return `<a class="srow t-${s.type} rise" style="--i:${i}" href="#/signals?id=${s.id}">
    <span class="av sm t-${s.type}">${esc(sigInit(s))}</span>
    <div style="min-width:0"><div class="k"><span class="tdot"></span>${esc(placeName(s))} · ${esc(s.start ? fmtDate(s.start) : "whole period")}${s.status !== "trend" && s.status !== "persistent" ? " · " + esc(s.status) : ""}</div>
      <div class="t">${esc(shortTitle(s, true))}</div>
      <div class="b">${bdaInline(s)}</div></div>
    <div class="spark">${sigVisual(s, "spark")}</div>
  </a>`;
}
function latestList(list) {
  return `<div class="msgs">${list.map(s => `<a class="msg" href="#/signals?id=${s.id}"><span class="av t-${s.type}">${esc(sigInit(s))}</span>
    <div class="body"><div class="nm">${esc(placeName(s))}<span class="tdot t-${s.type}" title="${esc(typeLabel[s.type])}"></span></div><div class="tx" title="${esc(s.title)}">${esc(shortTitle(s, true))}</div></div>
    <div class="side"><b>${s.start ? fmtShort(s.start) : "Whole"}</b>${s.start ? s.start.slice(0, 4) : "period"}</div></a>`).join("")}</div>`;
}
const sect = (title, n, type, sub, cls = "") => `<div class="sect ${cls}">${type ? `<span class="tdot t-${type}"></span>` : ""}<h2>${title}</h2>${n != null ? `<span class="cnt">${n}</span>` : ""}<span class="rule"></span>${sub ? `<p>${sub}</p>` : ""}</div>`;
const ph = (title, sub, right = "") => `<div class="ph"><div class="ph-l">${title}${sub ? `<span class="sub">${sub}</span>` : ""}</div>${right ? `<div class="ph-r">${right}</div>` : ""}</div>`;

// ------------------------------------------------------------------ KPI stat tiles
function delta(cur, prev, goodUp, mode) {
  if (prev == null || cur == null || !isFinite(prev) || prev === 0) return "";
  const ch = mode === "pts" ? (cur - prev) * 100 : (cur - prev) / Math.abs(prev) * 100;
  const cls = goodUp == null ? "flat" : Math.abs(ch) < 0.5 ? "flat" : (ch > 0) === goodUp ? "good" : "bad";
  return `<span class="pill ${cls}" title="vs prior period">${ch > 0 ? "▲" : ch < 0 ? "▼" : ""} ${nf(Math.abs(ch), 1)}${mode === "pts" ? " pts" : "%"}</span>`;
}
const valHTML = s => { const m = String(s).match(/^(.*?\d)(\s?(?:%|M|k|min))$/); return m ? `${esc(m[1])}<span class="u">${esc(m[2].trim())}</span>` : esc(s); };
function kTile(o) {
  return `<div class="kpi tile ${o.cls || ""}"><div class="kh"><span class="lab">${o.label}</span>${icon(o.icon)}</div>
    ${o.val != null ? `<div class="kv"><span class="val">${valHTML(o.val)}</span>${o.delta || ""}</div>` : ""}
    <div class="spark">${o.chart || ""}</div>
    <div class="kfoot"><span class="${o.warn ? "warn" : ""}">${o.foot || ""}</span><span>${o.cap || ""}</span></div></div>`;
}
/* The stat tiles, by position: 0 new business premium, 1 commission, 2 policies in force, 3 retention, 4 leads,
   5 lead → bind, 6 ad spend, 7 cost per lead, 8 median speed to lead. Office pages show all nine; in variant E the
   company tabs each show the ones that belong to them (Leads & pipeline 4, 5, 8; Marketing 6, 7; Book & Carriers 2). */
function kpiTiles(oids, r, only) {
  const k = kpis(oids, r.a, r.b), p = r.prev ? kpis(oids, r.prev.a, r.prev.b) : {};
  const vs = r.prev ? `vs prior ${r.len === 365 ? "12 months" : r.len + " days"}` : "no earlier period to compare";
  const i26 = lastFullIdx(26), i12 = lastFullIdx(12), labs = idx => idx.map(w => wLabels[w]);
  const pick = (arr, idx) => idx.map(w => arr[w]);
  const lw = wSum(oids, "leads"), bw = wSum(oids, "bound"), dw = wSum(oids, "decided"), sw = wSum(oids, "spend");
  const nb = pick(wSum(oids, "nb_premium"), i26), com = pick(wSum(oids, "commission"), i12);
  const pifS = D.months.map((_, m) => oids.reduce((t, o) => t + D.pif[o][m], 0));
  const respW = i26.map(w => { const [a, b] = weekDays(w); return weightedMedianResp(oids, a, b); });
  const cplW = i26.map(w => lw[w] ? sw[w] / lw[w] : null);
  const ice = "var(--ice)", L26 = labs(i26);
  const sparkLine = (vals, labels, o = {}) => slot(w => lineChart(w, Object.assign({ h: 58, axis: false, labels, series: [{ name: o.name || "", values: vals, color: ice, area: o.area !== false, width: 2 }], tipHead: weekLbl, tipFmt: o.fmt, autoMin: o.autoMin, pt: 8 }, o.extra || {})), { h: 58 });
  const comMax = Math.max(...com);
  const tiles = [
    () => kTile({ cls: "wide", label: "New business premium", icon: "doc", val: money(k.nbPremium), delta: delta(k.nbPremium, p.nbPremium, true, ""), foot: vs, cap: "per week · last 26 full weeks",
      chart: slot(w => lineChart(w, { h: 76, axis: false, pt: 30, labels: L26, series: [{ name: "New premium", values: nb, color: ice, area: true, areaOpacity: .3 }], tipHead: weekLbl, tipFmt: money, mark: { at: "max", text: (l, v) => `${fmtShort(l)} · ${money(v)}` } }), { h: 76 }) }),
    () => kTile({ label: "Commission revenue", icon: "coins", val: money(k.commission), delta: delta(k.commission, p.commission, true, ""), foot: vs, cap: "12 wks",
      chart: slot(w => lollipop(w, { h: 62, pt: 12, items: com.map((v, j) => ({ label: "", v, hl: v === comMax, tip: weekLbl(wLabels[i12[j]]) })), ref: { v: comMax, text: "Max" }, name: "Commission", fmt: money }), { h: 62 }) }),
    () => kTile({ label: "Policies in force", icon: "shield", val: nf(k.pif), delta: delta(k.pif, p.pif, true, ""), foot: vs, cap: "end of month",
      chart: slot(w => lineChart(w, { h: 58, axis: false, dots: true, pt: 10, labels: D.months, series: [{ name: "Policies in force", values: pifS, color: ice }], autoMin: true, tipHead: monthLong, mark: { at: "end", hollow: true } }), { h: 58 }) }),
    () => kTile({ cls: "gauge-tile", label: "Retention", icon: "refresh", foot: `${delta(k.retention, p.retention, true, "pts") || ""} ${r.prev ? vs : ""}`, cap: "",
      chart: slot(w => gauge(Math.min(w, 220), { value: k.retention || 0, text: pct(k.retention), cap: oids.length > 1 ? "RENEWALS KEPT" : "KEPT · " + short(oids[0]).toUpperCase(), ends: ["0", "100%"], h: 112 }), { h: 112, cls: "gauge" }) }),
    () => kTile({ label: "Leads", icon: "userPlus", val: nf(k.leads), delta: delta(k.leads, p.leads, true, ""), foot: vs, cap: "26 wks",
      chart: sparkLine(pick(lw, i26), L26, { name: "Leads", area: false, extra: { dots: true, mark: { at: "max" } } }) }),
    () => kTile({ label: "Lead → bind", icon: "check", val: pct(k.bindRate), delta: delta(k.bindRate, p.bindRate, true, "pts"), foot: k.open ? `${nf(k.open)} open leads not counted` : vs, warn: !!k.open,
      chart: sparkLine(i26.map(w => dw[w] ? bw[w] / dw[w] : null), L26, { name: "Bind rate (decided leads)", fmt: v => pct(v), autoMin: true }) }),
    () => kTile({ label: "Ad spend", icon: "channels", val: money(k.spend), delta: delta(k.spend, p.spend, null, ""), foot: vs, cap: "26 wks",
      chart: sparkLine(pick(sw, i26), L26, { name: "Spend", fmt: money }) }),
    () => kTile({ label: "Cost per lead", icon: "tag", val: money2(k.cpl), delta: delta(k.cpl, p.cpl, false, ""), foot: vs, cap: "26 wks",
      chart: sparkLine(cplW, L26, { name: "Cost per lead", fmt: money2, area: false, autoMin: true, extra: { dots: true } }) }),
    () => kTile({ label: "Median speed to lead", icon: "clock", val: k.resp == null ? "–" : nf(k.resp, 0) + " min", delta: delta(k.resp, p.resp, false, ""), foot: vs, cap: "26 wks",
      chart: sparkLine(respW, L26, { name: "Median minutes", fmt: v => nf(v, 0) + " min", autoMin: true }) }),
  ];
  return (only || tiles.map((_, j) => j)).map(j => tiles[j]()).join("");
}
function kpiPanel(oids, r, title, o = {}) {
  // o.only: tile positions to show (default all nine); o.cls: grid class, e.g. "k3"; o.style: extra inline style
  const vs = r.prev ? `vs prior ${r.len === 365 ? "12 months" : r.len + " days"}` : "no earlier period to compare";
  return `<section class="glass kpanel rise" style="--i:${o.i ?? 2}${o.style ? ";" + o.style : ""}">${ph(title, `${rangeText(r)} · change ${vs}`)}<div class="kgrid ${o.cls || ""}">${kpiTiles(oids, r, o.only)}</div></section>`;
}

// ------------------------------------------------------------------ Agency pulse at full size (variant A's hero)
// The headline numbers for the range: new business premium (big number and a whole-period weekly chart), commission,
// lead → bind and retention as large gauges, and the premium mix as a concentric ring.
const LINES = ["Personal", "Commercial", "Health", "Life"];
const LINE_NAME = { Personal: "Personal lines", Commercial: "Commercial", Health: "Health (Medicare)", Life: "Life" };
const f1 = v => v.toFixed(1);
/* Large half-circle gauge with a tick ring, as in variant A: a fixed 240×142 drawing that scales with its tile. */
function bigGauge(v, o) {
  const Wd = 240, H = 142, cx = Wd / 2, cy = 120, R = 86, sw = 11, id = "bg" + (++GID);
  const fr = fin(v) ? Math.max(0, Math.min(1, (v - o.min) / (o.max - o.min))) : 0;
  const P = (rad, t) => { const a = Math.PI * (1 + t); return [cx + rad * Math.cos(a), cy + rad * Math.sin(a)]; };
  const arc = (rad, t0, t1) => { const [x0, y0] = P(rad, t0), [x1, y1] = P(rad, t1); return `M${f1(x0)},${f1(y0)}A${rad},${rad} 0 0 1 ${f1(x1)},${f1(y1)}`; };
  let ticks = ""; const NT = 50;
  for (let k = 0; k <= NT; k++) {
    const t = k / NT, major = k % 5 === 0, [x0, y0] = P(R + 13, t), [x1, y1] = P(R + (major ? 22 : 18), t);
    const on = t <= fr + 1e-9 && fr > 0;
    ticks += `<line class="tk${on ? " on m-tick" : ""}${major ? " mj" : ""}"${on ? ` style="--d:${sweepAt(t / fr)}ms"` : ""} x1="${f1(x0)}" y1="${f1(y0)}" x2="${f1(x1)}" y2="${f1(y1)}"/>`;
  }
  let prior = "";
  if (fin(o.prior)) { const [x, y] = P(R, Math.max(0, Math.min(1, (o.prior - o.min) / (o.max - o.min)))); prior = `<circle class="g-prior" cx="${f1(x)}" cy="${f1(y)}" r="3.4"><title>${esc(o.priorText || "Prior period")}</title></circle>`; }
  const [num, unit] = o.text.endsWith("%") ? [o.text.slice(0, -1), "%"] : [o.text, ""];
  // the value arc is the whole half circle, shown up to the value with a dash, so it can sweep (and glide to a new value)
  const dash = `pathLength="1" stroke-dasharray="1 2" stroke-dashoffset="${(1 - fr).toFixed(4)}"`;
  return `<svg class="hgauge" data-fr="${fr.toFixed(4)}" viewBox="0 0 ${Wd} ${H}" width="${Wd}" height="${H}" role="img" aria-label="${esc(o.aria)}">
    <defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${cx - R}" y1="0" x2="${cx + R}" y2="0"><stop offset="0" stop-color="#4f9fd8"/><stop offset="1" stop-color="#c2e7fd"/></linearGradient>
    <filter id="${id}b" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="7"/></filter></defs>
    ${ticks}<path d="${arc(R, 0, 1)}" class="g-track" stroke-width="${sw}"/>
    ${fr > 0 ? `<path class="m-arc" d="${arc(R, 0, 1)}" ${dash} stroke="url(#${id})" stroke-width="${sw + 8}" opacity=".32" filter="url(#${id}b)" fill="none" stroke-linecap="round"/><path class="m-arc" d="${arc(R, 0, 1)}" ${dash} stroke="url(#${id})" stroke-width="${sw}" fill="none" stroke-linecap="round"/>` : ""}
    ${prior}
    <text x="${cx}" y="${cy - 20}" class="g-val" text-anchor="middle">${esc(num)}<tspan class="g-unit">${unit}</tspan></text>
    <text x="${cx}" y="${cy - 1}" class="g-cap" text-anchor="middle">${esc(o.cap)}</text>
    <text x="${cx - R}" y="${cy + 17}" class="g-end" text-anchor="middle">${esc(o.lo)}</text><text x="${cx + R}" y="${cy + 17}" class="g-end" text-anchor="middle">${esc(o.hi)}</text>
  </svg>`;
}
/* Large concentric ring chart (three-quarter sweep), one ring per line of business, outermost first. */
function bigRings(parts, total, capTxt) {
  const Sz = 250, c = Sz / 2, sw = 12, gap = 7, start = -135, sweep = 270, id = "rg" + (++GID);
  const P = (r, deg) => { const a = (deg - 90) * Math.PI / 180; return [c + r * Math.cos(a), c + r * Math.sin(a)]; };
  const arc = (r, d0, d1) => { const [x0, y0] = P(r, d0), [x1, y1] = P(r, d1); return `M${f1(x0)},${f1(y0)}A${r},${r} 0 ${d1 - d0 > 180 ? 1 : 0} 1 ${f1(x1)},${f1(y1)}`; };
  const col = k => k ? RING_COL[k] : `url(#${id})`;
  let s = `<defs><linearGradient id="${id}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#bfe5fd"/><stop offset="1" stop-color="#4f9fd8"/></linearGradient><filter id="${id}b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter></defs>`;
  parts.forEach((p, k) => {
    const r = c - sw / 2 - 6 - k * (sw + gap), end = start + Math.max(p.v > 0 ? 1.5 : 0, p.v * sweep);
    s += `<g><title>${esc(`${p.name}: ${pct(p.v)} · ${money(p.value)}`)}</title><path class="r-track" d="${arc(r, start, start + sweep)}" stroke-width="${sw}"/>`;
    if (p.v > 0) {
      const m = `class="m-arc" pathLength="1" stroke-dasharray="1 2" stroke-dashoffset="0" style="--d:${k * 150}ms"`;
      if (k === 0) s += `<path ${m} d="${arc(r, start, end)}" stroke="${col(0)}" stroke-width="${sw + 6}" opacity=".35" filter="url(#${id}b)" fill="none" stroke-linecap="round"/>`;
      s += `<path ${m} d="${arc(r, start, end)}" stroke="${col(k)}" stroke-width="${sw}" fill="none" stroke-linecap="round"/>`;
    }
    s += `</g>`;
  });
  s += `<text x="${c}" y="${c + 4}" class="r-val" text-anchor="middle">${esc(total)}</text><text x="${c}" y="${c + 21}" class="r-cap" text-anchor="middle">${esc(capTxt)}</text>`;
  return `<svg class="hrings" viewBox="0 0 ${Sz} ${Sz}" width="${Sz}" height="${Sz}" role="img" aria-label="${esc(parts.map(p => `${p.name} ${pct(p.v, 0)}`).join(", "))}">${s}</svg>`;
}
const RING_COL = [null, "#5f97c6", "#3b6a95", "#e6eef6"];
function hero(oids, r) {
  const k = kpis(oids, r.a, r.b), p = r.prev ? kpis(oids, r.prev.a, r.prev.b) : {};
  const vs = r.prev ? `vs prior ${r.len === 365 ? "12 months" : r.len + " days"}` : "no earlier period to compare";
  const i26 = lastFullIdx(26), L26 = i26.map(w => wLabels[w]);
  const nbW = wSum(oids, "nb_premium"), comW = wSum(oids, "commission");
  // whole-period weekly premium: full weeks drawn solid, the part weeks at either end dashed (they hold fewer days)
  const part = w => wDays[w] < 7;
  const solid = nbW.map((v, w) => part(w) ? null : v);
  const dashed = nbW.map((v, w) => part(w) || (w > 0 && part(w - 1)) || (w < W - 1 && part(w + 1)) ? v : null);
  const [ha, hb] = rangeHi(r);
  let lastIn = hb; while (lastIn > ha && part(lastIn)) lastIn--;
  // new business premium by line of business, over the whole months the range touches (monthly data is the only source by line)
  const lineOf = Object.fromEntries(D.products.map(x => [x.product, x.line_of_business]));
  const byLine = Object.fromEntries(LINES.map(l => [l, 0]));
  for (const [o, m, prod, , prem] of D.newBusinessMonthly) if (m >= r.mA && m <= r.mB && oids.includes(o)) byLine[lineOf[prod]] += prem;
  const tot = LINES.reduce((t, l) => t + byLine[l], 0);
  const parts = LINES.map(l => ({ name: LINE_NAME[l], value: byLine[l], v: tot ? byLine[l] / tot : 0 }));
  const months = r.mA === r.mB ? monthLong(D.months[r.mA]) : `${monthLong(D.months[r.mA])} → ${monthLong(D.months[r.mB])} (whole months)`;
  const prior = (v, f) => r.prev && v != null ? `<span>prior ${f(v)}</span>` : "";
  return `<section class="glass hero rise" style="--i:0">
    ${ph("Agency pulse", `All ${oids.length} offices · ${rangeText(r)} · change ${vs}`)}
    <div class="hero-grid">
      <div class="tile hm">
        <div class="hm-head">
          <div class="hm-m">
            <div class="lab">New business premium</div>
            <div class="hero-num">${valHTML(money(k.nbPremium))}</div>
            <div class="hm-sub">${delta(k.nbPremium, p.nbPremium, true, "")}${prior(p.nbPremium, money)}</div>
          </div>
          <div class="hm-m hm-2">
            <div class="lab">Commission revenue</div>
            <div class="mid-num">${valHTML(money(k.commission))}</div>
            <div class="hm-sub">${delta(k.commission, p.commission, true, "")}${prior(p.commission, money)}</div>
            <div class="hm-spark">${slot(w => lineChart(w, { h: 40, axis: false, pt: 6, pb: 6, labels: L26, autoMin: true, tipHead: weekLbl, tipFmt: money,
              series: [{ name: "Commission", values: i26.map(w => comW[w]), color: "var(--ice)", area: true, areaOpacity: .18, width: 1.8 }], mark: { at: "end", hollow: true } }), { h: 40, label: "Commission per week, last 26 full weeks" })}
              <small>Commission per week, last 26 full weeks</small></div>
          </div>
          <span class="ic-dot" aria-hidden="true">${icon("trendUp", "")}</span>
        </div>
        ${slot(w => lineChart(w, { h: 214, pl: 52, pt: 34, labels: wLabels, hi: [ha, hb], fmt: money, tipFmt: money, legend: false, tickGap: 70,
          tipHead: (l, j) => weekLbl(l) + (part(j) ? ` (${wDays[j]} day${wDays[j] > 1 ? "s" : ""})` : ""),
          series: [{ name: "New premium", values: solid, tipValues: nbW, color: "var(--ice)", area: true, areaOpacity: .3 },
            { name: "Part week", values: dashed, color: "var(--ice)", dash: "2 4", width: 1.6, noTip: true }],
          mark: [{ i: lastIn, text: (l, v) => `Wk of ${fmtShort(l)} · ${money(v)}` }, ...[0, W - 1].filter(part).map(i => ({ i, s: 1, hollow: true }))] }),
          { h: 214, label: "New business premium per week, January 2025 to November 2026, selected range shaded" })}
        <div class="cap-row"><span>New business premium per week, Jan 2025 → Nov 2026</span><span class="legend"><span><i class="box sel"></i>Selected range</span><span><i class="dot"></i>Part week</span></span></div>
      </div>
      <div class="tile gt" style="grid-area:bind">
        <div class="lab">Lead → bind rate ${delta(k.bindRate, p.bindRate, true, "pts")}</div>
        ${bigGauge(k.bindRate, { min: 0, max: .4, text: pct(k.bindRate), cap: "OF DECIDED LEADS", lo: "0%", hi: "40%", prior: p.bindRate, priorText: `Prior period ${pct(p.bindRate)}`, aria: `Lead to bind rate ${pct(k.bindRate)} on a 0 to 40% scale` })}
        <div class="g-foot">${k.open ? `${nf(k.open)} open leads not counted` : "No open leads in this range"}${p.bindRate != null ? ` · <i class="pdot-key"></i> prior ${pct(p.bindRate)}` : ""}</div>
      </div>
      <div class="tile gt" style="grid-area:ret">
        <div class="lab">Retention ${delta(k.retention, p.retention, true, "pts")}</div>
        ${bigGauge(k.retention, { min: 0, max: 1, text: pct(k.retention), cap: "RENEWALS KEPT", lo: "0%", hi: "100%", prior: p.retention, priorText: `Prior period ${pct(p.retention)}`, aria: `Retention ${pct(k.retention)}` })}
        <div class="g-foot">${nf(k.renewalsDue)} renewals due${p.retention != null ? ` · <i class="pdot-key"></i> prior ${pct(p.retention)}` : ""}</div>
      </div>
      <div class="tile rt" style="grid-area:ring">
        <div class="lab">Premium mix <span class="ic-dot sm" aria-hidden="true">${icon("ring", "")}</span></div>
        <p class="sub">New business premium by line, ${esc(months)}</p>
        <div class="ring-wrap">${bigRings(parts, money(tot), "NEW PREMIUM")}</div>
        <div class="ring-legend">${parts.map((x, j) => `<div class="lg"><span class="lg-l"><i class="rg${j}"></i>${x.name}</span><b>${tot ? nf(x.v * 100, 0) : "–"}<small>%</small></b><span class="lg-a">${money(x.value)}</span></div>`).join("")}</div>
      </div>
    </div>
  </section>`;
}

// ------------------------------------------------------------------ funnel
function funnel(k) {
  // decided leads only, so every step reads as a final outcome; open leads are listed separately
  const steps = [["Decided leads", k.decided], ["Contacted", k.decContacted], ["Quoted", k.decQuoted], ["Bound", k.bound]];
  return `<div class="funnel">${steps.map(([l, v], i) => `<div class="step"><div class="sh"><span>${l}</span><b>${nf(v)}${i ? `<small>${pct(v / k.decided)}</small>` : ""}</b></div>${segBar(v / k.decided)}</div>`).join("")}
  ${k.open ? `<div class="note">${nf(k.open)} more leads are still open (no yes or no yet) and are not in this funnel. See <b>Open leads</b>.</div>` : ""}
  <div class="note">Spend ${money(k.spend)} · ${money2(k.cpl)} per lead · ${money2(k.spend / k.bound)} per bound lead</div></div>`;
}

// ------------------------------------------------------------------ open leads
// Leads still being worked: no yes or no yet. They are counted as leads (volume, cost per lead) but kept out of
// every close rate, and listed here instead. This is a "right now" view, so it ignores the date range.
const RING = ["#9fd3f7", "#4f8fc4", "#e9eff6"];
function openLeadsPanel(oids) {
  const rows = D.openLeads.filter(x => oids.includes(x[1]));
  if (!rows.length) return "";
  const asOf = new Date(D.end + "T00:00:00");
  const age = d => Math.round((asOf - new Date(d + "T00:00:00")) / 864e5);
  const stage = x => x[7] ? "Quoted, waiting on a decision" : x[6] ? "Contacted, not quoted yet" : "Not contacted yet";
  const stages = ["Not contacted yet", "Contacted, not quoted yet", "Quoted, waiting on a decision"];
  const byStage = Object.fromEntries(stages.map(s => [s, 0])); rows.forEach(x => byStage[stage(x)]++);
  const ages = rows.map(x => age(x[2])).sort((a, b) => a - b);
  const ageHist = Array(ages[ages.length - 1] + 1).fill(0); ages.forEach(a => ageHist[a]++);
  const single = oids.length === 1;
  const grp = {};
  for (const x of rows) {
    const key = single ? (x[5] || "unassigned") : x[1];
    const g = grp[key] = grp[key] || { key, name: single ? (staff[x[5]] ? staff[x[5]].name : "Unassigned") : short(x[1]), open: 0, none: 0, quoted: 0, oldest: 0 };
    g.open++; g.none += !x[6]; g.quoted += !!x[7]; g.oldest = Math.max(g.oldest, age(x[2]));
  }
  const oldest = [...rows].sort((a, b) => a[2].localeCompare(b[2])).slice(0, 8).map(x => ({ id: x[0], oid: x[1], office: short(x[1]), created: x[2], age: age(x[2]), channel: x[3], product: x[4], producer: staff[x[5]] ? staff[x[5]].name : "–", stage: stage(x), attempts: x[8] }));
  const total = rows.length;
  const parts = stages.map((s, k) => ({ name: s, n: byStage[s], v: byStage[s] / total, color: RING[k] }));
  return `<section class="glass panel rise" id="ev-open" style="--i:4">${ph("Open leads", `still being worked, as of ${fmtDate(D.end)} · not counted in any bind rate`)}
  <div class="ol-grid">
    <div class="tile">
      <div class="ringwrap">${slot(w => ringChart(164, { parts, center: nf(total), cap: "OPEN NOW" }), { w: 164, h: 164, label: `${nf(total)} open leads by stage` })}
        <div class="rleg">${parts.map(p => `<div class="it"><div class="nm"><i style="background:${p.color}"></i>${p.name}</div><div class="pc">${pct(p.v, 0)}<small>${nf(p.n)}</small></div></div>`).join("")}</div></div>
      <div class="subh" style="margin-top:16px">Open leads by age<small>days since created</small></div>
      ${slot(w => barChart(w, { values: ageHist, labels: ageHist.map((_, d) => d + (d === ageHist.length - 1 ? "d" : "")), h: 118, axis: false, xLabels: true, allLabels: true, pl: 2, pt: 20, bw: 14, fill: .5,
        hl: d => d === ageHist.length - 1, valueLabels: v => nf(v), name: "Open leads", tipHead: l => `${parseInt(l)} day${parseInt(l) === 1 ? "" : "s"} old`, tipFmt: nf }), { label: "Open leads by age in days" })}
      <div class="ol-stat"><div><small>Median age</small><b>${ages[Math.floor(ages.length / 2)]}<span>days</span></b></div><div><small>Oldest</small><b>${ages[ages.length - 1]}<span>days</span></b></div><div><small>Open now</small><b>${nf(total)}</b></div></div>
      <div class="note">These leads have no yes or no yet. Bind rates use only decided leads, so the newest weeks don't look worse just because they're unfinished.</div>
    </div>
    <div class="tile"><div class="subh">By ${single ? "producer" : "office"}<small>click a header to sort</small></div>${table("open" + oids.length, [{ k: "name", label: single ? "Producer" : "Office", l: 1 }, { k: "open", label: "Open", fmt: nf }, { k: "none", label: "Not contacted", fmt: nf, cls: x => x.none / x.open > 0.5 ? "hl-bad" : "" }, { k: "quoted", label: "Quoted", fmt: nf }, { k: "oldest", label: "Oldest (days)", fmt: nf }], Object.values(grp), { sort: { k: "open", dir: -1 } })}</div>
    <div class="tile"><div class="subh">Oldest open leads<small>oldest first</small></div><div class="msgs">${oldest.map(x => `<div class="msg"><span class="av sm">${x.producer === "–" ? "–" : esc(initials(x.producer))}</span>
      <div class="body"><div class="nm">${esc(x.producer)}${single ? "" : `<small class="muted" style="font-weight:400">${esc(x.office)}</small>`}</div><div class="tx">${esc(x.product)} · ${esc(x.stage.toLowerCase())} · ${nf(x.attempts)} attempt${x.attempts === 1 ? "" : "s"}</div></div>
      <div class="side"><b>${x.age} days</b>${fmtShort(x.created)}</div></div>`).join("")}</div></div>
  </div></section>`;
}

// ------------------------------------------------------------------ pages
function bandOf(s, label) { return { a: wkOf(dayIdx(s.start)), b: wkOf(dayIdx(s.end)), type: s.type, label, href: `#/signals?id=${s.id}` }; }
const bandLabel = s => s.kind === "retention" ? `${carrierOf(s) || "Carrier"} retention ↓` : `${s.metric} ${s.change < 0 ? "↓" : "↑"}`;

function pageOverview(r) {
  // the user's order: the headline numbers first, then improvements, then problems, then slow shifts. Nothing else:
  // the office table, funnel, open leads and the other numbers have their own tabs.
  const liveS = D.signals.filter(attention).sort(sigOrder).filter(live);
  const by = t => liveS.filter(s => s.type === t);
  const probs = by("problem"), wins = by("win"), tw2 = liveS.filter(s => s.type === "trend" || s.type === "watch");
  let i = 1;
  return `
  ${hero(OIDS, r)}
  ${wins.length ? sect("Wins", wins.length, "win", "What's working, worth copying") + `<div class="stories">${wins.map(s => storyCard(s, i++, "overview")).join("")}</div>` : ""}
  ${probs.length ? sect("Needs attention now", probs.length, "problem", "Live problems, newest first") + `<div class="stories">${probs.map(s => storyCard(s, i++, "overview")).join("")}</div>` : ""}
  ${tw2.length ? sect("Trends &amp; worth watching", tw2.length, "trend", "Slow shifts across the whole book") + `<div class="minis c4">${tw2.map(s => miniCard(s, i++)).join("")}</div>` : ""}`;
}

// the date-range note that used to sit above the numbers on the Overview, now at the top of each numbers tab
const rangeNote = (r, charts = true) => `<p class="tabnote">${icon("clock")}<span>The date range drives the numbers and tables${charts ? ". Charts show the whole period, with the selected range shaded" : ""}.</span></p>`;

function pageOffices(r) {
  const offRows = OFF.map(o => {
    const k = kpis([o.office_id], r.a, r.b);
    const sig = D.signals.filter(s => s.office === o.office_id && attention(s));
    return { id: o.office_id, office: o.city + (o.is_headquarters === "1" ? " (HQ)" : ""), focus: o.primary_focus, leads: k.leads, open: k.open, bind: k.bindRate, cpl: k.cpl, resp: k.resp, retention: k.retention, nb: k.nbPremium, pif: k.pif, sig };
  });
  const mx = key => Math.max(...offRows.map(x => x[key] || 0)) || 1;
  const mL = mx("leads"), mB = mx("bind"), mN = mx("nb");
  const withBar = (f, m) => v => `${f(v)}<span class="bar" style="width:${(fin(v) ? v / m * 40 : 0).toFixed(1)}px"></span>`;
  const types = ["problem", "win", "expected", "trend", "watch"];
  return `${rangeNote(r, false)}
  <section class="glass panel rise">${ph("Offices", `${rangeText(r)} · click a row to open the office · click a header to sort · dots = that office's signals, coloured by type`)}${table("offices", [
      { k: "office", label: "Office", l: 1, fmt: (v, x) => `<span class="oc"><span class="av sm">${OINIT[x.id]}</span><span>${esc(v.replace(" (HQ)", ""))}${v.includes("(HQ)") ? '<span class="hq">HQ</span>' : ""}</span></span>` },
      { k: "focus", label: "Focus", l: 1, fmt: v => `<small class="muted">${esc(v)}</small>` },
      { k: "leads", label: "Leads", fmt: withBar(nf, mL) }, { k: "open", label: "Open", fmt: v => v ? nf(v) : "–" }, { k: "bind", label: "Bind %", fmt: withBar(v => pct(v), mB) },
      { k: "cpl", label: "CPL", fmt: money2 }, { k: "resp", label: "Resp. (min)", fmt: v => nf(v, 0) },
      { k: "retention", label: "Retention", fmt: v => pct(v) }, { k: "nb", label: "New premium", fmt: withBar(money, mN) }, { k: "pif", label: "PIF", fmt: nf },
      { k: "sig", label: "Signals", fmt: v => `<span class="dots">${v.map(s => `<span class="tdot t-${s.type}" role="img" title="${esc(s.title)}" aria-label="${esc(typeLabel[s.type])}: ${esc(s.title)}"></span>`).join("")}</span>` }],
      offRows, { href: r => `#/office/${r.id}` })}
    <div class="legend sigleg">${types.map(t => `<span><span class="tdot t-${t}"></span>${typeLabel[t]}</span>`).join("")}<span class="muted">Bind % counts decided leads only; open leads have no yes or no yet.</span></div></section>`;
}

function pageLeads(r) {
  const k = kpis(OIDS, r.a, r.b);
  const lw = wSum(OIDS, "leads"), bw = wSum(OIDS, "bound");
  const companyBands = D.signals.filter(s => !s.office && s.kind === "weekly" && attention(s)).map(s => bandOf(s, bandLabel(s)));
  return `${rangeNote(r)}
  ${kpiPanel(OIDS, r, "Leads, all offices", { only: [4, 5, 8], cls: "k3", i: 0 })}
  <div class="grid g12" style="margin-top:16px">
    <section class="glass panel rise" style="--i:1">${ph("Funnel", rangeText(r))}${funnel(k)}</section>
    <section class="glass panel rise" id="ev-leads" style="--i:2">${ph("Leads and bound per day", "weekly · shaded = selected range · coloured band = a company-wide signal")}${slot(w => lineChart(w, {
      h: 262, labels: wLabels, tipHead: weekLbl, hi: rangeHi(r), bands: companyBands, tipFmt: v => nf(v, 1),
      series: [{ name: "Leads/day", values: perDay(lw), color: "var(--ice)", area: true }, { name: "Bound/day", values: perDay(bw), color: "#e9eff6", dash: "5 4", width: 1.8 }] }))}</section>
  </div>
  ${openLeadsPanel(OIDS)}`;
}

function pageSignals(r, q) {
  const f = state.sig;
  const match = s => (f.type === "all" || (f.type === "attention" ? attention(s) : s.type === f.type)) && (!f.office || s.office === f.office);
  const id = q.get("id");
  if (id) { const t = D.signals.find(s => s.id === id); if (t && !match(t)) { f.type = "all"; f.office = ""; } }
  const list = D.signals.filter(match).sort(sigOrder);
  const counts = t => D.signals.filter(s => t === "all" ? true : t === "attention" ? attention(s) : s.type === t).length;
  const tog = (t, l) => `<button type="button" class="tog" aria-pressed="${f.type === t}" data-sigtype="${t}">${["problem", "win", "expected", "trend", "watch"].includes(t) ? `<span class="tdot t-${t}"></span>` : ""}<span class="tl">${l}</span><span class="n">${counts(t)}</span></button>`;
  const liveL = list.filter(live), overL = list.filter(s => !live(s));
  let i = 0;
  const item = s => `<div class="fitem t-${s.type} rise" style="--i:${Math.min(i++, 12)}"><div class="rail">${s.start ? `${fmtShort(s.start)}<small>${s.start.slice(0, 4)}</small>` : `Whole<small>period</small>`}<span class="node"></span></div>
    <article class="sigc glass t-${s.type}" id="${s.id}" tabindex="-1">
      <div class="main">
        <div class="head"><span class="pill p-${s.type}">${typeLabel[s.type]}</span><span class="meta">${placeHTML(s)} · ${esc(s.metric)} · ${sigWhen(s)} · <b>${s.status}</b></span></div>
        <h3 class="title">${esc(s.title)}</h3>
        ${bdaHTML(s)}
        ${s.context && s.context.length ? `<ul class="ctx">${s.context.map(c => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}
        ${s.items ? `<details><summary>Show the ${s.items.length}</summary><ul class="dips">${s.items.map(dipLine).join("")}</ul></details>` : ""}
        <div class="links">${evLink(s, "signals")}${s.office ? `<a href="#/office/${s.office}">Open ${esc(short(s.office))} ${icon("right", "ar-right")}</a>` : ""}</div>
      </div>
      <div class="side">${sigVisual(s, "full") ? `<div class="tile">${sigVisual(s, "full")}<div class="chart-cap">${esc(sigCaption(s))}</div></div>` : ""}</div>
    </article></div>`;
  return `<section class="glass filters rise">
    <div class="toggles" role="group" aria-label="Signal type"><span class="tp" aria-hidden="true"></span>${tog("attention", "Main")}${tog("win", "Wins")}${tog("problem", "Needs attention")}${tog("expected", "Expected")}${tog("trend", "Trends")}${tog("watch", "Worth watching")}${tog("all", "Everything")}
    <label class="selpill">${icon("pin")}<span class="sr">Office</span><select id="sigoffice"><option value="">All offices</option>${OFF.map(o => `<option value="${o.office_id}" ${f.office === o.office_id ? "selected" : ""}>${o.city}</option>`).join("")}</select></label></div>
    <div class="note">Signals cover the whole period (Jan 2025 → Nov 2026), not just the selected range. Each one compares a metric with its own recent baseline; changes that repeat at the same time each year are marked expected.</div></section>
  <div class="feed">
  ${liveL.length ? `<div class="fgroup">${sect("Live now", liveL.length, null, "wins first · ongoing, persistent, a new level, or a trend")}${liveL.map(item).join("")}</div>` : ""}
  ${overL.length ? `<div class="fgroup">${sect("Came and went", overL.length, null, "recovered or ended")}${overL.map(item).join("")}</div>` : ""}
  ${list.length ? "" : `<div class="glass panel muted">No signals match.</div>`}
  </div>`;
}
const dipLine = x => `<li><a href="#/office/${x.office}?ev=dips">${esc(x.title)}</a> <small>${esc(x.before)} → ${esc(x.during)} since ${fmtDate(x.start)} · ${esc(x.context[1] || "")}</small></li>`;

function channelRows(oids, r) {
  const rows = D.channels.map(c => {
    let leads = 0, bound = 0, spend = 0, decided = 0, open = 0;
    for (const o of oids) { const s = D.channelDaily[o + "|" + c.channel]; if (!s) continue; leads += sumArr(s.leads, r.a, r.b); bound += sumArr(s.bound, r.a, r.b); spend += sumArr(s.spend, r.a, r.b); decided += sumArr(s.decided, r.a, r.b); open += sumArr(s.open, r.a, r.b); }
    return { channel: c.channel, group: c.channel_group, paid: c.is_paid === "1", leads, open, bound, spend, bind: decided ? bound / decided : null, cpl: c.is_paid === "1" && leads ? spend / leads : null, cpb: c.is_paid === "1" && bound ? spend / bound : null };
  }).filter(x => x.leads || x.spend);
  const tot = rows.reduce((t, x) => t + x.leads, 0);
  rows.forEach(x => x.share = x.leads / tot);
  return rows;
}
const evTag = (s, text) => `<span class="evtag"><span class="tdot t-${s.type}"></span>${esc(text || typeLabel[s.type])}</span>`;
function channelTable(id, rows, marks = {}) {
  const maxShare = Math.max(...rows.map(x => x.share));
  return table(id, [
    { k: "channel", label: "Channel", l: 1, fmt: v => `<span class="nmcell">${esc(v)}${marks[v] ? evTag(marks[v]) : ""}</span>` }, { k: "group", label: "Group", l: 1, fmt: v => `<small class="muted">${esc(v)}</small>` },
    { k: "leads", label: "Leads", fmt: nf }, { k: "share", label: "Share", fmt: v => `${pct(v, 0)}<span class="bar" style="width:${v / maxShare * 54}px"></span>` },
    { k: "spend", label: "Spend", fmt: (v, x) => x.paid ? money(v) : "–" }, { k: "cpl", label: "Cost / lead", fmt: money2 },
    { k: "open", label: "Open", fmt: v => v ? nf(v) : "–" },
    { k: "bind", label: "Bind %", fmt: v => pct(v) }, { k: "cpb", label: "Cost / bound", fmt: money2 }], rows, { sort: { k: "leads", dir: -1 }, rowCls: x => marks[x.channel] ? `evrow t-${marks[x.channel].type}` : "" });
}
const officeSelect = (id, oid) => `<label class="selpill" style="margin-left:0">${icon("pin")}<span class="sr">Office</span><select id="${id}"><option value="">All offices</option>${OFF.map(o => `<option value="${o.office_id}" ${oid === o.office_id ? "selected" : ""}>${o.city}</option>`).join("")}</select></label>`;
function pageChannels(r, q) {
  const oid = q.get("office") || "";
  const oids = oid ? [oid] : OIDS;
  const rows = channelRows(oids, r);
  const top = [...rows].sort((a, b) => b.leads - a.leads).slice(0, 6);
  const series = top.map(x => { const out = Array(W).fill(0); for (const o of oids) { const s = D.channelDaily[o + "|" + x.channel]; if (s) weekly(s.leads).forEach((v, w) => out[w] += v); } return { name: x.channel, group: x.group, values: perDay(out) }; });
  // small multiples on one shared scale, so no line has to be told apart by colour
  const smMax = Math.max(...series.flatMap(x => x.values).filter(fin), 1) * 1.04, smStep = niceStep(smMax, 3), smTop = Math.ceil(smMax / smStep - 1e-9) * smStep;
  const smCells = series.map((x, k) => `<div class="smul"><div class="sm-h"><span class="rk">${k + 1}</span><span class="nm">${esc(x.name)}</span></div>${slot(w => lineChart(w, { h: 118, pl: 30, pt: 8, pb: 22, yt: 3, max: smTop, labels: wLabels, hi: rangeHi(r), labelFmt: monthLbl, tickGap: 64, tipHead: weekLbl, tipFmt: v => nf(v, 1) + " leads/day",
      series: [{ name: x.name, values: x.values, color: "var(--ice)", area: true, areaOpacity: .16, width: 1.6 }] }), { label: `${x.name}: leads per day, weekly` })}</div>`).join("");
  // budget pacing for whole months in range
  const pace = {};
  for (const [m, o, ch, plan, act] of D.pacing) { const mi = D.months.indexOf(m); if (mi < r.mA || mi > r.mB || !oids.includes(o)) continue; pace[ch] = pace[ch] || { channel: ch, plan: 0, actual: 0 }; pace[ch].plan += plan; pace[ch].actual += act; }
  const paceRows = Object.values(pace).map(x => ({ ...x, pct: x.actual / x.plan }));
  return `${rangeNote(r)}<div class="toggles" style="margin-bottom:16px">${officeSelect("choffice", oid)}</div>
  ${kpiPanel(oids, r, `Ad spend, ${oid ? short(oid) : "all offices"}`, { only: [6, 7], cls: "k2", i: 0, style: "margin-bottom:16px" })}
  <section class="glass panel rise" style="--i:1;margin-bottom:16px">${ph("Channels", `${rangeText(r)} · click headers to sort`)}${channelTable("channels", rows)}</section>
  <div class="grid g21">
    <section class="glass panel rise" style="--i:1">${ph("Leads per day by channel", "top 6 by leads in range, weekly · same scale in every panel · shaded = selected range")}<div class="smgrid">${smCells}</div></section>
    <section class="glass panel rise" style="--i:2">${ph("Budget pacing", `${D.months[r.mA]} → ${D.months[r.mB]}`)}${table("pacing", [
      { k: "channel", label: "Channel", l: 1 }, { k: "plan", label: "Plan", fmt: money }, { k: "actual", label: "Actual", fmt: money },
      { k: "pct", label: "Pacing", fmt: v => pct(v, 0), cls: x => x.pct > 1.25 ? "hl-bad" : x.pct < 0.8 ? "hl-good" : "" }], paceRows, { sort: { k: "plan", dir: -1 } })}</section>
  </div>`;
}

function producerRows(oids, r) {
  const prods = D.staff.filter(s => s.role === "Producer" && oids.includes(s.office_id) && D.producerDaily[s.staff_id]);
  const months = r.mB - r.mA + 1;
  const rows = prods.map(s => {
    const d = D.producerDaily[s.staff_id], g = k => sumArr(d[k], r.a, r.b);
    const leads = g("leads"), bound = g("bound"), decided = g("decided");
    return { id: s.staff_id, name: s.name, office: s.office_id, officeName: short(s.office_id), leads, decided, open: g("open"), bound, bind: decided ? bound / decided : null,
      contact: leads ? g("contacted") / leads : null, fast5: g("resp_n") ? g("resp_fast") / g("resp_n") : null, premium: g("premium"),
      goal: g("premium") / (+s.monthly_new_premium_goal * months), hours: g("seconds") / 3600, term: s.termination_date };
  }).filter(x => x.leads > 0 || x.hours > 0);
  // compare each producer with the median of the rest of their office
  for (const x of rows) {
    const peers = rows.filter(y => y.office === x.office && y.id !== x.id && y.decided >= 20).map(y => y.bind).sort((a, b) => a - b);
    x.peer = peers.length ? peers[Math.floor(peers.length / 2)] : null;
    x.vs = x.peer && x.decided >= 20 ? x.bind / x.peer : null;
    x.solid = x.decided >= 150;   // only colour a producer once there are enough leads to mean something
  }
  return rows;
}
function producerTable(id, rows, showOffice, marks = {}) {
  return table(id, [
    { k: "name", label: "Producer", l: 1, fmt: (v, x) => `<span class="oc"><span class="av sm">${esc(initials(v))}</span><span class="nmcell">${esc(v)}${x.term ? ` <small class="muted" style="display:inline">(left ${x.term})</small>` : ""}${marks[x.id] && marks[x.id].type ? evTag(marks[x.id], marks[x.id].tag) : ""}</span></span>` },
    ...(showOffice ? [{ k: "officeName", label: "Office", l: 1 }] : []),
    { k: "leads", label: "Leads", fmt: nf }, { k: "open", label: "Open", fmt: v => v ? nf(v) : "–" }, { k: "contact", label: "Contact %", fmt: v => pct(v) },
    { k: "fast5", label: "≤5 min resp.", fmt: v => pct(v, 0) },
    { k: "bind", label: "Bind %", fmt: v => pct(v), cls: x => !x.solid ? "" : x.vs < 0.6 ? "hl-bad" : x.vs > 1.35 ? "hl-good" : "" },
    { k: "peer", label: "Office median", fmt: v => pct(v) },
    { k: "vs", label: "vs office", fmt: v => v == null ? "–" : nf(v, 2) + "×", cls: x => !x.solid ? "" : x.vs < 0.6 ? "hl-bad" : x.vs > 1.35 ? "hl-good" : "" },
    { k: "premium", label: "New premium", fmt: money }, { k: "goal", label: "% of goal", fmt: v => pct(v, 0) },
    { k: "hours", label: "Hours logged", fmt: v => nf(v, 0) }], rows, { sort: { k: "vs", dir: 1 }, rowCls: x => marks[x.id] ? `evrow t-${marks[x.id].type || "trend"}` : "" });
}
function pageProducers(r, q) {
  const oid = q.get("office") || "";
  const rows = producerRows(oid ? [oid] : OIDS, r);
  return `<div class="toggles" style="margin-bottom:16px">${officeSelect("proffice", oid)}
    <span class="muted">${rows.length} producers · ${rangeText(r)} · goal = monthly new-premium goal × months in range</span></div>
  <section class="glass panel rise">${producerTable("producers", rows, !oid)}</section>
  <div class="note">“vs office” = this producer's bind rate ÷ the median bind rate of the other producers in the same office. Bind % counts decided leads only (open leads have no yes or no yet). Colour only once a producer has 150+ decided leads in the range (pick a longer range to see more). Sorted lowest first; click any header to re-sort.</div>`;
}

function bookTables(oids, r) {
  const car = {}, prod = {};
  for (const [o, m, c, p, due, kept, rateSum, rem] of D.renewalsMonthly) {
    if (m < r.mA || m > r.mB || !oids.includes(o)) continue;
    for (const [bag, key] of [[car, c], [prod, p]]) { bag[key] = bag[key] || { key, due: 0, kept: 0, rate: 0, rem: 0 }; bag[key].due += due; bag[key].kept += kept; bag[key].rate += rateSum; bag[key].rem += rem; }
  }
  const fin2 = x => ({ ...x, ret: x.kept / x.due, rate: x.rate / x.due / 100, remP: x.rem / x.due });
  return { car: Object.values(car).map(fin2).map(x => ({ ...x, name: carrierName[x.key] })), prod: Object.values(prod).map(fin2).map(x => ({ ...x, name: x.key })) };
}
function retentionTable(id, rows, label, marks = {}) {
  return table(id, [{ k: "name", label, l: 1, fmt: v => `<span class="nmcell">${esc(v)}${marks[v] ? evTag(marks[v], marks[v].tag) : ""}</span>` }, { k: "due", label: "Renewals due", fmt: nf }, { k: "ret", label: "Retention", fmt: v => pct(v), cls: x => x.ret < 0.8 ? "hl-bad" : "" },
    { k: "rate", label: "Avg rate change", fmt: v => (v > 0 ? "+" : "") + pct(v) }, { k: "remP", label: "Remarketed", fmt: v => pct(v) }], rows, { sort: { k: "due", dir: -1 }, rowCls: x => marks[x.name] ? `evrow t-${marks[x.name].type}` : "" });
}
function claimsBlock(oids, r) {
  const cause = {};
  for (const [o, m, c, n, inc, cn, days] of D.claimsMonthly) { if (m < r.mA || m > r.mB || !oids.includes(o)) continue; cause[c] = cause[c] || { cause: c, n: 0, inc: 0, cn: 0, days: 0 }; Object.assign(cause[c], { n: cause[c].n + n, inc: cause[c].inc + inc, cn: cause[c].cn + cn, days: cause[c].days + days }); }
  const rows = Object.values(cause).map(x => ({ ...x, avg: x.inc / x.n, close: x.cn ? x.days / x.cn : null }));
  return table("claims" + oids.length, [{ k: "cause", label: "Loss cause", l: 1 }, { k: "n", label: "Claims", fmt: nf }, { k: "inc", label: "Incurred", fmt: money }, { k: "avg", label: "Avg claim", fmt: money }, { k: "close", label: "Days to close", fmt: v => nf(v, 0) }], rows, { sort: { k: "n", dir: -1 } });
}
function simpleTile(label, val, foot) { return `<div class="kpi tile"><div class="kh"><span class="lab">${label}</span></div><div class="kv"><span class="val">${valHTML(val)}</span></div>${foot ? `<div class="kfoot"><span>${foot}</span></div>` : ""}</div>`; }
function pageBook(r, q) {
  const oid = q.get("office") || "";
  const oids = oid ? [oid] : OIDS;
  const t = bookTables(oids, r);
  const k = kpis(oids, r.a, r.b);
  const years = [...new Set(D.rateBands.map(x => x[0]))].sort();
  const bandsOrder = ["≤5%", "5–10%", "10–20%", ">20%"];
  const bandRows = [...new Set(D.rateBands.map(x => x[1]))].map(p => {
    const row = { product: p };
    for (const b of bandsOrder) { const xs = D.rateBands.filter(x => x[1] === p && x[2] === b); const due = xs.reduce((s, x) => s + x[3], 0); row[b] = due >= 30 ? xs.reduce((s, x) => s + x[4], 0) / due : null; row[b + "n"] = due; }
    return row;
  });
  const evS = D.signals.find(s => s.id === q.get("ev"));
  const evProduct = evS && evS.kind === "rate_trend" ? channelOf(evS) : null;
  const pifSeries = D.months.map((_, m) => oids.reduce((s, o) => s + D.pif[o][m], 0));
  // weekly new business premium and retention over the whole period (on the Overview before variant E)
  const nbw = wSum(oids, "nb_premium"), [ha, hb] = rangeHi(r);
  let best = ha; for (let w = ha; w <= hb; w++) if (nbw[w] > nbw[best]) best = w;
  const retW = ratio(wSum(oids, "renewals_retained"), wSum(oids, "renewals_due"));
  const retMin = Math.min(...retW.filter(fin)) < 0.7 ? 0.5 : 0.7;
  return `${rangeNote(r)}<div class="toggles" style="margin-bottom:16px">${officeSelect("bkoffice", oid)}<span class="muted">Monthly tables use whole months: ${D.months[r.mA]} → ${D.months[r.mB]}</span></div>
  <div class="tiles-simple book-top">
    ${kpiTiles(oids, r, [2])}${simpleTile("Retention", pct(k.retention), "renewals kept")}${simpleTile("Renewals due", nf(k.renewalsDue), "in the range")}
    ${simpleTile("Avg renewal rate change", (k.rateChange > 0 ? "+" : "") + nf(k.rateChange, 1) + "%", "per renewal due")}${simpleTile("Claims reported", nf(k.claims), "in the range")}${simpleTile("Claims incurred", money(k.incurred), "in the range")}
  </div>
  <div class="grid g2">
    <section class="glass panel rise">${ph("New business premium", "per week · blue = weeks in the selected range · faded = part weeks")}${slot(w => barChart(w, {
      h: 220, values: nbw, labels: wLabels, fmt: money, tipHead: (l, j) => weekLbl(l) + (wDays[j] < 7 ? ` (${wDays[j]} day${wDays[j] > 1 ? "s" : ""})` : ""), name: "New premium",
      hl: j => j >= ha && j <= hb, dim: j => wDays[j] < 7, callout: best, calloutText: (l, v) => `${fmtShort(l)} · ${money(v)}`, bw: 4, fill: .62 }), { label: "New business premium per week, whole period" })}</section>
    <section class="glass panel rise" style="--i:1">${ph("Retention", "renewals kept, weekly · shaded = selected range")}${slot(w => lineChart(w, {
      h: 220, labels: wLabels, tipHead: weekLbl, hi: rangeHi(r), fmt: v => pct(v, 0), tipFmt: v => pct(v, 1), min: retMin, max: 1, yt: retMin === 0.5 ? 5 : 3,
      series: [{ name: "Retention", values: retW, color: "var(--ice)", area: true, areaOpacity: .16 }], mark: { i: fullW[fullW.length - 1], text: (l, v) => `Week of ${fmtShort(l)} · ${pct(v, 1)}` } }), { label: "Retention per week, whole period" })}</section>
  </div>
  <div class="grid g2">
    <section class="glass panel rise">${ph("Retention by carrier")}${retentionTable("rcar", t.car, "Carrier")}</section>
    <section class="glass panel rise" style="--i:1">${ph("Retention by product")}${retentionTable("rprod", t.prod, "Product")}</section>
  </div>
  <div class="grid g2">
    <section class="glass panel rise" id="ev-bands" style="--i:2">${ph("Retention by size of rate increase", `all offices, ${years.join(" + ")}`)}${table("bands", [{ k: "product", label: "Product", l: 1, fmt: (v, x) => esc(v) + (evProduct === v ? evTag(evS, "Trend") : "") }, ...bandsOrder.map(b => ({ k: b, label: b, fmt: v => pct(v), cls: x => x[b] != null && x[b] < 0.8 ? "hl-bad" : "" }))], bandRows, { sort: { k: "product", dir: 1 }, rowCls: x => x.product === evProduct ? "evrow t-trend" : "" })}</section>
    <section class="glass panel fill rise" style="--i:3">${ph("Policies in force", "end of month")}${slot((w, hh) => lineChart(w, { h: Math.max(240, hh), series: [{ name: "PIF", values: pifSeries, color: "var(--ice)", area: true, areaOpacity: .14 }], labels: D.months, labelFmt: monthLbl, tipHead: monthLong, autoMin: true, yt: 4 }), { cls: "grow", h: 240, label: "Policies in force, end of month" })}</section>
  </div>
  <div class="grid g2">
    <section class="glass panel rise" style="--i:4">${ph("Claims by cause")}${claimsBlock(oids, r)}</section>
    <section class="glass panel sticky rise" style="--i:5">${ph("Claims reported per week", "shaded = selected range")}${slot(w => lineChart(w, { h: 300, series: [{ name: "Claims", values: wSum(oids, "claims"), color: "var(--ice)", area: true, areaOpacity: .14 }], labels: wLabels, hi: rangeHi(r), labelFmt: monthLbl, tipHead: weekLbl }), { label: "Claims reported per week, whole period" })}</section>
  </div>`;
}

function pageOffice(r, oid, q) {
  const o = office[oid]; if (!o) return `<div class="glass panel">Unknown office.</div>`;
  const oids = [oid];
  const k = kpis(oids, r.a, r.b);
  const sigs = D.signals.filter(s => s.office === oid && attention(s)).sort(sigOrder);
  const dipSig = D.signals.find(s => s.items);
  const dips = D.signals.filter(s => s.items).flatMap(s => s.items).filter(x => x.office === oid);
  const mgr = staff[o.office_manager_id];
  const roles = {}; D.staff.filter(s => s.office_id === oid && !s.termination_date).forEach(s => roles[s.role] = (roles[s.role] || 0) + 1);
  const gbp = D.gbp.filter(g => g[1] === oid);
  const lastG = gbp[gbp.length - 1];
  const carriers = D.officeCarriers.filter(c => c.office_id === oid).sort((a, b) => a.placement_priority - b.placement_priority).map(c => carrierName[c.carrier_id]);
  const lw = wSum(oids, "leads"), bw = wSum(oids, "bound");
  const sess = wSum(oids, "sessions"), comp = wSum(oids, "form_completions");
  const calls = wSum(oids, "calls"), missed = wSum(oids, "missed");
  const respW = Array(W).fill(null).map((_, w) => { const xs = []; for (let i = 0; i < N; i++) if (wkOf(i) === w && D.daily[oid].resp_median[i] != null) xs.push(D.daily[oid].resp_median[i]); xs.sort((a, b) => a - b); return xs.length ? xs[Math.floor(xs.length / 2)] : null; });
  const t = bookTables(oids, r);
  const liveS = sigs.filter(live), overS = sigs.filter(s => !live(s));
  const ev = q.get("ev") || "";
  // evidence: rows and chart windows that belong to this office's signals
  const chMarks = {}, prMarks = {}, carMarks = {};
  for (const s of sigs) {
    if (["cpl", "pacing", "new_channel"].includes(s.kind)) chMarks[channelOf(s)] = s;
    if (s.kind === "producer") prMarks[s.producer] = { type: s.type, tag: s.type === "win" ? "Star producer" : "Needs attention" };
    if (s.kind === "retention") { const c = carrierOf(s); if (c) carMarks[c] = { type: s.type, tag: typeLabel[s.type] }; }
  }
  for (const d of dips) { const c = D.carriers.find(c => d.title.includes(c.carrier_name)); if (c && !carMarks[c.carrier_name]) carMarks[c.carrier_name] = { type: "watch", tag: "Smaller dip" }; }
  if (ev.startsWith("p:") && !prMarks[ev.slice(2)]) prMarks[ev.slice(2)] = { type: "trend", tag: "Searched" };
  const bands = key => sigs.filter(s => s.kind === "weekly" && s.metric_key === key && s.start).map(s => bandOf(s, bandLabel(s)));
  const retBands = sigs.filter(s => s.kind === "retention").map(s => bandOf(s, bandLabel(s)));
  let i = 0;
  const hasStories = liveS.length || dips.length;
  const dipCard = dips.length ? `<article class="story glass t-watch rise" style="--i:${i++}" id="st-dips">
      <div class="st-top"><div class="kicker"><span class="tdot"></span><span>Worth watching</span><span class="sep">·</span>${esc(o.city)}</div>
        <a class="iconbtn" href="#/signals?id=${dipSig.id}" title="Open on the Signals page" aria-label="Open the smaller retention dips on the Signals page">${icon("arrow", "ar-arrow")}</a></div>
      <h3 class="st-title"><a href="#/signals?id=${dipSig.id}">${dips.length === 1 ? esc(shortTitle({ title: dips[0].title, office: oid }, true)) : `${dips.length} smaller retention dips`}</a></h3>
      <div class="who">${dips.length === 1 ? (() => { const c = D.carriers.find(c => dips[0].title.includes(c.carrier_name)); return c ? `<span class="av t-watch">${initials(c.carrier_name)}</span><div><div class="lbl">Carrier</div><div class="nm">${esc(c.carrier_name)}</div></div>` : ""; })() : ""}</div>
      ${dips.length === 1 ? `<div class="bda"><div class="cell"><span class="lab">Before</span>${bigVal(dips[0].before)}</div>${ARR}<div class="cell now"><span class="lab">Since ${fmtShort(dips[0].start)}</span>${bigVal(dips[0].during)}</div></div>` : "<div></div>"}
      ${slot(w => dumbbell(w, { items: dips.map(x => ({ label: x.title.replace(/^[^:]+:\s*/, "").replace(/ retention fell to .*$/, ""), a: parseFloat(x.before) / 100, b: parseFloat(x.during) / 100 })) }), { label: "Retention before and since each dip", cls: "mid" })}
      <div><ul class="ctx">${dips.flatMap(x => x.context.slice(0, 2)).map(c => `<li>${esc(c)}</li>`).join("")}</ul>
      <div class="note">${esc(dipSig.context[0])}</div></div>
      <div class="st-foot"><span class="pill p-watch">Since ${fmtDate(dips[0].start)}</span><a class="ev" href="#/office/${oid}?ev=dips" title="See it in Retention by carrier" aria-label="See it in Retention by carrier">Evidence ${icon("down", "ar-down")}</a></div>
    </article>` : "";
  return `
  ${hasStories ? sect(`${esc(o.city)}'s stories`, liveS.length + dips.length, null, "What changed here, wins first", "first") + `<div class="stories">${liveS.map(s => storyCard(s, i++, oid)).join("")}${dipCard}</div>`
    : `<section class="glass panel rise">${ph(`No live signals for ${esc(o.city)}`, "Nothing here has moved far from its own baseline")}</section>`}
  ${overS.length ? `<section class="glass panel rise" style="margin-top:16px;--i:${i++}">${ph(`Came and went here <span class="muted" style="font-weight:400">${overS.length}</span>`, "Recovered problems and seasonal swings that have passed")}<div class="over-cols">${overS.map(s => storyRow(s, i++)).join("")}</div></section>` : ""}

  <section class="glass panel rise" id="facts" style="margin-top:16px;--i:${i++}">${ph("Office facts", `${esc(o.office_name)} · ${esc(o.region)}`)}
    <div class="facts"><div class="fl">
      <div class="f"><small>Location</small>${esc(o.city)}, ${esc(o.state)} · ${esc(o.region)}</div>
      <div class="f"><small>Focus</small>${esc(o.primary_focus)}</div>
      <div class="f"><small>Opened</small>${fmtDate(o.opened_date)}</div>
      <div class="f"><small>Office manager</small><span class="oc" style="display:flex;align-items:center;gap:9px"><span class="av sm">${mgr ? esc(initials(mgr.name)) : "–"}</span>${esc(mgr ? mgr.name : "")}</span></div>
      <div class="f" style="grid-column:span 2"><small>Team</small>${Object.entries(roles).map(([k, v]) => `${v} ${k}${v > 1 ? "s" : ""}`).join(", ")}</div>
      <div class="f span"><small>Carriers (by placement priority)</small><div class="cpills">${carriers.map((c, j) => `<span class="pill ghost"><span class="n">${j + 1}</span>${esc(c)}${carMarks[c] ? `<span class="tdot t-${carMarks[c].type}" title="${esc(carMarks[c].tag)}" style="box-shadow:none"></span>` : ""}</span>`).join("")}</div></div>
    </div>
    <div class="tile gauge-box"><div class="lab"><span>Google rating</span>${icon("star")}</div>${lastG ? slot(w => gauge(Math.min(w, 200), { value: lastG[6] / 5, text: `${lastG[6]} ★`, cap: `${nf(lastG[7])} REVIEWS`, ends: ["0", "5"], h: 112, big: 26 }), { h: 112, label: `Google rating ${lastG[6]} of 5 from ${nf(lastG[7])} reviews` }) : "–"}</div>
    </div></section>

  <div class="divider"><div><h2>The numbers behind the stories</h2><p>The date range drives these numbers and tables. Charts show the whole period, with the selected range shaded and signal windows marked.</p></div><span class="pill ghost">${rangeText(r)}</span></div>
  ${kpiPanel(oids, r, `${esc(o.city)} numbers`)}
  ${sect("Marketing &amp; leads")}
  <section class="glass panel rise" id="ev-channels" style="margin-bottom:16px">${ph("Channels", rangeText(r) + " · click headers to sort")}${channelTable("och", channelRows(oids, r), chMarks)}</section>
  <div class="grid g3">
    <section class="glass panel rise" style="--i:1">${ph("Funnel", rangeText(r))}${funnel(k)}</section>
    <section class="glass panel rise" id="ev-leads" style="--i:2">${ph("Leads and bound per day", "weekly · shaded = selected range")}${slot(w => lineChart(w, { h: 230, labels: wLabels, labelFmt: monthLbl, tipHead: weekLbl, hi: rangeHi(r), bands: bands("leads"), tipFmt: v => nf(v, 1),
      series: [{ name: "Leads/day", values: perDay(lw), color: "var(--ice)", area: true }, { name: "Bound/day", values: perDay(bw), color: "#e9eff6", dash: "5 4", width: 1.8 }] }))}</section>
    <section class="glass panel rise" style="--i:3">${ph("Ad spend per day", "weekly · shaded = selected range")}${slot(w => lineChart(w, { h: 230, labels: wLabels, labelFmt: monthLbl, tipHead: weekLbl, hi: rangeHi(r), fmt: v => "$" + nf(v),
      series: [{ name: "Spend/day", values: perDay(wSum(oids, "spend")), color: "var(--ice)", area: true, areaOpacity: .16 }] }))}</section>
  </div>
  ${openLeadsPanel(oids)}
  ${sect("Website, phones &amp; speed to lead")}
  <div class="grid g3">
    <section class="glass panel rise" id="ev-form">${ph("Quote-form completion rate", "completions ÷ sessions")}${slot(w => lineChart(w, { h: 220, labels: wLabels, labelFmt: monthLbl, tipHead: weekLbl, hi: rangeHi(r), fmt: v => pct(v, 1), bands: bands("form_rate"), series: [{ name: "Form rate", values: ratio(comp, sess), color: "var(--ice)", area: true, areaOpacity: .14 }] }))}</section>
    <section class="glass panel rise" style="--i:1">${ph("Calls per day &amp; missed rate")}${slot(w => lineChart(w, { h: 190, labels: wLabels, labelFmt: monthLbl, tipHead: weekLbl, hi: rangeHi(r), tipFmt: v => nf(v, 1), series: [{ name: "Calls/day", values: perDay(calls), color: "var(--ice)", area: true, areaOpacity: .14 }] }))}<div class="note">Missed ${pct(k.missedRate)} of ${nf(k.calls)} calls in range</div></section>
    <section class="glass panel rise" id="ev-resp" style="--i:2">${ph("Median speed to lead", "minutes, weekly")}${slot(w => lineChart(w, { h: 220, labels: wLabels, labelFmt: monthLbl, tipHead: weekLbl, hi: rangeHi(r), bands: bands("resp"), tipFmt: v => nf(v, 0) + " min", series: [{ name: "Minutes", values: respW, color: "var(--ice)", area: true, areaOpacity: .14 }] }))}</section>
  </div>
  ${sect("Producers")}
  <section class="glass panel rise" id="ev-producers" style="margin-bottom:16px">${producerTable("oprod", producerRows(oids, r), false, prMarks)}</section>
  ${sect("Book, renewals &amp; claims")}
  <div class="grid g21" id="ev-book">
    <section class="glass panel rise" id="ev-carriers">${ph("Retention by carrier", `${D.months[r.mA]} → ${D.months[r.mB]}`)}${retentionTable("ocar", t.car, "Carrier", carMarks)}</section>
    <section class="glass panel fill rise" id="ev-retention" style="--i:1">${ph("Retention", "weekly · shaded = selected range")}${slot((w, hh) => lineChart(w, { h: Math.max(300, hh), labels: wLabels, labelFmt: monthLbl, tipHead: weekLbl, hi: rangeHi(r), fmt: v => pct(v, 0), tipFmt: v => pct(v, 1), min: 0.5, max: 1, yt: 5, bands: retBands,
      series: [{ name: "Retention", values: ratio(wSum(oids, "renewals_retained"), wSum(oids, "renewals_due")), color: "var(--ice)", area: true, areaOpacity: .14 }] }), { cls: "grow", h: 300, label: "Weekly retention, whole period" })}</section>
  </div>
  <div class="grid g21">
    <section class="glass panel rise">${ph("Claims by cause", `${D.months[r.mA]} → ${D.months[r.mB]}`)}${claimsBlock(oids, r)}</section>
    <section class="glass panel fill rise" id="ev-claims" style="--i:1">${ph("Claims reported per week", "shaded = selected range")}${slot((w, hh) => lineChart(w, { h: Math.max(300, hh), labels: wLabels, labelFmt: monthLbl, tipHead: weekLbl, hi: rangeHi(r), bands: bands("claims"), series: [{ name: "Claims", values: wSum(oids, "claims"), color: "var(--ice)", area: true, areaOpacity: .14 }] }), { cls: "grow", h: 300, label: "Claims reported per week, whole period" })}</section>
  </div>`;
}

// ------------------------------------------------------------------ search (offices, producers, signals, pages)
const SEARCH = [
  ...OFF.map(o => ({ kind: "Offices", label: o.city + (o.is_headquarters === "1" ? " (HQ)" : ""), sub: `${o.state} · ${o.primary_focus}`, href: `#/office/${o.office_id}`, av: OINIT[o.office_id], terms: [o.city, o.office_name, o.state, o.region, o.primary_focus].join(" ") })),
  ...D.staff.filter(s => s.role === "Producer").map(s => ({ kind: "Producers", label: s.name, sub: short(s.office_id) + (s.termination_date ? " · left" : ""), href: `#/office/${s.office_id}?ev=p:${s.staff_id}`, av: initials(s.name), terms: s.name + " producer " + short(s.office_id) })),
  ...D.signals.map(s => ({ kind: "Signals", label: s.title, sub: typeLabel[s.type], href: `#/signals?id=${s.id}`, type: s.type, terms: s.title + " " + s.metric + " " + typeLabel[s.type] })),
  ...[["Overview", "#/"], ["Signals", "#/signals"], ["Compare offices", "#/offices", "office table"], ["Leads & pipeline", "#/leads", "funnel open leads speed to lead"], ["Marketing", "#/marketing", "channels lead sources ad spend cost per lead budget pacing"], ["Producers", "#/producers"], ["Book & Carriers", "#/book", "policies in force retention premium claims"]].map(([l, h, t]) => ({ kind: "Pages", label: l, sub: "page", href: h, terms: l + " " + (t || "") })),
];
let sRes = [], sSel = -1;
function searchRun(qs) {
  const toks = qs.toLowerCase().split(/\s+/).filter(Boolean);
  const list = document.getElementById("search-list"), inp = document.getElementById("search");
  if (!toks.length) { list.hidden = true; inp.setAttribute("aria-expanded", "false"); sRes = []; return; }
  const scored = SEARCH.map(x => {
    const hay = (x.label + " " + x.terms).toLowerCase();
    if (!toks.every(t => hay.includes(t))) return null;
    const lab = x.label.toLowerCase();
    return { x, sc: (lab.startsWith(toks[0]) ? 0 : lab.split(/[\s:(]+/).some(w => w.startsWith(toks[0])) ? 1 : 2) };
  }).filter(Boolean);
  const order = ["Offices", "Producers", "Signals", "Pages"];
  sRes = [];
  for (const kd of order) sRes.push(...scored.filter(s => s.x.kind === kd).sort((a, b) => a.sc - b.sc).slice(0, kd === "Signals" ? 5 : 4).map(s => s.x));
  sSel = sRes.length ? 0 : -1;
  let html = "", last = "";
  sRes.forEach((x, j) => {
    if (x.kind !== last) { html += `<div class="grp" role="presentation">${x.kind}</div>`; last = x.kind; }
    html += `<div class="opt" role="option" id="so-${j}" data-j="${j}" aria-selected="${j === sSel}">${x.type ? `<span class="tdot t-${x.type}"></span>` : x.av ? `<span class="av sm">${esc(x.av)}</span>` : icon("arrow")}<span>${esc(x.label)}</span><small>${esc(x.sub)}</small></div>`;
  });
  list.innerHTML = html || `<div class="empty">No matches for “${esc(qs)}”</div>`;
  list.hidden = false; inp.setAttribute("aria-expanded", "true");
  inp.setAttribute("aria-activedescendant", sSel >= 0 ? "so-" + sSel : "");
}
function searchGo(j) {
  const x = sRes[j]; if (!x) return;
  const inp = document.getElementById("search");
  inp.value = ""; searchRun(""); inp.blur();
  if (location.hash === x.href) render(true); else location.hash = x.href;
}
function searchMove(d) {
  if (!sRes.length) return;
  sSel = (sSel + d + sRes.length) % sRes.length;
  document.querySelectorAll("#search-list .opt").forEach(el => el.setAttribute("aria-selected", +el.dataset.j === sSel));
  document.getElementById("search").setAttribute("aria-activedescendant", "so-" + sSel);
  const el = document.getElementById("so-" + sSel); if (el) el.scrollIntoView({ block: "nearest" });
}

// ------------------------------------------------------------------ router
// ------------------------------------------------------------------ motion
// Charts build in the first time they scroll into view; the headline numbers count up; on a date-range change
// (or another office in a tab's office menu) they count from the old value to the new one. Everything is rendered
// finished first, then set back to its starting point here, so a number always ends on exactly its real text.
// A table sort, a filter or a resize never replays anything, and with "reduce motion" switched on nothing moves.
const RM = matchMedia("(prefers-reduced-motion: reduce)");
const motionOK = () => !RM.matches && "IntersectionObserver" in window;
const TSEL = ".chart[data-c], .hgauge, .hrings, .hero-num, .mid-num, .kpi .val, .lg b, .ol-stat b, .funnel .sh b, .rleg .pc, .seg, table";
const NUM_RE = /-?\d[\d,]*(?:\.\d+)?/, NUM_G = /-?\d[\d,]*(?:\.\d+)?/g;
const easeOut = p => 1 - Math.pow(1 - p, 3);
const easeInOut = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
const fmtNum = (v, dec) => (Math.abs(v) < 1e-9 ? 0 : v).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
let MGEN = 0, MPATH = null, MT0 = 0, nextMode = "none";
const PLAYED = new Set(), NUMS = new Map();
// one animation-frame loop for every running tween
const TW = new Set(); let twRaf = 0;
function tween(dur, delay, ease, step, done) {
  const t = { s: performance.now() + delay, dur, ease, step, done };
  TW.add(t); if (!twRaf) twRaf = requestAnimationFrame(twTick);
  return t;
}
function twTick(now) {
  twRaf = 0;
  for (const t of [...TW]) {
    if (now < t.s) continue;
    const p = Math.min(1, (now - t.s) / t.dur);
    t.step(t.ease(p));
    if (p >= 1) { TW.delete(t); if (t.done) t.done(); }
  }
  if (TW.size) twRaf = requestAnimationFrame(twTick);
}
const stopTweens = el => { for (const t of el._tw || []) TW.delete(t); el._tw = []; };
function kindOf(el) {
  if (el.matches(".chart")) return "chart";
  if (el.matches(".hgauge")) return "gauge";
  if (el.matches(".hrings")) return "rings";
  if (el.matches(".seg")) return "seg";
  if (el.tagName === "TABLE") return el.querySelector("td .bar") ? "table" : null;
  return "num";
}
// the text pieces holding a number, each split into what comes before it, the number, and what comes after
function numsOf(el, kind) {
  const roots = kind === "chart" ? el.querySelectorAll(".m-num") : kind === "gauge" ? el.querySelectorAll(".g-val") : kind === "rings" ? el.querySelectorAll(".r-val") : kind === "num" ? [el] : [];
  const out = [];
  for (const r of roots) {
    const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) {
      const m = n.data.match(NUM_RE); if (!m) continue;
      out.push({ n, full: n.data, pre: n.data.slice(0, m.index), post: n.data.slice(m.index + m[0].length), v: parseFloat(m[0].replace(/,/g, "")), dec: (m[0].split(".")[1] || "").length });
    }
  }
  out.sig = [...roots].map(r => r.textContent).join("|").replace(NUM_G, "#");
  return out;
}
const showNum = (x, v) => { x.n.data = x.pre + fmtNum(v, x.dec) + x.post; };
function countUp(el, nums, from, dur, delay) {
  if (!nums.length) return;
  el._tw = el._tw || [];
  el._tw.push(tween(dur, delay, easeOut, p => nums.forEach((x, k) => showNum(x, from[k] + (x.v - from[k]) * p)), () => nums.forEach(x => { x.n.data = x.full; })));
}
// set a target back to where its motion starts, and wait for it to scroll into view
function arm(el) {
  el.classList.add("m-pend");
  el._nums.forEach(x => showNum(x, 0));
  const c = el.querySelector(".m-clip"); if (c) c.setAttribute("width", c.dataset.w0);
  if (el._kind === "table") el.querySelectorAll("tbody tr").forEach((tr, r) => tr.style.setProperty("--r", Math.min(r, 14)));
}
const FINISH = { chart: 2300, gauge: 1900, rings: 1900, seg: 1100, table: 1500, num: 1400 };
function play(el, delay) {
  const gen = MGEN;
  setTimeout(() => {
    if (gen !== MGEN || !el.isConnected || !el.classList.contains("m-pend")) return;
    el.classList.replace("m-pend", "m-play"); PLAYED.add(el._mk);
    const big = el.matches(".hero-num, .mid-num, .hgauge, .hrings");
    countUp(el, el._nums, el._nums.map(() => 0), big ? 1400 : 1050, 0);
    const c = el.querySelector(".m-clip");
    if (c) { // a line chart draws in left to right; its callouts pop up as the line reaches them
      const w0 = +c.dataset.w0, w1 = +c.dataset.w1, pills = [...el.querySelectorAll(".m-wait")].map(p => [p, +p.dataset.x]);
      el._tw.push(tween(w1 > 420 ? 1250 : 900, 0, easeInOut, p => {
        const cw = w0 + (w1 - w0) * p; c.setAttribute("width", cw.toFixed(1));
        for (const pe of pills) if (!pe[0]._on && cw - 20 >= pe[1] + 4) { pe[0]._on = 1; pe[0].classList.add("m-on"); }
      }, () => c.setAttribute("width", w1)));
    }
    setTimeout(() => finish(el), FINISH[el._kind]);
  }, delay);
}
function finish(el) {
  stopTweens(el);
  el.classList.remove("m-pend", "m-play", "m-upd");
  (el._nums || []).forEach(x => { x.n.data = x.full; });
  const c = el.querySelector(".m-clip"); if (c) c.setAttribute("width", c.dataset.w1);
  if (el._gen === MGEN) PLAYED.add(el._mk);
  if (MIO) MIO.unobserve(el);
}
const MIO = "IntersectionObserver" in window ? new IntersectionObserver(es => {
  // a number starts as soon as any of it shows; a chart once a fifth of it (or 70px) is on screen
  const vis = es.filter(e => e.isIntersecting && (e.target._kind === "num" ? e.intersectionRect.height > 2 : e.intersectionRatio >= .2 || e.intersectionRect.height >= 70)).map(e => [e.target, e.boundingClientRect]);
  vis.sort((a, b) => (a[1].top - b[1].top) || (a[1].left - b[1].left));
  const base = performance.now() - MT0 < 450 ? 170 : 40; // just after a page opens, let the panels start rising first
  vis.forEach(([el], k) => { MIO.unobserve(el); play(el, base + Math.min(k, 12) * 60); });
}, { threshold: [0, .01, .2, .5, 1] }) : null;
// after every render: new page → everything waits for its first view; same page → only changed numbers move
function motionSetup(page, path) {
  const mode = path !== MPATH ? "enter" : nextMode;
  nextMode = "none";
  if (path !== MPATH) { PLAYED.clear(); NUMS.clear(); MPATH = path; }
  const gen = ++MGEN; MT0 = performance.now();
  if (MIO) MIO.disconnect();
  const ok = motionOK();
  let i = 0;
  for (const el of page.querySelectorAll(TSEL)) {
    const kind = kindOf(el); if (!kind) continue;
    const key = i++, nums = numsOf(el, kind);
    Object.assign(el, { _mk: key, _kind: kind, _gen: gen, _nums: nums, _tw: [] });
    const old = NUMS.get(key), fr = el.dataset.fr != null ? +el.dataset.fr : null;
    NUMS.set(key, { sig: nums.sig, v: nums.map(x => x.v), fr });
    if (!ok) { PLAYED.add(key); continue; }
    if (!PLAYED.has(key)) { arm(el); MIO.observe(el); continue; }
    if (mode !== "update" || !old) continue;
    // count from the old value to the new one; if the format changed (say $k to $M), count up from zero
    const from = old.sig === nums.sig ? old.v : nums.map(() => 0);
    const moved = nums.some((x, k) => from[k] !== x.v);
    if (moved) { nums.forEach((x, k) => showNum(x, from[k])); countUp(el, nums, from, 900, 0); }
    if (kind === "gauge" && old.fr != null && old.fr !== fr && fr > 0) {
      el.querySelectorAll(".m-arc").forEach(a => a.style.setProperty("--o0", (1 - old.fr).toFixed(4)));
      el.classList.add("m-play", "m-upd"); setTimeout(() => { if (el._gen === MGEN) finish(el); }, 1500);
    }
  }
}
// a chart redrawn at a new width: still waiting → set the new drawing back to its start; mid-way → show it finished
function motionRepaint(el) {
  if (el.classList.contains("m-pend")) { el._nums = numsOf(el, "chart"); arm(el); }
  else if (el.classList.contains("m-play")) { el._nums = []; finish(el); }
}
function motionFinishAll() { document.querySelectorAll(".m-pend, .m-play").forEach(finish); }
addEventListener("beforeprint", motionFinishAll);
if (RM.addEventListener) RM.addEventListener("change", () => { motionFinishAll(); hideHover(); });

// the sidebar: a soft highlight follows the pointer from link to link, and the selected pill slides to the new page
const navEl = document.getElementById("nav");
let navHov = null;
function placePill(p, a, slide) {
  if (!slide) p.style.transition = "none";
  p.style.height = a.offsetHeight + "px"; p.style.setProperty("--y", a.offsetTop + "px");
  if (!slide) { p.getBoundingClientRect(); p.style.transition = ""; }
}
function hideHover() { navEl.querySelectorAll(".hp.vis").forEach(p => p.classList.remove("vis")); navHov = null; }
const SLIDE = { duration: 420, easing: "cubic-bezier(.22, .8, .24, 1)" };
// the pill slides from where the old choice was; the two labels change colour as it arrives and leaves
function slideFrom(pill, from, to, onEl, offEl, offColor) {
  pill.animate([from, to], SLIDE);
  onEl.animate([{ color: "#c4cfdb" }, { color: "#0d1a26" }], SLIDE);
  if (offEl) offEl.animate([{ color: "#0d1a26" }, { color: offColor }], SLIDE);
}
function navPills(prev) {
  navEl.classList.add("pills");
  navEl.classList.toggle("hov", motionOK());
  for (const box of navEl.querySelectorAll(".menu, .olist")) {
    const ap = box.querySelector(".ap"), on = box.querySelector("a.on");
    ap.classList.toggle("vis", !!on);
    if (!on) continue;
    const y = on.offsetTop, h = on.offsetHeight;
    ap.style.height = h + "px"; ap.style.setProperty("--y", y + "px");
    if (!prev || prev.box !== box.className || prev.href === on.getAttribute("href") || !motionOK() || !ap.animate) continue;
    const old = box.querySelector(`a[href="${prev.href}"]`), menu = box.className === "menu";
    if (menu) slideFrom(ap, { transform: `translateY(${prev.y}px)`, height: prev.h + "px" }, { transform: `translateY(${y}px)`, height: h + "px" }, on, old, "#c4cfdb");
    else ap.animate([{ transform: `translateY(${prev.y}px)` }, { transform: `translateY(${y}px)` }], SLIDE); // the office list's pill is a light tint: no colour swap
  }
  const a = navHov && motionOK() && navEl.querySelector(`a[href="${navHov}"]`);
  if (a) { const p = a.parentElement.querySelector(".hp"); placePill(p, a, false); p.classList.add("vis"); }
}
navEl.addEventListener("pointerover", e => {
  if (!motionOK() || e.pointerType === "touch") return;
  const box = e.target.closest(".menu, .olist"), a = e.target.closest("a");
  if (!box) return hideHover();
  if (!a) return; // in the 1px gap between two links: stay where it is
  const p = box.querySelector(".hp"), shown = p.classList.contains("vis");
  navEl.querySelectorAll(".hp.vis").forEach(x => { if (x !== p) x.classList.remove("vis"); });
  placePill(p, a, shown); p.classList.add("vis"); navHov = a.getAttribute("href");
});
navEl.addEventListener("pointerleave", hideHover);
navEl.addEventListener("pointerdown", e => {
  const a = e.target.closest("a"); if (!a || !motionOK()) return;
  const p = a.parentElement.querySelector(a.classList.contains("on") ? ".ap" : ".hp"); if (p) p.classList.add("press");
});
addEventListener("pointerup", () => navEl.querySelectorAll(".press").forEach(p => p.classList.remove("press")));
addEventListener("pointercancel", () => navEl.querySelectorAll(".press").forEach(p => p.classList.remove("press")));
// the Signals filters: one pill slides from the old choice to the new one
function togPill(prev) {
  const box = document.querySelector("#page .toggles[role=group]"); if (!box) return;
  const tp = box.querySelector(".tp"), on = box.querySelector('.tog[aria-pressed="true"]'); if (!tp || !on) return;
  const at = b => [b.offsetLeft, b.offsetTop, b.offsetWidth, b.offsetHeight];
  const put = ([x, y, w, h]) => { tp.style.transform = `translate(${x}px,${y}px)`; tp.style.width = w + "px"; tp.style.height = h + "px"; };
  box.classList.add("has-tp");
  const now = at(on); put(now);
  if (!prev || prev.t === on.dataset.sigtype || !motionOK() || !tp.animate) return;
  const tf = ([x, y, w]) => ({ transform: `translate(${x}px,${y}px)`, width: w + "px" });
  slideFrom(tp, tf(prev.at), tf(now), on, box.querySelector(`.tog[data-sigtype="${prev.t}"]`), "#c4cfdb");
}
const togNow = () => { const b = document.querySelector('#page .toggles[role=group] .tog[aria-pressed="true"]'); return b ? { t: b.dataset.sigtype, at: [b.offsetLeft, b.offsetTop, b.offsetWidth, b.offsetHeight] } : null; };

function nav(route) {
  const sigCount = D.signals.filter(s => s.type === "problem" && (s.status === "ongoing" || s.status === "persistent")).length;
  const link = (href, label, on, ic, extra = "") => `<a href="${href}" class="${on ? "on" : ""}"${on ? ' aria-current="page"' : ""}>${ic}<span>${label}</span>${extra ? `<span class="end">${extra}</span>` : ""}</a>`;
  // the main menu, then a lighter list of the 11 offices: smaller text, no icons, only the signal dot
  const pills = `<span class="hp" aria-hidden="true"></span><span class="ap" aria-hidden="true"></span>`;
  return `<div class="menu">${pills}` + link("#/", "Overview", route === "", icon("overview")) +
    link("#/signals", "Signals", route === "signals", icon("signals"), `<span class="count" title="${sigCount} ongoing problems" aria-label="${sigCount} ongoing problems">${sigCount}</span>`) +
    link("#/offices", "Compare offices", route === "offices", icon("compare")) + link("#/leads", "Leads &amp; pipeline", route === "leads", icon("funnel")) +
    link("#/marketing", "Marketing", route === "marketing", icon("channels")) + link("#/producers", "Producers", route === "producers", icon("producers")) + link("#/book", "Book &amp; Carriers", route === "book", icon("book")) +
    `</div><div class="gto" id="gto">Go to an office</div><div class="olist" role="group" aria-labelledby="gto">${pills}` + OFF.map(o => {
      const t = D.signals.filter(s => s.office === o.office_id && attention(s) && (s.status === "ongoing" || s.status === "persistent")).map(s => s.type);
      const dot = t.includes("problem") ? "problem" : t.includes("win") ? "win" : t.includes("expected") ? "expected" : "";
      const on = route === "office/" + o.office_id;
      return `<a href="#/office/${o.office_id}" class="off${on ? " on" : ""}"${on ? ' aria-current="page"' : ""}><span class="odot">${dot ? `<span class="tdot t-${dot}" title="${esc(typeLabel[dot])}"></span>` : ""}</span><span>${esc(o.city)}${o.is_headquarters === "1" ? " <span class='hq'>HQ</span>" : ""}</span>${dot ? `<span class="sr"> (${esc(typeLabel[dot])})</span>` : ""}</a>`;
    }).join("") + `</div>`;
}
let lastPath = null;
function render(scroll) {
  const [hpath, qs] = (location.hash.slice(2) || "").split("?");
  const path = hpath === "channels" ? "marketing" : hpath; // the tab was called Channels before 2026-12-04
  const q = new URLSearchParams(qs || "");
  const r = range();
  CH = []; GID = 0;
  document.getElementById("range").value = state.range;
  document.getElementById("range-label").innerHTML = `Numbers for <b style="color:var(--ink2);font-weight:500">${rangeText(r)}</b>`;
  const prevOn = navEl.querySelector("a.on");
  const prevPill = prevOn ? { box: prevOn.parentElement.className, href: prevOn.getAttribute("href"), y: prevOn.offsetTop, h: prevOn.offsetHeight } : null;
  navEl.innerHTML = nav(path);
  navPills(prevPill);
  const titles = { "": "Company overview", signals: "Signals", offices: "Compare offices", leads: "Leads & pipeline", marketing: "Marketing", producers: "Producers", book: "Book & Carriers" };
  const brows = { "": `What changed · ${OFF.length} offices · signals cover Jan 2025 → Nov 2026`, signals: `${D.signals.length} signals · Jan 2025 → Nov 2026`, offices: `All ${OFF.length} offices side by side`, leads: "Sales pipeline · all offices", marketing: "Lead sources · ad spend · budget pacing", producers: "Sales team", book: "Book of business" };
  let html;
  const crumb = document.getElementById("crumb");
  crumb.hidden = !path.startsWith("office/");
  if (path.startsWith("office/")) {
    const o = office[path.slice(7)];
    crumb.innerHTML = `<a href="#/offices"><span aria-hidden="true">←</span> Compare offices</a><span class="sep" aria-hidden="true">/</span><span aria-current="page">${esc(o ? o.city : "Unknown office")}</span>`;
    document.getElementById("page-title").textContent = o ? o.office_name : "Office";
    document.getElementById("eyebrow").textContent = o ? `Office${o.is_headquarters === "1" ? " · Headquarters" : ""} · ${o.region} · ${o.primary_focus}` : "";
    html = pageOffice(r, path.slice(7), q);
  } else {
    document.getElementById("page-title").textContent = titles[path] ?? "Company overview";
    document.getElementById("eyebrow").textContent = brows[path] ?? brows[""];
    html = ({ signals: pageSignals, offices: pageOffices, leads: pageLeads, marketing: pageChannels, producers: pageProducers, book: pageBook }[path] || pageOverview)(r, q);
  }
  const page = document.getElementById("page");
  const prevTog = path === lastPath ? togNow() : null;
  page.classList.toggle("anim", path !== lastPath);
  lastPath = path;
  page.innerHTML = html;
  paintCharts(true);
  togPill(prevTog);
  motionSetup(page, path);
  document.title = document.getElementById("page-title").textContent + " · Tallgrass";
  if (!scroll) return false;
  const id = q.get("id"), ev = q.get("ev");
  if (path === "signals" && id) {
    const el = document.getElementById(id);
    if (el) { el.classList.add("target"); el.scrollIntoView({ block: "center" }); el.focus({ preventScroll: true }); return true; }
  }
  if (ev) {
    const s = D.signals.find(x => x.id === ev);
    const tid = ev === "dips" ? "ev-carriers" : ev.startsWith("p:") ? "ev-producers" : s ? evId(s, path === "leads" ? "overview" : "office") : null;
    const el = tid && document.getElementById(tid);
    if (el) {
      el.scrollIntoView({ block: el.offsetHeight > innerHeight * .8 ? "start" : "center" });
      const fl = el.classList.contains("grid") ? [...el.children] : [el];
      fl.forEach(x => { x.classList.remove("evflash"); void x.offsetWidth; x.classList.add("evflash"); });
      return true;
    }
  }
  return false;
}

// ------------------------------------------------------------------ events
document.getElementById("userchip").innerHTML = `<span class="av">${esc(initials(D.company.company_name))}</span><div><b>${esc(D.company.company_name)}</b><small>HQ · ${esc(D.company.headquarters)}</small></div>`;
document.getElementById("range").addEventListener("change", e => { state.range = e.target.value; localStorage.setItem("range", state.range); nextMode = "update"; render(false); });
document.addEventListener("click", e => {
  const th = e.target.closest("th[data-k]");
  if (th) { const id = th.closest("table").dataset.tid, k = th.dataset.k, cur = state.sort[id]; state.sort[id] = { k, dir: cur && cur.k === k ? -cur.dir : -1 }; render(false); const nth = document.querySelector(`table[data-tid="${id}"] th[data-k="${k}"]`); if (nth && th === document.activeElement) nth.focus(); return; }
  const tr = e.target.closest("tr[data-href]"); if (tr && !e.target.closest("a")) { location.hash = tr.dataset.href; return; }
  const chip = e.target.closest("[data-sigtype]"); if (chip) { state.sig.type = chip.dataset.sigtype; render(false); const b = document.querySelector(`[data-sigtype="${chip.dataset.sigtype}"]`); if (b) b.focus(); return; }
  const a = e.target.closest("a[href^='#']");
  if (a && a.getAttribute("href") === location.hash) { e.preventDefault(); render(true); }
});
document.addEventListener("keydown", e => {
  const inp = document.getElementById("search");
  if (e.key === "/" && document.activeElement !== inp && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); inp.focus(); return; }
  if (document.activeElement === inp) {
    if (e.key === "ArrowDown") { e.preventDefault(); searchMove(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); searchMove(-1); }
    else if (e.key === "Enter") { e.preventDefault(); searchGo(sSel); }
    else if (e.key === "Escape") { inp.value = ""; searchRun(""); inp.blur(); }
    return;
  }
  const t = e.target;
  if ((e.key === "Enter" || e.key === " ") && t.matches && t.matches("th[data-k]")) { e.preventDefault(); t.click(); }
  else if (e.key === "Enter" && t.matches && t.matches("tr[data-href]")) location.hash = t.dataset.href;
  else if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && t.classList && t.classList.contains("chart") && t._hv) {
    e.preventDefault(); const hv = t._hv; t._i = Math.max(0, Math.min(hv.n - 1, (t._i ?? hv.n - 1) + (e.key === "ArrowRight" ? 1 : -1))); showTip(t, t._i);
  }
});
document.getElementById("search").addEventListener("input", e => searchRun(e.target.value));
document.getElementById("search").addEventListener("blur", () => setTimeout(() => { document.getElementById("search-list").hidden = true; document.getElementById("search").setAttribute("aria-expanded", "false"); }, 150));
document.getElementById("search").addEventListener("focus", e => { if (e.target.value) searchRun(e.target.value); });
document.getElementById("search-list").addEventListener("mousedown", e => { const o = e.target.closest(".opt"); if (o) { e.preventDefault(); searchGo(+o.dataset.j); } });
document.addEventListener("change", e => {
  if (e.target.id === "sigoffice") { state.sig.office = e.target.value; render(false); document.getElementById("sigoffice").focus(); }
  const map = { choffice: "marketing", proffice: "producers", bkoffice: "book" };
  if (map[e.target.id]) location.hash = `#/${map[e.target.id]}` + (e.target.value ? `?office=${e.target.value}` : "");
});

// chart hover: a crosshair that snaps to the nearest point, and one tooltip listing every series
const tip = document.getElementById("tip");
function showTip(el, i) {
  const hv = el._hv; if (!hv || i < 0 || i >= hv.n) return hideTip();
  const box = el.getBoundingClientRect(), x = hv.x(i);
  const xh = el.querySelector(".xh"); if (xh) { xh.setAttribute("x1", x); xh.setAttribute("x2", x); xh.style.display = ""; }
  tip.replaceChildren();
  const h = document.createElement("div"); h.className = "h"; h.textContent = hv.head(i); tip.appendChild(h);
  for (const r0 of hv.rows(i)) {
    const r = document.createElement("div"); r.className = "r";
    const k = document.createElement("i"); k.style.borderColor = r0.color; if (r0.dash) k.style.borderTopStyle = "dashed";
    const b = document.createElement("b"); b.textContent = r0.v;
    const s = document.createElement("span"); s.textContent = r0.name;
    r.append(k, b, s); tip.appendChild(r);
  }
  tip.hidden = false;
  const tx = box.left + x + 14, tb = tip.getBoundingClientRect();
  tip.style.left = Math.min(innerWidth - tb.width - 8, tx > innerWidth - tb.width - 20 ? box.left + x - tb.width - 14 : tx) + "px";
  tip.style.top = Math.max(8, box.top + 10) + "px";
  if (tip._el && tip._el !== el) { const o = tip._el.querySelector(".xh"); if (o) o.style.display = "none"; }
  tip._el = el;
}
function hideTip() { if (tip.hidden) return; tip.hidden = true; if (tip._el) { const o = tip._el.querySelector(".xh"); if (o) o.style.display = "none"; } tip._el = null; }
document.addEventListener("pointermove", e => {
  const el = e.target.closest && e.target.closest(".chart");
  if (!el || !el._hv) return hideTip();
  const hv = el._hv, px = e.clientX - el.getBoundingClientRect().left;
  if (px < hv.x0 - 8 || px > hv.x1 + 8) return hideTip();
  showTip(el, Math.max(0, Math.min(hv.n - 1, hv.idx(px))));
});
document.addEventListener("focusout", e => { if (e.target.classList && e.target.classList.contains("chart")) hideTip(); });
addEventListener("scroll", hideTip, { passive: true });

window.addEventListener("hashchange", () => { nextMode = "update"; if (!render(true)) window.scrollTo(0, 0); });
new ResizeObserver(() => { paintCharts(false); togPill(null); }).observe(document.getElementById("page"));
render(true);
})();
