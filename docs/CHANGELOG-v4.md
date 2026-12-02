# v4 — reconstruction complète (30 nov. 2026)

## Corrections
- **Fuseau horaire** : journées, périodes solunaires, créneau 20 h–02 h et calendrier étaient calculés à l'heure de l'appareil. Tout est désormais à l'heure du port (UTC+1). Tests verts sous UTC, New York, Tokyo, Alger.
- **Sources** : l'étude de Majorque (ICES 2012) donne la *nouvelle* lune, pas « nouvelle et pleine » ; la pleine lune vient de l'étude égéenne (2011). Corrigé partout.
- **Turluttes rouges** : le calamar est daltonien (un seul pigment) → explication par le contraste, plus par la couleur.
- **Prévisions** : utilisent désormais la météo et la mer **horaires** au créneau du coucher (plus la température d'eau du jour pour toute la quinzaine).
- Conseil « coefficient maximal, les calamars chassent activement » supprimé (non étayé).

## Nouveau score v4
Moment 20 · Lune 20 (nouvelle 20, pleine 12) · Mer 25 · Eau 15 · Pression 10 · Saison 10 + garde-fou sécurité.
Le solunaire sort du score (affiché pour information).

## Nouveau
Scoremètre « Sonar », module comportement en direct (lumière en lux, isolume, colonne d'eau), courbe 24 h activité + lumière, 9 fiches science, tableau des études avec niveau de preuve, guide de terrain.

## v4.1 — données réelles multi-sources
- Secours météo : MET Norway puis NOAA GFS (PacIOOS ERDDAP). Secours eau : satellite NOAA Coral Reef Watch.
- Plus aucune valeur neutre par défaut : facteur manquant exclu, score ramené sur 100, mention « score partiel ».
- Calendrier : hors prévisions, potentiel lune + saison en pointillé (*).
- Tendance de pression : passé réel, sinon tendance prévue des 3 h suivantes.

## v5.0 — « Échosondeur »
Moteur
- Potentiel du soir (fenêtre coucher → +3 h 30) séparé de l'activité instantanée : le moment ne gonfle plus chaque soir de 20 pts.
- Obscurité calculée sur la lumière réelle (lune levée ou non, phase, nuages) au lieu de la seule phase.
- Eau jugée sur la zone 13–20 °C et l'écart à la normale mensuelle de Ghazaouet (fin du double comptage avec la saison).
- Pression relative (tendance 3 h + écart à 3 jours), pluie 48 h (nouveau), saison marquée a priori.
- Données manquantes → fourchette (plus de score gonflé) ; fiabilité selon horizon et données.
- Sécurité, seuils de mer et profondeurs selon le poste (digue / barque / sous lampe).
Données
- Point NOAA GFS déplacé en mer (35,5° N) ; rafales absentes signalées ; dernières données conservées si une source tombe ; historique Open-Meteo 3 jours.
Interface
- Thème « Échosondeur » : sonar, jour, rouge (vision nocturne) ; échogramme estimé ; un seul « ce soir » ; soirs passés grisés ; nœuds ; fiche imprimable ; carnet de pêche ; hors connexion.
