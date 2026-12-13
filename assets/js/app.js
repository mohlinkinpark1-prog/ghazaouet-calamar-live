/* ============================================================
   GHAZAOUET CALAMAR LIVE v5 — Application « Échosondeur »
   Données réelles : Open-Meteo → MET Norway → NOAA GFS ; mer : Open-Meteo
   Marine ; eau de secours : satellite NOAA Coral Reef Watch.
   Moteur : GCLEngine.potential (potentiel du soir) + activityAt (maintenant).
   Toutes les heures et dates sont celles du port (UTC+1).
   ============================================================ */
'use strict';

const CONFIG = { lat: 35.096, lon: -1.860, tz: 'Africa/Algiers', refreshMs: 10 * 60 * 1000 };
/* Points de pêche de la wilaya de Tlemcen (positions approximatives : carte
   schématique, météo interpolée par Open-Meteo sur une grille de ~10 km).
   Le point actif fournit les coordonnées météo/marine et astronomiques. */
const POINTS = [
  { id: 'ghazaouet', short: 'Ghazaouet', name: 'Port de Ghazaouet', top: 'GHAZAOUET · الغزوات',
    lat: 35.096, lon: -1.860, rank: 1, stars: 3,
    tag: 'Digue & jetée éclairées · 30–80 m en barque',
    note: 'Le plus complet : lamparo à pied sur la jetée ouest, accès barque aux fonds de 30–80 m.' },
  { id: 'honaine', short: 'Honaïne', name: 'Baie de Honaïne', top: 'HONAÏNE · هنين',
    lat: 35.1783, lon: -1.6534, rank: 2, stars: 3,
    tag: 'Baie abritée · fonds sableux 15–40 m',
    note: 'Abritée de la houle d’ouest, eau claire sur sable : très bonne en barque ou du bord par mer calme.' },
  { id: 'large', short: 'Large', name: 'Large de Ghazaouet', top: 'LARGE DU PORT · 30–80 M',
    lat: 35.15, lon: -1.95, rank: 3, stars: 2,
    tag: 'Cassure 30 → 80 m · dérive sur chasses',
    note: 'Le secteur des gros sujets d’automne–hiver, en barque, dérive lente la nuit.' },
  { id: 'marsa', short: 'Marsa', name: 'Marsa Ben M’Hidi', top: 'MARSA BEN M’HIDI · مرسى بن مهيدي',
    lat: 35.0818, lon: -2.2044, rank: 4, stars: 2,
    tag: 'Frontière ouest · spot historique',
    note: 'Secteur historique près de la frontière : vérifiez les zones autorisées et la réglementation locale.' },
];
const PT = () => POINTS.find(p => p.id === state.point) || POINTS[0];
const Q = () => `latitude=${PT().lat}&longitude=${PT().lon}&timezone=Africa%2FAlgiers`;
const METEO_URL = days => `https://api.open-meteo.com/v1/forecast?${Q()}`
  + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover'
  + '&hourly=temperature_2m,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,weather_code,precipitation'
  + '&daily=weather_code,sunrise,sunset'
  + `&past_days=3&forecast_days=${days}`;
const MARINE_URL = days => `https://marine-api.open-meteo.com/v1/marine?${Q()}`
  + '&current=wave_height,wave_direction,wave_period,swell_wave_height,sea_surface_temperature'
  + '&hourly=wave_height,sea_surface_temperature&daily=wave_height_max'
  + `&past_days=1&forecast_days=${days}`;
const PACIOOS = 'https://pae-paha.pacioos.hawaii.edu/erddap/griddap';
/* Point GFS en mer (35,5° N 2,0° O, mer d'Alboran) : l'ancien point (35,0° N) était à terre. */
const GFS_POINT = '[(35.5)][(358.0)]';
const WINDOW_MIN = 210; // fenêtre de pêche : coucher → +3 h 30

const E = GCLEngine;
const FACTORS = [
  { k: 'dark', name: 'Obscurité' }, { k: 'wave', name: 'Houle' }, { k: 'wind', name: 'Vent' },
  { k: 'season', name: 'Saison' }, { k: 'water', name: 'Eau' }, { k: 'pres', name: 'Pression' }, { k: 'rain', name: 'Pluie 48 h' },
];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MONTHS_S = ['JAN', 'FÉV', 'MAR', 'AVR', 'MAI', 'JUN', 'JUL', 'AOÛ', 'SEP', 'OCT', 'NOV', 'DÉC'];
const WMO = {
  0: 'Ciel dégagé', 1: 'Plutôt dégagé', 2: 'Partiellement nuageux', 3: 'Couvert', 45: 'Brouillard', 48: 'Brouillard givrant',
  51: 'Bruine légère', 53: 'Bruine', 55: 'Bruine forte', 61: 'Pluie faible', 63: 'Pluie', 65: 'Forte pluie',
  80: 'Averses', 81: 'Averses', 82: 'Averses violentes', 95: 'Orage', 96: 'Orage + grêle', 99: 'Orage violent',
};
const PHASE_TXT = {
  jour: { badge: 'JOUR', title: 'Repos et ponte près du fond', text: 'Le jour, les calamars restent dans une petite zone près du fond, là où ils fixent leurs œufs (télémétrie Majorque). Peu de touches : c’est le moment de préparer et de repérer.' },
  crepuscule: { badge: 'CRÉPUSCULE', title: 'La montée du soir — créneau roi', text: 'Au coucher, le calamar quitte ses zones de ponte et part chasser : c’est autour du coucher que les captures se concentrent le plus nettement (Majorque, ICES 2012). Il est encore près du fond, puis remonte à mesure que la lumière baisse.' },
  nuit: { badge: 'NUIT', title: 'Chasse nocturne, déplacements larges', text: 'La nuit, les calamars couvrent une zone bien plus large et suivent leurs proies. La lumière décide de leur profondeur : nuit noire = haut dans la colonne, lune = plus profond.' },
  aube: { badge: 'AUBE', title: 'Dernier passage avant la redescente', text: 'À l’aube, une seconde fenêtre plus courte : les calamars regagnent le fond. Pêchez près du fond, animation lente.' },
};
const LEVEL_TXT = { 'jour': 'Jour', 'crepuscule': 'Crépuscule', 'clair-de-lune': 'Clair de lune', 'penombre': 'Pénombre', 'nuit-noire': 'Nuit noire' };
const THEMES = ['sonar', 'jour', 'rouge'];
const THEME_META = { sonar: '#020805', jour: '#EDF2EE', rouge: '#000000' };
const THEME_NAME = { sonar: 'sonar (nuit)', jour: 'jour', rouge: 'vision nocturne rouge' };

const state = {
  point: 'ghazaouet', loading: false,
  map: null, tileLayer: null, mapMarkers: {}, locLayer: null,
  wx: null, sea: null, sstObs: null, lastUpdate: null, stale: false,
  poste: 'digue', theme: 'sonar', unit: 'kmh', selected: null, calCursor: null,
};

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
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r1 = v => v == null ? '—' : (Math.round(v * 10) / 10).toString().replace('.', ',');
const compass = deg => deg == null ? '' : ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(deg / 45) % 8];
const fmtLux = l => l == null ? '—' : l >= 100 ? `${Math.round(l).toLocaleString('fr-FR')} lx` : `${l.toLocaleString('fr-FR', { maximumSignificantDigits: 2 })} lx`;
const fmtWind = k => k == null ? '—' : state.unit === 'kts' ? `${Math.round(k / 1.852)} nds` : `${Math.round(k)} km/h`;
const kv = (label, val, sub = '') => `<div class="kv"><span class="lbl">${label}</span><strong>${val}</strong>${sub ? `<small>${sub}</small>` : ''}</div>`;
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* quota ou privé */ } },
};

/* ─────────── Données réelles, multi-sources ───────────
   Format interne : { src, hasGust, current:{…}, series:{ t:[ms], champ:[…] }, rain:{ start:[ms], end:[ms], mm:[…] }, daily:{clé:{…}} } */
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
async function fetchFirst(urls, ms) {
  let last;
  for (const u of urls) { try { return await fetchJSON(u, ms); } catch (e) { last = e; } }
  throw last;
}
async function wxOpenMeteo() {
  const j = await fetchFirst([METEO_URL(16), METEO_URL(7)]);
  if (!j?.current || !j?.hourly?.time) throw new Error('Open-Meteo incomplet');
  const h = j.hourly, c = j.current, d = j.daily, daily = {};
  d?.time?.forEach((k, i) => { daily[k] = { sunrise: parseLocal(d.sunrise[i]).getTime(), sunset: parseLocal(d.sunset[i]).getTime(), code: d.weather_code?.[i] }; });
  const t = h.time.map(x => parseLocal(x).getTime());
  return {
    src: 'Open-Meteo (ECMWF/ICON)', hasGust: true,
    current: { wind: c.wind_speed_10m, gust: c.wind_gusts_10m, windDir: c.wind_direction_10m, pressure: c.pressure_msl,
      cloud: c.cloud_cover, code: c.weather_code, temp: c.temperature_2m, feels: c.apparent_temperature, rh: c.relative_humidity_2m },
    series: { t, wind: h.wind_speed_10m, gust: h.wind_gusts_10m, windDir: h.wind_direction_10m, pressure: h.pressure_msl,
      cloud: h.cloud_cover, code: h.weather_code, temp: h.temperature_2m },
    // Open-Meteo : précipitation horaire = cumul de l'heure PRÉCÉDENTE.
    rain: { start: t.map(x => x - 3600e3), end: t, mm: h.precipitation },
    daily,
  };
}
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
  const t = ts.map(x => Date.parse(x.time));
  const gust = pick('wind_speed_of_gust').map(kmh);
  const sym = ts.map(x => (x.data.next_1_hours || x.data.next_6_hours)?.summary?.symbol_code || null);
  const rain = { start: [], end: [], mm: [] };
  ts.forEach((x, i) => {
    const p1 = x.data.next_1_hours?.details?.precipitation_amount, p6 = x.data.next_6_hours?.details?.precipitation_amount;
    const next = t[i + 1];
    if (p1 != null && (next == null || next - t[i] <= 3600e3)) { rain.start.push(t[i]); rain.end.push(t[i] + 3600e3); rain.mm.push(p1); }
    else if (p6 != null && (next == null || next - t[i] >= 6 * 3600e3)) { rain.start.push(t[i]); rain.end.push(t[i] + 6 * 3600e3); rain.mm.push(p6); }
  });
  const series = { t, wind: pick('wind_speed').map(kmh), gust, windDir: pick('wind_from_direction'),
    pressure: pick('air_pressure_at_sea_level'), cloud: pick('cloud_area_fraction'), code: sym.map(metCode), temp: pick('air_temperature') };
  const d0 = ts[0].data.instant.details;
  return {
    src: 'MET Norway', hasGust: gust.some(g => g != null),
    current: { wind: kmh(d0.wind_speed), gust: kmh(d0.wind_speed_of_gust), windDir: d0.wind_from_direction,
      pressure: d0.air_pressure_at_sea_level, cloud: d0.cloud_area_fraction, code: series.code[0], temp: d0.air_temperature, rh: d0.relative_humidity },
    series, rain, daily: {},
  };
}
async function wxGFS() {
  const t0 = new Date(Date.now() - 76 * 3600e3).toISOString().slice(0, 13) + ':00:00Z';
  const vars = ['ugrd10m', 'vgrd10m', 'prmslmsl', 'tmp2m', 'pratesfc'];
  const url = range => encErddap(`${PACIOOS}/ncep_global.json?${vars.map(v => `${v}[${range}]${GFS_POINT}`).join(',')}`);
  let j;
  try { j = await fetchJSON(url(`(${t0}):1:(last)`), 25000); } catch { j = await fetchJSON(url('last-64:1:last'), 25000); }
  const rows = j?.table?.rows;
  if (!rows?.length) throw new Error('GFS vide');
  const t = rows.map(r => Date.parse(r[0]));
  const step = t.length > 1 ? t[1] - t[0] : 3 * 3600e3;
  const series = {
    t, wind: rows.map(r => r[3] == null ? null : Math.hypot(r[3], r[4]) * 3.6),
    windDir: rows.map(r => r[3] == null ? null : (Math.atan2(-r[3], -r[4]) * 180 / Math.PI + 360) % 360),
    pressure: rows.map(r => r[5] == null ? null : r[5] / 100), temp: rows.map(r => r[6] == null ? null : r[6] - 273.15),
  };
  // pratesfc en kg/m²/s = mm/s, taux moyen sur le pas de temps.
  const rain = { start: t.map(x => x - step), end: t, mm: rows.map(r => r[7] == null ? null : r[7] * step / 1000) };
  const now = Date.now(), at = f => seriesValue(series, f, now);
  return { src: 'NOAA GFS (PacIOOS)', hasGust: false, current: { wind: at('wind'), windDir: at('windDir'), pressure: at('pressure'), temp: at('temp') }, series, rain, daily: {} };
}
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
async function sstSatellite() {
  const j = await fetchJSON(encErddap(`${PACIOOS}/dhw_5km.json?CRW_SST[(last)][(35.175)][(-1.875)]`), 25000);
  const r = j?.table?.rows?.[0];
  if (!r || r[3] == null) throw new Error('SST satellite vide');
  return { src: 'Satellite NOAA Coral Reef Watch', value: r[3], date: Date.parse(r[0]) };
}
/* Valeur d'une série : interpolation entre deux points réels (écart ≤ 6 h),
   sinon point réel à ≤ 90 min, sinon null. Jamais d'extrapolation. */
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
  if (field === 'code') return Math.max(a, b);
  if (field === 'windDir') { const d = ((b - a + 540) % 360) - 180; return (a + d * (t - ta) / (tb - ta) + 360) % 360; }
  return a + (b - a) * (t - ta) / (tb - ta);
}
const wxVal = (f, t) => seriesValue(state.wx?.series, f, t.getTime());
const seaVal = (f, t) => seriesValue(state.sea?.series, f, t.getTime());

