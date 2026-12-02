/* Tests du moteur v5 « Potentiel du soir » (node --test tests/*.test.mjs). */
import test from 'node:test';
import assert from 'node:assert/strict';
import E from '../assets/js/engine.js';

const L = Math.log10;
const best = { meanLog10Lux: L(0.002), wave: 0.1, wind: 5, sst: 16, month: 0, dp: -1, anom: -5, rain48: 0, stormCode: 0, gust: 10, poste: 'digue' };

test('poids : la somme des maxima vaut 100', () => {
  assert.equal(Object.values(E.MAX).reduce((a, b) => a + b, 0), 100);
});

test('potentiel parfait = 100, sans fourchette', () => {
  const r = E.potential(best);
  assert.equal(r.lo, 100); assert.equal(r.hi, 100); assert.equal(r.value, 100); assert.equal(r.partial, false);
});

test('donnée manquante → fourchette, jamais de score gonflé', () => {
  const full = E.potential({ ...best, wave: 1.4, wind: 28 });
  const noSea = E.potential({ ...best, wave: null, wind: null });
  assert.equal(noSea.partial, true);
  assert.equal(noSea.value, null);
  assert.equal(noSea.hi - noSea.lo, 30, 'houle 15 + vent 15 inconnus');
  assert.ok(noSea.lo <= full.lo && full.lo <= noSea.hi, 'la vraie valeur est dans la fourchette');
  const nothing = E.potential({ month: 0, poste: 'digue' });
  assert.equal(nothing.lo, 15, 'seule la saison est connue');
  assert.equal(nothing.hi, 100);
});

test('heure du site : UTC+1 quel que soit le fuseau', () => {
  assert.equal(E.siteHour(new Date('2026-11-06T22:00:00+01:00')), 22);
  assert.equal(E.siteHour(new Date('2026-06-21T23:30:00Z')), 0);
  assert.equal(E.siteMonth(new Date('2026-12-31T23:30:00Z')), 0);
});

test('obscurité : lune couchée = nuit noire, pleine lune haute = minimum', () => {
  assert.equal(E.darkPoints(L(0.002)), 25);
  assert.equal(E.darkPoints(L(0.25)), 8);
  assert.ok(E.darkPoints(L(0.03)) > 8 && E.darkPoints(L(0.03)) < 25);
  assert.equal(E.darkPoints(L(0.25), 'lampe'), 15, 'sous une lampe, la lune compte moins');
  assert.equal(E.darkPoints(null), null);
});

test('mer : la barque est plus exigeante que la digue', () => {
  assert.equal(E.wavePoints(0.9, 'barque'), 3);
  assert.equal(E.wavePoints(0.9, 'digue'), 9);
  assert.equal(E.windPoints(22, 'barque'), 5);
  assert.equal(E.windPoints(22, 'digue'), 5);
  assert.equal(E.windPoints(14, 'barque'), 9);
  assert.equal(E.windPoints(14, 'digue'), 12);
  for (const p of ['digue', 'barque']) {
    let prev = 99; for (let w = 0; w < 3; w += 0.05) { const v = E.wavePoints(w, p); assert.ok(v <= prev); prev = v; }
    prev = 99; for (let k = 0; k < 60; k += 1) { const v = E.windPoints(k, p); assert.ok(v <= prev); prev = v; }
  }
  assert.equal(E.wavePoints(null), null);
});

test('eau : zone 13–20 °C pleine, pénalité si bien plus chaude que la normale', () => {
  assert.equal(E.waterPoints(18, 10), 10, '18 °C en novembre (normale 19,1) = plein');
  assert.equal(E.waterPoints(16, 0), 10);
  assert.equal(E.waterPoints(19.5, 1), 8, 'février, +4 °C au-dessus de la normale');
  assert.equal(E.waterPoints(25, 7), 1);
  assert.equal(E.waterPoints(11, 1), 4);
  assert.equal(E.waterPoints(null, 1), null);
});

test('saison et eau ne comptent plus deux fois la même chose', () => {
  const winter = E.SST_NORMAL.slice(0, 3).map((t, m) => E.waterPoints(t, m));
  const autumn = [E.waterPoints(E.SST_NORMAL[10], 10), E.waterPoints(E.SST_NORMAL[11], 11)];
  assert.deepEqual([...winter, ...autumn], [10, 10, 10, 10, 10], 'eau normale = plein, en hiver comme en automne');
});

