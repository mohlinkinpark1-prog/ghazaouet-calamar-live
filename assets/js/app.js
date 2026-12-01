/* ============================================================
   GHAZAOUET CALAMAR LIVE v4 — Application
   Données : Open-Meteo Forecast + Marine (horaire) · Astronomie : Astro
   Score : GCLEngine.scoreAt (6 facteurs, 100 pts, garde-fou sécurité)
   Toutes les heures et dates sont celles du port (UTC+1).
   ============================================================ */
'use strict';

const CONFIG = { lat: 35.096, lon: -1.860, tz: 'Africa/Algiers', refreshMs: 10 * 60 * 1000, bottom: 40 };
const Q = 'latitude=35.096&longitude=-1.860&timezone=Africa%2FAlgiers';
const METEO_URL = `https://api.open-meteo.com/v1/forecast?${Q}`
  + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover'
  + '&hourly=temperature_2m,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,weather_code'
  + '&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,wind_speed_10m_max,precipitation_sum'
  + '&forecast_days=16';
const MARINE_URL = days => `https://marine-api.open-meteo.com/v1/marine?${Q}`
  + '&current=wave_height,wave_direction,wave_period,swell_wave_height,sea_surface_temperature'
  + '&hourly=wave_height,sea_surface_temperature&daily=wave_height_max'
  + `&forecast_days=${days}`;

const E = GCLEngine;
const FACTORS = [
  { k: 'moment', name: 'Moment', color: '--f-moment' },
  { k: 'moon', name: 'Lune', color: '--f-moon' },
  { k: 'sea', name: 'Mer', color: '--f-sea' },
  { k: 'water', name: 'Eau', color: '--f-water' },
  { k: 'pres', name: 'Pression', color: '--f-pres' },
  { k: 'season', name: 'Saison', color: '--f-season' },
];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MONTHS_S = ['JAN', 'FÉV', 'MAR', 'AVR', 'MAI', 'JUN', 'JUL', 'AOÛ', 'SEP', 'OCT', 'NOV', 'DÉC'];
const WMO = {
  0: 'Ciel dégagé', 1: 'Plutôt dégagé', 2: 'Partiellement nuageux', 3: 'Couvert', 45: 'Brouillard', 48: 'Brouillard givrant',
  51: 'Bruine légère', 53: 'Bruine', 55: 'Bruine forte', 61: 'Pluie faible', 63: 'Pluie', 65: 'Forte pluie',
  80: 'Averses', 81: 'Averses', 82: 'Averses violentes', 95: 'Orage', 96: 'Orage + grêle', 99: 'Orage violent',
};
const PHASE_TXT = {
  jour: { badge: 'Jour', title: 'Repos et ponte près du fond', text: 'Le jour, les calamars restent dans une petite zone, près du fond, là où ils fixent leurs œufs (télémétrie Majorque : détection maximale vers 25–30 m). Peu de touches en surface : c’est le moment de préparer et de repérer.' },
  crepuscule: { badge: 'Crépuscule', title: 'La montée du soir — créneau roi', text: 'Au coucher, le calamar quitte ses zones de ponte et part chasser : c’est autour du coucher que les captures se concentrent le plus nettement (Majorque, ICES 2012). Soyez à poste avant le coucher.' },
  nuit: { badge: 'Nuit', title: 'Chasse nocturne, déplacements larges', text: 'La nuit, les calamars couvrent une zone bien plus large qu’en journée et suivent leurs proies (petits poissons, crustacés). La lumière décide de leur profondeur : nuit noire = haut dans la colonne, lune = plus profond.' },
  aube: { badge: 'Aube', title: 'Dernier passage avant la redescente', text: 'À l’aube, une seconde fenêtre plus courte : les calamars regagnent le fond. Pêchez près du fond, animation lente.' },
};
const LEVEL_TXT = { 'jour': 'Jour', 'crepuscule': 'Crépuscule', 'clair-de-lune': 'Clair de lune', 'penombre': 'Pénombre', 'nuit-noire': 'Nuit noire' };

const state = { spot: 'dark', meteo: null, marine: null, lastUpdate: null, mode: 'now', selected: null, calCursor: null, hIdx: null, mIdx: null };

/* ─────────── Utilitaires (heure du port) ─────────── */
const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const clamp = E.clamp;
const pad2 = n => String(n).padStart(2, '0');
const OFF = E.SITE_OFFSET_MS;
const shift = d => new Date(d.getTime() + OFF);
const dayKey = d => { const a = shift(d); return `${a.getUTCFullYear()}-${pad2(a.getUTCMonth() + 1)}-${pad2(a.getUTCDate())}`; };
const fromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d) - OFF); };
const parseLocal = s => new Date(s + (s.length === 16 ? ':00' : '') + '+01:00');
const fmtTime = d => d ? `${pad2(shift(d).getUTCHours())}:${pad2(shift(d).getUTCMinutes())}` : '—';
const fmtDate = (d, o = { weekday: 'long', day: 'numeric', month: 'long' }) => d ? d.toLocaleDateString('fr-FR', { ...o, timeZone: CONFIG.tz }) : '—';
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r1 = v => v == null ? '—' : (Math.round(v * 10) / 10).toString().replace('.', ',');
const compass = deg => deg == null ? '' : ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(deg / 45) % 8];
/* Lux en écriture décimale française, sans notation scientifique : 52 000 lx · 3,1 lx · 0,25 lx · 0,002 lx. */
const fmtLux = l => l == null ? '—' : l >= 100 ? `${Math.round(l).toLocaleString('fr-FR')} lx`
  : `${l.toLocaleString('fr-FR', { maximumSignificantDigits: 2 })} lx`;
/* D'où vient la lumière calculée en surface (lampes du port non comprises). */
function lightSource(c) {
  if (c.sunAlt > 0) return 'soleil';
  if (c.sunAlt > -18) return 'lueur du crépuscule';
  const clouds = c.cloud != null && c.cloud >= 60 ? ', ciel couvert' : '';
  return c.moonAlt > 0 ? `clair de lune${clouds}` : `ciel étoilé, lune sous l’horizon${clouds}`;
}
/* Prochain lever de lune après t (aujourd'hui ou demain), heure du port. */
function nextMoonrise(t) {
  for (const off of [0, 1]) {
    const md = Astro.moonDay(new Date(t.getTime() + off * 86400e3), CONFIG.lat, CONFIG.lon);
    const r = md.events.find(e => e.dir === 'rise' && e.time > t);
    if (r) return r.time;
  }
  return null;
}

/* ─────────── Données réelles, multi-sources ───────────
   Météo : Open-Meteo → MET Norway → NOAA GFS (via PacIOOS ERDDAP).
   Mer   : Open-Meteo Marine (houle + eau) ; eau de secours : satellite NOAA
           Coral Reef Watch (observation quotidienne). Pas d'autre source de
           houle accessible : si elle manque, elle est EXCLUE du score.
   Format interne commun : { src, current:{…}, series:{ t:[ms], champ:[…] }, daily:{clé:{…}} }
   Toutes les sources ont été testées depuis un navigateur (CORS OK, sans clé). */