/* Pluie cumulée sur 48 h jusqu'à t : uniquement si la fenêtre entière est couverte. */
function rain48(t) {
  const r = state.wx?.rain; if (!r?.end?.length) return null;
  const t1 = t.getTime(), t0 = t1 - 48 * 3600e3;
  let sum = 0, covStart = Infinity, covEnd = -Infinity;
  for (let i = 0; i < r.end.length; i++) {
    if (r.end[i] <= t0 || r.start[i] >= t1 || r.mm[i] == null) continue;
    const frac = (Math.min(r.end[i], t1) - Math.max(r.start[i], t0)) / (r.end[i] - r.start[i]);
    sum += r.mm[i] * frac;
    covStart = Math.min(covStart, r.start[i]); covEnd = Math.max(covEnd, r.end[i]);
  }
  return covStart <= t0 + 3600e3 && covEnd >= t1 - 3600e3 ? sum : null;
}
/* Écart de pression à la moyenne des 72 h précédentes (≥ 60 h couvertes). */
function pressureAnom(t) {
  const s = state.wx?.series; if (!s?.pressure) return null;
  const t1 = t.getTime(), t0 = t1 - 72 * 3600e3;
  const vals = []; let first = Infinity;
  s.t.forEach((x, i) => { if (x >= t0 && x <= t1 && s.pressure[i] != null) { vals.push(s.pressure[i]); first = Math.min(first, x); } });
  const p = wxVal('pressure', t);
  if (p == null || vals.length < 8 || first > t1 - 60 * 3600e3) return null;
  return p - vals.reduce((a, b) => a + b, 0) / vals.length;
}
function pressureTrend(t, pNow) {
  const past = wxVal('pressure', new Date(t.getTime() - 3 * 3600e3));
  const p = pNow ?? wxVal('pressure', t);
  if (p == null) return null;
  if (past != null) return p - past;
  const next = wxVal('pressure', new Date(t.getTime() + 3 * 3600e3));
  return next != null ? next - p : null;
}

const cacheKey = () => 'gcl-cache-v5:' + state.point;
function readCache() { return store.get(cacheKey(), null); }
async function loadData(force = false) {
  const pointId = state.point;
  const c = readCache();
  if (!force && c && Date.now() - c.ts < CONFIG.refreshMs && (c.wx || c.sea)) {
    Object.assign(state, { wx: c.wx, sea: c.sea, sstObs: c.sstObs, lastUpdate: c.ts, stale: false }); return;
  }
  const tryChain = async fns => {
    const errs = [];
    for (const f of fns) { try { return await f(); } catch (e) { errs.push(`${f.name}: ${e.message || e}`); } }
    console.warn('Sources injoignables :', errs.join(' | ')); return null;
  };
  const [wx, sea] = await Promise.all([tryChain([wxOpenMeteo, wxMetNorway, wxGFS]), tryChain([seaOpenMeteo])]);
  const sstObs = sea?.current?.sst != null ? null : await tryChain([sstSatellite]);
  if (state.point !== pointId) return; // secteur changé pendant le chargement : on ignore
  const fresh = Date.now();
  if (wx || sea || sstObs) {
    // Une source tombée ne fait pas perdre les dernières données réelles reçues (≤ 24 h).
    const keep = (n, o) => n || (c && fresh - c.ts < 24 * 3600e3 ? o : null) || null;
    const next = { wx: keep(wx, c?.wx), sea: keep(sea, c?.sea), sstObs: sstObs || (sea ? null : keep(null, c?.sstObs)) };
    const usedOld = (!wx && next.wx) || (!sea && next.sea);
    Object.assign(state, next, { lastUpdate: fresh, stale: false, partialStale: usedOld ? c.ts : null });
    store.set(cacheKey(), { ts: fresh, wx: wx || next.wx, sea: sea || next.sea, sstObs: next.sstObs });
  } else if (c && fresh - c.ts < 24 * 3600e3) {
    Object.assign(state, { wx: c.wx, sea: c.sea, sstObs: c.sstObs, lastUpdate: c.ts, stale: true });
  } else {
    Object.assign(state, { wx: null, sea: null, sstObs: null, lastUpdate: null, stale: false });
  }
}
function renderDataStatus() {
  const parts = [];
  if (state.stale) parts.push(`Hors connexion : dernières données réelles reçues à ${fmtTime(new Date(state.lastUpdate))}.`);
  if (state.partialStale) parts.push(`Une source ne répond plus : ses dernières données réelles (${fmtTime(new Date(state.partialStale))}) sont réutilisées.`);
  if (!state.wx) parts.push('Météo indisponible : vent, pression, pluie et nuages deviennent des fourchettes.');
  else if (!state.wx.src.startsWith('Open-Meteo')) parts.push(`Open-Meteo injoignable : météo fournie par ${state.wx.src}.`);
  if (state.wx && !state.wx.hasGust) parts.push('Rafales non fournies par cette source : la vérification « rafales » de sécurité est inactive.');
  if (!state.sea) parts.push('Houle indisponible (Open-Meteo Marine injoignable) : fourchette, aucune valeur inventée.');
  if (!state.sea && state.sstObs) parts.push(`Eau : mesure satellite du ${fmtDate(new Date(state.sstObs.date), { day: 'numeric', month: 'long' })}.`);
  if (!state.wx && !state.sea && !state.sstObs && location.protocol === 'file:') parts.push('Si la page est ouverte dans un aperçu, ouvrez-la dans Chrome, Edge ou Firefox.');
  $('#dataStatus').classList.toggle('is-hidden', !parts.length);
  $('#dataStatusText').textContent = parts.join(' ');
}
const sourcesLine = () => 'Sources : ' + [state.wx?.src, state.sea?.src, !state.sea?.current?.sst && state.sstObs ? state.sstObs.src : null, 'astronomie calculée'].filter(Boolean).join(' · ');

/* ─────────── Soleil ─────────── */
function sunTimes(key) {
  const d = state.wx?.daily?.[key];
  if (d) return { sunrise: new Date(d.sunrise), sunset: new Date(d.sunset) };
  const sd = Astro.sunDay(fromKey(key), CONFIG.lat, CONFIG.lon);
  return { sunrise: sd.events.find(e => e.dir === 'rise')?.time || null, sunset: sd.events.find(e => e.dir === 'set')?.time || null };
}
function luxAt(t, cloudOverride) {
  const ph = Astro.phaseInfo(t);
  const cloud = cloudOverride !== undefined ? cloudOverride : wxVal('cloud', t);
  return { lux: E.ambientLux({ sunAlt: Astro.sunAlt(t, CONFIG.lat, CONFIG.lon), moonAlt: Astro.moonAlt(t, CONFIG.lat, CONFIG.lon), elong: ph.elong, cloud }), cloud, phase: ph };
}
function nextMoonrise(t) {
  for (const off of [0, 1]) {
    const r = Astro.moonDay(new Date(t.getTime() + off * 86400e3), CONFIG.lat, CONFIG.lon).events.find(e => e.dir === 'rise' && e.time > t);
    if (r) return r.time;
  }
  return null;
}

