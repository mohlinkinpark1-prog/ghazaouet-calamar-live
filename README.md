# Ghazaouet Calamar Live v4 🦑 (الغزوات)

Application web de prévision de pêche au **calamar (*Loligo vulgaris*)** pour le **port de Ghazaouet** (Tlemcen, Algérie — 35,096° N · 1,860° O · UTC+1 fixe).

> v4 = reconstruction complète : nouveau score, nouveau scoremètre « Sonar », module science & comportement, corrections du fuseau horaire et des sources.

## Ce que fait l'app (v5 « Échosondeur »)

- **Potentiel du soir /100**, calculé sur la fenêtre de pêche (coucher → +3 h 30) pour comparer les soirs :
  obscurité réelle 25 · houle 15 · vent 15 · saison (a priori) 15 · eau 10 · pression 10 · pluie 48 h 10.
- **Activité maintenant (%)** : rythme jour/nuit du calamar (pic 30 min après le coucher), séparé du potentiel.
- **Poste** digue / barque / sous lampe : seuils de mer, sécurité, profondeurs et poids de l'obscurité adaptés.
- **Données manquantes = fourchette** (jamais de valeur inventée), **fiabilité** affichée (horizon + données).
- **Échogramme estimé** de la soirée : profondeur et activité du calamar (modèle), lune et coucher.
- **Le calamar en ce moment** : lumière calculée, phase de comportement, profondeur estimée, turlutte et technique.
- **14 soirs**, **lune et calendrier** (soirs passés grisés), **carnet de pêche** local avec bilan et export CSV.
- **3 modes** : sonar (nuit), jour, rouge (vision nocturne). **Hors connexion** : service worker. Vent en km/h ou nœuds. Fiche imprimable.

## Lancer

```bash
python -m http.server 8901      # puis http://localhost:8901
node --test tests/*.test.mjs     # 23 tests du moteur + astronomie (⚠ pas « node --test tests/ »)
node tools/build-single.mjs      # régénère ghazaouet-calamar-live.html
```

## Sources principales

- Cabanellas-Reboredo M., Alós J., Palmer M., Morales-Nin B. (2012) *Environmental effects on recreational squid jigging fishery catches*. ICES J. Mar. Sci. 69:1823–1830.
- Cabanellas-Reboredo M., Alós J., Palmer M., March D., O'Dor R. (2012) *Movement patterns of the European squid Loligo vulgaris during the inshore spawning season*. MEPS 466:133–144.
- Ulaş A., Aydın İ. (2011) *The effects of jig color and lunar bright on coastal squid jigging*. Afr. J. Biotechnol. 10(9):1721–1726.
- Palawe H. et al. (2021) *The effect of lunar phase on squid catches using flashing LED lights*. J. IPTEKS PSP 8(2):58–69.
- Valls M. et al. (2015) *Feeding ecology of two squid species from the western Mediterranean*. MEPS 531:207–219.
- Chung W.-S., Marshall N.J. (2016) Proc. R. Soc. B — vision monochrome des céphalopodes côtiers (λmax 484–505 nm).
- Laptikhovsky V. et al. (2025) — écologie de la reproduction des *Loligo* (pontes de 3 à 550 m en Méditerranée).
- Données © Open-Meteo (CC BY 4.0).

## Données réelles, plusieurs sources (testées depuis le navigateur, sans clé)

| Donnée | Source principale | Secours 1 | Secours 2 |
|---|---|---|---|
| Vent, rafales, pression, nuages, pluie | Open-Meteo (ECMWF/ICON, avec 3 jours d'historique) | MET Norway (sans rafales) | NOAA GFS via PacIOOS ERDDAP (point en mer 35,5° N) |
| Houle | Open-Meteo Marine | — (aucune autre source gratuite couvrant la Méditerranée) | — |
| Température de l'eau | Open-Meteo Marine | Satellite NOAA Coral Reef Watch (observation quotidienne 5 km) | — |
| Soleil, lune | Calcul astronomique local | — | — |

**Aucune valeur inventée** : une donnée manquante transforme le potentiel en fourchette [connu, connu + maxima manquants]. Sans connexion, l'app réutilise les dernières données réelles (≤ 24 h) en l'indiquant.

## Limites

Les études donnent le sens des effets, pas des poids : la répartition des 100 points est un choix d'expert documenté dans l'onglet Méthode. Les deux études lunaires se contredisent (Majorque : nouvelle lune ; Égée : pleine lune). Le solunaire n'est pas validé et ne compte plus. La profondeur « isolume » est un modèle illustratif. Outil d'aide à la décision : la mer reste imprévisible.
