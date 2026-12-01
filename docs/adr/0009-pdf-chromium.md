# ADR 0009 — Rapports PDF rendus par Chromium (HTML → PDF)

- **Statut :** proposé (à valider avec le rapport du Sprint 8)
- **Date :** 2026-12-01

## Contexte

Les rapports doivent être exportables en PDF (CDC §4.16), dans les trois langues de l'interface, **dont l'arabe** (écriture de droite à gauche, lettres liées). Le cadrage laissait le choix ouvert entre un générateur JavaScript (`pdfmake`) et un rendu HTML → PDF par navigateur.

## Décision

- Le serveur produit un document HTML autonome (tout le texte échappé, aucune ressource externe), puis **Chromium headless** (`playwright-core`) l'imprime en PDF A4 avec un pied de page (organisation, date de génération, numéro de page).
- Un seul navigateur est lancé au premier rapport puis réutilisé ; chaque rendu utilise un contexte isolé **sans JavaScript ni réseau**.
- `pdfmake` est écarté : sans mise en forme de l'arabe (liaisons, ordre bidirectionnel), un rapport arabe serait illisible.

## Conséquences

- L'image de production de l'API doit fournir Chromium et des polices couvrant l'arabe (ex. `fonts-dejavu`, `fonts-noto-core`). Variable facultative `PDF_CHROMIUM_PATH` ; par défaut, le Chromium installé avec Playwright.
- Coût : ~150 Mo d'image et ~100 Mo de mémoire pour le navigateur (mesuré au Sprint 9 avec le paquet Debian : ~350 Mo pour Chromium et ses polices, image API de 1,9 Go au total). Si la charge l'exige, le rendu passera dans le worker BullMQ sans changer le format des rapports.
- Les rapports CSV et XLSX restent produits sans navigateur.