/* ─────────── Contexte d'une soirée → potentiel ─────────── */
function eveningCtx(key, poste = state.poste) {
  const st = sunTimes(key);
  const ss = st.sunset || new Date(fromKey(key).getTime() + 18 * 3600e3);
  const end = new Date(ss.getTime() + WINDOW_MIN * 60000);
  // Obscurité : nuit de pêche après le crépuscule (coucher +75 → +210 min).
  const logs = [], logsClear = [], logsOvercast = [];
  let cloudKnown = true;
  for (let m = 75; m <= WINDOW_MIN; m += 15) {
    const t = new Date(ss.getTime() + m * 60000), l = luxAt(t);
    if (l.cloud == null) cloudKnown = false;
    logs.push(Math.log10(l.lux));
    logsClear.push(Math.log10(luxAt(t, 0).lux)); logsOvercast.push(Math.log10(luxAt(t, 100).lux));
  }
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  // Mer et vent : valeur la plus défavorable sur la fenêtre (prudence).
  const maxOf = f => {
    const v = [];
    for (let m = 0; m <= WINDOW_MIN; m += 30) { const t = new Date(ss.getTime() + m * 60000); const x = f(t); if (x != null) v.push(x); }
    return v.length >= 4 ? Math.max(...v) : null;
  };
  const ref = new Date(ss.getTime() + 60 * 60000);
  let sst = seaVal('sst', ref), sstSrc = sst != null ? 'prévision' : null;
  if (sst == null && state.sstObs && Math.abs(ref - state.sstObs.date) < 4 * 86400e3) { sst = state.sstObs.value; sstSrc = 'satellite'; }
  const ctx = {
    key, poste, sunset: ss, sunrise: st.sunrise, end,
    meanLog10Lux: cloudKnown ? mean(logs) : null,
    meanLog10LuxRange: cloudKnown ? null : [mean(logsClear), mean(logsOvercast)],
    wave: maxOf(t => seaVal('wave', t)), wind: maxOf(t => wxVal('wind', t)),
    gust: state.wx?.hasGust ? maxOf(t => wxVal('gust', t)) : null,
    stormCode: maxOf(t => wxVal('code', t)),
    windDir: wxVal('windDir', ref), cloud: wxVal('cloud', ref),
    sst, sstSrc, month: E.siteMonth(ss),
    dp: pressureTrend(ref), anom: pressureAnom(ref), pressure: wxVal('pressure', ref),
    rain48: rain48(ss),
    phase: Astro.phaseInfo(ref), moonrise: nextMoonrise(new Date(ss.getTime() - 6 * 3600e3)),
  };
  ctx.pot = E.potential(ctx);
  const horizon = Math.max(0, (ss.getTime() - Date.now()) / 86400e3);
  ctx.reliab = E.reliability(horizon, ctx.pot.missing);
  ctx.hasWeather = ctx.wind != null || ctx.wave != null;
  const mid = luxAt(new Date(ss.getTime() + 120 * 60000));
  ctx.level = E.lightLevel(mid.lux);
  return ctx;
}
function tonightKey(now) {
  const today = dayKey(now), st = sunTimes(today);
  return st.sunset && now.getTime() > st.sunset.getTime() + WINDOW_MIN * 60000 ? dayKey(new Date(now.getTime() + 86400e3)) : today;
}

/* ─────────── Contexte de l'instant (comportement) ─────────── */
function liveCtx(now) {
  const key = dayKey(now), st = sunTimes(key), cur = state.wx?.current, sc = state.sea?.current;
  const sa = Astro.sunAlt(now, CONFIG.lat, CONFIG.lon), sa2 = Astro.sunAlt(new Date(now.getTime() + 600000), CONFIG.lat, CONFIG.lon);
  const ph = Astro.phaseInfo(now), ma = Astro.moonAlt(now, CONFIG.lat, CONFIG.lon);
  const cloud = cur?.cloud ?? wxVal('cloud', now);
  const lux = E.ambientLux({ sunAlt: sa, moonAlt: ma, elong: ph.elong, cloud });
  const behavior = E.behaviorPhase(sa, sa2 > sa);
  const level = E.lightLevel(lux);
  let sst = sc?.sst ?? seaVal('sst', now), sstSrc = sst != null ? 'mesure' : null;
  if (sst == null && state.sstObs) { sst = state.sstObs.value; sstSrc = 'satellite'; }
  const pressure = cur?.pressure ?? wxVal('pressure', now);
  return {
    t: now, key, sunrise: st.sunrise, sunset: st.sunset, sunAlt: sa, moonAlt: ma, phase: ph, cloud, lux, level, behavior,
    adviceLevel: state.poste === 'lampe' && behavior !== 'jour' ? 'lampe'
      : (behavior === 'crepuscule' || behavior === 'aube') && level === 'jour' ? 'crepuscule' : level,
    activity: st.sunrise && st.sunset ? E.activityAt(E.siteMinutes(now), { sunrise: E.siteMinutes(st.sunrise), sunset: E.siteMinutes(st.sunset) }) : null,
    wind: cur?.wind ?? wxVal('wind', now), gust: cur?.gust ?? (state.wx?.hasGust ? wxVal('gust', now) : null), windDir: cur?.windDir ?? wxVal('windDir', now),
    wave: sc?.wave ?? seaVal('wave', now), period: sc?.period, sst, sstSrc, pressure, dp: pressureTrend(now, pressure),
    code: cur?.code ?? wxVal('code', now), temp: cur?.temp ?? wxVal('temp', now), feels: cur?.feels, rh: cur?.rh, rain48: rain48(now),
  };
}
/* Profondeur estimée selon le poste. */
function depthFor(lux, behavior, sunAlt, poste = state.poste) {
  const bottom = E.POSTES[poste].bottom;
  if (poste === 'lampe' && sunAlt < -6) return { z: 5, band: [0, 10], label: '0–10 m', sub: 'bordure du cône de lumière' };
  if (behavior === 'jour') return { z: bottom - 2, band: [Math.max(0, bottom - 5), bottom], label: `fond ~${bottom} m`, sub: 'près des zones de ponte' };
  const z = E.isoluneDepth(lux, { bottom });
  const lo = Math.max(0, Math.round(z - 4)), hi = Math.min(bottom, Math.round(z + 4));
  if (z >= bottom - 1) return { z, band: [Math.max(0, bottom - 5), bottom], label: `fond ~${bottom} m`, sub: 'remonte quand la lumière baisse' };
  return { z, band: z < 3 ? [0, 6] : [lo, hi], label: z < 3 ? '0–6 m' : `${lo}–${hi} m`, sub: z < 3 ? 'haut dans la colonne' : 'couche de pénombre' };
}

/* ─────────── Échogramme estimé de la soirée ─────────── */
function drawEcho(ev, now) {
  const cv = $('#echo'); if (!cv) return;
  const dpr = window.devicePixelRatio || 1, W = Math.max(300, cv.clientWidth || 600), H = 210;
  cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  const poste = state.poste, bottom = E.POSTES[poste].bottom;
  const L = 36, R = W - 6, T = 26, B = H - 22;
  const t0 = ev.sunset.getTime() - 60 * 60000, t1 = ev.sunset.getTime() + 330 * 60000;
  const xOf = t => L + (t - t0) / (t1 - t0) * (R - L), yOf = z => T + z / bottom * (B - T);
  const echo = css('--echo'), muted = css('--muted'), strong = css('--strong'), warm = css('--warm');
  const st = { sunrise: E.siteMinutes(ev.sunrise || new Date(t0)), sunset: E.siteMinutes(ev.sunset) };
  const cols = Math.min(180, Math.floor((R - L) / 3));
  for (let i = 0; i < cols; i++) {
    const ta = t0 + (t1 - t0) * i / cols, tm = ta + (t1 - t0) / cols / 2, d = new Date(tm);
    const x0 = Math.round(L + (R - L) * i / cols), x1 = Math.max(x0 + 1, Math.round(L + (R - L) * (i + 1) / cols)); // sans recouvrement
    const l = luxAt(d), sa = Astro.sunAlt(d, CONFIG.lat, CONFIG.lon);
    // Lumière dans l'eau : E(z) = E0·e^(−0,10 z), dessinée en dégradé vertical discret.
    const g = ctx.createLinearGradient(0, T, 0, B);
    for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      const lz = l.lux * Math.exp(-0.10 * f * bottom);
      g.addColorStop(f, `rgba(${echo},${(clamp((Math.log10(Math.max(lz, 1e-5)) + 4.5) / 9, 0, 1) * 0.16).toFixed(3)})`);
    }
    ctx.fillStyle = g; ctx.fillRect(x0, T, x1 - x0, B - T);
    // Couche estimée du calamar : intensité = activité.
    const dep = depthFor(l.lux, E.behaviorPhase(sa, false), sa, poste);
    const act = E.activityAt(E.siteMinutes(d), st);
    const zc = clamp((dep.band[0] + dep.band[1]) / 2, 1.5, bottom - 1.5);
    ctx.fillStyle = `rgba(${echo},${(0.25 + act * 0.75).toFixed(3)})`;
    ctx.fillRect(x0, yOf(zc - 1.6), x1 - x0, Math.max(3, yOf(zc + 1.6) - yOf(zc - 1.6)));
  }
  ctx.fillStyle = css('--seabed'); ctx.fillRect(L, B, R - L, 4);
  ctx.strokeStyle = `rgba(${echo},.18)`; ctx.lineWidth = 1;
  ctx.font = '10px JetBrains Mono, monospace'; ctx.fillStyle = muted; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  const zStep = bottom > 20 ? 10 : 4;
  for (let z = 0; z <= bottom; z += zStep) { const y = yOf(z); ctx.fillText(`${z} m`, L - 4, y); ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(R, y); ctx.stroke(); }
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  for (let h = Math.ceil(t0 / 3600e3) * 3600e3; h <= t1; h += 3600e3) ctx.fillText(fmtTime(new Date(h)), xOf(h), H - 7);
  // Repères, étiquettes sur deux lignes pour ne pas se chevaucher.
  const marks = [[ev.sunset.getTime(), 'COUCHER', warm, [3, 3]], ev.moonrise ? [ev.moonrise.getTime(), 'LUNE ↑', strong, [2, 4]] : null, [now.getTime(), 'MAINTENANT', strong, []]]
    .filter(m => m && m[0] >= t0 && m[0] <= t1).sort((a, b) => a[0] - b[0]);
  let lastX = -1e9, row = 0;
  ctx.font = '600 10px JetBrains Mono, monospace'; ctx.textAlign = 'left';
  for (const [t, label, color, dash] of marks) {
    const x = xOf(t);
    row = x - lastX < 78 ? (row + 1) % 2 : 0; lastX = x;
    ctx.strokeStyle = color; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(x, T - 2); ctx.lineTo(x, B); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = color; ctx.fillText(label, Math.min(x + 3, R - 72), 10 + row * 11);
  }
}