const PACIOOS = 'https://pae-paha.pacioos.hawaii.edu/erddap/griddap';
const encErddap = s => s.replace(/\[/g, '%5B').replace(/\]/g, '%5D').replace(/\(/g, '%28').replace(/\)/g, '%29');
async function fetchJSON(url, ms = 15000) {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), ms) : null;
  try {
    const r = await fetch(url, { cache: 'no-store', signal: ctl?.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { if (timer) clearTimeout(timer); }
}
async function fetchFirst(urls) {
  let last;
  for (const u of urls) { try { return await fetchJSON(u); } catch (e) { last = e; } }
  throw last;
}
/* — Open-Meteo (météo) — */
async function wxOpenMeteo() {
  const j = await fetchFirst([METEO_URL, METEO_URL.replace('forecast_days=16', 'forecast_days=7')]);
  if (!j?.current || !j?.hourly?.time) throw new Error('Open-Meteo incomplet');
  const h = j.hourly, c = j.current, d = j.daily;
  const daily = {};
  d?.time?.forEach((k, i) => { daily[k] = {
    sunrise: parseLocal(d.sunrise[i]), sunset: parseLocal(d.sunset[i]), code: d.weather_code?.[i],
    tMax: d.temperature_2m_max?.[i], tMin: d.temperature_2m_min?.[i], windMax: d.wind_speed_10m_max?.[i], precip: d.precipitation_sum?.[i] }; });
  return {
    src: 'Open-Meteo (ECMWF/ICON)',
    current: { t: Date.now(), wind: c.wind_speed_10m, gust: c.wind_gusts_10m, windDir: c.wind_direction_10m, pressure: c.pressure_msl,
      cloud: c.cloud_cover, code: c.weather_code, temp: c.temperature_2m, feels: c.apparent_temperature, rh: c.relative_humidity_2m },
    series: { t: h.time.map(x => parseLocal(x).getTime()), wind: h.wind_speed_10m, gust: h.wind_gusts_10m, windDir: h.wind_direction_10m,
      pressure: h.pressure_msl, cloud: h.cloud_cover, code: h.weather_code, temp: h.temperature_2m },
    daily,
  };
}
/* — MET Norway (Institut météorologique norvégien) — */
const metCode = sym => {
  if (!sym) return null;
  if (sym.includes('thunder')) return 95;
  if (sym.includes('heavyrain')) return 65;
  if (sym.includes('rainshowers')) return 80;
  if (sym.includes('rain') || sym.includes('sleet')) return 61;
  if (sym.includes('fog')) return 45;
  if (sym.startsWith('cloudy')) return 3;
  if (sym.startsWith('partlycloudy')) return 2;
  if (sym.startsWith('fair')) return 1;
  if (sym.startsWith('clearsky')) return 0;
  return null;
};
async function wxMetNorway() {
  const j = await fetchJSON(`https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${CONFIG.lat}&lon=${CONFIG.lon}`);
  const ts = j?.properties?.timeseries;
  if (!ts?.length) throw new Error('MET Norway vide');
  const pick = f => ts.map(x => x.data.instant.details[f] ?? null);
  const kmh = v => v == null ? null : v * 3.6;
  const sym = ts.map(x => (x.data.next_1_hours || x.data.next_6_hours)?.summary?.symbol_code || null);
  const series = { t: ts.map(x => Date.parse(x.time)), wind: pick('wind_speed').map(kmh), gust: pick('wind_speed_of_gust').map(kmh),
    windDir: pick('wind_from_direction'), pressure: pick('air_pressure_at_sea_level'), cloud: pick('cloud_area_fraction'),
    code: sym.map(metCode), temp: pick('air_temperature') };
  const d0 = ts[0].data.instant.details;
  return {
    src: 'MET Norway',
    current: { t: Date.parse(ts[0].time), wind: kmh(d0.wind_speed), gust: kmh(d0.wind_speed_of_gust), windDir: d0.wind_from_direction,
      pressure: d0.air_pressure_at_sea_level, cloud: d0.cloud_area_fraction, code: series.code[0], temp: d0.air_temperature, rh: d0.relative_humidity },
    series, daily: {},
  };
}
/* — NOAA GFS via PacIOOS ERDDAP (vent, pression, température) — */
async function wxGFS() {
  const t0 = new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 13) + ':00:00Z';
  const url = range => encErddap(`${PACIOOS}/ncep_global.json?${['ugrd10m', 'vgrd10m', 'prmslmsl', 'tmp2m'].map(v => `${v}[${range}][(35.0)][(358.0)]`).join(',')}`);
  let j;
  try { j = await fetchJSON(url(`(${t0}):1:(last)`), 25000); } catch { j = await fetchJSON(url('last-64:1:last'), 25000); }
  const rows = j?.table?.rows;
  if (!rows?.length) throw new Error('GFS vide');
  const t = rows.map(r => Date.parse(r[0]));
  const wind = rows.map(r => r[3] == null ? null : Math.hypot(r[3], r[4]) * 3.6);
  const windDir = rows.map(r => r[3] == null ? null : (Math.atan2(-r[3], -r[4]) * 180 / Math.PI + 360) % 360);
  const series = { t, wind, windDir, pressure: rows.map(r => r[5] == null ? null : r[5] / 100), temp: rows.map(r => r[6] == null ? null : r[6] - 273.15) };
  const now = Date.now();
  const at = f => seriesValue(series, f, now);
  return { src: 'NOAA GFS (PacIOOS)', current: { t: now, wind: at('wind'), windDir: at('windDir'), pressure: at('pressure'), temp: at('temp') }, series, daily: {} };
}
/* — Open-Meteo Marine (houle + eau) — */
async function seaOpenMeteo() {
  const j = await fetchFirst([MARINE_URL(16), MARINE_URL(8), MARINE_URL(7)]);
  if (!j?.current || !j?.hourly?.time) throw new Error('Marine incomplet');
  const h = j.hourly, c = j.current, dmax = {};
  j.daily?.time?.forEach((k, i) => { dmax[k] = j.daily.wave_height_max?.[i] ?? null; });
  return {
    src: 'Open-Meteo Marine',
    current: { wave: c.wave_height, waveDir: c.wave_direction, period: c.wave_period, swell: c.swell_wave_height, sst: c.sea_surface_temperature },
    series: { t: h.time.map(x => parseLocal(x).getTime()), wave: h.wave_height, sst: h.sea_surface_temperature },
    waveMax: dmax,
  };
}
/* — Satellite NOAA Coral Reef Watch (eau, observation du jour précédent) — */
async function sstSatellite() {
  const j = await fetchJSON(encErddap(`${PACIOOS}/dhw_5km.json?CRW_SST[(last)][(35.175)][(-1.875)]`), 25000);
  const r = j?.table?.rows?.[0];
  if (!r || r[3] == null) throw new Error('SST satellite vide');
  return { src: 'Satellite NOAA Coral Reef Watch', value: r[3], date: Date.parse(r[0]) };
}
/* Valeur d'une série à l'instant t : interpolation linéaire entre deux points
   réels encadrants (écart ≤ 6 h) ; sinon point réel le plus proche à ≤ 90 min ;
   sinon null. Jamais d'extrapolation. */
function seriesValue(series, field, t) {
  const T = series?.t, V = series?.[field];
  if (!T?.length || !V) return null;
  let lo = 0, hi = T.length - 1;
  if (t < T[0] - 90 * 60000 || t > T[hi] + 90 * 60000) return null;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; }
  const a = V[lo], b = V[hi], ta = T[lo], tb = T[hi];
  if (t <= ta) return Math.abs(t - ta) <= 90 * 60000 ? a ?? null : null;
  if (t >= tb) return Math.abs(t - tb) <= 90 * 60000 ? b ?? null : null;
  if (a == null || b == null) { const near = t - ta < tb - t ? [a, ta] : [b, tb]; return near[0] != null && Math.abs(t - near[1]) <= 90 * 60000 ? near[0] : null; }
  if (tb - ta > 6 * 3600e3) return null;
  if (field === 'code') return t - ta < tb - t ? a : b;
  if (field === 'windDir') { let d = ((b - a + 540) % 360) - 180; return (a + d * (t - ta) / (tb - ta) + 360) % 360; }
  return a + (b - a) * (t - ta) / (tb - ta);
}
const wxVal = (f, t) => seriesValue(state.wx?.series, f, t.getTime());
const seaVal = (f, t) => seriesValue(state.sea?.series, f, t.getTime());

function readCache() { try { return JSON.parse(localStorage.getItem('gcl-cache-v4b') || 'null'); } catch { return null; } }
function reviveCache(c) {
  const fix = o => { if (o?.daily) for (const k of Object.keys(o.daily)) { o.daily[k].sunrise = new Date(o.daily[k].sunrise); o.daily[k].sunset = new Date(o.daily[k].sunset); } return o; };
  return { wx: fix(c.wx), sea: c.sea, sstObs: c.sstObs };
}
async function loadData(force = false) {
  const c = readCache();
  if (!force && c && Date.now() - c.ts < CONFIG.refreshMs && c.wx) {
    Object.assign(state, reviveCache(c), { lastUpdate: c.ts, stale: false }); return;
  }
  const tryChain = async fns => { const errs = []; for (const f of fns) { try { return await f(); } catch (e) { errs.push(`${f.name}: ${e.message || e}`); } } console.warn('Sources injoignables :', errs.join(' | ')); return null; };
  const [wx, sea] = await Promise.all([tryChain([wxOpenMeteo, wxMetNorway, wxGFS]), tryChain([seaOpenMeteo])]);
  let sstObs = null;
  if (!sea?.current?.sst) sstObs = await tryChain([sstSatellite]);
  if (wx || sea || sstObs) {
    const fresh = { wx: wx || null, sea: sea || null, sstObs };
    Object.assign(state, fresh, { lastUpdate: Date.now(), stale: false });
    try { localStorage.setItem('gcl-cache-v4b', JSON.stringify({ ts: state.lastUpdate, ...fresh })); } catch { /* quota */ }
  } else if (c && Date.now() - c.ts < 24 * 3600e3) {
    Object.assign(state, reviveCache(c), { lastUpdate: c.ts, stale: true });
  } else {
    Object.assign(state, { wx: null, sea: null, sstObs: null, lastUpdate: null, stale: false });
  }
}
function renderDataStatus() {
  const el = $('#dataStatus'); if (!el) return;
  const parts = [];
  if (state.stale) parts.push(`Hors connexion : dernières données réelles reçues à ${fmtTime(new Date(state.lastUpdate))}.`);
  if (!state.wx) parts.push('Météo indisponible (Open-Meteo, MET Norway et NOAA injoignables) : vent et pression exclus du score.');
  else if (!state.wx.src.startsWith('Open-Meteo')) parts.push(`Open-Meteo injoignable : météo fournie par ${state.wx.src}.`);
  if (!state.sea) parts.push('Houle indisponible (Open-Meteo Marine injoignable) : exclue du score, aucune valeur inventée.');
  if (!state.sea && state.sstObs) parts.push(`Eau : mesure satellite du ${fmtDate(new Date(state.sstObs.date), { day: 'numeric', month: 'long' })}.`);
  if (!state.wx && !state.sea && !state.sstObs && (location.protocol === 'file:' || !navigator.onLine)) parts.push('Si vous avez ouvert la page dans un aperçu, ouvrez-la dans Chrome, Edge ou Firefox.');
  el.classList.toggle('is-hidden', !parts.length);
  if (parts.length) $('#dataStatusText').textContent = parts.join(' ');
}
function sourcesLine() {
  const s = [state.wx?.src, state.sea?.src, !state.sea?.current?.sst && state.sstObs ? state.sstObs.src : null, 'astronomie calculée localement'].filter(Boolean);
  return 'Sources : ' + s.join(' · ');
}
function dailyMap() { return state.wx?.daily || {}; }
/* Lever/coucher : prévision si disponible, sinon calcul astronomique (réel). */
function sunTimes(key, dm) {
  if (dm[key]) return { sunrise: dm[key].sunrise, sunset: dm[key].sunset };
  const sd = Astro.sunDay(fromKey(key), CONFIG.lat, CONFIG.lon);
  return { sunrise: sd.events.find(e => e.dir === 'rise')?.time || null, sunset: sd.events.find(e => e.dir === 'set')?.time || null };
}

