# Cahier des charges --- FinancePilot

## SaaS de pilotage financier pour PME

**Version :** 1.0\
**Statut :** Document de cadrage fonctionnel et technique pour démarrage
avec Claude Code\
**Marché de lancement :** Maroc\
**Marché cible à terme :** International\
**Nom du produit :** FinancePilot (nom provisoire)\
**Devise par défaut :** MAD (dirham marocain)\
**Langues prévues :** Français, anglais et arabe (interface RTL à
prévoir)

------------------------------------------------------------------------

## 1. Présentation du projet

### 1.1 Contexte

Les petites et moyennes entreprises utilisent souvent plusieurs outils
pour suivre leurs finances : fichiers Excel, comptes bancaires,
logiciels de facturation, documents fournisseurs et outils comptables.
Les données sont dispersées, ce qui rend difficile l'analyse de la
rentabilité, le suivi des paiements et la prévision de trésorerie.

### 1.2 Vision

Créer une plateforme SaaS de gestion et d'analyse financière permettant
à une entreprise de centraliser ses données, comprendre sa situation
financière et prendre des décisions fondées sur des indicateurs fiables.

### 1.3 Objectifs

-   Centraliser les données financières dans un espace sécurisé.
-   Suivre les revenus, dépenses et transactions.
-   Mesurer la rentabilité et les marges.
-   Suivre la trésorerie et les mouvements bancaires.
-   Gérer les créances clients et les dettes fournisseurs.
-   Comparer les résultats réels aux budgets.
-   Construire des prévisions de trésorerie.
-   Générer des rapports financiers exportables.
-   Détecter les anomalies et les risques.
-   Proposer une assistance financière basée sur les données de
    l'entreprise.

### 1.4 Proposition de valeur

FinancePilot doit permettre au dirigeant de répondre rapidement à ces
questions :

-   Quelle est ma trésorerie disponible ?
-   Mon entreprise est-elle rentable ?
-   Quels sont mes revenus et mes dépenses ce mois-ci ?
-   Qui me doit de l'argent et depuis combien de temps ?
-   Quelles factures dois-je payer prochainement ?
-   Est-ce que je dépasse mon budget ?
-   Ma trésorerie risque-t-elle de devenir insuffisante ?
-   Quels postes de dépenses augmentent le plus ?

------------------------------------------------------------------------

## 2. Utilisateurs cibles et rôles

### 2.1 Personas

**Dirigeant de PME** - Consulte la situation financière globale. - Suit
les indicateurs et les alertes. - Prend les décisions de gestion.

**Responsable financier / CFO** - Analyse les résultats. - Prépare les
budgets et prévisions. - Produit les rapports financiers.

**Comptable** - Importe et vérifie les transactions. - Gère les
catégories et les rapprochements. - Prépare les exports comptables.

**Expert-comptable externe** - Accède aux entreprises qui lui ont
accordé une permission. - Consulte les données et les rapports. - Peut
valider ou commenter les éléments selon ses droits.

### 2.2 Rôles et permissions

  -----------------------------------------------------------------------
  Rôle                                Permissions principales
  ----------------------------------- -----------------------------------
  Owner                               Contrôle complet de l'organisation,
                                      abonnement et gestion des membres

  Admin                               Gestion de l'organisation,
                                      utilisateurs et paramètres

  Finance Manager                     Gestion et analyse des données
                                      financières

  Accountant                          Import, catégorisation,
                                      vérification et exports

  Analyst                             Consultation et analyse

  Viewer                              Lecture seule
  -----------------------------------------------------------------------

Les permissions doivent être appliquées côté serveur, et non uniquement
masquées dans l'interface.

------------------------------------------------------------------------

## 3. Périmètre fonctionnel

### 3.1 MVP --- Première version commercialisable

Le MVP doit inclure :

1.  Inscription, connexion et récupération de mot de passe.
2.  Création et configuration d'une organisation.
3.  Gestion des membres et rôles.
4.  Dashboard financier.
5.  Gestion des revenus.
6.  Gestion des dépenses.
7.  Gestion des transactions.
8.  Gestion des catégories.
9.  Gestion des clients et fournisseurs.
10. Suivi des créances clients.
11. Suivi des dettes fournisseurs.
12. Import CSV et Excel.
13. Export CSV et Excel.
14. Rapports financiers de base.
15. Budgets simples.
16. Prévision de trésorerie de base.
17. Notifications et alertes.
18. Journal d'audit.
19. Paramètres de l'organisation.