/* ─────────── Rendu « Ce soir » ─────────── */
function factorWhy(k, c) {
  const p = c.pot.parts, rg = c.pot.ranges;
  switch (k) {
    case 'dark': {
      const mr = c.moonrise && c.moonrise < c.end ? `lune levée à ${fmtTime(c.moonrise)}` : 'lune sous l’horizon pendant la fenêtre';
      return rg.dark ? `Nuages inconnus : entre ciel clair et couvert. ${c.phase.name}, ${mr}.` : `${c.phase.name} (${Math.round(c.phase.illum * 100)} %), ${mr}${c.cloud != null ? `, nuages ${Math.round(c.cloud)} %` : ''}.`;
    }
    case 'wave': return c.wave == null ? 'Houle non disponible : fourchette.' : `Houle max ${r1(c.wave)} m sur la fenêtre (${E.POSTES[c.poste].label.toLowerCase()}).`;
    case 'wind': return c.wind == null ? 'Vent non disponible : fourchette.' : `Vent max ${fmtWind(c.wind)} ${compass(c.windDir)}${c.gust != null ? `, rafales ${fmtWind(c.gust)}` : ''}.`;
    case 'season': return `${MONTHS[c.month]} — a priori Majorque, à vérifier avec votre carnet.`;
    case 'water': return c.sst == null ? 'Température de l’eau non disponible : fourchette.' : `${r1(c.sst)} °C${c.sstSrc === 'satellite' ? ' (satellite)' : ''} · normale ${MONTHS[c.month]} ${r1(E.SST_NORMAL[c.month])} °C.`;
    case 'pres': return p.pres == null ? 'Pression non disponible : fourchette.' : `${c.pressure != null ? Math.round(c.pressure) + ' hPa' : ''}${c.dp != null ? ` · ${c.dp >= 0 ? '+' : ''}${r1(c.dp)} hPa/3 h` : ''}${c.anom != null ? ` · ${c.anom >= 0 ? '+' : ''}${r1(c.anom)} vs 3 j` : ''}.`;
    case 'rain': return c.rain48 == null ? 'Cumul 48 h non disponible (source sans historique) : fourchette.' : `${r1(c.rain48)} mm sur 48 h${c.rain48 >= 10 ? ' : eau probablement trouble près du port' : ''}.`;
  }
  return '';
}
function renderFactors(c) {
  $('#factors').innerHTML = FACTORS.map(f => {
    const v = c.pot.parts[f.k], m = E.MAX[f.k], rg = c.pot.ranges[f.k];
    const val = v != null ? `${r1(v)} / ${m}` : rg ? `${Math.round(rg[0])}–${Math.round(rg[1])} / ${m}` : `? / ${m}`;
    const fill = v != null ? v / m : rg ? rg[0] / m : 0, rangeEnd = v != null ? fill : rg ? rg[1] / m : 1;
    return `<li class="factor ${v == null && !rg ? 'is-off' : ''}"><span class="factor-name">${f.name}</span><span class="factor-val">${val}</span>
      <div class="factor-track"><div class="factor-fill" style="width:${fill * 100}%"></div>${rangeEnd > fill ? `<div class="factor-range" style="left:${fill * 100}%;width:${(rangeEnd - fill) * 100}%"></div>` : ''}</div>
      <span class="factor-why">${esc(factorWhy(f.k, c))}</span></li>`;
  }).join('');
}
function scoreLabel(pot) {
  return pot.value != null ? String(pot.value) : `${pot.lo}–${pot.hi}`;
}
function verdictText(c) {
  const pot = c.pot, r = E.ratingOf(pot.lo);
  if (pot.safety.danger) return `Sortie déconseillée depuis ${E.POSTES[c.poste].label.toLowerCase()} : ${pot.safety.reasons.join(', ')}. Le potentiel ne compte pas quand la mer décide.`;
  const known = FACTORS.filter(f => pot.parts[f.k] != null).map(f => ({ f, q: pot.parts[f.k] / E.MAX[f.k] }));
  const best = [...known].sort((a, b) => b.q - a.q)[0], worst = [...known].sort((a, b) => a.q - b.q)[0];
  const val = pot.value != null ? `${pot.value}/100` : `entre ${pot.lo} et ${pot.hi}/100 (données manquantes)`;
  let s = `Potentiel ${pot.value != null ? r.label.toLowerCase() : 'incertain'} : ${val}, fiabilité ${c.reliab}.`;
  if (best) s += ` Point fort : ${best.f.name.toLowerCase()}.`;
  if (worst && worst !== best && worst.q < 0.7) s += ` Point faible : ${worst.f.name.toLowerCase()}.`;
  return s;
}
function renderReco(c, live) {
  const out = [];
  if (c.pot.safety.danger) out.push({ cls: 'is-warn', ic: 'i-alert', h: `<strong>Sécurité (${E.POSTES[c.poste].label})</strong> — ${c.pot.safety.reasons.join(', ')}.` });
  const dtSun = (live.t - c.sunset) / 60000;
  if (dtSun > -150 && dtSun < 30) out.push({ cls: 'is-gold', ic: 'i-sunset', h: `<strong>Coucher ${fmtTime(c.sunset)}</strong> — à poste 15 min avant ; les touches se resserrent autour du coucher (Majorque 2012).` });
  if (c.moonrise && c.moonrise > c.sunset && c.moonrise < c.end) out.push({ cls: 'is-gold', ic: 'i-moon', h: `<strong>Lune levée à ${fmtTime(c.moonrise)}</strong> — profitez de la nuit noire avant ; ensuite les calamars descendent.` });
  else if (c.phase.illum > 0.85 && !(c.moonrise && c.moonrise > c.end)) out.push({ cls: '', ic: 'i-moon', h: '<strong>Pleine lune dans le ciel</strong> — bancs plus dispersés et plus profonds : turlutte sombre, près du fond.' });
  if (c.windDir != null && c.wind != null && c.wind > 12) {
    const onshore = c.windDir >= 270 || c.windDir <= 45;
    out.push({ cls: onshore ? 'is-warn' : 'is-sea', ic: 'i-wind', h: onshore ? `<strong>Vent de ${compass(c.windDir)}</strong> — de mer sur Ghazaouet (ouverture NO) : clapot sur la jetée extérieure, préférez l’intérieur du port.` : `<strong>Vent de ${compass(c.windDir)}</strong> — vent de terre : mer plus plate le long des digues.` });
  }
  if (c.rain48 != null && c.rain48 >= 10) out.push({ cls: 'is-warn', ic: 'i-rain', h: `<strong>${r1(c.rain48)} mm de pluie en 48 h</strong> — eau trouble et dessalée près du port : éloignez-vous des sorties d’oued, visez l’extérieur.` });
  if (c.dp != null && c.dp < -0.7) out.push({ cls: 'is-sea', ic: 'i-gauge', h: `<strong>Pression en baisse</strong> (${r1(c.dp)} hPa/3 h) — associée à de meilleures captures (Majorque 2012).` });
  if (c.sst != null && c.sst - E.SST_NORMAL[c.month] > 2) out.push({ cls: '', ic: 'i-thermo', h: `<strong>Eau à ${r1(c.sst)} °C</strong>, nettement au-dessus de la normale : cherchez plus profond.` });
  if (!state.wx?.hasGust && state.wx) out.push({ cls: 'is-warn', ic: 'i-alert', h: '<strong>Rafales inconnues</strong> avec la source actuelle : vérifiez le bulletin Météo-Algérie avant de sortir.' });
  $('#reco').innerHTML = out.slice(0, 6).map(o => `<li class="${o.cls}"><svg class="ic"><use href="#${o.ic}"/></svg><span>${o.h}</span></li>`).join('');
}
function renderTonight(now, live) {
  const key = tonightKey(now), ev = eveningCtx(key);
  const isToday = key === dayKey(now);
  $('#heroKicker').textContent = `${isToday ? 'CE SOIR' : 'DEMAIN SOIR'} · ${fmtDate(ev.sunset, { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase()}`;
  const rel = $('#reliab'); rel.textContent = `fiabilité ${ev.reliab}`; rel.dataset.level = ev.reliab;
  $('#scoreValue').textContent = scoreLabel(ev.pot);
  $('#scoreValue').parentElement.style.fontSize = ev.pot.value == null ? '46px' : '';
  const r = E.ratingOf(ev.pot.lo), lab = $('#scoreRating');
  lab.textContent = ev.pot.safety.danger ? 'Sortie déconseillée' : ev.pot.value != null ? r.label : `${r.label} au minimum`;
  lab.dataset.level = ev.pot.safety.danger ? 'danger' : r.level;
  $('#scoreRange').textContent = ev.pot.value == null ? `manque : ${ev.pot.missing.map(m => FACTORS.find(f => f.k === m)?.name.toLowerCase()).concat(ev.pot.ranges.dark ? ['nuages'] : []).join(', ')}` : '';
  $('#posteLabel').textContent = E.POSTES[state.poste].label.toLowerCase();
  $('#winText').textContent = `${fmtTime(new Date(ev.sunset.getTime() - 15 * 60000))} → ${fmtTime(ev.end)}`;
  $('#winMeta').textContent = `coucher ${fmtTime(ev.sunset)} · pic vers ${fmtTime(new Date(ev.sunset.getTime() + 30 * 60000))}`;
  const act = live.activity == null ? null : Math.round(live.activity * 100);
  $('#actNow').textContent = act == null ? '—' : `${act} %`;
  $('#actBar').style.width = `${act ?? 0}%`;
  $('#actMeta').textContent = `${PHASE_TXT[live.behavior].badge.toLowerCase()} · 100 % = pic du coucher`;
  renderFactors(ev);
  $('#verdict').textContent = verdictText(ev);
  renderReco(ev, live);
  const saf = $('#safety');
  saf.classList.toggle('is-hidden', !ev.pot.safety.danger);
  if (ev.pot.safety.danger) $('#safetyText').textContent = `Sécurité (${E.POSTES[state.poste].label}) : ${ev.pot.safety.reasons.join(', ')} — sortie déconseillée.`;
  $('#sourcesLine').textContent = sourcesLine();
  drawEcho(ev, now);
  return ev;
}

/* ─────────── Rendu « Maintenant » ─────────── */
const LUMI_MIN = -3, LUMI_MAX = 5;
const lumiPos = lx => clamp((Math.log10(Math.max(lx, 1e-3)) - LUMI_MIN) / (LUMI_MAX - LUMI_MIN), 0, 1) * 100;
const LUMI_MARKS = [{ lx: 0.002, t: 'Sans lune' }, { lx: 0.25, t: 'Pleine lune', up: true }, { lx: 3, t: 'Crépuscule' }, { lx: 400, t: 'Coucher', up: true }, { lx: 50000, t: 'Plein jour' }];
function lightSource(c) {
  if (c.sunAlt > 0) return 'soleil';
  if (c.sunAlt > -18) return 'lueur du crépuscule';
  const clouds = c.cloud != null && c.cloud >= 60 ? ', ciel couvert' : '';
  return c.moonAlt > 0 ? `clair de lune${clouds}` : `ciel étoilé, lune sous l’horizon${clouds}`;
}
function lumiCompare(lx) {
  if (lx < 0.25 / 1.5) return `${Math.round(0.25 / lx)} fois plus sombre qu’une nuit de pleine lune.`;
  if (lx <= 0.25 * 1.5) return 'Autant de lumière qu’une nuit de pleine lune.';
  if (lx < 400) return `${Math.round(lx / 0.25)} fois plus clair qu’une nuit de pleine lune.`;
  return 'Lumière du jour : le calamar se tient près du fond.';
}
function renderLive(c) {
  const ph = PHASE_TXT[c.behavior], lamp = c.adviceLevel === 'lampe';
  $('#phaseBadge').textContent = `${ph.badge} · ${lamp ? 'SOUS LAMPE' : LEVEL_TXT[c.level].toUpperCase()}`;
  $('#phaseTitle').textContent = ph.title;
  $('#phaseText').textContent = ph.text;
  $('#lumi').innerHTML = `<div class="lumi-head"><strong>${LEVEL_TXT[c.level]}</strong><span>${lightSource(c).replace(/^./, m => m.toUpperCase())}</span></div>
    <div class="lumi-bar">${LUMI_MARKS.map((m, i) => `<span class="lumi-mark ${m.up ? 'up' : ''} ${i === 0 ? 'first' : ''} ${i === LUMI_MARKS.length - 1 ? 'last' : ''}" style="left:${lumiPos(m.lx)}%">${m.t}</span>`).join('')}
    <i class="lumi-now" style="left:${lumiPos(c.lux)}%"></i></div>
    <p>${lumiCompare(c.lux)} <span class="muted">(${fmtLux(c.lux)}, calculé : soleil, lune, nuages réels — lampes non comprises)</span></p>`;
  const d = depthFor(c.lux, c.behavior, c.sunAlt);
  $('#lightGrid').innerHTML = [
    kv('Profondeur estimée', d.label, d.sub),
    kv('Soleil', `${Math.round(c.sunAlt)}°`, c.sunAlt > 0 ? 'au-dessus de l’horizon' : 'sous l’horizon'),
    kv('Lune', c.moonAlt > 0 ? `${Math.round(c.moonAlt)}° haut.` : 'sous l’horizon', c.moonAlt > 0 ? `${Math.round(c.phase.illum * 100)} % éclairée` : `lever ${fmtTime(nextMoonrise(c.t))} · ${Math.round(c.phase.illum * 100)} %`),
    kv('Nuages', c.cloud != null ? `${Math.round(c.cloud)} %` : '—', c.cloud == null ? 'non disponible' : c.cloud >= 60 ? 'assombrit la nuit' : c.cloud >= 25 ? 'voile partiel' : 'ciel dégagé'),
  ].join('');
  const jig = E.jigAdvice(c.adviceLevel), tech = E.techniqueAdvice({ ...c, level: c.adviceLevel, poste: state.poste });
  $('#jigTitle').textContent = jig.title; $('#jigText').textContent = jig.text;
  $('#techTitle').textContent = tech.title; $('#techText').textContent = tech.text;
  $('#conds').innerHTML = [
    kv('Vent', c.wind != null ? `${fmtWind(c.wind)} ${compass(c.windDir)}` : '—', c.gust != null ? `rafales ${fmtWind(c.gust)}` : 'rafales non disponibles'),
    kv('Houle', c.wave != null ? `${r1(c.wave)} m` : '—', c.period != null ? `période ${r1(c.period)} s` : c.wave == null ? 'non disponible' : ''),
    kv('Eau', c.sst != null ? `${r1(c.sst)} °C` : '—', c.sstSrc === 'satellite' ? 'satellite NOAA' : c.sst != null ? `normale ${r1(E.SST_NORMAL[E.siteMonth(c.t)])} °C` : 'non disponible'),
    kv('Pression', c.pressure != null ? `${Math.round(c.pressure)} hPa` : '—', c.dp != null ? `${c.dp >= 0 ? '+' : ''}${r1(c.dp)} / 3 h` : ''),
    kv('Pluie 48 h', c.rain48 != null ? `${r1(c.rain48)} mm` : '—', c.rain48 == null ? 'sans historique' : c.rain48 >= 10 ? 'eau trouble probable' : 'eau claire probable'),
    kv('Air', c.temp != null ? `${Math.round(c.temp)} °C` : '—', WMO[c.code] || ''),
  ].join('');
}

