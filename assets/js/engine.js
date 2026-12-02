/* ============================================================
   GHAZAOUET CALAMAR LIVE v5 — Moteur « Potentiel du soir »
   Module PUR : aucun DOM, aucun réseau, aucune lecture de l'horloge.
   Chargeable par <script> (window.GCLEngine) et par Node (module.exports).

   DEUX MESURES DISTINCTES
   1. POTENTIEL DU SOIR /100 — compare les soirs entre eux, évalué sur la
      fenêtre de pêche (coucher → +3 h 30). Le moment de la journée n'y entre
      pas (il serait identique chaque soir).
        Obscurité réelle   25  lumière du ciel pendant la fenêtre (lune levée ou
                               non, phase, nuages) — Majorque : nuits sombres
        Houle              15  seuils selon le poste (digue / barque)
        Vent               15  seuils selon le poste
        Saison (a priori)  15  ponte côtière hiver–printemps (Majorque) ; à
                               recalibrer avec le carnet de pêche
        Eau                10  zone 13–20 °C + écart à la normale du mois à Ghazaouet
        Pression           10  tendance 3 h et écart à la moyenne récente
        Pluie 48 h         10  eau trouble et dessalée près du port
   2. ACTIVITÉ MAINTENANT (%) — rythme jour/nuit (télémétrie Majorque 2012).

   DONNÉES RÉELLES UNIQUEMENT : un facteur sans donnée n'est jamais remplacé.
   Le résultat devient une FOURCHETTE [connu, connu + maxima manquants].

   Sources : Cabanellas-Reboredo et al. 2012 (ICES J Mar Sci 69:1823 ;
   MEPS 466:133) · Ulaş & Aydın 2011 · Palawe et al. 2021 · Valls et al. 2015 ·
   Laptikhovsky et al. 2025 · normales d'eau : seatemperature.info (Ghazaouet).
   La RÉPARTITION des points est un choix d'expert documenté.
   ============================================================ */
'use strict';