### 3.2 Fonctionnalités post-MVP

-   Connexion bancaire automatisée lorsque des fournisseurs compatibles
    sont disponibles.
-   Rapprochement bancaire avancé.
-   Prévisions multi-scénarios.
-   Assistant IA financier.
-   Gestion avancée des abonnements SaaS et indicateurs MRR/ARR.
-   Intégrations avec logiciels comptables et de facturation.
-   Application mobile ou PWA avancée.
-   API publique et webhooks.
-   Consolidation de plusieurs entités.
-   Gestion avancée multi-devises.

### 3.3 Hors périmètre initial

-   Remplacer intégralement un logiciel comptable réglementaire.
-   Déposer automatiquement des déclarations fiscales.
-   Exécuter des paiements bancaires.
-   Fournir des conseils fiscaux ou juridiques certifiés.
-   Garantir l'exactitude de données importées sans validation
    utilisateur.

------------------------------------------------------------------------

## 4. Modules fonctionnels détaillés

### 4.1 Authentification et onboarding

Fonctionnalités : - Inscription par email et mot de passe. - Connexion
et déconnexion. - Réinitialisation du mot de passe. - Vérification de
l'adresse email. - Création d'une organisation. - Invitation de
collaborateurs. - Acceptation ou refus d'une invitation. - Sélection de
la langue et de la devise. - Assistant de première configuration.

L'onboarding doit guider l'utilisateur dans la création de son
entreprise, l'ajout de comptes financiers et l'import de ses premières
transactions.

### 4.2 Organisations et espaces de travail

Chaque organisation dispose de son propre espace isolé.

Informations : - Nom légal et nom commercial. - Pays. - Secteur
d'activité. - Devise de base. - Fuseau horaire. - Adresse et coordonnées
facultatives. - Logo. - Exercice financier. - Paramètres régionaux.

Un utilisateur peut appartenir à plusieurs organisations, avec un rôle
différent dans chacune.

### 4.3 Dashboard financier

Le dashboard est la page principale après connexion.

Filtres : - Aujourd'hui. - Cette semaine. - Ce mois. - Ce trimestre. -
Cette année. - Période personnalisée. - Comparaison avec la période
précédente.

KPI : - Chiffre d'affaires. - Croissance du chiffre d'affaires. -
Dépenses totales. - Résultat brut. - Résultat opérationnel. - Résultat
net estimé. - Marge brute. - Marge nette. - Trésorerie disponible. -
Entrées de trésorerie. - Sorties de trésorerie. - Solde net des flux. -
Créances clients. - Dettes fournisseurs. - Fonds de roulement. - Ratio
de liquidité, lorsque les données nécessaires sont disponibles.

Visualisations : - Revenus et dépenses par période. - Évolution de la
trésorerie. - Répartition des dépenses par catégorie. - Revenus par
client. - Comparaison budget/réel. - Créances et dettes en retard.

Chaque KPI doit afficher sa définition, sa période et, lorsque possible,
sa comparaison avec la période précédente.

### 4.4 Revenus

Fonctionnalités : - Créer, modifier, consulter et archiver une entrée de
revenu. - Associer un revenu à un client. - Associer une catégorie. -
Définir une date d'émission et une date d'encaissement. - Indiquer le
statut : brouillon, émis, partiellement payé, payé, en retard, annulé. -
Ajouter une référence, une description et des pièces jointes. - Filtrer
par date, client, catégorie et statut. - Exporter les données.

### 4.5 Dépenses

Fonctionnalités : - Créer, modifier, consulter et archiver une
dépense. - Associer une dépense à un fournisseur. - Associer une
catégorie et un compte financier. - Indiquer la date de dépense et la
date de paiement. - Définir le statut : à payer, partiellement payé,
payé, en retard, annulé. - Ajouter une facture ou un justificatif. -
Définir la récurrence facultative. - Filtrer et exporter.

### 4.6 Transactions

Une transaction représente un mouvement financier enregistré.

Champs minimum : - Organisation. - Compte financier. - Date de
transaction. - Description. - Montant. - Devise. - Type : revenu,
dépense, transfert ou ajustement. - Catégorie. - Client ou fournisseur
facultatif. - Référence externe facultative. - Statut de validation. -
Source : saisie manuelle, import, intégration. - Date de création et de
modification.