/* ─────────── Courbe 24 h ─────────── */
function renderNight(now) {
  const cv = $('#nightChart'); if (!cv) return;
  const key = dayKey(now), st = sunTimes(key), t0 = fromKey(key).getTime();
  const dpr = window.devicePixelRatio || 1, W = Math.max(300, cv.clientWidth || 600), H = 220;
  cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  const L = 30, R = W - 34, T = 10, B = H - 24, xOf = m => L + m / 1440 * (R - L);
  const sr = st.sunrise ? E.siteMinutes(st.sunrise) : 450, ss = st.sunset ? E.siteMinutes(st.sunset) : 1080;
  const echo = css('--echo');
  ctx.fillStyle = `rgba(${echo},.06)`; ctx.fillRect(xOf(0), T, xOf(sr) - xOf(0), B - T); ctx.fillRect(xOf(ss), T, xOf(1440) - xOf(ss), B - T);
  ctx.strokeStyle = css('--line'); ctx.lineWidth = 1;
  for (let h = 0; h <= 24; h += 3) { ctx.beginPath(); ctx.moveTo(xOf(h * 60), T); ctx.lineTo(xOf(h * 60), B); ctx.stroke(); }
  const act = [], lux = [];
  for (let m = 0; m <= 1440; m += 10) { act.push(E.activityAt(m, { sunrise: sr, sunset: ss })); lux.push(luxAt(new Date(t0 + m * 60000)).lux); }
  const yA = v => B - v * (B - T - 4), yL = l => B - clamp((Math.log10(Math.max(l, 1e-3)) + 3) / 8, 0, 1) * (B - T - 4);
  ctx.beginPath(); ctx.moveTo(xOf(0), B); act.forEach((v, i) => ctx.lineTo(xOf(i * 10), yA(v))); ctx.lineTo(xOf(1440), B); ctx.closePath();
  ctx.fillStyle = `rgba(${echo},.18)`; ctx.fill();
  ctx.beginPath(); act.forEach((v, i) => i ? ctx.lineTo(xOf(i * 10), yA(v)) : ctx.moveTo(xOf(0), yA(v))); ctx.strokeStyle = css('--accent'); ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); lux.forEach((v, i) => i ? ctx.lineTo(xOf(i * 10), yL(v)) : ctx.moveTo(xOf(0), yL(v))); ctx.strokeStyle = css('--warm'); ctx.lineWidth = 1.5; ctx.setLineDash([5, 3]); ctx.stroke(); ctx.setLineDash([]);
  const nm = E.siteMinutes(now); ctx.strokeStyle = css('--strong'); ctx.beginPath(); ctx.moveTo(xOf(nm), T); ctx.lineTo(xOf(nm), B); ctx.stroke();
  ctx.fillStyle = css('--muted'); ctx.font = '10px JetBrains Mono, monospace'; ctx.textAlign = 'center';
  for (let h = 0; h <= 24; h += 3) ctx.fillText(pad2(h % 24) + 'h', xOf(h * 60), H - 8);
  ctx.textAlign = 'left'; ctx.fillStyle = css('--warm');
  [['10⁵', 5], ['10²', 2], ['1', 0], ['10⁻³', -3]].forEach(([s, e]) => ctx.fillText(s, R + 4, yL(Math.pow(10, e)) + 3));
  const md = Astro.moonDay(now, CONFIG.lat, CONFIG.lon);
  const mr = md.events.find(e => e.dir === 'rise'), ms = md.events.find(e => e.dir === 'set');
  const periods = Astro.solunarPeriods(now, CONFIG.lat, CONFIG.lon).filter(p => p.type === 'major').map(p => fmtTime(p.center)).join(' · ');
  $('#astroGrid').innerHTML = [
    kv('Lever soleil', fmtTime(st.sunrise)), kv('Coucher soleil', fmtTime(st.sunset), 'pic d’activité +30 min'),
    kv('Lever lune', fmtTime(mr?.time)), kv('Coucher lune', fmtTime(ms?.time)),
    kv('Culmination lune', fmtTime(md.maxAlt), `${Math.round(md.hi)}°`), kv('Solunaire (info)', periods || '—', 'Knight 1926, non validé'),
  ].join('');
}

/* ─────────── Prévisions 14 soirs ─────────── */
function renderForecast(now) {
  const first = tonightKey(now);
  const keys = Array.from({ length: 14 }, (_, i) => dayKey(new Date(fromKey(first).getTime() + (i * 24 + 12) * 3600e3)));
  const items = keys.map(k => ({ k, c: eveningCtx(k) }));
  const bestK = items.filter(i => i.c.pot.value != null && !i.c.pot.safety.danger).sort((a, b) => b.c.pot.value - a.c.pot.value)[0]?.k;
  if (!state.selected || !keys.includes(state.selected)) state.selected = keys[0];
  const dots = r => ({ haute: '●●●', moyenne: '●●○', faible: '●○○' }[r]);
  $('#fcStrip').innerHTML = items.map(({ k, c }, i) => {
    const pot = c.pot, r = E.ratingOf(pot.lo), d = fromKey(k);
    const lbl = i === 0 ? (k === dayKey(now) ? 'CE SOIR' : 'DEMAIN') : fmtDate(new Date(d.getTime() + 12 * 3600e3), { weekday: 'short', day: 'numeric' }).toUpperCase().replace('.', '');
    return `<button class="fc ${k === state.selected ? 'is-selected' : ''} ${k === bestK ? 'is-best' : ''}" data-k="${k}">
      <span class="fc-day">${lbl}${k === bestK ? ' ★' : ''}</span>
      <span class="fc-score">${pot.value != null ? pot.value : `${pot.lo}<small>–${pot.hi}</small>`}</span>
      <span class="fc-tag" style="color:var(--band-${pot.safety.danger ? 'low' : r.level})">${pot.safety.danger ? 'Déconseillé' : pot.value != null ? r.label : 'Incertain'}</span>
      <div class="fc-bar"><i style="width:${pot.lo}%;background:var(--band-${r.level})"></i>${pot.hi > pot.lo ? `<b style="left:${pot.lo}%;width:${pot.hi - pot.lo}%"></b>` : ''}</div>
      <span class="fc-meta"><span>${c.wave != null ? r1(c.wave) + ' m' : '— m'}</span><span class="dots" title="fiabilité ${c.reliab}">${dots(c.reliab)}</span></span>
    </button>`;
  }).join('');
  $$('.fc').forEach(b => b.addEventListener('click', () => { state.selected = b.dataset.k; renderForecast(now); }));
  const sel = items.find(i => i.k === state.selected);
  if (sel) renderDetail(sel.c);
}
function renderDetail(c) {
  const tech = E.techniqueAdvice({ level: state.poste === 'lampe' ? 'lampe' : c.level, wave: c.wave, wind: c.wind, poste: state.poste });
  const jig = E.jigAdvice(state.poste === 'lampe' ? 'lampe' : c.level);
  $('#fcDetail').innerHTML = `<div class="dd">
    <h3>${esc(fmtDate(c.sunset))} · fenêtre ${fmtTime(new Date(c.sunset.getTime() - 15 * 60000))} → ${fmtTime(c.end)}</h3>
    <p class="verdict">${esc(verdictText(c))}</p>
    <div class="kv-grid kv-3">
      ${kv('Potentiel', scoreLabel(c.pot), `fiabilité ${c.reliab}`)}
      ${kv('Lune', c.phase.name, c.moonrise && c.moonrise < c.end ? `levée ${fmtTime(c.moonrise)}` : 'couchée pendant la fenêtre')}
      ${kv('Houle max', c.wave != null ? r1(c.wave) + ' m' : '—', c.wave == null ? 'non disponible' : '')}
      ${kv('Vent max', c.wind != null ? `${fmtWind(c.wind)} ${compass(c.windDir)}` : '—', c.gust != null ? `rafales ${fmtWind(c.gust)}` : '')}
      ${kv('Eau', c.sst != null ? r1(c.sst) + ' °C' : '—', c.sstSrc === 'satellite' ? 'satellite' : '')}
      ${kv('Pluie 48 h', c.rain48 != null ? r1(c.rain48) + ' mm' : '—')}
    </div>
    <div class="advice">
      <div class="advice-item"><svg class="ic"><use href="#i-anchor"/></svg><div><span class="lbl">Technique</span><strong>${esc(tech.title)}</strong><p>${esc(tech.text)}</p></div></div>
      <div class="advice-item"><svg class="ic"><use href="#i-eye"/></svg><div><span class="lbl">Turlutte</span><strong>${esc(jig.title)}</strong><p>${esc(jig.text)}</p></div></div>
    </div></div>`;
}

