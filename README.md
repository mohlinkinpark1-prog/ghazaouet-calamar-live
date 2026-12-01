# Ghazaouet Calamar Live v4 🦑 (الغزوات)

Application web de prévision de pêche au **calamar (*Loligo vulgaris*)** pour le **port de Ghazaouet** (Tlemcen, Algérie — 35,096° N · 1,860° O · UTC+1 fixe).

> v4 = reconstruction complète : nouveau score, nouveau scoremètre « Sonar », module science & comportement, corrections du fuseau horaire et des sources.

## Ce que fait l'app

- **Indice Calamar v4 /100** évalué sur un instant précis (maintenant, ou le créneau du coucher) :
  moment de la journée 20 · lune 20 · mer (houle + vent) 25 · eau 15 · pression 10 · saison 10,
  avec un **garde-fou sécurité** (orage, vent > 40 km/h, rafales > 65 km/h, houle ≥ 2 m → score plafonné à 15).
- **Scoremètre « Sonar »** : un arc empilé montre la contribution de chaque facteur ; l'anneau intérieur montre ce qu'il reste à gagner. Bascule *Maintenant / Ce soir au coucher*.
- **Le calamar en ce moment** : phase de comportement (jour / crépuscule / nuit / aube), lumière ambiante en lux (soleil + lune + nuages), profondeur probable (hypothèse de l'isolume) dessinée dans une colonne d'eau, conseils de turlutte (contraste, vision monochrome) et de technique.
- **Courbe 24 h** activité + lumière (log), levers/couchers soleil et lune, solunaire pour information.
- **14 soirs** : score au créneau du coucher avec la météo et la mer prévues à cette heure (données horaires).
- **Lune & calendrier** mensuel (potentiel * au-delà des prévisions).
- **Science** : 9 fiches (vision, rythme, lune, lumière, régime, eau, cycle de vie, pontes, vent) + tableau « ce que disent vraiment les études » avec niveau de preuve.
- **Guide de terrain** et **méthode** complète (formules, limites).

## Lancer

```bash
python -m http.server 8901      # puis http://localhost:8901
node --test tests/*.test.mjs     # tests (⚠ pas « node --test tests/ »)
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
| Vent, rafales, pression, nuages, ciel | Open-Meteo (ECMWF/ICON) | MET Norway (Institut météo norvégien) | NOAA GFS via PacIOOS ERDDAP (vent, pression) |
| Houle | Open-Meteo Marine | — (aucune autre source gratuite couvrant la Méditerranée) | — |
| Température de l'eau | Open-Meteo Marine | Satellite NOAA Coral Reef Watch (observation quotidienne 5 km) | — |
| Soleil, lune | Calcul astronomique local | — | — |

**Aucune valeur inventée** : une donnée manquante est exclue du score, qui est ramené sur 100 à partir des facteurs mesurés et marqué « score partiel ». Sans connexion, l'app réutilise les dernières données réelles (≤ 24 h) en l'indiquant.

## Limites

Les études donnent le sens des effets, pas des poids : la répartition des 100 points est un choix d'expert documenté dans l'onglet Méthode. Les deux études lunaires se contredisent (Majorque : nouvelle lune ; Égée : pleine lune). Le solunaire n'est pas validé et ne compte plus. La profondeur « isolume » est un modèle illustratif. Outil d'aide à la décision : la mer reste imprévisible.
