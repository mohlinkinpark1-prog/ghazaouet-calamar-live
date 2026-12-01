/* ============================================================
   GHAZAOUET CALAMAR LIVE v4 — Moteur « Indice Calamar v4 »
   Module PUR : aucun DOM, aucun réseau, aucune lecture de l'horloge.
   Chargeable par <script> (window.GCLEngine) et par Node (module.exports).

   L'indice v4 évalue un INSTANT précis (maintenant, ou le créneau du
   coucher pour les jours à venir) sur 6 facteurs = 100 points :

     Moment de la journée  20  rythme jour/nuit mesuré (télémétrie, Majorque)
     Lune                  20  nouvelle lune > pleine lune > quartiers
     Mer (houle + vent)    25  houle faible, vent faible
     Eau (température)     15  eau fraîche = calamars à la côte
     Pression              10  basse pression / baisse
     Saison                10  migration côtière de ponte hiver–printemps

   DONNÉES RÉELLES UNIQUEMENT : un facteur dont la donnée manque est exclu,
   le score est ramené sur 100 à partir des facteurs disponibles et marqué
   « partiel ». Aucune valeur par défaut n'est injectée.

   + Garde-fou sécurité : orage, vent > 40 km/h ou houle ≥ 2 m → score
     plafonné à 15 et sortie déconseillée.

   Sources : Cabanellas-Reboredo et al. 2012 (ICES J Mar Sci 69:1823 ;
   MEPS 466:133) · Ulaş & Aydın 2011 (Afr J Biotechnol 10:1721) ·
   Palawe et al. 2021 (J IPTEKS PSP 8:58) · Valls et al. 2015 (MEPS 531:207).
   La RÉPARTITION des points est un choix d'expert documenté : les études
   donnent le sens et la significativité des effets, pas des poids.
   ============================================================ */
'use strict';