/* ─────────── Lune et calendrier ─────────── */
function drawMoon(date) {
  const cv = $('#moonCanvas'); if (!cv) return;
  const dpr = window.devicePixelRatio || 1, S = 120;
  cv.width = S * dpr; cv.height = S * dpr;
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, S, S);
  const cx = S / 2, cy = S / 2, r = 46, ph = Astro.phaseInfo(date), echo = css('--echo');
  ctx.strokeStyle = `rgba(${echo},.5)`; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = `rgba(${echo},.08)`; ctx.fill();
  const k = 1 - 2 * ph.illum;
  ctx.fillStyle = `rgba(${echo},.85)`; ctx.beginPath();
  if (ph.waxing) { ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2); ctx.ellipse(cx, cy, r * Math.abs(k), r, 0, Math.PI / 2, -Math.PI / 2, k > 0); }
  else { ctx.arc(cx, cy, r, Math.PI / 2, -Math.PI / 2); ctx.ellipse(cx, cy, r * Math.abs(k), r, 0, -Math.PI / 2, Math.PI / 2, k > 0); }
  ctx.fill();
}
function renderMoon(now) {
  const ph = Astro.phaseInfo(now), nx = Astro.nextSyzygy(now);
  drawMoon(now);
  $('#moonName').textContent = ph.name;
  $('#moonNext').textContent = `Prochaine ${nx.label.toLowerCase()} : ${fmtDate(nx.time, { weekday: 'long', day: 'numeric', month: 'long' })} (dans ${r1(nx.days)} j).`;
  const md = Astro.moonDay(now, CONFIG.lat, CONFIG.lon);
  $('#moonGrid').innerHTML = [
    kv('Éclairée', `${Math.round(ph.illum * 100)} %`), kv('Âge', `${r1(ph.age)} j`),
    kv('Lever', fmtTime(md.events.find(e => e.dir === 'rise')?.time)), kv('Coucher', fmtTime(md.events.find(e => e.dir === 'set')?.time)),
  ].join('');
}
function renderCalendar(now) {
  if (!state.calCursor) { const a = shift(now); state.calCursor = { y: a.getUTCFullYear(), m: a.getUTCMonth() }; }
  const { y, m } = state.calCursor;
  $('#calTitle').textContent = `${MONTHS[m]} ${y}`;
  const offset = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const today = dayKey(now), first = tonightKey(now);
  const syz = {};
  for (let d = 1; d <= days; d += 3) {
    const nx = Astro.nextSyzygy(new Date(Date.UTC(y, m, d) - OFF));
    if (nx.time) { const k = dayKey(nx.time); if (k.startsWith(`${y}-${pad2(m + 1)}`)) syz[k] = nx.label.startsWith('N') ? '●' : '○'; }
  }
  let html = '<div class="cal-cell is-out"></div>'.repeat(offset);
  for (let d = 1; d <= days; d++) {
    const k = `${y}-${pad2(m + 1)}-${pad2(d)}`;
    if (k < first) { html += `<div class="cal-cell is-past ${k === today ? 'is-today' : ''}" title="${k} : soir passé"><span class="cal-n">${d}</span><span class="cal-s">·</span></div>`; continue; }
    const c = eveningCtx(k), pot = c.pot, astro = !c.hasWeather;
    const shown = pot.value != null ? pot.value : pot.lo;
    html += `<div class="cal-cell ${k === today ? 'is-today' : ''} ${astro ? 'is-astro' : ''}" data-level="${astro ? '' : E.ratingOf(shown).level}" title="${k} : ${scoreLabel(pot)}${astro ? ' (sans météo)' : ''}">
      ${syz[k] ? `<span class="cal-syz">${syz[k]}</span>` : ''}<span class="cal-n">${d}</span><span class="cal-s">${astro ? '≥' : ''}${shown}</span></div>`;
  }
  $('#calGrid').innerHTML = html;
}