/* ─────────── Contexte d'un instant → score ─────────── */
function contextAt(t, dm, live = false) {
  const key = dayKey(t), st = sunTimes(key, dm);
  const cur = live ? state.wx?.current : null, sc = live ? state.sea?.current : null;
  const w = (f, cv) => cv != null ? cv : wxVal(f, t);
  const pressure = w('pressure', cur?.pressure);
  // Tendance sur 3 h : passé réel si disponible, sinon tendance prévue des 3 h suivantes.
  const pPast = wxVal('pressure', new Date(t.getTime() - 3 * 3600e3));
  const pNext = pPast == null ? wxVal('pressure', new Date(t.getTime() + 3 * 3600e3)) : null;
  const pNow = cur?.pressure ?? wxVal('pressure', t);
  let sst = sc?.sst ?? seaVal('sst', t), sstSrc = sst != null ? 'prévision' : null;
  if (sst == null && state.sstObs && Math.abs(t - state.sstObs.date) < 4 * 86400e3) { sst = state.sstObs.value; sstSrc = 'satellite'; }
  const ph = Astro.phaseInfo(t);
  const st0 = st.sunrise || null, st1 = st.sunset || null;
  const ctx = {
    t, key, live,
    minute: E.siteMinutes(t),
    sunrise: st0 ? E.siteMinutes(st0) : null,
    sunset: st1 ? E.siteMinutes(st1) : null,
    sunriseD: st0, sunsetD: st1,
    elong: ph.elong, phase: ph,
    wave: sc?.wave ?? seaVal('wave', t),
    wind: w('wind', cur?.wind), gust: w('gust', cur?.gust), windDir: w('windDir', cur?.windDir),
    cloud: w('cloud', cur?.cloud), stormCode: w('code', cur?.code),
    sst, sstSrc,
    pressure, dp: pPast != null && pNow != null ? pNow - pPast : (pNext != null && pNow != null ? pNext - pNow : null),
    month: E.siteMonth(t),
  };
  ctx.hasWeather = ctx.wind != null || ctx.wave != null || ctx.pressure != null;
  ctx.score = E.scoreAt(ctx);
  const sa = Astro.sunAlt(t, CONFIG.lat, CONFIG.lon);
  const sa2 = Astro.sunAlt(new Date(t.getTime() + 10 * 60000), CONFIG.lat, CONFIG.lon);
  ctx.sunAlt = sa; ctx.rising = sa2 > sa;
  ctx.moonAlt = Astro.moonAlt(t, CONFIG.lat, CONFIG.lon);
  ctx.lux = E.ambientLux({ sunAlt: sa, moonAlt: ctx.moonAlt, elong: ph.elong, cloud: ctx.cloud });
  ctx.level = E.lightLevel(ctx.lux);
  ctx.behavior = E.behaviorPhase(sa, ctx.rising);
  ctx.adviceLevel = (ctx.behavior === 'crepuscule' || ctx.behavior === 'aube') && ctx.level === 'jour' ? 'crepuscule' : ctx.level;
  return ctx;
}
/* Créneau roi : coucher + 30 min. */
function primeTime(key, dm) {
  const st = sunTimes(key, dm);
  return new Date(st.sunset.getTime() + 30 * 60000);
}
function tonightKey(now, dm) {
  const today = dayKey(now), pt = primeTime(today, dm);
  return now.getTime() > pt.getTime() + 2 * 3600e3 ? dayKey(new Date(now.getTime() + 86400e3)) : today;
}

/* ─────────── Scoremètre « Sonar » ─────────── */
let meterAnim = null, meterToken = 0;
function drawMeter(score) {
  const token = ++meterToken;
  const cv = $('#meter'); if (!cv) return;
  const dpr = window.devicePixelRatio || 1, W = 340, H = 268;
  cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cx = W / 2, cy = 166, R = 116, A0 = Math.PI * 0.78, A1 = Math.PI * 2.22, SPAN = A1 - A0;
  const capped = score.safety.capped;
  const total = score.total;
  const draw = k => {
    ctx.clearRect(0, 0, W, H);
    // rayons « sonar »
    ctx.strokeStyle = css('--line'); ctx.lineWidth = 1;
    for (const rr of [R - 40, R - 70]) { ctx.beginPath(); ctx.arc(cx, cy, rr, A0, A1); ctx.stroke(); }
    // piste
    ctx.lineCap = 'butt'; ctx.lineWidth = 20; ctx.strokeStyle = css('--smoke');
    ctx.beginPath(); ctx.arc(cx, cy, R, A0, A1); ctx.stroke();
    // segments empilés par facteur
    let a = A0;
    const scale = score.avail > 0 ? 100 / score.avail : 0; // facteurs manquants exclus → arc ramené sur 100
    for (const f of FACTORS) {
      if (score.parts[f.k] == null || score.maxes[f.k] === 0) continue;
      const len = SPAN * (score.parts[f.k] * scale / 100) * k;
      if (len > 0.004) {
        ctx.strokeStyle = css(f.color); ctx.globalAlpha = capped ? 0.28 : 1;
        ctx.beginPath(); ctx.arc(cx, cy, R, a, a + len - 0.006); ctx.stroke();
      }
      a += len;
    }
    ctx.globalAlpha = 1;
    // anneau intérieur : maxima par facteur (ce qui reste à gagner)
    let b = A0; ctx.lineWidth = 4;
    for (const f of FACTORS) {
      if (score.parts[f.k] == null || score.maxes[f.k] === 0) continue;
      const len = SPAN * (score.maxes[f.k] * scale / 100);
      ctx.strokeStyle = css(f.color); ctx.globalAlpha = .35;
      ctx.beginPath(); ctx.arc(cx, cy, R - 18, b + 0.01, b + len - 0.01); ctx.stroke();
      b += len;
    }
    ctx.globalAlpha = 1;
    // graduations
    ctx.strokeStyle = css('--muted-2'); ctx.lineWidth = 1.5; ctx.fillStyle = css('--muted-2');
    ctx.font = '10px JetBrains Mono, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i <= 10; i++) {
      const ang = A0 + SPAN * i / 10;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(ang) * (R + 13), cy + Math.sin(ang) * (R + 13));
      ctx.lineTo(cx + Math.cos(ang) * (R + (i % 5 ? 17 : 21)), cy + Math.sin(ang) * (R + (i % 5 ? 17 : 21))); ctx.stroke();
      if (i % 5 === 0) ctx.fillText(String(i * 10), cx + Math.cos(ang) * (R + 31), cy + Math.sin(ang) * (R + 31));
    }
    // aiguille
    const na = A0 + SPAN * clamp(total / 100, 0, 1) * k;
    ctx.strokeStyle = css('--strong'); ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(na) * (R - 30), cy + Math.sin(na) * (R - 30));
    ctx.lineTo(cx + Math.cos(na) * (R + 12), cy + Math.sin(na) * (R + 12)); ctx.stroke();
    ctx.fillStyle = css('--gold'); ctx.beginPath(); ctx.arc(cx + Math.cos(na) * (R + 12), cy + Math.sin(na) * (R + 12), 4.5, 0, Math.PI * 2); ctx.fill();
    $('#meterValue').textContent = Math.round(total * k);
  };
  if (meterAnim) cancelAnimationFrame(meterAnim);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { draw(1); return; }
  let t0 = null;
  const step = ts => { if (t0 === null) t0 = ts; const k = clamp((ts - t0) / 900, 0, 1); draw(1 - Math.pow(1 - k, 3)); if (k < 1) meterAnim = requestAnimationFrame(step); };
  meterAnim = requestAnimationFrame(step);
  setTimeout(() => { if (token !== meterToken) return; if (meterAnim) cancelAnimationFrame(meterAnim); draw(1); }, 1100); // garantit l'état final
}
function factorWhy(k, c) {
  const p = c.phase;
  switch (k) {
    case 'moment': return { live: PHASE_TXT[c.behavior].badge, why: `Pic 30 min après le coucher (${fmtTime(c.sunsetD)}).` };
    case 'moon': return { why: `${p.name} · ${Math.round(p.illum * 100)} % éclairée. Nouvelle lune = 20, pleine = 12.` };
    case 'sea': return { why: c.wave == null && c.wind == null ? 'Houle et vent non disponibles : facteur exclu du score.'
      : `Houle ${c.wave != null ? r1(c.wave) + ' m' : 'non disponible (exclue)'} · vent ${c.wind != null ? Math.round(c.wind) + ' km/h ' + compass(c.windDir) : 'non disponible (exclu)'}.` };
    case 'water': return { why: c.sst == null ? 'Température de l’eau non disponible : facteur exclu du score.' : `Surface ${r1(c.sst)} °C${c.sstSrc === 'satellite' ? ' (satellite NOAA)' : ''}. Optimum 12–15 °C.` };
    case 'pres': return { why: c.pressure == null ? 'Pression non disponible : facteur exclu du score.' : `${Math.round(c.pressure) + ' hPa'}${c.dp != null ? ` · ${c.dp >= 0 ? '+' : ''}${r1(c.dp)} hPa/3 h` : ''}.` };
    case 'season': return { why: `${MONTHS[c.month]} : ${E.SEASON[c.month] >= 8 ? 'pleine saison côtière' : E.SEASON[c.month] >= 5 ? 'saison intermédiaire' : 'creux estival'}.` };
  }
  return { why: '' };
}
function renderFactors(c) {
  $('#factors').innerHTML = FACTORS.map(f => {
    const v = c.score.parts[f.k], m = c.score.maxes[f.k], w = factorWhy(f.k, c), off = v == null || !m;
    return `<li class="factor ${off ? 'is-off' : ''}">
      <span class="factor-name"><i style="background:var(${f.color})"></i>${f.name}</span>
      <span class="factor-val">${off ? 'non disponible' : `${r1(v)} / ${m}`}</span>
      <div class="factor-track"><div class="factor-fill" style="width:${off ? 0 : clamp(v / m * 100, 0, 100)}%;background:var(${f.color})"></div></div>
      <span class="factor-why">${esc(w.why)}</span></li>`;
  }).join('');
  $('#meterLegend').innerHTML = FACTORS.map(f => `<li><i style="background:var(${f.color})"></i>${f.name} ${c.score.parts[f.k] == null || !c.score.maxes[f.k] ? '—' : Math.round(c.score.parts[f.k])}</li>`).join('')
    + (c.score.partial ? `<li class="partial">Score partiel : ${c.score.avail}/100 pts mesurables, ramené sur 100</li>` : '');
  $('#sourcesLine').textContent = sourcesLine();
  $('#factorsAt').textContent = c.live ? 'maintenant' : `${fmtDate(c.t, { weekday: 'short', day: 'numeric' })} · ${fmtTime(c.t)}`;
}