(function (global) {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const gauss = (x, c, s) => Math.exp(-Math.pow(x - c, 2) / (2 * s * s));

  /* ─────────── Heure du site : Ghazaouet = UTC+1 fixe ─────────── */
  const SITE_OFFSET_MS = 3600e3;
  const siteMinutes = date =>
    Math.floor(((((date.getTime() + SITE_OFFSET_MS) % 86400e3) + 86400e3) % 86400e3) / 60000);
  const siteHour = date => Math.floor(siteMinutes(date) / 60);
  const siteMonth = date => new Date(date.getTime() + SITE_OFFSET_MS).getUTCMonth();

  /* ════════════ LUMIÈRE (physique) ════════════ */

  /* Soleil (lux). Jour : 10^(2,6 + 2,4·sin h). Crépuscule log-linéaire :
     ≈ 400 lx à 0°, ≈ 3 lx à −6°, ≈ 0,025 lx à −12°, 0 sous −18°. */
  const sunLux = sunAltDeg => {
    if (sunAltDeg == null || sunAltDeg <= -18) return 0;
    if (sunAltDeg >= 0) return Math.pow(10, 2.6 + 2.4 * Math.sin(sunAltDeg * Math.PI / 180));
    return Math.pow(10, 2.6 + 0.35 * sunAltDeg);
  };

  /* Lune (lux). Pleine lune au zénith ≈ 0,25 lx. Loi de phase d'Allen :
     10^(−0,4·(0,026·i + 4·10⁻⁹·i⁴)), i = angle de phase = 180° − élongation. */
  const moonLux = (moonAltDeg, elongDeg) => {
    if (moonAltDeg == null || moonAltDeg <= 0 || elongDeg == null) return 0;
    const i = 180 - elongDeg;
    return 0.25 * Math.pow(10, -0.4 * (0.026 * i + 4e-9 * Math.pow(i, 4))) * Math.sin(moonAltDeg * Math.PI / 180);
  };

  /* Nuages (Kasten & Czeplak 1980) : 1 − 0,75·N^3,4. */
  const cloudFactor = cloudPct => cloudPct == null ? 1
    : 1 - 0.75 * Math.pow(clamp(cloudPct, 0, 100) / 100, 3.4);

  /* Lumière ambiante en surface, éclairage du port NON compris. */
  const NIGHT_SKY_LUX = 0.002;
  const ambientLux = ({ sunAlt, moonAlt, elong, cloud }) =>
    (sunLux(sunAlt) + moonLux(moonAlt, elong) + NIGHT_SKY_LUX) * cloudFactor(cloud);

  const lightLevel = lux => lux >= 10 ? 'jour'
    : lux >= 0.5 ? 'crepuscule'
      : lux >= 0.05 ? 'clair-de-lune'
        : lux >= 0.008 ? 'penombre' : 'nuit-noire';

  /* Profondeur de pénombre (isolume) — HYPOTHÈSE de travail, hors score.
     z = ln(E0 / 0,01 lx) / Kd, eau côtière Kd = 0,10 m⁻¹, bornée au fond. */
  const isoluneDepth = (lux, { kd = 0.10, threshold = 0.01, bottom = 40 } = {}) => {
    if (!(lux > threshold)) return 0;
    return clamp(Math.log(lux / threshold) / kd, 0, bottom);
  };

  /* ════════════ COMPORTEMENT ════════════ */

  /* Phase comportementale (télémétrie Majorque 2012 : petite zone de ponte
     le jour près du fond, déplacements larges du coucher au lever). */
  const behaviorPhase = (sunAltDeg, rising) => {
    if (sunAltDeg > 6) return 'jour';
    if (sunAltDeg > -12) return rising ? 'aube' : 'crepuscule';
    return 'nuit';
  };

  /* Activité relative 0–1 selon l'heure (minutes du site) :
     pic étroit autour du coucher (+30 min, σ 50 min), pic d'aube plus faible,
     fond nocturne, repli diurne. */
  const activityAt = (minute, { sunrise, sunset }) => {
    const night = minute < sunrise || minute > sunset;
    let v = night ? 0.40 : 0.06;
    v += 0.62 * gauss(minute, sunset + 30, 50);
    v += 0.30 * gauss(minute, sunrise - 40, 45);
    return clamp(v, 0, 1);
  };

  /* ════════════ FACTEURS DE L'INDICE v4 ════════════ */

  /* 1 · Moment — 20 pts = 20 × activité. */
  const momentPoints = (minute, sun) => 20 * activityAt(minute, sun);

  /* 2 · Lune — 20 pts. c = (1+cos e)/2 (1 = nouvelle), f = (1−cos e)/2 (1 = pleine).
     8 + 12·c² + 4·f³ → nouvelle 20 · pleine 12 · quartier ≈ 11.5.
     Majorque (méditerranée occidentale, même pêche de loisir au coucher) :
     meilleures prises près de la nouvelle lune → priorité. Égée 2011 :
     effet positif de la pleine lune → second sommet, plus bas. */
  const moonPoints = elongDeg => {
    const e = (elongDeg ?? 90) * Math.PI / 180;
    const c = (1 + Math.cos(e)) / 2, f = (1 - Math.cos(e)) / 2;
    return 8 + 12 * c * c + 4 * f * f * f;
  };

  /* 3 · Mer — houle 12 + vent 13. Donnée absente = null : le facteur est EXCLU
     du calcul (jamais de valeur inventée), le total est ramené sur 100. */
  const wavePoints = w => w == null ? null
    : w < 0.3 ? 12 : w < 0.5 ? 10 : w < 0.8 ? 7 : w < 1.2 ? 4 : w < 1.8 ? 1 : 0;
  const windPoints = k => k == null ? null
    : k <= 10 ? 13 : k <= 15 ? 11 : k <= 20 ? 8 : k <= 30 ? 4 : k <= 40 ? 1 : 0;
  const seaPoints = (wave, wind) => {
    const a = wavePoints(wave), b = windPoints(wind);
    return a == null && b == null ? null : (a ?? 0) + (b ?? 0);
  };
  const seaMax = (wave, wind) => (wave == null ? 0 : 12) + (wind == null ? 0 : 13);

  /* 4 · Eau — 15 pts. Eau fraîche = calamars à la côte (CPUE plus fortes
     les mois froids à Majorque). Sous 12 °C l'activité baisse. */
  const waterPoints = t => t == null ? null
    : t < 12 ? 9 : t <= 15 ? 15 : t <= 17 ? 13 : t <= 19 ? 10 : t <= 21 ? 7 : t <= 23 ? 4 : 2;

  /* 5 · Pression — 10 pts. dp = variation sur 3 h (hPa). */
  const pressurePoints = (p, dp) => {
    if (dp != null && dp < -0.7) return 10;
    if (dp != null && dp > 0.7) return 5;
    if (p == null) return null;
    if (p <= 1012) return 9;
    if (p <= 1018) return 6;
    return 5;
  };

  /* 6 · Saison — 10 pts. Ponte côtière hiver–printemps en Méditerranée
     occidentale ; creux estival (petites tailles, eau chaude). */
  const SEASON = [10, 10, 9, 7, 5, 3, 2, 2, 4, 6, 8, 9];
  const seasonPoints = month => SEASON[((month % 12) + 12) % 12];

  /* Garde-fou sécurité. */
  const safetyCap = ({ stormCode, wind, gust, wave }) => {
    const reasons = [];
    if (stormCode != null && stormCode >= 95) reasons.push('orage');
    if (wind != null && wind > 40) reasons.push('vent > 40 km/h');
    if (gust != null && gust > 65) reasons.push('rafales > 65 km/h');
    if (wave != null && wave >= 2) reasons.push('houle ≥ 2 m');
    return { capped: reasons.length > 0, reasons, cap: 15 };
  };

  const MAX = { moment: 20, moon: 20, sea: 25, water: 15, pres: 10, season: 10 };

  /* Calcul complet d'un instant. Entrées :
     { minute, sunrise, sunset, elong, wave, wind, gust, sst, pressure, dp, month, stormCode } */
  const scoreAt = c => {
    const parts = {
      moment: momentPoints(c.minute, { sunrise: c.sunrise, sunset: c.sunset }),
      moon: moonPoints(c.elong),
      sea: seaPoints(c.wave, c.wind),
      water: waterPoints(c.sst),
      pres: pressurePoints(c.pressure, c.dp),
      season: seasonPoints(c.month),
    };
    const maxes = { ...MAX, sea: seaMax(c.wave, c.wind) };
    const missing = Object.keys(parts).filter(k => parts[k] == null || maxes[k] === 0);
    let raw = 0, avail = 0;
    for (const k of Object.keys(parts)) if (!missing.includes(k)) { raw += parts[k]; avail += maxes[k]; }
    if (c.wave == null && c.wind != null) missing.push('wave');
    if (c.wind == null && c.wave != null) missing.push('wind');
    const scaled = avail > 0 ? raw / avail * 100 : 0;
    const safety = safetyCap(c);
    const total = clamp(Math.round(safety.capped ? Math.min(scaled, safety.cap) : scaled), 0, 100);
    return { total, raw, avail, coverage: avail, partial: avail < 100, missing, maxes, parts, safety };
  };

  /* Paliers de lecture v4. */
  const ratingOf = s => s < 30 ? { label: 'Mauvais', level: 'low' }
    : s < 50 ? { label: 'Faible', level: 'mid' }
      : s < 65 ? { label: 'Correct', level: 'good' }
        : s < 80 ? { label: 'Bon', level: 'great' }
          : s < 90 ? { label: 'Très bon', level: 'epic' }
            : { label: 'Exceptionnel', level: 'max' };

  /* ════════════ CONSEILS D'EXPERT ════════════ */

  /* Turlutte : vision monochrome (un seul pigment, λmax 484–505 nm) → seul le
     contraste de luminance compte. */
  const jigAdvice = level => ({
    'jour': { key: 'naturel', title: 'Naturel', text: 'Teintes naturelles, reflets discrets : en plein jour le calamar voit la silhouette dans le détail.' },
    'crepuscule': { key: 'silhouette', title: 'Silhouette sombre', text: 'Turlutte sombre (rouge, brun, violet) : vue d’en dessous, elle se découpe en noir sur la surface encore claire.' },
    'clair-de-lune': { key: 'silhouette', title: 'Silhouette sous la lune', text: 'Rouge ou brun foncé : le rouge est absorbé dès quelques mètres et paraît presque noir — contraste maximal contre le ciel lunaire.' },
    'penombre': { key: 'mixte', title: 'Contraste mixte', text: 'Corps sombre + bandes phosphorescentes, animation lente avec longues pauses.' },
    'nuit-noire': { key: 'lumineux', title: 'Lumineux', text: 'Turlutte phosphorescente rechargée ou lampe immergée (LED bleue/blanche) : sans lune, seule la lumière crée du contraste.' },
  }[level]);

  /* Technique recommandée selon lumière, mer et vent. */
  const techniqueAdvice = ({ level, wave, wind }) => {
    if ((wave != null && wave >= 1.2) || (wind != null && wind > 30)) {
      return { key: 'abri', title: 'Digue abritée', text: 'Mer formée : restez à l’abri de la jetée, lancer-ramener lent avec turlutte lestée (2.5–3.0).' };
    }
    if (level === 'crepuscule') return { key: 'bord', title: 'Lancer-ramener au coucher', text: 'Créneau roi : lancez loin, laissez couler, ramenez par tirées courtes + pauses de 3–5 s. Les attaques viennent à la descente.' };
    if (level === 'nuit-noire' || level === 'penombre') return { key: 'lampe', title: 'Lampe / lamparo', text: 'Allumez et patientez 20–30 min : le calamar se tient en bordure du cône, côté ombre. Pêchez la limite lumière/ombre, pas le centre.' };
    if (level === 'clair-de-lune') return { key: 'derive', title: 'Dérive lente', text: 'Dérive en barque sur 20–35 m, turlutte à mi-eau puis près du fond ; la lune disperse les bancs, couvrez du terrain.' };
    return { key: 'repos', title: 'Repérage', text: 'De jour le calamar reste près du fond sur ses zones de ponte : préparez le matériel, repérez les herbiers et roches.' };
  };

  const GCLEngine = {
    clamp, MAX, SEASON,
    SITE_OFFSET_MS, siteMinutes, siteHour, siteMonth,
    sunLux, moonLux, cloudFactor, ambientLux, lightLevel, isoluneDepth,
    behaviorPhase, activityAt,
    momentPoints, moonPoints, wavePoints, windPoints, seaPoints, waterPoints,
    pressurePoints, seasonPoints, seaMax, safetyCap, scoreAt, ratingOf,
    jigAdvice, techniqueAdvice,
  };
  if (global) global.GCLEngine = GCLEngine;
  if (typeof module !== 'undefined' && module.exports) module.exports = GCLEngine;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : null));
