# Dépenses partagées

Chaque 👥 _groupe_ dispose d'un onglet « `Comptes` » pour suivre ses 🧾 _dépenses_ communes, voir les soldes
et équilibrer les 🤝 _remboursements_ entre 🧑‍🤝‍🧑 _membres_.

## EXP-001 — Ajouter, modifier et supprimer une 🧾 _dépense_

Un 🧑‍🤝‍🧑 _membre_ du 👥 _groupe_ peut ajouter une 🧾 _dépense_ avec un libellé, un
montant strictement positif, un payeur parmi les 🧑‍🤝‍🧑 _membres_ (lui-même par
défaut) et une ⚖️ _répartition_.

- Les ajouts, modifications et suppressions sont partagés en temps réel avec
  tous les 🧑‍🤝‍🧑 _membres_ du 👥 _groupe_.
- Une personne qui n'est pas 🧑‍🤝‍🧑 _membre_ du 👥 _groupe_ ne peut ni consulter
  ni modifier les 🧾 _dépenses_ (`NOT_FOUND`).
- L'historique des 🧾 _dépenses_ et 🤝 _remboursements_ est paginé par tranches
  de 500 entrées, sans plafond fixe par 👥 _groupe_.

```gherkin
Scénario: L'👑 admin ajoute une 🧾 dépense et Gus la voit en temps réel
  Étant donné que l'👑 admin et Gus sont dans le 👥 groupe "Coloc"
  Quand l'👑 admin ouvre l'onglet "Comptes"
  Et ajoute une 🧾 dépense "Courses" de 40,00 €
  Alors Gus voit "Courses" et 40,00 € dans l'onglet "Comptes" sans recharger la page
```

## EXP-002 — Choisir la devise et la ⚖️ _répartition_ par défaut

Depuis l'onglet « `Comptes` », tout 🧑‍🤝‍🧑 _membre_ du 👥 _groupe_ ouvre en une
action les réglages des comptes, où il choisit :

- la devise du 👥 _groupe_ (`EUR`, `CAD`, `USD`, `CHF` ou `GBP` ; `EUR` par
  défaut) ;
- la ⚖️ _répartition_ par défaut entre les 🧑‍🤝‍🧑 _membres_ : parts égales (par
  défaut) ou pourcentages personnalisés totalisant 100 % (par exemple 50/50 ou
  60/40).

« Terminé » enregistre les changements et ramène aux comptes. Le retour du
téléphone y ramène sans rien enregistrer. Changer ces réglages demande du réseau.

Les réglages enregistrés s'appliquent en temps réel à tout le 👥 _groupe_.
Lorsqu'un nouveau 🧑‍🤝‍🧑 _membre_ rejoint un 👥 _groupe_ ayant une
⚖️ _répartition_ personnalisée, il reçoit automatiquement `1/N` en conservant
les proportions relatives des autres 🧑‍🤝‍🧑 _membres_.

```gherkin
Scénario: L'👑 admin choisit le dollar canadien et une ⚖️ répartition 60/40
  Étant donné que l'👑 admin et Gus sont dans le 👥 groupe "Coloc"
  Quand l'👑 admin ouvre les réglages des comptes depuis l'onglet « Comptes »
  Et choisit la devise "CAD" et une ⚖️ répartition 60 % / 40 %
  Et touche « Terminé »
  Alors les montants du 👥 groupe s'affichent en dollar canadien
  Et une nouvelle 🧾 dépense propose la ⚖️ répartition 60 % / 40 % par défaut
```

## EXP-003 — Appliquer ou personnaliser la ⚖️ _répartition_ d'une 🧾 _dépense_

Lors de l'ajout d'une 🧾 _dépense_, la ⚖️ _répartition_ par défaut du
👥 _groupe_ est pré-sélectionnée. Le 🧑‍🤝‍🧑 _membre_ peut la conserver ou la
modifier pour cette seule 🧾 _dépense_ (parts égales entre les participants
choisis ou pourcentages personnalisés totalisant 100 %), sans changer la
⚖️ _répartition_ par défaut du 👥 _groupe_.