Fonctionnalités : - CRUD complet. - Recherche textuelle. - Filtres
avancés. - Tri et pagination. - Détection de doublons. - Import et
export. - Historique des modifications.

Les transferts entre comptes doivent être distingués des revenus et
dépenses afin de ne pas fausser les indicateurs.

### 4.7 Comptes financiers

Types de comptes : - Compte bancaire. - Caisse. - Carte. - Compte
d'épargne. - Autre compte financier.

Champs : - Nom. - Type. - Banque ou établissement. - Devise. - Solde
initial. - Date du solde initial. - Statut actif/inactif.

La trésorerie totale doit tenir compte des soldes et des transactions
validées.

### 4.8 Catégories

-   Catégories de revenus.
-   Catégories de dépenses.
-   Sous-catégories facultatives.
-   Catégories personnalisées par organisation.
-   Catégories système proposées.
-   Couleur ou icône pour l'affichage.

Une transaction doit pouvoir être catégorisée manuellement. La
catégorisation automatique peut être ajoutée ultérieurement.

### 4.9 Clients

Informations : - Nom ou raison sociale. - Contact. - Email. -
Téléphone. - Adresse. - Identifiant fiscal facultatif. - Conditions de
paiement. - Notes.

Fonctionnalités : - Liste et recherche. - Historique des revenus. -
Montant facturé. - Montant encaissé. - Solde restant dû. - Retards de
paiement.

### 4.10 Fournisseurs

Informations : - Nom ou raison sociale. - Contact. - Email. -
Téléphone. - Adresse. - Identifiant fiscal facultatif. - Conditions de
paiement. - Notes.

Fonctionnalités : - Historique des dépenses. - Montant facturé. -
Montant payé. - Solde restant dû. - Factures à échéance.

### 4.11 Créances clients

Fonctionnalités : - Suivi des factures ou revenus à encaisser. -
Échéance et statut de paiement. - Paiement partiel. - Solde restant. -
Retards. - Liste des créances par ancienneté.

Tranches d'ancienneté recommandées : - Non échue. - 1 à 30 jours. - 31 à
60 jours. - 61 à 90 jours. - Plus de 90 jours.

### 4.12 Dettes fournisseurs

Fonctionnalités : - Suivi des factures fournisseurs. - Date d'émission
et échéance. - Paiement partiel. - Solde restant. - Statut et retard. -
Liste des paiements à venir.

### 4.13 Import de données

Formats : - CSV. - XLSX.

Étapes d'import : 1. Sélection du fichier. 2. Détection des colonnes. 3.
Association des colonnes aux champs FinancePilot. 4. Prévisualisation.
5. Validation des formats et valeurs. 6. Détection de doublons. 7.
Confirmation de l'import. 8. Rapport des lignes importées et rejetées.

L'utilisateur doit pouvoir télécharger un fichier modèle.

### 4.14 Budgets

Fonctionnalités : - Création d'un budget mensuel, trimestriel ou
annuel. - Budget par catégorie. - Budget par département ou projet, si
activé. - Comparaison budget/réel. - Calcul de l'écart en montant et en
pourcentage. - Alertes en cas de dépassement. - Révision et archivage
des budgets.

### 4.15 Trésorerie et prévisions

Fonctionnalités : - Solde de trésorerie actuel. - Historique des flux. -
Entrées et sorties attendues. - Projection de trésorerie. - Prévision
sur 30, 60, 90 jours et période personnalisée. - Scénarios optimiste,
central et prudent. - Alertes de solde faible.

Les prévisions doivent clairement distinguer les données réelles, les
échéances connues et les estimations.

### 4.16 Rapports financiers

Rapports MVP : - Résumé financier. - Revenus par période. - Dépenses par
période. - Dépenses par catégorie. - Résultat estimé. - Créances
clients. - Dettes fournisseurs. - Budget vs réel. - Flux de trésorerie.

Exports : - CSV. - XLSX. - PDF.

Les rapports doivent afficher la période, la devise et la date de
génération.

### 4.17 Assistant IA financier --- phase ultérieure

L'assistant peut : - Résumer la situation financière. - Expliquer
l'évolution d'un KPI. - Identifier les dépenses en hausse. - Signaler
des transactions inhabituelles. - Répondre à des questions sur les
données autorisées. - Proposer des pistes d'amélioration.

