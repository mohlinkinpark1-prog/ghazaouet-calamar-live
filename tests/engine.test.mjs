/* Tests du moteur Indice Calamar v4 (node --test tests/*.test.mjs). */
import test from 'node:test';
import assert from 'node:assert/strict';
import E from '../assets/js/engine.js';

const SUN = { sunrise: 7 * 60 + 30, sunset: 17 * 60 + 20 };
const best = { minute: SUN.sunset + 30, ...SUN, elong: 0, wave: 0.1, wind: 5, sst: 15, pressure: 1010, dp: -1, month: 0, stormCode: 0 };

test('poids : la somme des maxima vaut 100', () => {
  assert.equal(Object.values(E.MAX).reduce((a, b) => a + b, 0), 100);
});

test('score parfait = 100, invariant de bornes 0–100', () => {
  assert.equal(E.scoreAt(best).total, 100);
  const worst = { minute: 13 * 60, ...SUN, elong: 90, wave: 3, wind: 60, sst: 28, pressure: 1030, dp: 2, month: 7, stormCode: 0 };
  const w = E.scoreAt(worst);
  assert.ok(w.total >= 0 && w.total <= 15, `pire cas plafonné : ${w.total}`);
});

test('heure du site : UTC+1 quel que soit le fuseau de l’appareil', () => {
  assert.equal(E.siteHour(new Date('2026-11-06T22:00:00+01:00')), 22);
  assert.equal(E.siteHour(new Date('2026-06-21T23:30:00Z')), 0);
  assert.equal(E.siteMinutes(new Date('2026-06-21T18:45:00Z')), 19 * 60 + 45);
  assert.equal(E.siteMonth(new Date('2026-12-31T23:30:00Z')), 0, 'déjà janvier à Ghazaouet');
});

test('moment : pic au coucher, creux à midi, nuit intermédiaire', () => {
  const peak = E.momentPoints(SUN.sunset + 30, SUN);
  assert.ok(peak > 19.5 && peak <= 20, `pic ${peak}`);
  assert.ok(E.momentPoints(13 * 60, SUN) < 2, 'midi');
  const night = E.momentPoints(1 * 60, SUN);
  assert.ok(night > 7 && night < 10, `nuit ${night}`);
  assert.ok(E.momentPoints(SUN.sunrise - 40, SUN) > night, 'aube > nuit');
  for (let m = 0; m < 1440; m += 10) { const v = E.momentPoints(m, SUN); assert.ok(v >= 0 && v <= 20); }
});

test('lune : nouvelle 20 > pleine 12 > quartier', () => {
  assert.equal(E.moonPoints(0), 20);
  assert.ok(Math.abs(E.moonPoints(180) - 12) < 1e-9);
  const q = E.moonPoints(90);
  assert.ok(q > 11 && q < 12, `quartier ${q}`);
  assert.ok(E.moonPoints(30) > E.moonPoints(60), 'décroît depuis la nouvelle lune');
});

test('mer : houle et vent monotones, null si absents (jamais inventés)', () => {
  assert.equal(E.wavePoints(0.1), 12); assert.equal(E.wavePoints(0.4), 10);
  assert.equal(E.wavePoints(1.0), 4); assert.equal(E.wavePoints(2.5), 0); assert.equal(E.wavePoints(null), null);
  assert.equal(E.windPoints(8), 13); assert.equal(E.windPoints(25), 4); assert.equal(E.windPoints(50), 0); assert.equal(E.windPoints(null), null);
  assert.equal(E.seaPoints(null, null), null);
  assert.equal(E.seaPoints(null, 8), 13);
  let prev = 99; for (let w = 0; w < 3; w += 0.1) { const v = E.wavePoints(w); assert.ok(v <= prev); prev = v; }
  prev = 99; for (let k = 0; k < 60; k += 2) { const v = E.windPoints(k); assert.ok(v <= prev); prev = v; }
  assert.equal(E.seaPoints(0.1, 5), 25);
});

test('eau : 12–15 °C optimum, chaude pénalisée', () => {
  assert.equal(E.waterPoints(14), 15);
  assert.equal(E.waterPoints(18), 10);
  assert.equal(E.waterPoints(25), 2);
  assert.equal(E.waterPoints(10), 9);
  assert.equal(E.waterPoints(null), null);
});