Le partage en centimes utilise la méthode du plus fort reste : la somme des
parts individuelles vaut toujours exactement le montant de la 🧾 _dépense_.

La ⚖️ _répartition_ peut aussi se saisir en montants : chaque participant doit
exactement le montant saisi pour lui, au centime près, et la somme des
montants saisis doit valoir le montant de la 🧾 _dépense_. Modifier ensuite
cette 🧾 _dépense_ réaffiche les mêmes montants.

Modifier une 🧾 _dépense_ réaffiche la ⚖️ _répartition_ enregistrée : un
🧑‍🤝‍🧑 _membre_ qui n'y participe pas reste décoché, à 0 %.

```gherkin
Scénario: L'👑 admin modifie une 🧾 dépense à laquelle un 🧑‍🤝‍🧑 membre ne participe pas
  Étant donné que l'👑 admin et Sam sont dans le 👥 groupe "Cadeaux"
  Et que l'👑 admin a payé une 🧾 dépense "Fleurs" de 100,00 € à la charge de Sam seul
  Quand l'👑 admin ouvre la 🧾 dépense "Fleurs" pour la modifier
  Alors l'👑 admin est décoché à 0 %, Sam est à 100 % et le total vaut 100 %
  Et l'👑 admin peut enregistrer sa modification
```

Les tests lisent ce tableau : ajouter une ligne ajoute un cas de test.

| Montant (centimes) | Poids   | Parts attendues (centimes) |
| ------------------ | ------- | -------------------------- |
| `4000`             | `50,50` | `2000,2000`                |
| `10000`            | `60,40` | `6000,4000`                |
| `1000`             | `1,1,1` | `334,333,333`              |
| `1001`             | `50,50` | `501,500`                  |
| `1500`             | `70,30` | `1050,450`                 |
| `2500`             | `100,0` | `2500,0`                   |

Les pourcentages s'affichent et se saisissent à l'unité, sans décimale : des
parts égales entre trois s'affichent 34 %, 33 % et 33 %, et chacun doit la même
somme. Passer des pourcentages aux montants et inversement, sans rien saisir, ne
change ni les pourcentages ni les montants.

```gherkin
Scénario: L'👑 admin passe des pourcentages aux montants puis revient
  Étant donné que l'👑 admin et Sam sont dans le 👥 groupe "Courses"
  Et que l'👑 admin saisit une 🧾 dépense de 68,70 € répartie à 75 % et 25 %
  Quand l'👑 admin affiche les montants, puis de nouveau les pourcentages
  Alors les pourcentages valent toujours 75 % et 25 %
  Et après enregistrement, le détail de la 🧾 dépense indique 75 % et 25 %
```

## EXP-004 — Pré-remplir le libellé avec le dernier 🏪 _magasin_ coché

Quand un 🧑‍🤝‍🧑 _membre_ coche un 🛒 _élément_ rattaché à un 🏪 _magasin_ dans la
📝 _liste_, le formulaire d'ajout de 🧾 _dépense_ sur cet appareil propose par
défaut le nom de ce 🏪 _magasin_ comme libellé.

- Cette mémorisation est locale à l'appareil : les coches d'un autre
  🧑‍🤝‍🧑 _membre_ ne modifient pas le libellé proposé.
- Le nom du 🏪 _magasin_ est proposé pendant 15 minutes après la dernière coche
  d'un de ses 🛒 _éléments_. Chaque nouvelle coche relance ce délai ; une fois
  le délai écoulé, le libellé par défaut est vide.
- Si le dernier 🛒 _élément_ coché n'est rattaché à aucun 🏪 _magasin_, si ce
  🏪 _magasin_ a été supprimé, ou une fois la 🧾 _dépense_ enregistrée, le
  libellé par défaut est vide.