/* ─────────── Lecture d'expert ─────────── */
function verdictText(c) {
  const s = c.score, r = E.ratingOf(s.total);
  if (s.safety.capped) return `Sortie déconseillée (${s.safety.reasons.join(', ')}). Même si le calamar mord, la mer décide : on reste à quai.`;
  const ratios = FACTORS.filter(f => s.parts[f.k] != null && s.maxes[f.k]).map(f => ({ f, q: s.parts[f.k] / s.maxes[f.k] }));
  const best = [...ratios].sort((a, b) => b.q - a.q)[0], worst = [...ratios].sort((a, b) => a.q - b.q)[0];
  const when = c.live ? 'En ce moment' : `Au créneau de ${fmtTime(c.t)}`;
  const part = s.partial ? ` (score partiel, sans ${s.missing.filter(m => !['wave', 'wind'].includes(m) || !s.missing.includes('sea')).map(m => ({ sea: 'mer', water: 'eau', pres: 'pression', wave: 'houle', wind: 'vent' }[m])).filter(Boolean).join(', ')})` : '';
  return `${when}, l’indice est ${r.label.toLowerCase()} (${s.total}/100)${part}. Point fort : ${best.f.name.toLowerCase()}. Point faible : ${worst.f.name.toLowerCase()}. ${expertTip(c, worst.f.k)}`;
}
function expertTip(c, weak) {
  if (weak === 'moment') {
    const until = c.sunset - c.minute;
    if (until > 0 && until <= 120) return `Le créneau roi commence dans ${until} min : installez-vous maintenant, turlutte montée.`;
    return 'Le calamar mord surtout autour du coucher : revenez pour le créneau roi plutôt que de forcer maintenant.';
  }
  if (weak === 'sea') return (c.wave ?? 0) >= 0.8 ? 'Houle : turlutte plus lourde, pêchez l’intérieur de la digue.' : 'Vent : dérive rapide, alourdissez et pêchez à l’abri du vent.';
  if (weak === 'water') return (c.sst ?? 0) > 19 ? 'Eau chaude : cherchez plus profond (25–35 m) et l’aube.' : 'Eau très froide : animation lente, pauses longues.';
  if (weak === 'moon') return 'Lune de quartier : misez tout sur le coucher et la lampe.';
  if (weak === 'season') return 'Hors pleine saison : moins de sujets à la côte, mais les beaux soirs restent jouables.';
  return 'Pression haute et stable : calamars plus méfiants, turlutte plus petite.';
}
function renderReco(c, now, dm) {
  const out = [];
  const ss = c.sunsetD;
  if (ss) {
    const dt = (now - ss) / 60000;
    if (dt > -120 && dt < 120) out.push({ cls: 'is-gold', ic: 'i-sunset', h: `<strong>Coucher ${fmtTime(ss)}</strong> — soyez à poste 15 min avant ; les touches se resserrent autour du coucher (Majorque 2012).` });
  }
  if (c.score.safety.capped) out.unshift({ cls: 'is-warn', ic: 'i-alert', h: `<strong>Sécurité</strong> — ${c.score.safety.reasons.join(', ')}. Pas de sortie en barque.` });
  const p = c.phase;
  if (p.illum < 0.2) out.push({ cls: 'is-gold', ic: 'i-moon', h: '<strong>Proche nouvelle lune</strong> — configuration des meilleures prises à Majorque. Nuit noire : lampe et turlutte phosphorescente.' });
  else if (p.illum > 0.85) out.push({ cls: '', ic: 'i-moon', h: '<strong>Pleine lune</strong> — effet positif mesuré en mer Égée. Calamars plus dispersés et plus profonds : turlutte sombre, dérive.' });
  const wd = c.windDir;
  if (wd != null && c.wind != null && c.wind > 12) {
    const onshore = wd >= 270 || wd <= 45;
    out.push({ cls: onshore ? 'is-warn' : 'is-sea', ic: 'i-wind', h: onshore ? `<strong>Vent de ${compass(wd)}</strong> — de mer sur Ghazaouet (ouverture NO) : clapot sur la digue extérieure, préférez l’intérieur du port.` : `<strong>Vent de ${compass(wd)}</strong> — vent de terre : mer plus plate le long des digues, bonne dérive près du bord.` });
  }
  if (c.dp != null && c.dp < -0.7) out.push({ cls: 'is-sea', ic: 'i-gauge', h: `<strong>Pression en baisse</strong> (${r1(c.dp)} hPa/3 h) — associée à de meilleures captures (Majorque 2012).` });
  if (c.sst != null && c.sst > 21) out.push({ cls: '', ic: 'i-thermo', h: `<strong>Eau à ${r1(c.sst)} °C</strong> — les gros sujets se tiennent plus profond ; insistez près du fond.` });
  $('#reco').innerHTML = out.slice(0, 5).map(o => `<li class="${o.cls}"><svg class="ic"><use href="#${o.ic}"/></svg><span>${o.h}</span></li>`).join('');
}