/* ─────────── Carnet de pêche (données réelles de l'utilisateur) ─────────── */
const LOG_KEY = 'gcl-carnet-v1';
const getLog = () => store.get(LOG_KEY, []);
const setLog = l => store.set(LOG_KEY, l);
function localInputValue(d) { const a = shift(d); return `${a.getUTCFullYear()}-${pad2(a.getUTCMonth() + 1)}-${pad2(a.getUTCDate())}T${pad2(a.getUTCHours())}:${pad2(a.getUTCMinutes())}`; }
function bindLog() {
  $('#logWhen').value = localInputValue(new Date());
  $('#logPoste').value = state.poste;
  $('#logForm').addEventListener('submit', e => {
    e.preventDefault();
    const err = $('#logErr'), show = m => { err.textContent = m; err.classList.remove('is-hidden'); };
    const when = $('#logWhen').value, hours = parseFloat($('#logHours').value), n = parseInt($('#logCatch').value, 10);
    if (!when) return show('Indiquez la date et l’heure de la sortie.');
    const t = parseLocal(when);
    if (isNaN(t)) return show('Date invalide.');
    if (t.getTime() > Date.now() + 3600e3) return show('La sortie ne peut pas être dans le futur.');
    if (!(hours > 0 && hours <= 12)) return show('Durée entre 0,25 et 12 h.');
    if (!(n >= 0 && n <= 500)) return show('Nombre de calamars entre 0 et 500.');
    err.classList.add('is-hidden');
    const poste = $('#logPoste').value;
    // Potentiel de cette soirée, si les données réelles la couvrent (sinon non renseigné).
    let pot = null;
    const st = sunTimes(dayKey(t));
    const evKey = st.sunrise && t < st.sunrise ? dayKey(new Date(t.getTime() - 86400e3)) : dayKey(t);
    const ev = eveningCtx(evKey, poste);
    if (ev.hasWeather) pot = { lo: ev.pot.lo, hi: ev.pot.hi };
    const entry = { id: Date.now().toString(36), t: t.getTime(), poste, hours, n, jig: $('#logJig').value, note: $('#logNote').value.trim().slice(0, 140), pot };
    setLog([...getLog(), entry].sort((a, b) => b.t - a.t));
    $('#logNote').value = ''; $('#logCatch').value = 0;
    renderLog();
  });
  $('#logForm').addEventListener('input', () => $('#logErr').classList.add('is-hidden'));
  $('#logExport').addEventListener('click', () => {
    const rows = [['date', 'heure', 'poste', 'duree_h', 'calamars', 'turlutte', 'potentiel_min', 'potentiel_max', 'note']];
    for (const e of getLog()) { const d = new Date(e.t); rows.push([dayKey(d), fmtTime(d), e.poste, e.hours, e.n, e.jig, e.pot?.lo ?? '', e.pot?.hi ?? '', e.note]); }
    const csvText = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csvText], { type: 'text/csv;charset=utf-8' }));
    a.download = `carnet-calamar-ghazaouet-${dayKey(new Date())}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
}
function renderLog() {
  const log = getLog();
  const tbl = $('#logTable');
  if (!log.length) { tbl.innerHTML = '<tbody><tr><td class="muted">Aucune sortie notée pour l’instant.</td></tr></tbody>'; $('#logStats').innerHTML = '<p class="muted">Aucune sortie notée.</p>'; return; }
  tbl.innerHTML = '<thead><tr><th>Date</th><th>Poste</th><th>Durée</th><th>Calamars</th><th>Turlutte</th><th>Potentiel</th><th>Note</th><th></th></tr></thead><tbody>'
    + log.map(e => { const d = new Date(e.t); return `<tr><td>${fmtDate(d, { day: 'numeric', month: 'short', year: '2-digit' })} ${fmtTime(d)}</td><td>${esc(E.POSTES[e.poste]?.label || e.poste)}</td><td>${r1(e.hours)} h</td><td>${e.n}</td><td>${esc(e.jig)}</td><td>${e.pot ? (e.pot.lo === e.pot.hi ? e.pot.lo : `${e.pot.lo}–${e.pot.hi}`) : '—'}</td><td>${esc(e.note)}</td><td><button class="del" data-id="${e.id}" aria-label="Supprimer cette sortie"><svg class="ic"><use href="#i-trash"/></svg></button></td></tr>`; }).join('') + '</tbody>';
  $$('#logTable .del').forEach(b => b.addEventListener('click', () => {
    if (!b.classList.contains('is-armed')) { b.classList.add('is-armed'); b.title = 'Cliquez encore pour supprimer'; setTimeout(() => b.classList.remove('is-armed'), 3000); return; }
    setLog(getLog().filter(e => e.id !== b.dataset.id)); renderLog();
  }));
  const total = log.reduce((a, e) => a + e.n, 0), hours = log.reduce((a, e) => a + e.hours, 0);
  const withPot = log.filter(e => e.pot);
  const bands = [['< 50', e => (e.pot.lo + e.pot.hi) / 2 < 50], ['50–69', e => { const m = (e.pot.lo + e.pot.hi) / 2; return m >= 50 && m < 70; }], ['≥ 70', e => (e.pot.lo + e.pot.hi) / 2 >= 70]]
    .map(([l, f]) => { const s = withPot.filter(f); return { l, n: s.length, avg: s.length ? s.reduce((a, e) => a + e.n / e.hours, 0) / s.length : null }; });
  const maxAvg = Math.max(0.01, ...bands.map(b => b.avg || 0));
  const rho = withPot.length >= 5 ? E.spearman(withPot.map(e => (e.pot.lo + e.pot.hi) / 2), withPot.map(e => e.n / e.hours)) : null;
  const verdict = withPot.length < 10 ? `Encore ${10 - withPot.length} sortie(s) avec potentiel avant une première tendance.`
    : `Lien potentiel ↔ prises/heure : ${r1(rho)} (${rho > 0.3 ? 'le potentiel suit vos prises' : rho < -0.1 ? 'le potentiel ne suit pas vos prises : à recalibrer' : 'lien faible'})${withPot.length < 20 ? ', indicatif sous 20 sorties' : ''}.`;
  $('#logStats').innerHTML = `<div class="stats">${kv('Sorties', log.length)}${kv('Calamars', total)}${kv('Par heure', r1(total / Math.max(hours, 0.01)))}</div>
    <div class="bands"><span class="lbl">Prises/heure selon le potentiel</span>${bands.map(b => `<div class="band-row"><span>${b.l} (${b.n})</span><div class="meter"><i style="width:${(b.avg || 0) / maxAvg * 100}%"></i></div><span>${b.avg == null ? '—' : r1(b.avg)}</span></div>`).join('')}</div>
    <p class="muted small">${verdict}</p>`;
}

/* ─────────── Contenus statiques ─────────── */
const SCIENCE = [
  { ic: 'i-eye', h: 'Une vision sans couleurs', p: 'Les calamars côtiers n’ont qu’un seul pigment visuel (sensibilité maximale vers 484–505 nm, le bleu-vert de la mer) : ils voient en niveaux de gris. Leurs photorécepteurs perçoivent en revanche la polarisation de la lumière, ce qui peut les aider à repérer les reflets argentés des proies.', f: '<b>Au bord de l’eau :</b> la couleur de la turlutte compte moins que son contraste. Le « rouge qui marche » est surtout un rouge qui paraît noir sous l’eau.', s: 'Mäthger et al. 2009 (J Exp Biol) · Chung & Marshall 2016 (Proc R Soc B)' },
  { ic: 'i-clock', h: 'Ponte le jour, chasse la nuit', p: 'À Majorque, 26 calamars équipés d’émetteurs acoustiques bougeaient peu le jour (petite zone, près des pontes, détection maximale vers 25–30 m) et couvraient une zone bien plus large du coucher au lever.', f: '<b>Dans l’app :</b> c’est la courbe « Activité maintenant » — 100 % au coucher, ~40 % la nuit, presque rien à midi.', s: 'Cabanellas-Reboredo et al. 2012, MEPS 466:133' },
  { ic: 'i-moon', h: 'Lune : deux résultats qui s’opposent', p: 'À Majorque (pêche de loisir au coucher, Méditerranée occidentale), les meilleures prises tombent près de la nouvelle lune. En mer Égée, une autre expérience trouve un effet positif de la pleine lune. Le contexte (lampe ou pas, heure, profondeur) change le résultat.', f: '<b>Dans l’app :</b> ce qui compte est la lumière réelle pendant la fenêtre de pêche — une pleine lune pas encore levée laisse une nuit noire.', s: 'Cabanellas-Reboredo et al. 2012, ICES JMS 69:1823 · Ulaş & Aydın 2011' },
  { ic: 'i-bulb', h: 'Pourquoi la lumière attire', p: 'La lampe concentre le plancton et les petits poissons, et le calamar vient chasser. Il réagit surtout à la direction de la lumière et reste en bordure : sous les bateaux-lampes, c’est la zone d’ombre qui le retient.', f: '<b>Au bord de l’eau :</b> pêchez la limite lumière/ombre, jamais le centre du cône. Laissez 20–30 min à la lampe.', s: 'Fisheries Engineering 52(3), 2016 · Nippon Suisan Gakkaishi 77(1), 2011' },
  { ic: 'i-fish', h: 'Un prédateur de poissons', p: 'En Méditerranée occidentale, l’analyse de 1 452 estomacs montre que les poissons dominent le régime de L. vulgaris, devant les crustacés et les céphalopodes. Au printemps, les vers polychètes augmentent.', f: '<b>Au bord de l’eau :</b> une turlutte de la taille d’un petit poisson (2.5–3.0) et une animation par saccades qui imite une proie en fuite.', s: 'Valls et al. 2015, MEPS 531:207' },
  { ic: 'i-thermo', h: 'L’eau : préférence, pas « le plus froid possible »', p: 'À Majorque, plus de prises les mois froids — parce que c’est la saison où les calamars viennent pondre à la côte. En Adriatique, l’espèce vit entre 13 et 20 °C avec une préférence vers 18 °C. Ghazaouet est plus chaude que Majorque (≈ 15,4 °C en février).', f: '<b>Dans l’app :</b> l’eau est jugée sur la zone 13–20 °C et l’écart à la normale du mois à Ghazaouet ; la saison n’est plus comptée deux fois.', s: 'Cabanellas-Reboredo et al. 2012 · normales seatemperature.info' },
  { ic: 'i-squid', h: 'Une vie courte et rapide', p: 'En Méditerranée française, L. vulgaris atteint en moyenne 24 cm de manteau à 240 jours. La durée de vie classique est d’environ un an. Les femelles pondent en plusieurs fois.', f: '<b>Au bord de l’eau :</b> une génération par an — respecter tailles et repos biologique protège directement la saison suivante.', s: 'Natsukari & Komine 1992 (JMBA) · Rocha & Guerra 1996' },
  { ic: 'i-pin', h: 'Pontes toute l’année, pics variables', p: 'Une synthèse de 2025 (686 observations de pontes) montre une reproduction toute l’année avec des pics saisonniers variables ; en Méditerranée, les pics arrivent plus tôt d’ouest en est, et s’étalent dans les eaux chaudes. Pontes de 3 à 550 m.', f: '<b>Dans l’app :</b> la saison (15 pts) est un a priori — aucune étude locale n’existe : votre carnet le corrigera.', s: 'Laptikhovsky et al. 2025 (Reg Stud Mar Sci)' },
  { ic: 'i-wind', h: 'Le vent, ennemi de la turlutte', p: 'Vent fort = dérive rapide, ligne qui se tend, turlutte qui remonte. L’étude de Majorque retient le vent faible parmi les conditions des meilleures prises.', f: '<b>À Ghazaouet :</b> la baie s’ouvre au nord-ouest. Vent de terre (S–SE) = mer plate le long des digues ; vent de NO = clapot sur la jetée extérieure.', s: 'Cabanellas-Reboredo et al. 2012' },
];
const STUDIES = [
  ['Cabanellas-Reboredo et al. 2012 — ICES J Mar Sci 69:1823', 'Majorque, pêche de loisir', 'Meilleures prises : eau fraîche (saison de ponte), vent faible, basse pression, proche nouvelle lune, autour du coucher', 'Obscurité, houle, vent, pression, activité', 'a'],
  ['Cabanellas-Reboredo et al. 2012 — MEPS 466:133', 'Majorque, télémétrie (26 calamars)', 'Petite zone le jour, déplacements larges la nuit ; détection maximale 25–30 m', 'Activité, profondeur de jour', 'a'],
  ['Ulaş & Aydın 2011 — Afr J Biotechnol 10:1721', 'Mer Égée, turluttes', 'Effet positif de la pleine lune ; différences entre couleurs', 'Conseil turlutte (contraste)', 'b'],
  ['Palawe et al. 2021 — J IPTEKS PSP 8:58', 'Indonésie, LED', 'Effet de la phase lunaire et de la LED (bleue / blanche)', 'Poste « sous lampe »', 'b'],
  ['Valls et al. 2015 — MEPS 531:207', 'Méd. occidentale, 1 452 estomacs', 'Poissons dominants, puis crustacés et céphalopodes', 'Turlutte et animation', 'a'],
  ['Laptikhovsky et al. 2025 — Reg Stud Mar Sci', 'Atlantique NE + Méditerranée', 'Reproduction toute l’année, pics variables, plus étalés en eaux chaudes', 'Saison = a priori', 'a'],
  ['Mäthger 2009 · Chung & Marshall 2016', 'Vision', 'Un seul pigment (484–505 nm) ; polarisation', 'Turlutte : contraste > couleur', 'a'],
  ['Normales SST Ghazaouet', 'seatemperature.info', 'Février 15,4 °C · août 25,2 °C', 'Facteur eau (écart à la normale)', 'b'],
  ['Knight 1926 — solunaire', 'Hypothèse de pêcheurs', 'Jamais validée', 'Information seulement, hors score', 'c'],
];
const GUIDE = [
  { ic: 'i-sunset', h: 'Le créneau roi', p: 'À poste 15 min avant le coucher, et jusqu’à 1 h 30 après. Au coucher le calamar est encore près du fond : pêchez bas, puis remontez à mesure que la nuit tombe.' },
  { ic: 'i-anchor', h: 'Turlutte au lancer', p: 'Lancer, laisser couler en comptant (≈ 1 m/s pour une 2.5), deux ou trois tirées courtes, pause de 3 à 5 s. La touche arrive presque toujours à la descente.' },
  { ic: 'i-bulb', h: 'Lampe et lamparo', p: 'Les nuits sans lune, une lampe rassemble les proies. Patientez 20–30 min, puis pêchez la frontière lumière/ombre. Choisissez le poste « Sous lampe » dans l’app.' },
  { ic: 'i-waves', h: 'Dérive en barque', p: 'Sur 20–35 m, dérivez lentement, turlutte près du fond au coucher, puis à mi-eau. Sous la pleine lune, les bancs se dispersent : couvrez du terrain.' },
  { ic: 'i-pin', h: 'Postes à Ghazaouet', p: 'Digue et jetée du port sous les lampes par mer calme ; abords rocheux et herbiers ; au large, fonds de 20–35 m ; vers Honaïne et Marsa Ben M’Hidi par vent de terre.' },
  { ic: 'i-squid', h: 'Matériel', p: 'Canne 2,10–2,70 m action souple, moulinet 2500, tresse PE 0,6–0,8, bas de ligne fluorocarbone 0,25–0,30 mm. Turluttes 2.5 et 3.0 : une sombre, une naturelle, une phosphorescente. Épuisette.' },
  { ic: 'i-shield', h: 'Sécurité', p: 'Barque : pas de sortie au-delà de 30 km/h de vent, 50 km/h de rafales ou 1,2 m de houle. Digue : 40 km/h, 65 km/h, 2 m. Jamais seul la nuit, gilet en barque, bulletin Météo-Algérie, VHF canal 16.' },
  { ic: 'i-info', h: 'Réglementation', p: 'Pêche de loisir encadrée en Algérie (tailles minimales, repos biologique, zones protégées). Renseignez-vous auprès de la direction de la pêche de la wilaya de Tlemcen.' },
];
const METHOD = [
  ['Obscurité', 'Moyenne de log₁₀(lux) calculée de coucher +75 min à +210 min (soleil, lune levée ou non, phase, nuages réels). Nuit noire ≤ 0,003 lx → 25 ; pleine lune haute ≥ 0,25 lx → 8. Sous lampe : 15 à 25. Nuages inconnus → fourchette ciel clair / couvert.', 25],
  ['Houle', 'Maximum sur la fenêtre. Digue : &lt;0,4 m 15 · &lt;0,7 12 · &lt;1 9 · &lt;1,5 5 · &lt;2 2. Barque : &lt;0,3 15 · &lt;0,5 12 · &lt;0,8 8 · &lt;1,2 3.', 15],
  ['Vent', 'Maximum sur la fenêtre (km/h). Digue : ≤10 15 · ≤15 12 · ≤20 9 · ≤30 5 · ≤40 2. Barque : ≤8 15 · ≤12 13 · ≤18 9 · ≤25 5 · ≤30 2.', 15],
  ['Saison (a priori)', 'Jan 15 · fév 15 · mar 14 · avr 11 · mai 8 · juin 5 · juil 3 · août 3 · sep 6 · oct 9 · nov 12 · déc 14. Issu de Majorque, à recalibrer avec le carnet.', 15],
  ['Eau', 'Zone 13–20 °C = 10 ; 12–13 = 6 ; &lt;12 = 4 ; 20–22 = 6 ; 22–24 = 3 ; &gt;24 = 1. −2 si plus de 2 °C au-dessus de la normale du mois à Ghazaouet.', 10],
  ['Pression', 'Baisse &gt; 0,7 hPa/3 h = 10 ; ≥ 4 hPa sous la moyenne de 3 jours = 9 ; hausse ou ≥ 4 hPa au-dessus = 5 ; stable = 7.', 10],
  ['Pluie 48 h', '&lt;2 mm 10 · &lt;10 8 · &lt;25 5 · &lt;50 2 · sinon 0 (eau trouble et dessalée).', 10],
  ['Donnée manquante', 'Jamais remplacée : le potentiel devient une fourchette [connu, connu + maxima manquants].', '[ ]'],
  ['Sécurité', 'Selon le poste : barque 30 km/h · rafales 50 · houle 1,2 m ; digue 40 · 65 · 2 m ; orage partout.', '!'],
];
const LIMITS = [
  'Les études donnent le sens des effets, pas des poids : la répartition des 100 points est un choix d’expert, documenté ici.',
  'Aucune étude sur le calamar à Ghazaouet : la saison est un a priori de Majorque. Le carnet de pêche est le moyen de le vérifier.',
  'La lumière est calculée (pas mesurée) et n’inclut pas les lampes du port. La profondeur estimée est un modèle illustratif.',
  'Le solunaire (Knight 1926) n’est pas validé : affiché pour information, hors score.',
  'Sources de secours : MET Norway puis NOAA GFS (point en mer à 35,5° N). La houle n’a pas de secours : si elle manque, elle devient une fourchette.',
  'La Méditerranée a une marée &lt; 0,4 m : la marée n’est pas un facteur à Ghazaouet.',
];
function renderStatic() {
  renderSpots();
  $('#sciGrid').innerHTML = SCIENCE.map(s => `<article class="panel sci"><h3><svg class="ic"><use href="#${s.ic}"/></svg>${s.h}</h3><p>${s.p}</p><div class="field">${s.f}</div><span class="src">${s.s}</span></article>`).join('');
  $('#studies').innerHTML = '<thead><tr><th>Étude</th><th>Terrain</th><th>Résultat</th><th>Dans l’app</th><th>Niveau</th></tr></thead><tbody>'
    + STUDIES.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td><span class="lvl lvl-${r[4]}">${{ a: 'Solide', b: 'Partiel', c: 'Non validé' }[r[4]]}</span></td></tr>`).join('') + '</tbody>';
  $('#guideGrid').innerHTML = GUIDE.map(g => `<article class="panel sci"><h3><svg class="ic"><use href="#${g.ic}"/></svg>${g.h}</h3><p>${g.p}</p></article>`).join('');
  $('#method').innerHTML = METHOD.map(m => `<li><h4>${m[0]}</h4><span class="w">${m[2]}</span><p>${m[1]}</p></li>`).join('');
  $('#limits').innerHTML = LIMITS.map(l => `<li>${l}</li>`).join('');
  const nowM = E.siteMonth(new Date());
  $('#seasonBars').innerHTML = E.SEASON.map((v, i) => `<div class="season-col ${i === nowM ? 'is-now' : ''}"><b>${v}</b><i style="height:${v * 6}px"></i><span>${MONTHS_S[i]}</span></div>`).join('');
}