- Le 🧑‍🤝‍🧑 _membre_ peut décocher ou modifier ce libellé avant d'enregistrer la
  🧾 _dépense_.

```gherkin
Scénario: Cocher un 🛒 élément à la boulangerie pré-remplit la 🧾 dépense
  Étant donné que la 📝 liste contient "Baguette" dans le 🏪 magasin "Boulangerie"
  Quand l'👑 admin coche "Baguette"
  Et ouvre le formulaire d'ajout de 🧾 dépense
  Alors le libellé est pré-rempli avec "Boulangerie"
```

## EXP-005 — Proposer les libellés de 🧾 _dépenses_ courants

Lors de l'ajout d'une 🧾 _dépense_, l'app propose des libellés courants : les
libellés les plus utilisés dans le 👥 _groupe_, complétés par les 🏪 _magasins_
du 👥 _groupe_ et par des libellés du quotidien (Courses, Boulangerie,
Supermarché, Marché, Pharmacie, Restaurant…).

- Dès qu'un 🧑‍🤝‍🧑 _membre_ saisit un libellé, les propositions se filtrent sans
  distinguer les majuscules ni les accents.
- Si aucun libellé connu ne correspond à la saisie, l'app propose à la place les
  libellés courants non filtrés : il y a toujours des propositions.
- Toucher une proposition remplit aussitôt le champ libellé.

## EXP-006 — Calculer les 🧾 _dépenses_ totales, les soldes et les 🤝 _remboursements_ optimaux

L'onglet « `Comptes` » affiche :

- le total des 🧾 _dépenses_ du 👥 _groupe_ (hors 🤝 _remboursements_) ;
- le solde de chaque 🧑‍🤝‍🧑 _membre_ ;
- les 🤝 _remboursements_ optimaux entre 🧑‍🤝‍🧑 _membres_ pour ramener tous les
  soldes à zéro avec un nombre minimal de virements.

Invariants :

- La somme des soldes de tous les 🧑‍🤝‍🧑 _membres_ vaut toujours `0`.
- Appliquer tous les 🤝 _remboursements_ proposés ramène chaque solde à `0`.
- Avec `N` personnes dont le solde est non nul, il y a au plus `N - 1`
  🤝 _remboursements_ proposés.

Les tests lisent ce tableau : ajouter une ligne ajoute un cas de test.

| Soldes (centimes)                         | Virements attendus                    |
| ----------------------------------------- | ------------------------------------- |
| `A:2000,B:-2000`                          | `B->A:2000`                           |
| `A:3000,B:-1000,C:-2000`                  | `C->A:2000,B->A:1000`                 |
| `A:1500,B:1000,C:-1500,D:-1000`           | `C->A:1500,D->B:1000`                 |
| `A:800,B:700,C:-600,D:-500,E:-300,F:-100` | `C->B:600,D->A:500,E->A:300,F->B:100` |
| `A:0,B:0`                                 | ``                                    |

## EXP-007 — Valider un 🤝 _remboursement_ effectué

Chaque proposition de 🤝 _remboursement_ comporte un bouton permettant de
valider qu'il a été effectué.

- Valider enregistre un 🤝 _remboursement_ dans le 👥 _groupe_, met à jour les
  soldes en temps réel et fait disparaître la proposition réglée.
- Un 🤝 _remboursement_ n'augmente pas le total des 🧾 _dépenses_ du
  👥 _groupe_.
- Un 🤝 _remboursement_ enregistré peut être modifié (montant, payeur ou
  bénéficiaire) ou supprimé, ce qui met aussitôt les soldes à jour.

```gherkin
Scénario: Valider un 🤝 remboursement équilibre les soldes
  Étant donné que l'👑 admin et Gus sont dans le 👥 groupe "Coloc"
  Et que l'👑 admin a payé une 🧾 dépense "Courses" de 40,00 € partagée à 50/50
  Quand l'👑 admin valide le 🤝 remboursement proposé de Gus vers l'👑 admin de 20,00 €
  Alors tous les soldes valent 0,00 €
  Et le total des 🧾 dépenses reste 40,00 €
```