Contraintes : - Réponses fondées sur les données de l'organisation. -
Mentionner la période et les données utilisées. - Ne jamais inventer de
chiffres. - Indiquer lorsqu'une donnée est manquante. - Ne pas exécuter
d'action financière sans confirmation explicite. - Présenter les
recommandations comme des suggestions, non comme des conseils certifiés.

### 4.18 Notifications et alertes

Exemples : - Facture client en retard. - Facture fournisseur bientôt
due. - Dépassement budgétaire. - Solde de trésorerie faible. - Import
terminé ou échoué. - Invitation à rejoindre une organisation. - Activité
importante sur le compte.

Canaux MVP : - Notifications dans l'application. - Email pour les
événements essentiels.

------------------------------------------------------------------------

## 5. Indicateurs financiers

Les indicateurs doivent être calculés côté serveur à partir de données
validées.

  -----------------------------------------------------------------------
  Indicateur                          Définition indicative
  ----------------------------------- -----------------------------------
  Chiffre d'affaires                  Total des revenus reconnus sur la
                                      période

  Croissance du CA                    (CA période - CA précédente) / CA
                                      précédente

  Dépenses                            Total des dépenses reconnues sur la
                                      période

  Résultat brut                       Revenus - coûts directs, si les
                                      catégories sont définies

  Résultat opérationnel               Résultat brut - charges
                                      opérationnelles

  Résultat net estimé                 Revenus - dépenses selon les règles
                                      configurées

  Marge brute                         Résultat brut / revenus

  Marge nette                         Résultat net estimé / revenus

  Trésorerie disponible               Somme des soldes des comptes
                                      financiers actifs

  Flux net                            Entrées de trésorerie - sorties de
                                      trésorerie

  Créances clients                    Solde restant dû par les clients

  Dettes fournisseurs                 Solde restant dû aux fournisseurs

  Fonds de roulement                  Actifs courants - passifs courants,
                                      si disponibles

  MRR                                 Revenu récurrent mensuel,
                                      uniquement pour les entreprises
                                      SaaS

  ARR                                 MRR × 12, selon la convention
                                      retenue
  -----------------------------------------------------------------------

Les formules doivent être documentées. Les valeurs non calculables
doivent être affichées comme « données insuffisantes » plutôt que zéro.

------------------------------------------------------------------------

## 6. Expérience utilisateur et interface

### 6.1 Principes UX

-   Interface claire et professionnelle.
-   Navigation simple.
-   Priorité aux indicateurs importants.
-   Actions principales facilement accessibles.
-   Tableaux avec recherche, filtres, tri et pagination.
-   États vides utiles avec instructions.
-   Confirmation des actions destructives.
-   Messages d'erreur compréhensibles.
-   Responsive desktop, tablette et mobile.

### 6.2 Navigation principale

1.  Dashboard
2.  Transactions
3.  Revenus
4.  Dépenses
5.  Clients
6.  Fournisseurs
7.  Créances
8.  Dettes
9.  Budgets
10. Trésorerie
11. Rapports
12. Paramètres

### 6.3 Design system

Prévoir : - Couleurs et tokens cohérents. - Typographie lisible. -
Composants réutilisables. - Boutons, formulaires, tableaux, cartes KPI,
graphiques, modales et notifications. - États loading, empty, success et
error. - Accessibilité clavier et contrastes suffisants.

------------------------------------------------------------------------

## 7. Architecture technique recommandée

### 7.1 Architecture générale

Démarrer avec un **monolithe modulaire** plutôt qu'une architecture
microservices, afin de limiter la complexité du MVP tout en gardant des
modules séparés.

### 7.2 Stack proposée

**Frontend** - Next.js. - React. - TypeScript. - Tailwind CSS. -
shadcn/ui. - Recharts pour les graphiques.

**Backend** - NestJS. - TypeScript. - API REST documentée avec
OpenAPI/Swagger.

**Données** - PostgreSQL. - Prisma ORM.

**Traitements asynchrones** - Redis. - BullMQ pour les imports, exports
et tâches planifiées.

**Infrastructure** - Docker. - Docker Compose pour le développement. -
CI/CD. - Stockage sécurisé des fichiers.

### 7.3 Principes d'architecture