/* ─────────── Section comportement ─────────── */
function kv(label, val, sub = '') { return `<div class="kv"><span class="lbl">${label}</span><strong>${val}</strong>${sub ? `<small>${sub}</small>` : ''}</div>`; }
/* ── Luminomètre : échelle log de 0,001 lx (nuit noire) à 100 000 lx (plein soleil) ── */
const LUMI_MIN = -3, LUMI_MAX = 5;
const lumiPos = lx => clamp((Math.log10(Math.max(lx, 1e-3)) - LUMI_MIN) / (LUMI_MAX - LUMI_MIN), 0, 1) * 100;
const LUMI_MARKS = [
  { lx: 0.002, t: 'Nuit sans lune' }, { lx: 0.25, t: 'Pleine lune', up: true },
  { lx: 3, t: 'Fin du crépuscule' }, { lx: 400, t: 'Coucher', up: true }, { lx: 50000, t: 'Plein jour' },
];
const LAMP_LUX = 20; // ordre de grandeur sous un lampadaire de quai (estimation, non mesuré)
function lumiCompare(lx) {
  const full = 0.25;
  if (lx < full / 1.5) { const k = Math.round(full / lx); return `${k} fois plus sombre qu’une nuit de pleine lune.`; }
  if (lx <= full * 1.5) return 'Autant de lumière qu’une nuit de pleine lune.';
  if (lx < 400) { const k = Math.round(lx / full); return `${k} fois plus clair qu’une nuit de pleine lune.`; }
  return 'Lumière du jour : le calamar se tient près du fond.';
}
function renderLumi(c) {
  const lamp = state.spot === 'lamp';
  const lx = lamp ? Math.max(c.lux, LAMP_LUX) : c.lux;
  const title = lamp ? 'Sous la lampe' : { 'nuit-noire': 'Nuit noire', 'penombre': 'Pénombre', 'clair-de-lune': 'Clair de lune', 'crepuscule': 'Crépuscule', 'jour': 'Jour' }[c.level];
  const what = lamp ? 'Votre lampe éclaire la surface bien plus que le ciel'
    : `${lightSource(c).replace(/^./, m => m.toUpperCase())}`;
  $('#lumi').innerHTML = `<div class="lumi-head"><strong>${title}</strong><span>${what}</span></div>
    <div class="lumi-bar">
      ${LUMI_MARKS.map((m, i) => `<span class="lumi-mark ${m.up ? 'up' : ''} ${i === 0 ? 'first' : ''} ${i === LUMI_MARKS.length - 1 ? 'last' : ''}" style="left:${lumiPos(m.lx)}%">${m.t}</span>`).join('')}
      <i class="lumi-now ${lamp ? 'is-lamp' : ''}" style="left:${lumiPos(lx)}%" title="${fmtLux(lx)}"></i>
    </div>
    <p>${lamp
      ? 'Sous une lampe, le plancton et les petits poissons montent dans le cône de lumière ; le calamar chasse <strong>en bordure, côté ombre</strong>, entre la surface et 10 m. Pêchez la limite lumière/ombre, pas le centre.'
      : `${lumiCompare(c.lux)} <span class="note">(${fmtLux(c.lux)}, calculé à partir du soleil, de la lune et des nuages réels — lampes du port non comprises)</span>`}</p>`;
}
function renderSquid(c) {
  const lampOn = state.spot === 'lamp' && c.behavior !== 'jour';
  if (lampOn) c = { ...c, adviceLevel: 'lampe' };
  const ph = PHASE_TXT[c.behavior];
  renderLumi(c);
  $('#phaseBadge').textContent = ph.badge + ' · ' + LEVEL_TXT[c.level];
  $('#phaseTitle').textContent = ph.title;
  $('#phaseText').textContent = ph.text;
  const depth = lampOn ? { z: 5, label: '0–10 m', sub: 'bordure du cône de lumière', band: [0, 10] } : estimatedDepth(c);
  $('#lightGrid').innerHTML = [
    kv('Profondeur probable', depth.label, depth.sub),
    kv('Soleil', `${Math.round(c.sunAlt)}°`, c.sunAlt > 0 ? 'au-dessus de l’horizon' : 'sous l’horizon'),
    kv('Nuages', c.cloud != null ? `${Math.round(c.cloud)} %` : '—', c.cloud == null ? 'non disponible' : c.cloud >= 60 ? 'assombrit la nuit' : c.cloud >= 25 ? 'voile partiel' : 'ciel dégagé'),
    kv('Lune', c.moonAlt > 0 ? `${Math.round(c.moonAlt)}° de hauteur` : 'sous l’horizon', c.moonAlt > 0 ? `${Math.round(c.phase.illum * 100)} % éclairée` : `lever ${fmtTime(nextMoonrise(c.t))} · ${Math.round(c.phase.illum * 100)} % éclairée`),
  ].join('');
  const jig = lampOn
    ? { title: 'Claire et reflets', text: 'Sous la lampe la turlutte est visible : teintes claires ou naturelles, et jouez dans la zone d’ombre juste à côté du cône.' }
    : E.jigAdvice(c.adviceLevel);
  const tech = lampOn
    ? { title: 'Pêche à la lampe', text: 'Lancez au-delà du cône et ramenez à travers la limite lumière/ombre. Laissez couler 2–3 s à la bordure : c’est là que le calamar attaque.' }
    : E.techniqueAdvice({ ...c, level: c.adviceLevel });
  $('#jigTitle').textContent = jig.title; $('#jigText').textContent = jig.text;
  $('#techTitle').textContent = tech.title; $('#techText').textContent = tech.text;
  const cur = state.wx?.current, mc = state.sea?.current;
  $('#conds').innerHTML = [
    kv('Vent', c.wind != null ? `${Math.round(c.wind)} km/h ${compass(c.windDir)}` : '—', c.gust != null ? `rafales ${Math.round(c.gust)}` : ''),
    kv('Houle', c.wave != null ? `${r1(c.wave)} m` : '—', mc?.period != null ? `période ${r1(mc.period)} s` : (c.wave == null ? 'non disponible' : '')),
    kv('Eau', c.sst != null ? `${r1(c.sst)} °C` : '—', c.sstSrc === 'satellite' ? 'satellite NOAA' : c.sst != null ? 'surface' : 'non disponible'),
    kv('Pression', c.pressure != null ? `${Math.round(c.pressure)} hPa` : '—', c.dp != null ? `${c.dp >= 0 ? '+' : ''}${r1(c.dp)} / 3 h` : ''),
    kv('Nuages', c.cloud != null ? `${Math.round(c.cloud)} %` : '—', WMO[cur?.weather_code] || ''),
    kv('Air', cur?.temp != null ? `${Math.round(cur.temp)} °C` : '—', cur?.feels != null ? `ressenti ${Math.round(cur.feels)}` : cur?.rh != null ? `humidité ${Math.round(cur.rh)} %` : ''),
  ].join('');
  drawColumn(c, depth);
}
function estimatedDepth(c) {
  if (c.behavior === 'jour') return { z: CONFIG.bottom - 6, label: 'près du fond', sub: '≈ 25–35 m (zones de ponte)', band: [25, 36] };
  const z = E.isoluneDepth(c.lux, { bottom: 36 });
  const lo = Math.max(1, Math.round(z - 5)), hi = Math.min(38, Math.round(z + 6));
  return { z, label: z < 3 ? '0–8 m' : `${lo}–${hi} m`, sub: z < 3 ? 'haut dans la colonne' : 'couche de pénombre', band: z < 3 ? [0, 8] : [lo, hi] };
}
function drawColumn(c, depth) {
  const lamp = c.adviceLevel === 'lampe';
  const surfLux = lamp ? Math.max(c.lux, LAMP_LUX) : c.lux;
  const cv = $('#column'); if (!cv) return;
  const dpr = window.devicePixelRatio || 1;
  const W = Math.max(260, cv.clientWidth || 320), H = 380;
  cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  const top = 26, bot = H - 24, L = 44, Rr = W - 12, maxZ = CONFIG.bottom;
  const yOf = z => top + (z / maxZ) * (bot - top);
  // lumière dans l'eau : E(z) = E0·exp(−0,10 z)
  for (let y = top; y < bot; y += 2) {
    const z = (y - top) / (bot - top) * maxZ;
    const lz = surfLux * Math.exp(-0.10 * z);
    const q = clamp((Math.log10(Math.max(lz, 1e-5)) + 5) / 9.5, 0, 1);
    const g = Math.round(14 + q * 150), b = Math.round(30 + q * 170);
    ctx.fillStyle = `rgb(${Math.round(6 + q * 70)},${g},${b})`;
    ctx.fillRect(L, y, Rr - L, 2.2);
  }
  // fond
  ctx.fillStyle = css('--smoke'); ctx.beginPath(); ctx.moveTo(L, bot);
  for (let x = L; x <= Rr; x += 10) ctx.lineTo(x, bot - 6 - 4 * Math.sin(x / 17));
  ctx.lineTo(Rr, H); ctx.lineTo(L, H); ctx.fill();
  // graduations
  ctx.fillStyle = css('--muted'); ctx.font = '10px JetBrains Mono, monospace'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(255,255,255,.08)';
  for (let z = 0; z <= maxZ; z += 5) { const y = yOf(z); ctx.fillText(`${z} m`, L - 6, y); ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(Rr, y); ctx.stroke(); }
  // surface
  ctx.strokeStyle = css('--aqua'); ctx.lineWidth = 1.5; ctx.beginPath();
  for (let x = L; x <= Rr; x += 4) ctx.lineTo(x, top - 2 + 2 * Math.sin(x / 9)); ctx.stroke();
  // bande de pêche conseillée
  const [b0, b1] = depth.band;
  ctx.fillStyle = 'rgba(255,182,41,.16)'; ctx.fillRect(L, yOf(b0), Rr - L, yOf(b1) - yOf(b0));
  ctx.strokeStyle = css('--gold'); ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
  ctx.strokeRect(L + .5, yOf(b0) + .5, Rr - L - 1, yOf(b1) - yOf(b0) - 1); ctx.setLineDash([]);
  ctx.fillStyle = css('--gold'); ctx.textAlign = 'left'; ctx.font = '600 11px Instrument Sans, sans-serif';
  ctx.fillText('couche à pêcher', L + 8, yOf(b0) + 11);
  // calamar
  const sy = clamp(yOf((b0 + b1) / 2), top + 14, bot - 16), sx = L + (Rr - L) * 0.68;
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(-Math.PI / 2.3);
  ctx.fillStyle = '#F4EBDB'; ctx.globalAlpha = .92;
  ctx.beginPath(); ctx.ellipse(0, -10, 6, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#F4EBDB'; ctx.lineWidth = 1.4;
  for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * 1.6, 4); ctx.quadraticCurveTo(i * 3, 14, i * 2.2, 22); ctx.stroke(); }
  ctx.restore(); ctx.globalAlpha = 1;
  // légende lumière
  ctx.fillStyle = css('--strong'); ctx.textAlign = 'left'; ctx.font = '600 11px Instrument Sans, sans-serif';
  ctx.fillText(lamp ? 'Surface : sous la lampe (≈ 20 lx, estimation)' : `Surface : ${fmtLux(c.lux)} (calculé)`, L + 4, 12);
  $('#columnNote').innerHTML = lamp
    ? 'Sous une lampe, la colonne d’eau est éclairée localement : le calamar se tient en bordure du cône, près de la surface. Le niveau de 20 lx est un ordre de grandeur pour un lampadaire de quai, pas une mesure.'
    : c.behavior === 'jour'
    ? 'Le jour, le calamar reste près du fond sur ses zones de ponte : la colonne d’eau n’est pas le bon repère.'
    : `Profondeur où la lumière tombe à 0,01 lx (eau côtière, atténuation 0,10 m⁻¹). Les proies suivent ce seuil, le calamar suit ses proies. <strong>Modèle illustratif</strong> : la lampe du port ou de la barque change tout localement.`;
}

/* ─────────── Courbe 24 h ─────────── */
function renderNight(now, dm) {
  const cv = $('#nightChart'); if (!cv) return;
  const key = dayKey(now), st = sunTimes(key, dm), t0 = fromKey(key).getTime();
  const dpr = window.devicePixelRatio || 1, W = Math.max(300, cv.clientWidth || 600), H = 230;
  cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  const L = 30, R = W - 30, T = 12, B = H - 26;
  const xOf = m => L + (m / 1440) * (R - L);
  const sr = st.sunrise ? E.siteMinutes(st.sunrise) : 450, ss = st.sunset ? E.siteMinutes(st.sunset) : 1080;
  ctx.fillStyle = 'rgba(110,130,255,.08)'; ctx.fillRect(xOf(0), T, xOf(sr) - xOf(0), B - T); ctx.fillRect(xOf(ss), T, xOf(1440) - xOf(ss), B - T);
  ctx.strokeStyle = css('--line'); ctx.lineWidth = 1;
  for (let h = 0; h <= 24; h += 3) { ctx.beginPath(); ctx.moveTo(xOf(h * 60), T); ctx.lineTo(xOf(h * 60), B); ctx.stroke(); }
  const act = [], lux = [];
  for (let m = 0; m <= 1440; m += 10) {
    const t = new Date(t0 + m * 60000), ph = Astro.phaseInfo(t);
    act.push(E.activityAt(m, { sunrise: sr, sunset: ss }));
    lux.push(E.ambientLux({ sunAlt: Astro.sunAlt(t, CONFIG.lat, CONFIG.lon), moonAlt: Astro.moonAlt(t, CONFIG.lat, CONFIG.lon), elong: ph.elong, cloud: wxVal('cloud', t) }));
  }
  const yA = v => B - v * (B - T - 6);
  const yL = l => B - clamp((Math.log10(Math.max(l, 1e-3)) + 3) / 8, 0, 1) * (B - T - 6);
  const grad = ctx.createLinearGradient(0, T, 0, B);
  grad.addColorStop(0, 'rgba(63,224,197,.45)'); grad.addColorStop(1, 'rgba(63,224,197,0)');
  ctx.beginPath(); ctx.moveTo(xOf(0), B); act.forEach((v, i) => ctx.lineTo(xOf(i * 10), yA(v))); ctx.lineTo(xOf(1440), B); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
  ctx.beginPath(); act.forEach((v, i) => i ? ctx.lineTo(xOf(i * 10), yA(v)) : ctx.moveTo(xOf(0), yA(v))); ctx.strokeStyle = css('--aqua'); ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); lux.forEach((v, i) => i ? ctx.lineTo(xOf(i * 10), yL(v)) : ctx.moveTo(xOf(0), yL(v))); ctx.strokeStyle = css('--gold'); ctx.lineWidth = 1.6; ctx.setLineDash([5, 3]); ctx.stroke(); ctx.setLineDash([]);
  const nm = E.siteMinutes(now);
  ctx.strokeStyle = css('--strong'); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(xOf(nm), T); ctx.lineTo(xOf(nm), B); ctx.stroke();
  ctx.fillStyle = css('--muted'); ctx.font = '10px JetBrains Mono, monospace'; ctx.textAlign = 'center';
  for (let h = 0; h <= 24; h += 3) ctx.fillText(pad2(h % 24) + 'h', xOf(h * 60), H - 8);
  ctx.textAlign = 'right'; ctx.fillStyle = css('--gold');
  [['10⁵', 5], ['10²', 2], ['1', 0], ['10⁻³', -3]].forEach(([s, e]) => ctx.fillText(s, W - 2, yL(Math.pow(10, e)) + 3));
  const md = Astro.moonDay(now, CONFIG.lat, CONFIG.lon);
  const mr = md.events.find(e => e.dir === 'rise'), ms = md.events.find(e => e.dir === 'set');
  const periods = Astro.solunarPeriods(now, CONFIG.lat, CONFIG.lon).filter(p => p.type === 'major').map(p => fmtTime(p.center)).join(' · ');
  $('#astroGrid').innerHTML = [
    kv('Lever soleil', fmtTime(st.sunrise)), kv('Coucher soleil', fmtTime(st.sunset), 'pic d’activité +30 min'),
    kv('Lever lune', fmtTime(mr?.time)), kv('Coucher lune', fmtTime(ms?.time)),
    kv('Culmination lune', fmtTime(md.maxAlt), `${Math.round(md.hi)}° de hauteur`),
    kv('Solunaire (info)', periods || '—', 'Knight 1926, non validé'),
  ].join('');
}