## EXP-008 — Conserver les 🧾 _dépenses_ passées lors de l'ajout ou du retrait d'un 🧑‍🤝‍🧑 _membre_

- L'ajout d'un nouveau 🧑‍🤝‍🧑 _membre_ dans un 👥 _groupe_ ne recalcule jamais les
  🧾 _dépenses_ ni les 🤝 _remboursements_ passés : leurs ⚖️ _répartitions_ et
  les soldes existants restent inchangés.
- Le retrait d'un 🧑‍🤝‍🧑 _membre_ du 👥 _groupe_ conserve toujours les
  🧾 _dépenses_ et 🤝 _remboursements_ passés : l'historique, les
  ⚖️ _répartitions_ et les soldes restent inchangés. La fenêtre de confirmation
  de retrait le précise au 🔑 _propriétaire_.

```gherkin
Scénario: Retirer un 🧑‍🤝‍🧑 membre conserve les 🧾 dépenses passées
  Étant donné que l'👑 admin, Bob et Gus sont dans le 👥 groupe "Coloc"
  Et que l'👑 admin a payé une 🧾 dépense "Courses" de 60,00 € partagée à parts égales entre les trois
  Quand l'👑 admin retire Gus du 👥 groupe
  Alors la fenêtre de confirmation précise que les 🧾 dépenses passées et les soldes restent inchangés
  Et après confirmation, la 🧾 dépense "Courses" reste partagée entre les trois (20,00 € chacun)
  Et le solde de Gus (-20,00 €) reste affiché dans les soldes
```

## EXP-009 — Une 🧾 _dépense_ porte un emoji

Chaque 🧾 _dépense_ porte un emoji, affiché devant son libellé dans l'historique.
Un 🤝 _remboursement_ n'en a pas.

- Lors de l'ajout, l'app propose un emoji d'après le libellé, que le
  🧑‍🤝‍🧑 _membre_ peut changer avant d'enregistrer, et de même en modifiant la
  🧾 _dépense_. Ce choix ne change pas l'emoji des autres 🧾 _dépenses_.
- Si le libellé est le nom d'un 🏪 _magasin_ du 👥 _groupe_ (sans tenir compte
  des majuscules ni des accents), la 🧾 _dépense_ reprend l'emoji de ce
  🏪 _magasin_ (MAG-005).
- Sinon, si une 🧾 _dépense_ du 👥 _groupe_ porte déjà ce libellé (sans tenir
  compte des majuscules ni des accents), l'app reprend l'emoji de la plus
  récente par date, parmi les 200 dernières 🧾 _dépenses_.
- Sinon, l'app attribue l'emoji le plus proche qu'elle connaît d'après le
  libellé (en français ou en anglais, sans tenir compte des majuscules ni des
  accents), ou `💸` si aucun mot ne correspond.
  L'emoji par défaut `💸` fait partie de ceux que l'app propose au
  🧑‍🤝‍🧑 _membre_ qui veut en choisir un autre.
- Modifier le libellé d'une 🧾 _dépense_ sans choisir d'emoji lui attribue
  l'emoji correspondant au nouveau libellé ; une 🧾 _dépense_ créée avant les
  emojis affiche l'emoji attribué d'après son libellé.

Les tests lisent ce tableau : ajouter une ligne ajoute un cas de test.

| Libellé      | Emoji |
| ------------ | ----- |
| Restaurant   | `🍽️`  |
| Essence      | `⛽`  |
| Cinéma       | `🎬`  |
| Loyer        | `🏠`  |
| Courses      | `🛒`  |
| Taxi         | `🚕`  |
| Truc inconnu | `💸`  |