-   Modules métier indépendants.
-   Validation des entrées côté serveur.
-   Calculs financiers côté backend.
-   API versionnée.
-   Gestion centralisée des erreurs.
-   Logs structurés.
-   Configuration par variables d'environnement.
-   Secrets jamais stockés dans le code.
-   Documentation des endpoints.

### 7.4 Modules backend suggérés

-   AuthModule
-   UsersModule
-   OrganizationsModule
-   MembersModule
-   AccountsModule
-   TransactionsModule
-   CategoriesModule
-   CustomersModule
-   SuppliersModule
-   ReceivablesModule
-   PayablesModule
-   BudgetsModule
-   CashFlowModule
-   ReportsModule
-   ImportsModule
-   NotificationsModule
-   BillingModule
-   AuditModule

------------------------------------------------------------------------

## 8. Modèle de données initial

Entités principales recommandées :

-   `User`
-   `Organization`
-   `OrganizationMember`
-   `FinancialAccount`
-   `Transaction`
-   `Category`
-   `Customer`
-   `Supplier`
-   `Invoice`
-   `SupplierBill`
-   `Payment`
-   `Budget`
-   `BudgetLine`
-   `ExchangeRate`
-   `Notification`
-   `AuditLog`
-   `Subscription`

### 8.1 Règles de données

-   Chaque donnée financière doit être rattachée à une organisation.
-   Les données doivent être isolées entre organisations.
-   Les montants doivent utiliser un type décimal précis (`NUMERIC` en
    base), jamais un flottant binaire pour les calculs financiers.
-   La devise doit être enregistrée explicitement.
-   Les dates doivent être stockées et affichées selon des règles
    cohérentes de fuseau horaire.
-   Les transactions validées ne doivent pas être supprimées
    silencieusement : prévoir annulation, archivage ou journalisation.
-   Les changements sensibles doivent être audités.

------------------------------------------------------------------------

## 9. Sécurité et confidentialité

Exigences : - Authentification sécurisée. - Hash des mots de passe avec
un algorithme robuste. - Vérification email. - Contrôle d'accès basé sur
les rôles. - Isolation stricte des organisations. - Validation et
assainissement des entrées. - Protection contre les attaques courantes
web. - Limitation de débit sur les endpoints sensibles. - Journalisation
des actions importantes. - Sauvegardes régulières. - Gestion sécurisée
des secrets. - Politique de conservation et suppression des données. -
Export et suppression des données d'une organisation selon les règles
applicables.

L'accès à une organisation doit être vérifié dans chaque opération
backend utilisant son identifiant.

------------------------------------------------------------------------

## 10. Multi-devises et localisation

-   Devise par défaut : MAD.
-   Prise en charge des devises ISO 4217.
-   Stockage de la devise sur chaque transaction.
-   Conversion vers la devise de base uniquement si un taux est
    disponible.
-   Conservation du taux et de la date utilisés pour chaque conversion.
-   Affichage des montants avec format local.
-   Support futur de l'arabe et de l'interface RTL.
-   Fuseau horaire configurable par organisation.

Ne pas additionner des montants de devises différentes sans conversion
explicite.

------------------------------------------------------------------------

## 11. Abonnement SaaS et monétisation

### 11.1 Plans possibles

**Free / Trial** - Limite d'utilisateurs. - Limite de transactions ou
période d'essai. - Modules de base.

**Starter** - Dashboard. - Transactions. - Import/export. - Rapports de
base.

**Business** - Budgets. - Prévisions. - Membres supplémentaires. -
Rapports avancés.

**Pro** - Assistant IA. - Scénarios avancés. - Intégrations. -
Fonctionnalités premium.

Les limites exactes, prix et modes de paiement seront définis après
validation du marché.

### 11.2 Gestion des abonnements

-   Plan actif.
-   Date de début et de renouvellement.
-   Statut : trial, actif, paiement en retard, suspendu, annulé.
-   Historique des changements de plan.
-   Limites fonctionnelles par plan.
-   Page de facturation.

------------------------------------------------------------------------

## 12. Exigences non fonctionnelles

### Performance

-   Chargement rapide des pages principales.
-   Pagination côté serveur pour les grandes listes.
-   Indexation des champs de recherche.
-   Agrégations financières optimisées.
-   Traitement asynchrone des imports lourds.