test('pression : la tendance prime sur le niveau', () => {
  assert.equal(E.pressurePoints(1025, -1), 10);
  assert.equal(E.pressurePoints(1005, 1), 5);
  assert.equal(E.pressurePoints(1010, 0), 9);
  assert.equal(E.pressurePoints(1016, 0), 6);
  assert.equal(E.pressurePoints(1022, 0), 5);
  assert.equal(E.pressurePoints(null, null), null);
});

test('saison : hiver au sommet, été au creux', () => {
  assert.equal(E.seasonPoints(0), 10);
  assert.equal(E.seasonPoints(7), 2);
  assert.equal(Math.max(...E.SEASON), 10);
});

test('sécurité : orage, vent, houle plafonnent à 15', () => {
  for (const k of [{ stormCode: 95 }, { wind: 45 }, { gust: 70 }, { wave: 2.2 }]) {
    const r = E.scoreAt({ ...best, ...k });
    assert.ok(r.total <= 15 && r.safety.capped, JSON.stringify(k));
  }
  assert.equal(E.scoreAt(best).safety.capped, false);
});

test('paliers de lecture', () => {
  assert.equal(E.ratingOf(10).label, 'Mauvais');
  assert.equal(E.ratingOf(45).label, 'Faible');
  assert.equal(E.ratingOf(60).label, 'Correct');
  assert.equal(E.ratingOf(70).label, 'Bon');
  assert.equal(E.ratingOf(85).label, 'Très bon');
  assert.equal(E.ratingOf(95).label, 'Exceptionnel');
});

test('lumière : ordres de grandeur physiques', () => {
  assert.ok(E.sunLux(60) > 20000);
  assert.ok(Math.abs(Math.log10(E.sunLux(-6)) - Math.log10(3)) < 0.2);
  assert.equal(E.sunLux(-20), 0);
  assert.ok(Math.abs(E.moonLux(90, 180) - 0.25) < 1e-9);
  assert.equal(E.moonLux(-5, 180), 0);
  assert.ok(E.moonLux(45, 90) < E.moonLux(45, 180) * 0.2);
  assert.ok(Math.abs(E.cloudFactor(100) - 0.25) < 1e-9);
  assert.equal(E.ambientLux({ sunAlt: -30, moonAlt: -10, elong: 0, cloud: 0 }), 0.002);
  assert.equal(E.lightLevel(0.002), 'nuit-noire');
  assert.equal(E.lightLevel(0.2), 'clair-de-lune');
});

test('isolume : surface par nuit noire, plus profond sous la lune, borné', () => {
  assert.equal(E.isoluneDepth(0.002), 0);
  const full = E.isoluneDepth(0.25);
  assert.ok(full > 25 && full < 40);
  assert.equal(E.isoluneDepth(50000), 40);
  assert.equal(E.isoluneDepth(50000, { bottom: 25 }), 25);
});

test('comportement et conseils', () => {
  assert.equal(E.behaviorPhase(30, false), 'jour');
  assert.equal(E.behaviorPhase(-3, false), 'crepuscule');
  assert.equal(E.behaviorPhase(-3, true), 'aube');
  assert.equal(E.behaviorPhase(-25, false), 'nuit');
  for (const l of ['jour', 'crepuscule', 'clair-de-lune', 'penombre', 'nuit-noire']) {
    assert.ok(E.jigAdvice(l).text.length > 20);
    assert.ok(E.techniqueAdvice({ level: l, wave: 0.2, wind: 8 }).title);
  }
  assert.equal(E.techniqueAdvice({ level: 'nuit-noire', wave: 1.5, wind: 8 }).key, 'abri');
});

test('données manquantes : exclues puis score ramené sur 100, marqué partiel', () => {
  const full = E.scoreAt(best);
  assert.equal(full.partial, false); assert.equal(full.avail, 100);
  const noSea = E.scoreAt({ ...best, wave: null, sst: null });
  assert.equal(noSea.partial, true);
  assert.equal(noSea.avail, 100 - 12 - 15);
  assert.ok(noSea.missing.includes('water') && noSea.missing.includes('wave'));
  assert.equal(noSea.total, 100, 'facteurs disponibles tous parfaits → 100');
  const astro = E.scoreAt({ ...best, wave: null, wind: null, sst: null, pressure: null, dp: null });
  assert.equal(astro.avail, 50);
  assert.deepEqual(astro.missing.sort(), ['pres', 'sea', 'water'].sort());
  const half = E.scoreAt({ ...best, minute: 13 * 60, wave: null, wind: null, sst: null, pressure: null, dp: null });
  assert.ok(half.total < astro.total);
});