(function (global) {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const gauss = (x, c, s) => Math.exp(-Math.pow(x - c, 2) / (2 * s * s));
  const lerp = (x, x0, x1, y0, y1) => y0 + (y1 - y0) * clamp((x - x0) / (x1 - x0), 0, 1);

  /* ─────────── Heure du site : Ghazaouet = UTC+1 fixe ─────────── */
  const SITE_OFFSET_MS = 3600e3;
  const siteMinutes = date =>
    Math.floor(((((date.getTime() + SITE_OFFSET_MS) % 86400e3) + 86400e3) % 86400e3) / 60000);
  const siteHour = date => Math.floor(siteMinutes(date) / 60);
  const siteMonth = date => new Date(date.getTime() + SITE_OFFSET_MS).getUTCMonth();

  /* ─────────── Postes ─────────── */
  const POSTES = {
    digue: { label: 'Digue / bord', bottom: 12 },
    barque: { label: 'Barque', bottom: 35 },
    lampe: { label: 'Sous une lampe', bottom: 12 },
  };
  const posteOf = p => POSTES[p] ? p : 'digue';

  /* ════════════ LUMIÈRE (physique, calculée) ════════════ */
  const sunLux = sunAltDeg => {
    if (sunAltDeg == null || sunAltDeg <= -18) return 0;
    if (sunAltDeg >= 0) return Math.pow(10, 2.6 + 2.4 * Math.sin(sunAltDeg * Math.PI / 180));
    return Math.pow(10, 2.6 + 0.35 * sunAltDeg);
  };
  const moonLux = (moonAltDeg, elongDeg) => {
    if (moonAltDeg == null || moonAltDeg <= 0 || elongDeg == null) return 0;
    const i = 180 - elongDeg;
    return 0.25 * Math.pow(10, -0.4 * (0.026 * i + 4e-9 * Math.pow(i, 4))) * Math.sin(moonAltDeg * Math.PI / 180);
  };
  const cloudFactor = cloudPct => cloudPct == null ? 1
    : 1 - 0.75 * Math.pow(clamp(cloudPct, 0, 100) / 100, 3.4);
  const NIGHT_SKY_LUX = 0.002;
  const ambientLux = ({ sunAlt, moonAlt, elong, cloud }) =>
    (sunLux(sunAlt) + moonLux(moonAlt, elong) + NIGHT_SKY_LUX) * cloudFactor(cloud);
  const lightLevel = lux => lux >= 10 ? 'jour'
    : lux >= 0.5 ? 'crepuscule'
      : lux >= 0.05 ? 'clair-de-lune'
        : lux >= 0.008 ? 'penombre' : 'nuit-noire';

  /* Profondeur de pénombre (isolume) — HYPOTHÈSE illustrative.
     z = ln(E0 / 0,01 lx) / Kd, Kd = 0,10 m⁻¹, bornée au fond du poste. */
  const isoluneDepth = (lux, { kd = 0.10, threshold = 0.01, bottom = 40 } = {}) => {
    if (!(lux > threshold)) return 0;
    return clamp(Math.log(lux / threshold) / kd, 0, bottom);
  };

  /* ════════════ COMPORTEMENT ════════════ */
  const behaviorPhase = (sunAltDeg, rising) => {
    if (sunAltDeg > 6) return 'jour';
    if (sunAltDeg > -12) return rising ? 'aube' : 'crepuscule';
    return 'nuit';
  };
  /* Activité relative 0–1 : pic 30 min après le coucher (σ 50 min), pic d'aube,
     fond nocturne 0,40, repli diurne 0,06. */
  const activityAt = (minute, { sunrise, sunset }) => {
    const night = minute < sunrise || minute > sunset;
    let v = night ? 0.40 : 0.06;
    v += 0.62 * gauss(minute, sunset + 30, 50);
    v += 0.30 * gauss(minute, sunrise - 40, 45);
    return clamp(v, 0, 1);
  };

  /* ════════════ FACTEURS DU POTENTIEL ════════════ */
  const MAX = { dark: 25, wave: 15, wind: 15, season: 15, water: 10, pres: 10, rain: 10 };

  /* Obscurité — 25. meanLog10Lux = moyenne de log10(lux) sur la nuit de pêche.
     Nuit noire (≤ 0,003 lx) = 1 ; pleine lune haute (≥ 0,25 lx) = 0.
     Sous une lampe, le ciel compte moins : 15 + 10 × obscurité. */
  const darkFraction = meanLog10Lux => meanLog10Lux == null ? null
    : clamp((Math.log10(0.25) - meanLog10Lux) / (Math.log10(0.25) - Math.log10(0.003)), 0, 1);
  const darkPoints = (meanLog10Lux, poste = 'digue') => {
    const f = darkFraction(meanLog10Lux);
    if (f == null) return null;
    return posteOf(poste) === 'lampe' ? 15 + 10 * f : 8 + 17 * f;
  };

  /* Houle — 15. La barque est plus exigeante que la digue. */
  const wavePoints = (w, poste = 'digue') => {
    if (w == null) return null;
    if (posteOf(poste) === 'barque') return w < 0.3 ? 15 : w < 0.5 ? 12 : w < 0.8 ? 8 : w < 1.2 ? 3 : 0;
    return w < 0.4 ? 15 : w < 0.7 ? 12 : w < 1.0 ? 9 : w < 1.5 ? 5 : w < 2 ? 2 : 0;
  };
  /* Vent (km/h) — 15. En barque, la dérive devient ingérable plus tôt. */
  const windPoints = (k, poste = 'digue') => {
    if (k == null) return null;
    if (posteOf(poste) === 'barque') return k <= 8 ? 15 : k <= 12 ? 13 : k <= 18 ? 9 : k <= 25 ? 5 : k <= 30 ? 2 : 0;
    return k <= 10 ? 15 : k <= 15 ? 12 : k <= 20 ? 9 : k <= 30 ? 5 : k <= 40 ? 2 : 0;
  };

  /* Saison a priori — 15. Ponte côtière hiver–printemps (Majorque) ; la
     reproduction a lieu toute l'année avec des pics variables (Laptikhovsky 2025).
     Aucune étude locale : à recalibrer avec le carnet de pêche. */
  const SEASON = [15, 15, 14, 11, 8, 5, 3, 3, 6, 9, 12, 14];
  const seasonPoints = month => SEASON[((month % 12) + 12) % 12];

  /* Eau — 10. Zone de préférence 13–20 °C (Adriatique : préférence ~18 °C).
     Pénalité si l'eau est nettement plus chaude que la normale du mois. */
  const SST_NORMAL = [15.9, 15.4, 15.8, 16.8, 19.0, 21.6, 24.1, 25.2, 23.8, 21.8, 19.1, 16.9];
  const waterPoints = (t, month) => {
    if (t == null) return null;
    let p = t < 12 ? 4 : t < 13 ? 6 : t <= 20 ? 10 : t <= 22 ? 6 : t <= 24 ? 3 : 1;
    if (month != null) {
      const anom = t - SST_NORMAL[((month % 12) + 12) % 12];
      if (anom > 2) p -= 2;
    }
    return clamp(p, 0, 10);
  };

  /* Pression — 10. dp = variation sur 3 h (hPa) ; anom = écart à la moyenne
     des derniers jours (hPa). Baisse ou basse pression = favorable. */
  const pressurePoints = (dp, anom) => {
    if (dp == null && anom == null) return null;
    if (dp != null && dp < -0.7) return 10;
    if (anom != null && anom <= -4) return 9;
    if (dp != null && dp > 0.7) return 5;
    if (anom != null && anom >= 4) return 5;
    return 7;
  };

  /* Pluie cumulée sur 48 h (mm) — 10. */
  const rainPoints = mm => mm == null ? null
    : mm < 2 ? 10 : mm < 10 ? 8 : mm < 25 ? 5 : mm < 50 ? 2 : 0;

  /* Sécurité selon le poste. */
  const SAFETY = {
    barque: { wind: 30, gust: 50, wave: 1.2 },
    digue: { wind: 40, gust: 65, wave: 2.0 },
    lampe: { wind: 40, gust: 65, wave: 2.0 },
  };
  const safetyCheck = ({ stormCode, wind, gust, wave, poste = 'digue' }) => {
    const lim = SAFETY[posteOf(poste)], reasons = [], unknown = [];
    if (stormCode != null && stormCode >= 95) reasons.push('orage');
    if (wind != null && wind > lim.wind) reasons.push(`vent > ${lim.wind} km/h`);
    if (gust != null && gust > lim.gust) reasons.push(`rafales > ${lim.gust} km/h`);
    if (wave != null && wave >= lim.wave) reasons.push(`houle ≥ ${String(lim.wave).replace('.', ',')} m`);
    if (gust == null) unknown.push('rafales');
    if (wave == null) unknown.push('houle');
    if (wind == null) unknown.push('vent');
    return { danger: reasons.length > 0, reasons, unknown, limits: lim };
  };

  /* Potentiel complet d'une soirée.
     Entrées : { meanLog10Lux | meanLog10LuxRange:[clair, couvert], wave, wind, gust, sst, month, dp, anom, rain48, stormCode, poste } */
  const potential = c => {
    const poste = posteOf(c.poste);
    const parts = {
      dark: darkPoints(c.meanLog10Lux, poste),
      wave: wavePoints(c.wave, poste),
      wind: windPoints(c.wind, poste),
      season: seasonPoints(c.month),
      water: waterPoints(c.sst, c.month),
      pres: pressurePoints(c.dp, c.anom),
      rain: rainPoints(c.rain48),
    };
    /* Obscurité partiellement connue (nuages inconnus) : fourchette réelle
       entre ciel clair (plus de lumière) et ciel couvert (moins de lumière). */
    const ranges = {};
    if (parts.dark == null && Array.isArray(c.meanLog10LuxRange)) {
      const [bright, dim] = c.meanLog10LuxRange;
      ranges.dark = [darkPoints(bright, poste), darkPoints(dim, poste)];
    }
    const missing = Object.keys(parts).filter(k => parts[k] == null && !ranges[k]);
    let known = 0, unknownMax = 0, rangeLo = 0, rangeHi = 0;
    for (const k of Object.keys(parts)) {
      if (parts[k] != null) known += parts[k];
      else if (ranges[k]) { rangeLo += ranges[k][0]; rangeHi += ranges[k][1]; }
      else unknownMax += MAX[k];
    }
    const lo = Math.round(known + rangeLo), hi = Math.round(known + rangeHi + unknownMax);
    const safety = safetyCheck({ ...c, poste });
    return {
      lo, hi, partial: lo !== hi, missing, ranges, parts, safety,
      mid: Math.round((lo + hi) / 2),
      value: lo === hi ? lo : null,
    };
  };

  /* Fiabilité : horizon de prévision + facteurs manquants. */
  const reliability = (horizonDays, missing = []) => {
    let lvl = horizonDays <= 2 ? 2 : horizonDays <= 5 ? 1 : 0;
    if (missing.some(m => ['wave', 'wind'].includes(m))) lvl -= 1;
    if (missing.length >= 3) lvl -= 1;
    lvl = clamp(lvl, 0, 2);
    return ['faible', 'moyenne', 'haute'][lvl];
  };

  const ratingOf = s => s < 30 ? { label: 'Mauvais', level: 'low' }
    : s < 50 ? { label: 'Faible', level: 'mid' }
      : s < 65 ? { label: 'Correct', level: 'good' }
        : s < 80 ? { label: 'Bon', level: 'great' }
          : s < 90 ? { label: 'Très bon', level: 'epic' }
            : { label: 'Exceptionnel', level: 'max' };

  /* ════════════ CONSEILS ════════════ */
  const jigAdvice = level => ({
    'lampe': { key: 'lampe', title: 'Claire et reflets', text: 'Sous la lampe la turlutte est visible : teintes claires ou naturelles, jouées dans la zone d’ombre juste à côté du cône.' },
    'jour': { key: 'naturel', title: 'Naturel', text: 'Teintes naturelles, reflets discrets : en plein jour le calamar voit la silhouette dans le détail.' },
    'crepuscule': { key: 'silhouette', title: 'Silhouette sombre', text: 'Turlutte sombre (rouge, brun, violet) : vue d’en dessous, elle se découpe en noir sur la surface encore claire.' },
    'clair-de-lune': { key: 'silhouette', title: 'Silhouette sous la lune', text: 'Rouge ou brun foncé : le rouge est absorbé dès quelques mètres et paraît presque noir — contraste maximal contre le ciel lunaire.' },
    'penombre': { key: 'mixte', title: 'Contraste mixte', text: 'Corps sombre + bandes phosphorescentes, animation lente avec longues pauses.' },
    'nuit-noire': { key: 'lumineux', title: 'Lumineux', text: 'Turlutte phosphorescente rechargée ou lampe immergée (LED bleue/blanche) : sans lune, seule la lumière crée du contraste.' },
  }[level]);

  const techniqueAdvice = ({ level, wave, wind, poste = 'digue' }) => {
    const p = posteOf(poste), lim = SAFETY[p];
    if ((wave != null && wave >= lim.wave * 0.75) || (wind != null && wind > lim.wind * 0.75)) {
      return p === 'barque'
        ? { key: 'abri', title: 'Rester au port', text: 'Mer formée pour une barque : pêchez depuis la jetée intérieure plutôt que de sortir.' }
        : { key: 'abri', title: 'Digue abritée', text: 'Mer formée : restez à l’abri de la jetée, lancer-ramener lent avec turlutte lestée (2.5–3.0).' };
    }
    if (p === 'lampe' && level !== 'jour') return { key: 'lampe', title: 'Pêche à la lampe', text: 'Lancez au-delà du cône et ramenez à travers la limite lumière/ombre. Laissez couler 2–3 s à la bordure : c’est là que le calamar attaque.' };
    if (level === 'crepuscule') return p === 'barque'
      ? { key: 'derive', title: 'Dérive au coucher', text: 'Au coucher, le calamar est encore près du fond : turlutte à 1–2 m du fond sur 20–35 m, puis remontez au fil de la nuit.' }
      : { key: 'bord', title: 'Lancer-ramener au coucher', text: 'Créneau roi : lancez loin, laissez couler jusqu’au fond, ramenez par tirées courtes + pauses de 3–5 s. Les attaques viennent à la descente.' };
    if (level === 'nuit-noire' || level === 'penombre') return { key: 'lampe', title: 'Lampe / lamparo', text: 'Allumez et patientez 20–30 min : le calamar se tient en bordure du cône, côté ombre. Pêchez la limite lumière/ombre, pas le centre.' };
    if (level === 'clair-de-lune') return { key: 'derive', title: p === 'barque' ? 'Dérive lente' : 'Prospection', text: p === 'barque' ? 'Dérive sur 20–35 m, turlutte à mi-eau puis près du fond ; la lune disperse les bancs, couvrez du terrain.' : 'La lune disperse les bancs et les fait descendre : changez de poste souvent, pêchez près du fond.' };
    return { key: 'repos', title: 'Repérage', text: 'De jour le calamar reste près du fond sur ses zones de ponte : préparez le matériel, repérez roches et herbiers.' };
  };

  /* ════════════ CARNET : statistiques simples ════════════ */
  /* Corrélation de rang (Spearman) entre potentiel et prises, n ≥ 2. */
  const spearman = (xs, ys) => {
    const n = xs.length;
    if (n < 2 || ys.length !== n) return null;
    const rank = a => {
      const idx = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]);
      const r = new Array(n);
      for (let i = 0; i < n;) {
        let j = i; while (j + 1 < n && idx[j + 1][0] === idx[i][0]) j++;
        const avg = (i + j) / 2 + 1;
        for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
        i = j + 1;
      }
      return r;
    };
    const rx = rank(xs), ry = rank(ys);
    const mx = rx.reduce((a, b) => a + b, 0) / n, my = ry.reduce((a, b) => a + b, 0) / n;
    let num = 0, dx = 0, dy = 0;
    for (let i = 0; i < n; i++) { num += (rx[i] - mx) * (ry[i] - my); dx += (rx[i] - mx) ** 2; dy += (ry[i] - my) ** 2; }
    return dx && dy ? num / Math.sqrt(dx * dy) : null;
  };

  const GCLEngine = {
    clamp, lerp, MAX, SEASON, SST_NORMAL, POSTES, SAFETY, posteOf,
    SITE_OFFSET_MS, siteMinutes, siteHour, siteMonth,
    sunLux, moonLux, cloudFactor, ambientLux, lightLevel, isoluneDepth, NIGHT_SKY_LUX,
    behaviorPhase, activityAt,
    darkFraction, darkPoints, wavePoints, windPoints, seasonPoints, waterPoints,
    pressurePoints, rainPoints, safetyCheck, potential, reliability, ratingOf,
    jigAdvice, techniqueAdvice, spearman,
  };
  if (global) global.GCLEngine = GCLEngine;
  if (typeof module !== 'undefined' && module.exports) module.exports = GCLEngine;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : null));