### Disponibilité et fiabilité

-   Gestion des erreurs.
-   Logs et monitoring.
-   Sauvegardes.
-   Procédure de restauration documentée.

### Maintenabilité

-   TypeScript strict.
-   Code modulaire.
-   Tests automatisés.
-   Documentation technique.
-   Conventions de nommage.
-   Revue des changements.

### Accessibilité

-   Navigation clavier.
-   Contrastes lisibles.
-   Libellés accessibles.
-   Messages d'erreur associés aux champs.

------------------------------------------------------------------------

## 13. Tests et critères qualité

### 13.1 Tests requis

-   Tests unitaires des calculs financiers.
-   Tests des services backend.
-   Tests des endpoints API.
-   Tests d'intégration base de données.
-   Tests d'import CSV/XLSX.
-   Tests des permissions.
-   Tests d'isolation multi-tenant.
-   Tests des parcours critiques frontend.
-   Tests de régression.

### 13.2 Cas de test critiques

-   Un utilisateur ne peut pas consulter les données d'une autre
    organisation.
-   Un transfert entre comptes ne crée pas artificiellement un revenu ou
    une dépense.
-   Les paiements partiels recalculent correctement le solde restant.
-   Les transactions annulées sont exclues des agrégations.
-   Les montants multi-devises ne sont pas additionnés sans conversion.
-   Les doublons d'import sont détectés et présentés.
-   Les calculs financiers utilisent une précision décimale fiable.

------------------------------------------------------------------------

## 14. Roadmap de développement

### Sprint 0 --- Cadrage et fondations

-   Valider le périmètre MVP.
-   Créer le dépôt Git.
-   Définir l'architecture.
-   Initialiser frontend et backend.
-   Configurer Docker et PostgreSQL.
-   Configurer lint, formatage et tests.
-   Créer le fichier `.env.example`.

### Sprint 1 --- Authentification et organisations

-   Inscription et connexion.
-   Gestion des sessions.
-   Création d'organisation.
-   Membres et rôles.
-   Isolation des données.

### Sprint 2 --- Comptes et catégories

-   Comptes financiers.
-   Catégories.
-   Soldes initiaux.
-   Paramètres de devise.

### Sprint 3 --- Transactions

-   CRUD transactions.
-   Recherche et filtres.
-   Validation.
-   Historique et audit.

### Sprint 4 --- Revenus, dépenses et tiers

-   Revenus.
-   Dépenses.
-   Clients.
-   Fournisseurs.
-   Paiements partiels.

### Sprint 5 --- Dashboard

-   KPI.
-   Graphiques.
-   Filtres de période.
-   Comparaisons.

### Sprint 6 --- Import et export

-   Import CSV.
-   Import XLSX.
-   Mapping.
-   Validation.
-   Détection de doublons.
-   Exports.

### Sprint 7 --- Créances, dettes et budgets

-   Aging des créances.
-   Échéances fournisseurs.
-   Budgets.
-   Alertes de dépassement.

### Sprint 8 --- Trésorerie et rapports

-   Flux de trésorerie.
-   Prévisions simples.
-   Rapports PDF/CSV/XLSX.

### Sprint 9 --- Stabilisation et préparation au lancement

-   Tests complets.
-   Sécurité.
-   Monitoring.
-   Documentation.
-   Déploiement staging puis production.

------------------------------------------------------------------------

## 15. Critères d'acceptation du MVP

Le MVP est considéré comme prêt lorsque :

-   Un utilisateur peut créer un compte et une organisation.
-   Il peut inviter des collaborateurs avec des rôles.
-   Les données de chaque organisation sont isolées.
-   Il peut créer et gérer des comptes financiers.
-   Il peut créer, modifier et catégoriser des transactions.
-   Il peut gérer revenus, dépenses, clients et fournisseurs.
-   Il peut importer des transactions depuis CSV/XLSX avec
    prévisualisation.
-   Il peut exporter ses données.
-   Le dashboard affiche les KPI sur une période sélectionnée.
-   Les créances et dettes affichent les montants restants et les
    échéances.
-   Il peut créer un budget et comparer réel/budget.
-   Il peut consulter une prévision simple de trésorerie.
-   Les calculs financiers sont testés.
-   Les actions importantes sont journalisées.
-   Les erreurs sont gérées proprement.
-   La documentation d'installation et d'utilisation est disponible.

