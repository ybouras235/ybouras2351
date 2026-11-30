# ADR 0002 — Montants en précision décimale, jamais en flottant

**Statut :** accepté (Sprint 0)

## Contexte

Les flottants binaires produisent des écarts (`0.1 + 0.2 ≠ 0.3`) incompatibles avec un outil financier (CDC §8.1, §13.2).

## Décision

- **Base** : `NUMERIC(19,4)` (`Decimal @db.Decimal(19, 4)` dans Prisma). Taux de change en `NUMERIC(19,8)`.
- **Backend** : `packages/money` (decimal.js). Le type `Money` :
  - refuse les `number`, plus de 4 décimales et les valeurs hors plage `NUMERIC(19,4)` ;
  - lève `CURRENCY_MISMATCH` pour toute opération entre devises différentes ;
  - arrondit en `HALF_UP` par défaut (`HALF_EVEN` disponible) ;
  - répartit un montant sans perte de centime (`allocate`).
- **API** : montants transportés en chaînes (`"1234.50"`) avec leur devise, validés par `decimalStringSchema`.
- **Frontend** : aucun calcul, uniquement du formatage (`formatMoney`, qui passe une chaîne à `Intl.NumberFormat`).
- **Stockage** à 4 décimales, **affichage** aux unités mineures de la devise (MAD : 2, TND : 3, JPY : 0).

## Conséquences

- Le parsing des saisies et des imports (`parseAmount`) gère `1 234,56`, `1.234,56`, `1,234.56` et les négatifs comptables `(…)`. Les cas ambigus comme `1,234` se lèvent en indiquant le séparateur décimal dans le mapping d'import.
- Données CLDR : `fr-MA` formate avec un point comme séparateur de milliers (`1.234,56 MAD`). Le choix de locale d'affichage par défaut (`fr` ou `fr-MA`) sera validé avec les utilisateurs pilotes.