test('pression : baisse ou basse = favorable', () => {
  assert.equal(E.pressurePoints(-1, 0), 10);
  assert.equal(E.pressurePoints(0, -5), 9);
  assert.equal(E.pressurePoints(1, 0), 5);
  assert.equal(E.pressurePoints(0, 5), 5);
  assert.equal(E.pressurePoints(0.2, 1), 7);
  assert.equal(E.pressurePoints(null, null), null);
});

test('pluie 48 h', () => {
  assert.equal(E.rainPoints(0), 10); assert.equal(E.rainPoints(15), 5); assert.equal(E.rainPoints(80), 0); assert.equal(E.rainPoints(null), null);
});

test('sécurité selon le poste, données manquantes signalées', () => {
  assert.equal(E.safetyCheck({ wind: 35, poste: 'barque', gust: 20, wave: 0.3 }).danger, true);
  assert.equal(E.safetyCheck({ wind: 35, poste: 'digue', gust: 20, wave: 0.3 }).danger, false);
  assert.equal(E.safetyCheck({ wave: 1.3, poste: 'barque', wind: 5, gust: 5 }).danger, true);
  assert.equal(E.safetyCheck({ stormCode: 95, poste: 'digue' }).danger, true);
  assert.deepEqual(E.safetyCheck({ wind: 10, wave: 0.2, poste: 'digue' }).unknown, ['rafales']);
});

test('fiabilité : horizon et données manquantes', () => {
  assert.equal(E.reliability(0), 'haute');
  assert.equal(E.reliability(4), 'moyenne');
  assert.equal(E.reliability(9), 'faible');
  assert.equal(E.reliability(1, ['wave']), 'moyenne');
  assert.equal(E.reliability(0, ['wave', 'wind', 'water', 'pres']), 'faible', 'presque tout manque');
});

test('activité : pic au coucher, creux à midi', () => {
  const sun = { sunrise: 450, sunset: 1075 };
  assert.ok(E.activityAt(1105, sun) > 0.99);
  assert.ok(E.activityAt(780, sun) < 0.1);
  const night = E.activityAt(60, sun);
  assert.ok(night > 0.35 && night < 0.5);
});

test('lumière et isolume : ordres de grandeur', () => {
  assert.ok(Math.abs(E.moonLux(90, 180) - 0.25) < 1e-9);
  assert.equal(E.ambientLux({ sunAlt: -30, moonAlt: -10, elong: 0, cloud: 0 }), 0.002);
  assert.equal(E.isoluneDepth(0.002), 0);
  assert.equal(E.isoluneDepth(50000, { bottom: 12 }), 12);
});

test('conseils selon le poste', () => {
  assert.equal(E.techniqueAdvice({ level: 'crepuscule', poste: 'barque', wave: 0.2, wind: 5 }).key, 'derive');
  assert.equal(E.techniqueAdvice({ level: 'crepuscule', poste: 'digue', wave: 0.2, wind: 5 }).key, 'bord');
  assert.equal(E.techniqueAdvice({ level: 'nuit-noire', poste: 'lampe', wave: 0.2, wind: 5 }).key, 'lampe');
  assert.equal(E.techniqueAdvice({ level: 'nuit-noire', poste: 'barque', wave: 1.0, wind: 5 }).key, 'abri');
  for (const l of ['lampe', 'jour', 'crepuscule', 'clair-de-lune', 'penombre', 'nuit-noire']) assert.ok(E.jigAdvice(l).text.length > 20);
});

test('carnet : corrélation de rang', () => {
  assert.equal(E.spearman([1, 2, 3, 4], [10, 20, 30, 40]), 1);
  assert.equal(E.spearman([1, 2, 3, 4], [4, 3, 2, 1]), -1);
  assert.equal(E.spearman([1], [1]), null);
});

test('nuages inconnus : obscurité en fourchette ciel clair / ciel couvert', () => {
  const r = E.potential({ ...best, meanLog10Lux: null, meanLog10LuxRange: [L(0.2), L(0.06)] });
  assert.equal(r.partial, true);
  assert.ok(!r.missing.includes('dark'));
  assert.ok(r.ranges.dark[0] < r.ranges.dark[1]);
  assert.equal(r.hi - r.lo, Math.round(r.ranges.dark[1]) - Math.round(r.ranges.dark[0]) || r.hi - r.lo);
});