/* ─────────── Prévisions ─────────── */
function renderForecast(now, dm) {
  const keys = Array.from({ length: 14 }, (_, i) => dayKey(new Date(now.getTime() + i * 86400e3)));
  const items = keys.map(k => ({ k, c: contextAt(primeTime(k, dm), dm) }));
  const bestK = items.reduce((a, b) => (b.c.score.total > (a?.c.score.total ?? -1) ? b : a), null)?.k;
  if (!state.selected || !keys.includes(state.selected)) state.selected = keys[0];
  $('#fcStrip').innerHTML = items.map(({ k, c }) => {
    const r = E.ratingOf(c.score.total), d = fromKey(k);
    const lbl = k === dayKey(now) ? 'CE SOIR' : fmtDate(d, { weekday: 'short', day: 'numeric' }).toUpperCase().replace('.', '');
    return `<button class="fc ${k === state.selected ? 'is-selected' : ''} ${k === bestK ? 'is-best' : ''}" data-k="${k}">
      <span class="fc-day">${lbl}${k === bestK ? ' ★' : ''}</span>
      <span class="fc-score">${c.score.total}</span>
      <span class="fc-tag" style="color:var(--band-${r.level})">${c.score.safety.capped ? 'Déconseillé' : r.label}${c.hasWeather ? '' : ' *'}</span>
      <div class="fc-bar"><i style="width:${c.score.total}%;background:var(--band-${r.level})"></i></div>
      <span class="fc-meta"><span>${c.wave != null ? r1(c.wave) + ' m' : '—'}</span><span>${Math.round(c.phase.illum * 100)} %☾</span></span>
    </button>`;
  }).join('');
  $$('.fc').forEach(b => b.addEventListener('click', () => { state.selected = b.dataset.k; renderForecast(now, dm); }));
  const sel = items.find(i => i.k === state.selected);
  if (sel) renderDetail(sel.c, dm);
}
function renderDetail(c, dm) {
  const d = dm[c.key], r = E.ratingOf(c.score.total), tech = E.techniqueAdvice({ ...c, level: c.adviceLevel }), jig = E.jigAdvice(c.adviceLevel);
  $('#fcDetail').innerHTML = `<div class="dd">
    <h3>${esc(fmtDate(c.t))} · créneau ${fmtTime(c.t)}</h3>
    <p class="verdict">${esc(verdictText(c))}</p>
    <div class="kv-grid kv-6">
      ${kv('Indice', `${c.score.total}/100`, r.label)}
      ${kv('Lune', c.phase.name, `${Math.round(c.phase.illum * 100)} %`)}
      ${kv('Houle', c.wave != null ? r1(c.wave) + ' m' : '—', state.sea?.waveMax?.[c.key] != null ? `max ${r1(state.sea.waveMax[c.key])} m` : (c.wave == null ? 'non disponible' : ''))}
      ${kv('Vent', c.wind != null ? `${Math.round(c.wind)} km/h ${compass(c.windDir)}` : '—', c.gust != null ? `rafales ${Math.round(c.gust)}` : '')}
      ${kv('Eau', c.sst != null ? r1(c.sst) + ' °C' : '—')}
      ${kv('Ciel', WMO[c.stormCode] || '—', c.cloud != null ? `${Math.round(c.cloud)} % nuages` : '')}
    </div>
    <div class="advice">
      <div class="advice-item"><svg class="ic"><use href="#i-anchor"/></svg><div><span class="lbl">Technique</span><strong>${esc(tech.title)}</strong><p>${esc(tech.text)}</p></div></div>
      <div class="advice-item"><svg class="ic"><use href="#i-eye"/></svg><div><span class="lbl">Turlutte</span><strong>${esc(jig.title)}</strong><p>${esc(jig.text)}</p></div></div>
    </div></div>`;
}