/* ─────────── Orchestration ─────────── */
function renderAll() {
  renderDataStatus();
  const now = new Date();
  $('#lastUpdate').textContent = state.loading ? 'chargement…' : state.lastUpdate ? 'MAJ ' + fmtTime(new Date(state.lastUpdate)) : 'hors ligne';
  const live = liveCtx(now);
  renderTonight(now, live);
  renderLive(live);
  renderNight(now);
  renderForecast(now);
  renderMoon(now);
  renderCalendar(now);
}
async function refreshAll(force = true) {
  const b = $('#btnRefresh'); b.classList.add('is-spinning');
  try { await loadData(force); } catch (e) { console.warn('Chargement', e); }
  finally { b.classList.remove('is-spinning'); }
  renderAll();
}

/* ─────────── Navigation, réglages ─────────── */
const VIEWS = ['now', 'squid', 'forecast', 'moon', 'carnet', 'science'];
let piloting = false;
const setDock = n => $$('.dock-btn').forEach(b => b.classList.toggle('is-active', b.dataset.nav === n));
function bindNav() {
  $$('.dock-btn').forEach(b => b.addEventListener('click', () => {
    setDock(b.dataset.nav); piloting = true;
    document.getElementById('s-' + b.dataset.nav)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => { piloting = false; }, 1000);
  }));
  const map = { night: 'squid', guide: 'science' };
  const spy = () => {
    if (piloting) return;
    const line = window.scrollY + window.innerHeight * 0.35;
    let act = VIEWS[0];
    for (const v of ['now', 'squid', 'night', 'forecast', 'moon', 'carnet', 'science', 'guide']) {
      const el = document.getElementById('s-' + v);
      if (el && el.offsetTop <= line) act = map[v] || v;
    }
    setDock(act);
  };
  window.addEventListener('scroll', () => requestAnimationFrame(spy), { passive: true });
}
function applyTheme(t) {
  if (!THEMES.includes(t)) t = 'sonar';
  state.theme = t;
  document.documentElement.dataset.theme = t;
  $('meta[name="theme-color"]').setAttribute('content', THEME_META[t]);
  $('#btnTheme').title = `Mode : ${THEME_NAME[t]}`;
  store.set('gcl-theme-v5', t);
  if (state.tileLayer) state.tileLayer.setUrl(tileUrl());
}
function setPoste(p) {
  state.poste = E.posteOf(p);
  store.set('gcl-poste', state.poste);
  $$('#posteSeg .seg-btn').forEach(b => { const on = b.dataset.poste === state.poste; b.classList.toggle('is-active', on); b.setAttribute('aria-checked', on); });
}
function setUnit(u) {
  state.unit = u === 'kts' ? 'kts' : 'kmh';
  store.set('gcl-unit', state.unit);
  $$('#unitSeg .seg-btn').forEach(b => b.classList.toggle('is-active', b.dataset.unit === state.unit));
}
/* ─────────── Points de pêche (wilaya de Tlemcen) ─────────── */
function syncPoint() {
  const p = PT();
  CONFIG.lat = p.lat; CONFIG.lon = p.lon;
  $$('.pt-btn').forEach(b => {
    const on = b.dataset.point === p.id;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-pressed', String(on));
  });
  $$('.spot-line').forEach(b => {
    const on = b.dataset.point === p.id;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-pressed', String(on));
  });
  $$('.sp-mark').forEach(g => g.classList.toggle('is-active', g.dataset.mark === p.id));
  Object.keys(state.mapMarkers).forEach(id => {
    const m = state.mapMarkers[id], el = m.getElement();
    if (el) el.classList.toggle('is-active', id === p.id);
    m.setZIndexOffset(id === p.id ? 500 : 0);
  });
  const pn = $('#placeName'); if (pn) pn.textContent = p.top;
  const cap = $('#mapCaption'); if (cap) cap.textContent = `${p.name} — ${p.tag}`;
}
function selectPoint(id) {
  if (!POINTS.some(p => p.id === id) || id === state.point) return;
  state.point = id;
  store.set('gcl-point', id);
  state.selected = null;
  state.loading = true;
  syncPoint();
  if (state.map) state.map.panTo([PT().lat, PT().lon], { animate: false });
  renderAll();
  refreshAll(false).finally(() => { state.loading = false; renderAll(); });
}
function renderSpots() {  const bar = $('#pointBar');
  if (bar) bar.innerHTML = POINTS.map(p => `<button class="pt-btn" data-point="${p.id}" aria-pressed="false">${p.short}</button>`).join('');
  const rank = $('#spotRank');
  if (rank) rank.innerHTML = POINTS.slice().sort((a, b) => a.rank - b.rank).map(p => `
    <li><button class="spot-line" data-point="${p.id}" aria-pressed="false">
      <span class="spot-num">${p.rank}</span>
      <span class="spot-body"><strong>${esc(p.name)}</strong><small>${esc(p.tag)}</small><em>${esc(p.note)}</em></span>
      <span class="spot-stars" aria-label="${p.stars} sur 3">${'★'.repeat(p.stars)}${'☆'.repeat(3 - p.stars)}</span>
    </button></li>`).join('');
}

/* ─────────── Carte interactive (Leaflet + OpenStreetMap) ─────────── */
function tileUrl() {
  return document.documentElement.dataset.theme === 'jour'
    ? 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png'
    : 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
}
function initMap() {
  const el = $('#spotMap');
  if (!el || typeof L === 'undefined') return;
  const map = L.map(el, { scrollWheelZoom: false }).setView([PT().lat, PT().lon], 11);
  state.map = map;
  state.tileLayer = L.tileLayer(tileUrl(), { maxZoom: 17, attribution: '&copy; OpenStreetMap · &copy; CARTO' }).addTo(map);
  POINTS.forEach(p => {
    const icon = L.divIcon({
      className: 'mp-wrap',
      html: `<span class="mp-pin"></span><span class="mp-lbl">${esc(p.short)}</span>`,
      iconSize: [0, 0],
    });
    const m = L.marker([p.lat, p.lon], { icon, title: p.name }).addTo(map);
    m.bindPopup(`<strong>${esc(p.name)}</strong><br><span>${esc(p.tag)}</span><br><button type="button" class="mp-go" data-point="${p.id}">Pêcher ici</button>`);
    state.mapMarkers[p.id] = m;
  });
  map.on('popupopen', e => {
    const b = e.popup.getElement()?.querySelector('[data-point]');
    if (b) b.addEventListener('click', () => { selectPoint(b.dataset.point); map.closePopup(); });
  });
  $('#btnLocate')?.addEventListener('click', locateMe);
  setTimeout(() => map.invalidateSize(), 300);
}
function locateMe() {
  const st = $('#locStatus');
  if (!navigator.geolocation) { if (st) st.textContent = 'Géolocalisation non disponible sur cet appareil.'; return; }
  if (st) st.textContent = 'Recherche de votre position…';
  navigator.geolocation.getCurrentPosition(pos => {
    const { latitude, longitude, accuracy } = pos.coords;
    if (state.locLayer) state.map.removeLayer(state.locLayer);
    state.locLayer = L.layerGroup([
      L.circle([latitude, longitude], { radius: accuracy, color: '#3DFF9A', weight: 1, fillOpacity: .08 }),
      L.marker([latitude, longitude], { icon: L.divIcon({ className: 'mp-me', html: '<span></span>', iconSize: [18, 18], iconAnchor: [9, 9] }) }),
    ]).addTo(state.map);
    state.map.setView([latitude, longitude], 12);
    if (st) st.textContent = `Vous êtes ici (précision ≈ ${Math.round(accuracy)} m).`;
  }, err => {
    if (st) st.textContent = err.code === 1 ? 'Autorisation refusée : activez la localisation pour ce site.' : 'Position indisponible pour le moment.';
  }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
}

function init() {
  applyTheme(store.get('gcl-theme-v5', 'sonar'));
  setPoste(store.get('gcl-poste', 'digue'));
  setUnit(store.get('gcl-unit', 'kmh'));
  const savedPoint = store.get('gcl-point', null);
  if (savedPoint && POINTS.some(p => p.id === savedPoint)) state.point = savedPoint;
  document.addEventListener('click', e => {
    const el = e.target.closest?.('[data-point]');
    if (el) selectPoint(el.dataset.point);
  });
  $('#btnTheme').addEventListener('click', () => { applyTheme(THEMES[(THEMES.indexOf(state.theme) + 1) % THEMES.length]); renderAll(); });
  $('#btnRefresh').addEventListener('click', () => refreshAll(true));
  $('#btnPrint').addEventListener('click', () => window.print());
  $$('#posteSeg .seg-btn').forEach(b => b.addEventListener('click', () => { setPoste(b.dataset.poste); renderAll(); }));
  $$('#unitSeg .seg-btn').forEach(b => b.addEventListener('click', () => { setUnit(b.dataset.unit); renderAll(); }));
  $('#calPrev').addEventListener('click', () => { const c = state.calCursor; state.calCursor = c.m ? { y: c.y, m: c.m - 1 } : { y: c.y - 1, m: 11 }; renderCalendar(new Date()); });
  $('#calNext').addEventListener('click', () => { const c = state.calCursor; state.calCursor = c.m < 11 ? { y: c.y, m: c.m + 1 } : { y: c.y + 1, m: 0 }; renderCalendar(new Date()); });
  bindNav();
  bindLog();
  renderStatic();
  syncPoint();
  initMap();
  renderLog();
  const tick = () => { $('#clock').textContent = fmtTime(new Date()); };
  tick(); setInterval(tick, 15000);
  let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(renderAll, 200); });
  renderAll(); // affichage immédiat (astronomie) avant l'arrivée des données
  refreshAll(false).finally(() => setInterval(() => refreshAll(false), CONFIG.refreshMs));
  // Hors connexion : l'appli se rouvre au port sans réseau (http/https uniquement).
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