------------------------------------------------------------------------

## 16. Livrables attendus

-   Code source frontend.
-   Code source backend.
-   Schéma de base de données et migrations.
-   Documentation API.
-   Fichier Docker Compose.
-   Fichier `.env.example`.
-   Tests automatisés.
-   Documentation d'installation.
-   Documentation utilisateur.
-   Guide de déploiement.
-   Backlog des fonctionnalités post-MVP.

------------------------------------------------------------------------

## 17. Instructions de travail avec Claude Code

Claude Code doit travailler de manière progressive et ne pas générer
toute l'application en une seule fois.

### Règles de développement

1.  Lire intégralement ce cahier des charges avant toute modification.
2.  Analyser les besoins et proposer une architecture.
3.  Identifier les ambiguïtés et les risques.
4.  Présenter le plan du Sprint 0.
5.  Attendre la validation avant de commencer.
6.  Implémenter sprint par sprint.
7.  Écrire les tests avec chaque fonctionnalité.
8.  Exécuter lint, tests et vérifications de type.
9.  Ne pas supprimer ou remplacer du code existant sans explication.
10. Ne pas inventer de données financières réelles.
11. Utiliser des données de démonstration clairement identifiées.
12. Utiliser des types décimaux précis pour les montants.
13. Vérifier l'isolation multi-tenant dans chaque endpoint.
14. Documenter les décisions techniques.
15. Fournir un résumé des fichiers créés ou modifiés à la fin de chaque
    sprint.

### Prompt initial à donner à Claude Code

``` text
Tu es un architecte logiciel senior et un développeur full-stack expérimenté en SaaS FinTech.

Lis intégralement le fichier :
CAHIER_DES_CHARGES_FINANCE_SAAS.md

Ne génère pas toute l'application en une seule fois.

Commence par :
1. Résumer le besoin et le périmètre MVP.
2. Identifier les risques fonctionnels, techniques et de sécurité.
3. Proposer l'architecture détaillée.
4. Proposer la structure du repository.
5. Définir le modèle de données initial.
6. Définir les conventions de code et de tests.
7. Préparer le plan du Sprint 0 avec les tâches et critères d'acceptation.

Ne commence aucune implémentation avant que je valide ton plan.

Contraintes :
- TypeScript strict.
- Frontend Next.js, React, Tailwind et shadcn/ui.
- Backend NestJS.
- PostgreSQL et Prisma.
- Docker Compose pour le développement.
- Architecture monolithique modulaire.
- Calculs financiers côté backend.
- Utiliser Decimal/Numeric pour les montants, jamais des float pour les calculs financiers.
- Isolation stricte des organisations.
- Tests unitaires et d'intégration.
- Aucun secret dans le code.
- Code maintenable, documenté et sécurisé.

À chaque sprint, implémente uniquement le périmètre validé, exécute les tests et présente un rapport de fin de sprint.
```

------------------------------------------------------------------------

## 18. Décisions à valider avant le lancement

-   Nom définitif du produit.
-   Positionnement exact : dashboard financier, gestion financière ou
    outil de pilotage CFO.
-   Types d'entreprises prioritaires.
-   Prix et plans d'abonnement.
-   Fournisseur de paiement.
-   Hébergement et région de stockage.
-   Politique de conservation des données.
-   Sources des taux de change.
-   Intégrations bancaires futures.
-   Niveau de conformité réglementaire requis selon les pays ciblés.

------------------------------------------------------------------------

## 19. Recommandation de lancement

Pour réduire le risque et accélérer la mise sur le marché :

1.  Commencer par les PME marocaines.
2.  Valider le problème auprès de dirigeants et comptables.
3.  Construire un MVP centré sur transactions, dashboard, import,
    créances, dettes et trésorerie.
4.  Tester avec quelques entreprises pilotes.
5.  Corriger les problèmes d'import, de catégorisation et de
    compréhension des KPI.
6.  Ajouter ensuite budgets avancés, prévisions, intégrations et
    assistant IA.
7.  Préparer l'internationalisation dès la conception, sans complexifier
    inutilement le MVP.

**Principe clé :** FinancePilot doit d'abord fournir des données
financières fiables et compréhensibles. Les fonctions d'IA et
d'automatisation ne seront utiles que si la qualité des données et les
calculs de base sont solides.