/* ─────────── Lune ─────────── */
function drawMoon(date) {
  const cv = $('#moonCanvas'); if (!cv) return;
  const dpr = window.devicePixelRatio || 1, S = 120;
  cv.width = S * dpr; cv.height = S * dpr;
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, S, S);
  const cx = S / 2, cy = S / 2, r = 48, ph = Astro.phaseInfo(date);
  const g = ctx.createRadialGradient(cx, cy, r * .4, cx, cy, r * 1.3);
  g.addColorStop(0, 'rgba(255,240,200,.10)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r * 1.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(160,190,200,.14)'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  const k = 1 - 2 * ph.illum;
  ctx.fillStyle = '#F3EEDC'; ctx.beginPath();
  if (ph.waxing) { ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2); ctx.ellipse(cx, cy, r * Math.abs(k), r, 0, Math.PI / 2, -Math.PI / 2, k > 0); }
  else { ctx.arc(cx, cy, r, Math.PI / 2, -Math.PI / 2); ctx.ellipse(cx, cy, r * Math.abs(k), r, 0, -Math.PI / 2, Math.PI / 2, k > 0); }
  ctx.fill();
}
function renderMoon(now) {
  const ph = Astro.phaseInfo(now), nx = Astro.nextSyzygy(now);
  drawMoon(now);
  $('#moonName').textContent = ph.name;
  $('#moonNext').textContent = `Prochaine ${nx.label.toLowerCase()} : ${fmtDate(nx.time, { weekday: 'long', day: 'numeric', month: 'long' })} (dans ${r1(nx.days)} j).`;
  $('#moonGrid').innerHTML = [
    kv('Éclairée', `${Math.round(ph.illum * 100)} %`), kv('Âge', `${r1(ph.age)} j`),
    kv('Élongation', `${Math.round(ph.elong)}°`), kv('Points lune', `${r1(E.moonPoints(ph.elong))} / 20`),
  ].join('');
}
function renderCalendar(now, dm) {
  if (!state.calCursor) { const a = shift(now); state.calCursor = { y: a.getUTCFullYear(), m: a.getUTCMonth() }; }
  const { y, m } = state.calCursor;
  $('#calTitle').textContent = `${MONTHS[m]} ${y}`;
  const first = new Date(Date.UTC(y, m, 1)), offset = (first.getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const today = dayKey(now);
  const syz = {};
  for (let d = 1; d <= days; d += 3) {
    const nx = Astro.nextSyzygy(new Date(Date.UTC(y, m, d) - OFF));
    if (nx.time) { const k = dayKey(nx.time); if (k.startsWith(`${y}-${pad2(m + 1)}`)) syz[k] = nx.label.startsWith('N') ? '●' : '○'; }
  }
  let html = '<div class="cal-cell is-out"></div>'.repeat(offset);
  for (let d = 1; d <= days; d++) {
    const k = `${y}-${pad2(m + 1)}-${pad2(d)}`;
    // Données réelles disponibles → score complet ; sinon score astronomique seul (moment, lune, saison) marqué *.
    const cx = contextAt(primeTime(k, dm), dm), sc = cx.score;
    const astro = sc.avail <= 50;
    // Sans météo réelle : potentiel lune + saison seulement (le moment vaut toujours 20 au créneau, il gonflerait le score).
    const total = astro ? Math.round((sc.parts.moon + sc.parts.season) / 30 * 100) : sc.total, star = astro ? '*' : '';
    html += `<div class="cal-cell ${k === today ? 'is-today' : ''} ${astro ? 'is-astro' : ''}" data-level="${E.ratingOf(total).level}" title="${k} : ${total}/100${astro ? ' (potentiel lune + saison, sans météo)' : ''}">
      ${syz[k] ? `<span class="cal-syz">${syz[k]}</span>` : ''}<span class="cal-n">${d}</span><span class="cal-s">${total}${star}</span></div>`;
  }
  $('#calGrid').innerHTML = html;
}

/* ─────────── Contenus statiques : science, études, guide, méthode ─────────── */
const SCIENCE = [
  { ic: 'i-eye', h: 'Une vision sans couleurs', p: 'Les calamars côtiers n’ont qu’un seul pigment visuel (sensibilité maximale vers 484–505 nm, le bleu-vert de la mer) : ils voient en niveaux de gris. En revanche, leurs photorécepteurs perçoivent la polarisation de la lumière, ce qui peut les aider à repérer les reflets argentés des proies.', f: '<b>Au bord de l’eau :</b> la couleur de la turlutte compte moins que son contraste. Le « rouge qui marche » est surtout un rouge qui paraît noir sous l’eau.', s: 'Mäthger et al. 2009 (J Exp Biol) · Chung & Marshall 2016 (Proc R Soc B)' },
  { ic: 'i-clock', h: 'Ponte le jour, chasse la nuit', p: 'À Majorque, 26 calamars équipés d’émetteurs acoustiques bougeaient peu le jour (petite zone, près des pontes, détection maximale vers 25–30 m) et couvraient une zone bien plus large du coucher au lever. C’est le schéma « se nourrir la nuit, pondre le jour ».', f: '<b>Au bord de l’eau :</b> le coucher du soleil est le moment où le calamar quitte le fond pour chasser — d’où le facteur « Moment » de 20 points.', s: 'Cabanellas-Reboredo et al. 2012, MEPS 466:133' },
  { ic: 'i-moon', h: 'Lune : deux résultats qui s’opposent', p: 'À Majorque (pêche de loisir au coucher, Méditerranée occidentale), les meilleures prises tombent près de la nouvelle lune. En mer Égée, une autre expérience trouve un effet positif de la pleine lune. Le contexte (lampe ou pas, heure, profondeur) change le résultat.', f: '<b>Mon choix :</b> Ghazaouet ressemble davantage à Majorque. Nouvelle lune = 20 pts, pleine lune = 12, quartiers ≈ 11,5.', s: 'Cabanellas-Reboredo et al. 2012, ICES JMS 69:1823 · Ulaş & Aydın 2011' },
  { ic: 'i-bulb', h: 'Pourquoi la lumière attire', p: 'La lampe concentre le plancton et les petits poissons, et le calamar vient chasser. Les essais en bassin montrent qu’il réagit surtout à la DIRECTION de la lumière et qu’il reste là où la lumière vient d’en haut. Sous les bateaux-lampes, c’est la zone d’ombre qui le retient.', f: '<b>Au bord de l’eau :</b> pêchez la limite lumière/ombre, jamais le centre éblouissant du cône. Laissez 20–30 min à la lampe pour « monter » le banc.', s: 'Fisheries Engineering 52(3), 2016 · Nippon Suisan Gakkaishi 77(1), 2011' },
  { ic: 'i-fish', h: 'Un prédateur de poissons', p: 'En Méditerranée occidentale, l’analyse de 1 452 estomacs montre que les poissons dominent le régime de L. vulgaris, devant les crustacés et les céphalopodes. Les petits individus mangent plus près du fond ; au printemps, période de ponte, les vers polychètes (néréides) augmentent.', f: '<b>Au bord de l’eau :</b> une turlutte de la taille d’un petit poisson (2.5–3.0) et une animation par saccades qui imite une proie en fuite.', s: 'Valls et al. 2015, MEPS 531:207' },
  { ic: 'i-thermo', h: 'Eau fraîche = calamars à la côte', p: 'À Majorque, les captures par heure de pêche sont plus fortes pendant les mois froids : les calamars s’approchent de la côte pour pondre quand l’eau est fraîche. Les meilleures sessions combinaient eau froide, vent faible et basse pression.', f: '<b>Au bord de l’eau :</b> de décembre à mars, l’eau entre 13 et 16 °C fait venir les gros sujets sur les fonds de 20–35 m.', s: 'Cabanellas-Reboredo et al. 2012, ICES JMS 69:1823' },
  { ic: 'i-squid', h: 'Une vie courte et rapide', p: 'En Méditerranée française, L. vulgaris atteint en moyenne 24 cm de manteau à 240 jours. La durée de vie classique est d’environ un an, mais l’étude des paralarves suggère qu’elle a pu être sous-estimée. Les femelles pondent en plusieurs fois (ponte fractionnée).', f: '<b>Au bord de l’eau :</b> une génération par an — respecter tailles et repos biologique protège directement la saison suivante.', s: 'Natsukari & Komine 1992 (JMBA) · González et al. 2010 · Rocha & Guerra 1996' },
  { ic: 'i-pin', h: 'Où sont les œufs', p: 'Les grappes d’œufs sont fixées sur un substrat dur ou sur des organismes branchus du fond. En Méditerranée, les pontes sont signalées de 3 à 550 m de fond ; à Majorque, elles sont plus nombreuses dans la tranche 20–35 m. L’incubation dure environ 40 jours en eau méditerranéenne.', f: '<b>Au bord de l’eau :</b> roches, herbiers et épaves vers 20–35 m sont les fonds à prospecter de jour comme au coucher.', s: 'Laptikhovsky et al. 2025 · Villanueva et al. 2003 (MEPS 253)' },
  { ic: 'i-wind', h: 'Le vent, ennemi de la turlutte', p: 'Vent fort = dérive rapide, ligne qui se tend, turlutte qui remonte : la pêche à la turlutte devient inefficace. L’étude de Majorque retient le vent faible parmi les conditions des meilleures prises.', f: '<b>À Ghazaouet :</b> la baie s’ouvre au nord-ouest. Vent de terre (S–SE) = mer plate le long des digues ; vent de NO = clapot sur la jetée extérieure.', s: 'Cabanellas-Reboredo et al. 2012 · FAO, pêche à la ligne' },
];
const STUDIES = [
  ['Cabanellas-Reboredo et al. 2012 — ICES J Mar Sci 69:1823', 'Majorque (Méd. occidentale), sessions de pêche de loisir', 'Meilleures prises : eau fraîche, vent faible, basse pression, proche nouvelle lune ; créneau étroit autour du coucher', 'Lune (nouvelle = max), Mer, Eau, Pression, Moment', 'a'],
  ['Cabanellas-Reboredo et al. 2012 — MEPS 466:133', 'Majorque, télémétrie acoustique (26 calamars)', 'Petite zone le jour, déplacements larges la nuit ; détection maximale vers 25–30 m ; pontes vers 20–35 m', 'Moment, comportement, profondeur de jour', 'a'],
  ['Ulaş & Aydın 2011 — Afr J Biotechnol 10:1721', 'Mer Égée, essais de turluttes', 'Effet positif de la pleine lune (p < 0,01) ; différences entre couleurs de turlutte', 'Lune (second sommet), conseil turlutte', 'b'],
  ['Palawe et al. 2021 — J IPTEKS PSP 8:58', 'Indonésie, LED clignotantes', 'Effet significatif de la phase lunaire et de la LED (bleue / blanche)', 'Conseil lampe', 'b'],
  ['Valls et al. 2015 — MEPS 531:207', 'Méd. occidentale, 1 452 estomacs', 'Poissons dominants, puis crustacés et céphalopodes ; polychètes au printemps', 'Choix de turlutte et d’animation', 'a'],
  ['Mäthger et al. 2009 · Chung & Marshall 2016', 'Physiologie de la vision', 'Un seul pigment visuel (484–505 nm) ; sensibilité à la polarisation', 'Conseil turlutte (contraste > couleur)', 'a'],
  ['Knight 1926 — théorie solunaire', 'Hypothèse de pêcheurs', 'Jamais validée scientifiquement', 'Affichée pour information, HORS score (v4)', 'c'],
];
const GUIDE = [
  { ic: 'i-sunset', h: 'Le créneau roi', p: 'Soyez à poste 15 min avant le coucher et pêchez jusqu’à 1 h 30 après. C’est là que se joue l’essentiel de la soirée. Deuxième chance : l’heure qui précède l’aube.' },
  { ic: 'i-anchor', h: 'Turlutte au lancer', p: 'Lancer, laisser couler en comptant (≈ 1 m/s pour une 2.5), deux ou trois tirées courtes, pause de 3 à 5 s. La touche arrive presque toujours à la descente : ferrez à la moindre lourdeur.' },
  { ic: 'i-bulb', h: 'Lampe et lamparo', p: 'Les nuits sans lune, une lampe immergée ou de surface rassemble les proies. Patientez 20–30 min, puis pêchez la frontière entre lumière et ombre. Une lampe bleue ou blanche, pas un projecteur aveuglant.' },
  { ic: 'i-waves', h: 'Dérive en barque', p: 'Sur les fonds de 20–35 m, dérivez lentement, turlutte à mi-eau puis près du fond. Sous la pleine lune, les bancs se dispersent : couvrez du terrain plutôt que d’attendre.' },
  { ic: 'i-pin', h: 'Postes à Ghazaouet', p: 'Digue et jetée du port sous les lampes par mer calme ; abords rocheux et herbiers de la baie ; au large, les fonds de 20–35 m et la pente vers 30–80 m ; vers Honaïne et Marsa Ben M’Hidi par vent de terre.' },
  { ic: 'i-squid', h: 'Matériel', p: 'Canne 2,10–2,70 m action souple, moulinet 2500, tresse PE 0,6–0,8, bas de ligne fluorocarbone 0,25–0,30 mm. Turluttes 2.5 et 3.0 : une sombre, une naturelle, une phosphorescente. Épuisette : le calamar se décroche souvent au dernier moment.' },
  { ic: 'i-shield', h: 'Sécurité', p: 'Jamais seul la nuit, gilet obligatoire en barque, téléphone chargé, quelqu’un prévenu. Pas de sortie sous orage, houle ≥ 2 m ou vent > 40 km/h : l’indice est alors plafonné à 15. Bulletin Météo-Algérie et VHF canal 16.' },
  { ic: 'i-info', h: 'Réglementation', p: 'La pêche de loisir est encadrée en Algérie (tailles minimales, périodes de repos biologique, zones protégées). Renseignez-vous auprès de la direction de la pêche de la wilaya de Tlemcen avant chaque saison.' },
];
const METHOD = [
  ['Moment de la journée', 'Activité modélisée : pic 30 min après le coucher (σ 50 min), pic d’aube plus faible, fond nocturne 0,40, repli diurne 0,06. <code>moment = 20 × activité</code>.', 20],
  ['Lune', '<code>8 + 12·c² + 4·f³</code> avec c = (1+cos élongation)/2 et f = (1−cos élongation)/2. Nouvelle lune 20, pleine lune 12, quartier ≈ 11,5.', 20],
  ['Mer', 'Houle /12 (&lt;0,3 m 12 · &lt;0,5 m 10 · &lt;0,8 m 7 · &lt;1,2 m 4 · &lt;1,8 m 1 · sinon 0) + vent /13 (≤10 km/h 13 · ≤15 11 · ≤20 8 · ≤30 4 · ≤40 1 · sinon 0). Donnée absente = exclue, score ramené sur 100.', 25],
  ['Eau', 'Température de surface : &lt;12 °C 9 · 12–15 °C 15 · ≤17 13 · ≤19 10 · ≤21 7 · ≤23 4 · sinon 2. Donnée absente = exclue.', 15],
  ['Pression', 'Baisse &gt; 0,7 hPa/3 h = 10 · hausse = 5 · ≤1012 hPa 9 · ≤1018 6 · sinon 5.', 10],
  ['Saison', 'Ponte côtière hiver–printemps : jan 10 · fév 10 · mar 9 · avr 7 · mai 5 · juin 3 · juil 2 · août 2 · sep 4 · oct 6 · nov 8 · déc 9.', 10],
  ['Garde-fou sécurité', 'Orage, vent &gt; 40 km/h, rafales &gt; 65 km/h ou houle ≥ 2 m : score plafonné à 15, quelle que soit la somme.', '≤15'],
];
const LIMITS = [
  'Les études donnent le SENS des effets (et leur significativité), pas des poids : la répartition en 100 points est un choix d’expert, documenté ci-dessus.',
  'Les deux études sur la lune se contredisent. L’indice privilégie la nouvelle lune (Majorque, contexte le plus proche de Ghazaouet) sans ignorer la pleine lune.',
  'Le solunaire (Knight 1926) n’est pas validé : il est affiché pour information et ne compte plus dans le score.',
  'La profondeur « isolume » est un modèle illustratif (eau côtière, atténuation 0,10 m⁻¹). Les lampes du port ou de la barque changent tout localement.',
  'Données réelles uniquement : une donnée absente (panne d’une source, hors période de prévision) est exclue et le score est ramené sur 100 à partir des facteurs mesurés, avec la mention « score partiel » ou *. Aucune valeur n’est inventée.',
  'Sources météo de secours : si Open-Meteo ne répond pas, MET Norway puis NOAA GFS. Eau de secours : satellite NOAA Coral Reef Watch. Houle : seule Open-Meteo Marine couvre la Méditerranée gratuitement ; si elle manque, la houle est exclue.',
  'La Méditerranée a une marée &lt; 0,4 m : la marée n’est pas un facteur à Ghazaouet.',
];
function renderStatic() {
  $('#sciGrid').innerHTML = SCIENCE.map(s => `<article class="card sci"><h3><svg class="ic"><use href="#${s.ic}"/></svg>${s.h}</h3><p>${s.p}</p><div class="field">${s.f}</div><span class="src">${s.s}</span></article>`).join('');
  $('#studies').innerHTML = '<thead><tr><th>Étude</th><th>Terrain</th><th>Résultat</th><th>Utilisé dans l’app</th><th>Niveau</th></tr></thead><tbody>'
    + STUDIES.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td><span class="lvl lvl-${r[4]}">${{ a: 'Solide', b: 'Partiel', c: 'Non validé' }[r[4]]}</span></td></tr>`).join('') + '</tbody>';
  $('#guideGrid').innerHTML = GUIDE.map(g => `<article class="card sci"><h3><svg class="ic"><use href="#${g.ic}"/></svg>${g.h}</h3><p>${g.p}</p></article>`).join('');
  $('#method').innerHTML = METHOD.map(m => `<li><h4>${m[0]}</h4><span class="w">${m[2]}</span><p>${m[1]}</p></li>`).join('');
  $('#limits').innerHTML = LIMITS.map(l => `<li>${l}</li>`).join('');
  const nowM = E.siteMonth(new Date());
  $('#seasonBars').innerHTML = E.SEASON.map((v, i) => `<div class="season-col ${i === nowM ? 'is-now' : ''}"><b>${v}</b><i style="height:${v * 9}px"></i><span>${MONTHS_S[i]}</span></div>`).join('');
}

/* ─────────── Orchestration ─────────── */
function renderAll() {
  renderDataStatus();
  const now = new Date(), dm = dailyMap();
  const live = contextAt(now, dm, true);
  const tk = tonightKey(now, dm), tonight = contextAt(primeTime(tk, dm), dm);
  const shown = state.mode === 'now' ? live : tonight;
  $('#lastUpdate').textContent = state.lastUpdate ? 'MAJ ' + fmtTime(new Date(state.lastUpdate)) : 'hors ligne';
  $('#todayChip').textContent = fmtDate(now) + ' · heure du port ' + fmtTime(now);
  $('#nowTitle').textContent = state.mode === 'now' ? 'Maintenant au port' : (tk === dayKey(now) ? 'Ce soir au coucher' : 'Demain soir au coucher');
  $('[data-mode="tonight"]').textContent = tk === dayKey(now) ? 'Ce soir · coucher' : 'Demain · coucher';
  drawMeter(shown.score);
  const r = E.ratingOf(shown.score.total), lab = $('#meterLabel');
  lab.textContent = shown.score.safety.capped ? 'Sortie déconseillée' : r.label;
  lab.dataset.level = shown.score.safety.capped ? 'low' : r.level;
  $('#meterAt').textContent = shown.live ? `${fmtTime(now)} · ${PHASE_TXT[shown.behavior].badge.toLowerCase()}` : `${fmtDate(shown.t, { weekday: 'short', day: 'numeric' })} · ${fmtTime(shown.t)}`;
  const saf = $('#safety');
  if (live.score.safety.capped || tonight.score.safety.capped) {
    saf.classList.remove('is-hidden');
    const rs = live.score.safety.capped ? live.score.safety.reasons : tonight.score.safety.reasons;
    $('#safetyText').textContent = `Sécurité : ${rs.join(', ')} — sortie en mer déconseillée.`;
  } else saf.classList.add('is-hidden');
  renderFactors(shown);
  $('#verdict').textContent = verdictText(shown);
  $('#tonightWin').textContent = `${fmtTime(tonight.sunsetD ? new Date(tonight.sunsetD.getTime() - 15 * 60000) : null)} → ${fmtTime(tonight.sunsetD ? new Date(tonight.sunsetD.getTime() + 90 * 60000) : null)}`;
  $('#tonightMeta').textContent = `coucher ${fmtTime(tonight.sunsetD)} · ${tk === dayKey(now) ? 'ce soir' : 'demain'}`;
  $('#tonightScore').textContent = `${tonight.score.total}/100`;
  $('#tonightRating').textContent = tonight.score.safety.capped ? 'déconseillé' : E.ratingOf(tonight.score.total).label;
  renderReco(shown, now, dm);
  renderSquid(live);
  renderNight(now, dm);
  renderForecast(now, dm);
  renderMoon(now);
  renderCalendar(now, dm);
}
async function refreshAll(force = true) {
  const b = $('#btnRefresh'); b.classList.add('is-spinning');
  try { await loadData(force); } catch (e) { console.warn('Chargement', e); }
  finally { b.classList.remove('is-spinning'); }
  renderAll();
}

/* ─────────── Navigation, thème, horloge ─────────── */
const VIEWS = ['now', 'squid', 'forecast', 'moon', 'science', 'guide'];
let piloting = false;
function setDock(n) { $$('.dock-btn').forEach(b => b.classList.toggle('is-active', b.dataset.nav === n)); }
function bindNav() {
  $$('.dock-btn').forEach(b => b.addEventListener('click', () => {
    setDock(b.dataset.nav); piloting = true;
    document.getElementById('s-' + b.dataset.nav)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => { piloting = false; }, 1000);
  }));
  const spy = () => {
    if (piloting) return;
    const line = window.scrollY + window.innerHeight * 0.35;
    let act = VIEWS[0];
    for (const v of [...VIEWS, 'night', 'method']) {
      const el = document.getElementById('s-' + v);
      if (el && el.offsetTop <= line) act = v === 'night' ? 'squid' : v === 'method' ? 'guide' : v;
    }
    setDock(act);
  };
  window.addEventListener('scroll', () => requestAnimationFrame(spy), { passive: true });
}
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  $('meta[name="theme-color"]').setAttribute('content', t === 'jour' ? '#E6EEF0' : '#060E13');
  try { localStorage.setItem('gcl-theme-v4', t); } catch { /* privé */ }
  renderAll();
}
function init() {
  let t = 'nuit'; try { t = localStorage.getItem('gcl-theme-v4') || 'nuit'; } catch { /* privé */ }
  document.documentElement.dataset.theme = t;
  $('#btnTheme').addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'jour' ? 'nuit' : 'jour'));
  $('#btnRefresh').addEventListener('click', () => refreshAll(true));
  $$('#meterMode .seg-btn').forEach(b => b.addEventListener('click', () => {
    state.mode = b.dataset.mode;
    $$('#meterMode .seg-btn').forEach(x => x.classList.toggle('is-active', x === b));
    renderAll();
  }));
  try { state.spot = localStorage.getItem('gcl-spot') || 'dark'; } catch { /* privé */ }
  $$('#spotMode .seg-btn').forEach(b => {
    b.classList.toggle('is-active', b.dataset.spot === state.spot);
    b.addEventListener('click', () => {
      state.spot = b.dataset.spot;
      try { localStorage.setItem('gcl-spot', state.spot); } catch { /* privé */ }
      $$('#spotMode .seg-btn').forEach(x => x.classList.toggle('is-active', x === b));
      renderAll();
    });
  });
  $('#calPrev').addEventListener('click', () => { const c = state.calCursor; state.calCursor = c.m ? { y: c.y, m: c.m - 1 } : { y: c.y - 1, m: 11 }; renderCalendar(new Date(), dailyMap()); });
  $('#calNext').addEventListener('click', () => { const c = state.calCursor; state.calCursor = c.m < 11 ? { y: c.y, m: c.m + 1 } : { y: c.y + 1, m: 0 }; renderCalendar(new Date(), dailyMap()); });
  bindNav();
  renderStatic();
  renderMoon(new Date());
  const tick = () => { $('#clock').textContent = fmtTime(new Date()); };
  tick(); setInterval(tick, 15000);
  let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(renderAll, 200); });
  renderAll(); // affichage immédiat (astronomie) avant l'arrivée des données
  refreshAll(false).finally(() => setInterval(() => refreshAll(false), CONFIG.refreshMs));
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