```gherkin
Scénario: Une 🧾 dépense reprend l'emoji du 🏪 magasin ou un emoji d'après son libellé
  Étant donné que l'👑 admin est dans le 👥 groupe "Coloc" qui a un 🏪 magasin "Boulangerie" avec l'emoji du croissant
  Quand l'👑 admin ajoute une 🧾 dépense "Boulangerie" de 12,00 €
  Alors la 🧾 dépense "Boulangerie" affiche l'emoji du croissant
  Quand l'👑 admin ajoute une 🧾 dépense "Restaurant" de 40,00 €
  Alors la 🧾 dépense "Restaurant" affiche l'emoji de l'assiette et des couverts
  Quand l'👑 admin ajoute une 🧾 dépense "Machin" en choisissant l'emoji de la pizza
  Alors la 🧾 dépense "Machin" affiche l'emoji de la pizza

Scénario: Un libellé déjà utilisé reprend son emoji
  Étant donné que l'👑 admin a ajouté une 🧾 dépense "Minifundi" avec l'emoji du café
  Quand l'👑 admin saisit le libellé "minifundi" pour une nouvelle 🧾 dépense
  Alors l'app propose l'emoji du café
```

## EXP-010 — Choisir la date d'une 🧾 _dépense_

Une 🧾 _dépense_ porte une date : celle du jour de son ajout par défaut. Un
🧑‍🤝‍🧑 _membre_ du 👥 _groupe_ peut la choisir lors de l'ajout, par exemple pour
saisir après coup une 🧾 _dépense_ d'hier, puis la modifier avec la
🧾 _dépense_.

- La date ne peut pas être dans le futur ni antérieure à l'an 2000
  (`INVALID_ARGUMENT`).
- L'historique est classé par date : une 🧾 _dépense_ dont la date change
  retrouve sa place dans l'ordre chronologique, pour tous les
  🧑‍🤝‍🧑 _membres_ en temps réel.
- Modifier la date d'une 🧾 _dépense_ ne change ni son montant, ni sa
  ⚖️ _répartition_, ni les soldes.

```gherkin
Scénario: L'👑 admin saisit une 🧾 dépense d'hier puis corrige sa date
  Étant donné que l'👑 admin et Gus sont dans le 👥 groupe "Coloc"
  Quand l'👑 admin ajoute une 🧾 dépense "Courses" de 40,00 € datée d'hier
  Alors Gus voit "Courses" datée d'hier dans l'onglet "Comptes"
  Quand l'👑 admin modifie la date de "Courses" pour une semaine plus tôt
  Alors Gus voit "Courses" datée d'il y a une semaine
  Et le total des 🧾 dépenses reste 40,00 €
```

## EXP-011 — Annuler la suppression d'une 🧾 _dépense_

Juste après avoir supprimé une 🧾 _dépense_ ou un 🤝 _remboursement_, l'app
propose au 🧑‍🤝‍🧑 _membre_ d'annuler la suppression pendant quelques secondes.
S'il annule, l'entrée revient à l'identique (libellé, emoji, montant, payeur,
date et ⚖️ _répartition_) et les soldes et le total retrouvent leurs valeurs
d'avant, pour tous les 🧑‍🤝‍🧑 _membres_ en temps réel.

- Une entrée ne peut être restaurée qu'une fois.
- Seul un 🧑‍🤝‍🧑 _membre_ du 👥 _groupe_ peut annuler la suppression
  (`NOT_FOUND` sinon).
- Une annulation qui parvient plus de 10 minutes après la suppression (par
  exemple après une coupure de réseau) est refusée (`NOT_FOUND`) : la
  suppression est alors définitive.

```gherkin
Scénario: L'👑 admin supprime une 🧾 dépense puis annule
  Étant donné que l'👑 admin et Gus sont dans le 👥 groupe "Coloc"
  Et que l'👑 admin a payé une 🧾 dépense "Courses" de 40,00 € partagée à 50/50
  Quand l'👑 admin supprime la 🧾 dépense "Courses"
  Et appuie sur "Annuler"
  Alors Gus voit de nouveau "Courses" de 40,00 € dans l'onglet "Comptes"
  Et le total des 🧾 dépenses vaut 40,00 €
```
