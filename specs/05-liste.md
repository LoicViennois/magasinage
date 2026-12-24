# Liste de magasinage

Chaque 👥 _groupe_ a une 📝 _liste_ partagée, et peut en ajouter d'autres
(voir [09-listes-secondaires.md](09-listes-secondaires.md)). Les 🛒 _éléments_ cochés passent
dans « Fait ».

## ITM-001 — La 📝 _liste_ est partagée en temps réel

Ce qu'un 🧑‍🤝‍🧑 _membre_ ajoute, coche ou retire est visible par tous les autres
🧑‍🤝‍🧑 _membres_, sans recharger la page.

```gherkin
Scénario: Gus coche le lait, l'👑 admin le voit
  Étant donné que l'👑 admin et Gus sont dans le 👥 groupe "Famille"
  Et que la 📝 liste contient "Lait"
  Quand Gus coche "Lait"
  Alors l'👑 admin voit "Fait (1)" sans recharger la page
```

## ITM-002 — Vider les 🛒 _éléments_ faits

Un 🧑‍🤝‍🧑 _membre_ peut effacer d'un coup tous les 🛒 _éléments_ cochés, pour
tout le 👥 _groupe_.

## ITM-003 — Une 📝 _liste_ a au plus 500 🛒 _éléments_ à faire

Au-delà de 500 🛒 _éléments_ non cochés, l'ajout est refusé.

Vérifiée sans e2e : règle serveur, il faudrait ajouter plus de
500 lignes dans le test.

## ITM-004 — Réordonner la 📝 _liste_

Un 🧑‍🤝‍🧑 _membre_ peut déplacer un 🛒 _élément_ à faire avant ou après un autre.
L'ordre est enregistré pour tout le 👥 _groupe_ : chaque 🧑‍🤝‍🧑 _membre_ voit les
🛒 _éléments_ à faire dans le même ordre, mis à jour en temps réel.

- Un 🛒 _élément_ ajouté se place à la fin de la 📝 _liste_.
- Un 🛒 _élément_ coché puis décoché reprend sa place.
- Un 🛒 _élément_ fait ne se déplace pas.

```gherkin
Scénario: Gus remonte le pain, l'👑 admin le voit
  Étant donné que l'👑 admin et Gus sont dans le 👥 groupe "Famille"
  Et que la 📝 liste contient "Lait" puis "Pain"
  Quand Gus déplace "Pain" avant "Lait"
  Alors l'👑 admin voit "Pain" puis "Lait" sans recharger la page
```

## ITM-005 — Les 🛒 _éléments_ faits sont triés du dernier coché au plus ancien

Dans la section « Fait », les 🛒 _éléments_ cochés apparaissent par date et
heure de coche décroissantes : le dernier 🛒 _élément_ coché est tout en haut,
pour tout le 👥 _groupe_ en temps réel.

- Décocher puis recocher un 🛒 _élément_ le place en haut de « Fait ».
- Les 🛒 _éléments_ cochés avant que la date de coche soit enregistrée restent
  affichés en bas de « Fait ».

```gherkin
Scénario: Le dernier 🛒 élément coché apparaît en haut de « Fait »
  Étant donné que l'👑 admin et Gus sont dans le 👥 groupe "Famille"
  Et que la 📝 liste contient "Lait", "Pain" puis "Œufs"
  Quand Gus coche "Œufs", puis "Lait", puis "Pain"
  Alors l'👑 admin voit dans "Fait (3)" l'ordre "Pain", "Lait", puis "Œufs" sans recharger la page
```

## ITM-006 — Renommer un 🛒 _élément_

Un 🧑‍🤝‍🧑 _membre_ peut renommer un 🛒 _élément_ de la 📝 _liste_, à faire ou
fait. Le nouveau nom est partagé en temps réel avec le 👥 _groupe_.

- Le 🛒 _élément_ garde sa place, son 🏪 _magasin_ et son état (à faire ou
  fait). Son emoji suit le nouveau nom (EMJ-001, EMJ-005).
- Le nom suit les mêmes règles qu'à l'ajout : il n'est pas vide et fait au plus
  200 caractères.
- Le 👥 _groupe_ retient le nouveau nom pour les propositions lors de l'ajout.
  Un nom qui n'avait été ajouté qu'une fois, comme une faute de frappe, est
  oublié : il n'est plus proposé, et son 🏪 _magasin_ et sa place retenus
  passent au nouveau nom.
- Une personne qui n'est pas 🧑‍🤝‍🧑 _membre_ du 👥 _groupe_ ne peut pas renommer
  (`NOT_FOUND`).

```gherkin
Scénario: Gus corrige une faute de frappe, l'👑 admin le voit
  Étant donné que l'👑 admin et Gus sont dans le 👥 groupe "Famille"
  Et que la 📝 liste contient "Lai" puis "Pain"
  Quand Gus renomme "Lai" en "Lait"
  Alors l'👑 admin voit "Lait" puis "Pain" sans recharger la page
```

## ORD-001 — Retenir l'ordre des 🛒 _éléments_

Quand un 🧑‍🤝‍🧑 _membre_ déplace manuellement un 🛒 _élément_ par rapport aux
autres, le 👥 _groupe_ retient cet ordre relatif. La prochaine fois que ces
🛒 _éléments_ sont ajoutés à la 📝 _liste_, quel que soit l'ordre d'ajout (et
sans tenir compte des majuscules ni des accents), ils se placent automatiquement
dans l'ordre retenu, jusqu'à ce qu'un 🧑‍🤝‍🧑 _membre_ les réordonne autrement.

- Un 🛒 _élément_ qui n'a jamais été réordonné se place à la fin de la
  📝 _liste_.
- Un nouveau déplacement manuel met à jour l'ordre retenu pour tout le
  👥 _groupe_.

```gherkin
Scénario: Les œufs se placent après le yaourt soja au prochain ajout
  Étant donné que l'👑 admin est dans le 👥 groupe "Famille"
  Et que la 📝 liste contient "Œufs" puis "Yaourt soja"
  Quand l'👑 admin déplace "Œufs" après "Yaourt soja"
  Et retire les deux 🛒 éléments
  Et ajoute "Œufs" puis "Yaourt soja"
  Alors la 📝 liste affiche "Yaourt soja" puis "Œufs"
```

## EMJ-001 — Chaque 🛒 _élément_ reçoit un emoji adapté

Quand un 🧑‍🤝‍🧑 _membre_ ajoute un 🛒 _élément_ à la 📝 _liste_, l'app lui
attribue automatiquement l'emoji le plus proche qu'elle connaît (en français ou
en anglais, sans tenir compte des majuscules ni des accents). Si aucun mot ne
correspond, un emoji par défaut est attribué.

Les tests lisent ce tableau : ajouter une ligne ajoute un cas de test.

| Nom             | Emoji |
| --------------- | ----- |
| Lait            | `🥛`  |
| Pain            | `🍞`  |
| Œufs            | `🥚`  |
| Yaourt soja     | `🥣`  |
| Pommes          | `🍎`  |
| Tomates cerises | `🍅`  |
| Café            | `☕`  |
| Piles AA        | `🔋`  |
| Truc inconnu    | `🛒`  |

## EMJ-002 — L'👑 _administrateur_ gère le catalogue d'emojis

Statut : obsolète depuis le 2026-12-14. Remplacée par EMJ-005 et EMJ-006.

## EMJ-003 — L'👑 _administrateur_ retrouve n'importe quel 🛒 _élément_ des 📝 _listes_

Statut : obsolète depuis le 2026-12-14. Remplacée par EMJ-005.

## EMJ-004 — Ignorer un 🛒 _élément_ en attente l'oublie

Statut : obsolète depuis le 2026-12-14. Remplacée par EMJ-006.

## EMJ-005 — Un 🧑‍🤝‍🧑 _membre_ change l'emoji d'un 🛒 _élément_ pour son 👥 _groupe_

L'emoji attribué automatiquement à un 🛒 _élément_ vient d'un mot de son nom :
il peut être inadapté (un classeur « souple » reçoit l'emoji d'une soupe). Tout
🧑‍🤝‍🧑 _membre_ d'un 👥 _groupe_ qui a un 👤 _compte_ (👑 _administrateur_ ou
🙂 _utilisateur_) peut donc changer l'emoji d'un 🛒 _élément_, depuis la
📝 _liste_ du 👥 _groupe_ (à faire ou fait) ou depuis son catalogue (EMJ-006).

- Le choix ne vaut que pour ce 👥 _groupe_ : il s'applique à tous ses
  🛒 _éléments_ de même nom, sans tenir compte des majuscules, des accents ni
  du singulier ou du pluriel, y compris ceux ajoutés ensuite, et aux
  propositions faites lors de l'ajout. Les autres 👥 _groupes_ gardent leur
  emoji.
- Un 🎟️ _invité_ ne peut pas changer un emoji : l'app l'invite à créer un
  👤 _compte_. Une personne qui n'est pas 🧑‍🤝‍🧑 _membre_ du 👥 _groupe_ ne le
  peut pas non plus.

```gherkin
Scénario: Un membre corrige l'emoji d'un élément pour son groupe
  Étant donné que "Classeur plastique souple" est dans la 📝 liste du 👥 groupe "Papeterie" et du 👥 groupe "Bureau"
  Quand un 🧑‍🤝‍🧑 membre de "Papeterie" change l'emoji de ce 🛒 élément depuis la 📝 liste
  Alors le 🛒 élément affiche le nouvel emoji dans la 📝 liste de "Papeterie"
  Et un 🎟️ invité de "Papeterie" le voit aussi, mais est invité à créer un 👤 compte s'il veut le changer
  Et la 📝 liste de "Bureau" garde l'emoji attribué automatiquement
```

## EMJ-006 — Le catalogue des 🛒 _éléments_ d'un 👥 _groupe_

Chaque 👥 _groupe_ a un catalogue de 🛒 _éléments_, que ses 🧑‍🤝‍🧑 _membres_
consultent avec l'emoji de chaque 🛒 _élément_ pour ce 👥 _groupe_.

- Il réunit les 🛒 _éléments_ par défaut de l'app et les 🛒 _éléments_ du
  👥 _groupe_ : ceux qu'il a déjà ajoutés à sa 📝 _liste_ ou dont il a choisi
  l'emoji. Chacun n'y figure qu'une fois ; un 🛒 _élément_ du 👥 _groupe_ qui
  porte le nom d'un 🛒 _élément_ par défaut compte comme 🛒 _élément_ par
  défaut.
- Un 🧑‍🤝‍🧑 _membre_ qui a un 👤 _compte_ peut retirer du catalogue un
  🛒 _élément_ du 👥 _groupe_ : le 👥 _groupe_ l'oublie. Il quitte le
  catalogue, n'est plus proposé lors de l'ajout dans ce 👥 _groupe_ et perd
  l'emoji choisi. Les 🛒 _éléments_ déjà dans la 📝 _liste_ restent, et les
  autres 👥 _groupes_ ne sont pas concernés.
- Un 🛒 _élément_ par défaut ne peut pas être retiré du catalogue.
- Un 🎟️ _invité_ ne peut rien retirer du catalogue.

```gherkin
Scénario: Un membre retire du catalogue un élément ajouté une seule fois
  Étant donné qu'un 🧑‍🤝‍🧑 membre a ajouté "Pantalon de travail" à la 📝 liste puis l'a retiré
  Et que le panneau d'ajout propose "Pantalon de travail"
  Quand il retire "Pantalon de travail" du catalogue du 👥 groupe
  Alors "Pantalon de travail" n'est plus dans le catalogue
  Et le panneau d'ajout ne le propose plus
  Et "Lait", 🛒 élément par défaut, reste dans le catalogue sans pouvoir être retiré
```

## SUG-001 — Proposer les 🛒 _éléments_ courants lors de l'ajout

À l'ouverture du panneau d'ajout (bouton `+` sur téléphone ou formulaire sur
ordinateur), l'app propose des 🛒 _éléments_ courants pour le 👥 _groupe_
(les 🛒 _éléments_ les plus souvent ajoutés par le 👥 _groupe_, complétés par
des produits du quotidien).

- Dès qu'un 🧑‍🤝‍🧑 _membre_ commence à saisir un nom, les suggestions se filtrent
  et s'enrichissent à partir du catalogue du 👥 _groupe_ (EMJ-006) : son
  historique, les 🛒 _éléments_ par défaut et ceux dont il a choisi l'emoji.
- Un 🛒 _élément_ déjà présent dans la 📝 _liste_ (à faire) n'est jamais
  proposé, sans tenir compte des majuscules, des accents ni du singulier ou du
  pluriel.
- Toucher une proposition ajoute aussitôt l'🛒 _élément_ à la 📝 _liste_ et le
  retire des propositions.

## SUG-002 — Proposer d'abord les 🛒 _éléments_ souvent achetés ensemble

Le 👥 _groupe_ retient les 🛒 _éléments_ achetés ensemble sur une même
📝 _liste_. Quand un 🛒 _élément_ est présent dans la 📝 _liste_, les
🛒 _éléments_ souvent achetés avec lui sont proposés en premier.

```gherkin
Scénario: Après avoir acheté yaourt soja et œufs ensemble, ajouter yaourt soja propose les œufs en premier
  Étant donné que l'👑 admin est dans le 👥 groupe "Famille"
  Et qu'il a déjà ajouté "Yaourt soja" et "Œufs" sur la même 📝 liste puis les a retirés
  Quand l'👑 admin ajoute "Yaourt soja"
  Alors "Œufs" est proposé en premier dans les suggestions
  Et "Yaourt soja" n'apparaît pas dans les suggestions
```

## MAG-001 — Organiser la 📝 _liste_ par 🏪 _magasin_

Un 🧑‍🤝‍🧑 _membre_ peut créer, renommer et supprimer des 🏪 _magasins_ dans la
📝 _liste_, et déplacer un 🛒 _élément_ à faire dans un 🏪 _magasin_ ou hors
🏪 _magasin_. Chaque section de 🏪 _magasin_ peut être repliée ou dépliée.
Tous les changements sont partagés en temps réel avec le 👥 _groupe_.

- Un 🏪 _magasin_ se crée, se renomme et se supprime dans l'organisation de la
  📝 _liste_ (MAG-006).
- Une 📝 _liste_ a au plus 50 🏪 _magasins_.
- Deux 🏪 _magasins_ d'une même 📝 _liste_ n'ont pas le même nom (sans tenir
  compte des majuscules ni des accents).
- Supprimer un 🏪 _magasin_ conserve ses 🛒 _éléments_ et les remet hors
  🏪 _magasin_.
- Un 🏪 _magasin_ supprimé peut être rétabli pendant 10 minutes, une seule fois,
  par tout 🧑‍🤝‍🧑 _membre_ : l'app propose « Annuler » juste après la
  suppression. Il retrouve son nom, son emoji, sa place et ses 🛒 _éléments_,
  sauf ceux rangés entre-temps dans un autre 🏪 _magasin_. S'il existe déjà un
  🏪 _magasin_ du même nom, ou si la 📝 _liste_ en a déjà 50, il n'est pas
  rétabli.

```gherkin
Scénario: Gus range le pain à la boulangerie
  Étant donné que l'👑 admin et Gus sont dans le 👥 groupe "Famille"
  Et que la 📝 liste contient "Lait" et "Pain" et un 🏪 magasin vide "Boulangerie"
  Quand Gus saisit "Pain" pour le déplacer
  Alors le 🏪 magasin "Boulangerie" apparaît en bas de la 📝 liste
  Quand Gus dépose "Pain" dans "Boulangerie"
  Alors l'👑 admin voit "Pain" dans le 🏪 magasin "Boulangerie" sans recharger la page

Scénario: L'👑 admin supprime la boulangerie par erreur
  Étant donné que la 📝 liste contient le 🏪 magasin "Boulangerie" avec "Pain"
  Quand l'👑 admin supprime "Boulangerie"
  Alors la 📝 liste affiche "Pain" hors 🏪 magasin
  Quand il annule la suppression
  Alors la 📝 liste affiche le 🏪 magasin "Boulangerie" avec "Pain"
```

## MAG-002 — Réordonner les 🏪 _magasins_ avec leurs 🛒 _éléments_

Un 🧑‍🤝‍🧑 _membre_ peut réordonner les 🏪 _magasins_ en les faisant glisser dans
l'organisation de la 📝 _liste_ (MAG-006). Chaque 🏪 _magasin_ garde ses 🛒 _éléments_ dans
leur ordre, et le nouvel ordre est partagé en temps réel avec le 👥 _groupe_.

```gherkin
Scénario: L'👑 admin passe au marché avant la boulangerie
  Étant donné que la 📝 liste contient le 🏪 magasin "Boulangerie" avec "Pain"
  Et le 🏪 magasin "Marché" avec "Pommes" puis "Poireaux"
  Quand l'👑 admin place "Marché" avant "Boulangerie"
  Alors la 📝 liste affiche le 🏪 magasin "Marché" ("Pommes", "Poireaux") avant "Boulangerie" ("Pain")
```

## MAG-003 — Un 🛒 _élément_ retrouve son 🏪 _magasin_ et son ordre

Quand un 🧑‍🤝‍🧑 _membre_ range un 🛒 _élément_ dans un 🏪 _magasin_ ou l'y
réordonne, le 👥 _groupe_ retient son 🏪 _magasin_ habituel et sa place dans
ce 🏪 _magasin_ (ORD-001). Au prochain ajout (sans tenir compte des majuscules
ni des accents), l'🛒 _élément_ rejoint automatiquement ce 🏪 _magasin_ à sa
place retenue.

- Si ce 🏪 _magasin_ a été supprimé, l'🛒 _élément_ est ajouté hors
  🏪 _magasin_.

```gherkin
Scénario: Un 🛒 élément retiré puis rajouté retrouve son 🏪 magasin et son ordre
  Étant donné que l'👑 admin est dans le 👥 groupe "Famille"
  Et que la 📝 liste a un 🏪 magasin "Boulangerie" contenant "Croissants" puis "Baguette"
  Quand l'👑 admin retire "Croissants" et "Baguette"
  Et ajoute "Baguette" puis "Croissants"
  Alors le 🏪 magasin "Boulangerie" affiche "Croissants" puis "Baguette"
```

## MAG-004 — Ranger un 🛒 _élément_ dans un 🏪 _magasin_ existant ou nouveau

Un 🏪 _magasin_ vide reste masqué dans la 📝 _liste_ au repos. Dès qu'un
🧑‍🤝‍🧑 _membre_ déplace un 🛒 _élément_ à faire, les 🏪 _magasins_ vides et une
zone « Nouveau magasin » apparaissent en bas de la 📝 _liste_ pour y déposer
l'🛒 _élément_ (en nommant le nouveau 🏪 _magasin_ au dépôt).

- Le 🏪 _magasin_ créé ainsi suit les mêmes règles (50 au plus, noms uniques).
- Un 🛒 _élément_ peut aussi être déposé sur le titre d'un 🏪 _magasin_ replié :
  il rejoint ce 🏪 _magasin_, en dernière place, sans le déplier.

```gherkin
Scénario: Gus crée la boulangerie en y déposant le pain
  Étant donné que la 📝 liste contient "Lait" et "Pain"
  Quand Gus dépose "Pain" sur la zone "Nouveau magasin" et saisit "Boulangerie"
  Alors la 📝 liste affiche "Lait", puis le 🏪 magasin "Boulangerie" contenant "Pain"
```

```gherkin
Scénario: Gus dépose le beurre sur la boulangerie repliée
  Étant donné que la 📝 liste contient "Beurre" et le 🏪 magasin "Boulangerie" replié contenant "Pain"
  Quand Gus dépose "Beurre" sur le titre de "Boulangerie"
  Alors la 📝 liste n'affiche plus "Beurre" hors 🏪 magasin
  Et le titre du 🏪 magasin "Boulangerie" indique 2 🛒 éléments
  Et "Boulangerie" reste repliée
```

## MAG-005 — Un 🏪 _magasin_ a un emoji, par défaut ou choisi

Chaque 🏪 _magasin_ porte un emoji, affiché devant son nom dans l'organisation
de la 📝 _liste_. Dans la 📝 _liste_, le titre d'un 🏪 _magasin_ montre son nom
sans son emoji.

- À la création d'un 🏪 _magasin_, le 🧑‍🤝‍🧑 _membre_ peut choisir son emoji. Sans
  choix, l'app attribue l'emoji le plus proche qu'elle connaît d'après le nom
  (en français ou en anglais, sans tenir compte des majuscules ni des accents),
  ou `🏪` si aucun mot ne correspond.
- Une fois le 🏪 _magasin_ créé, tout 🧑‍🤝‍🧑 _membre_ peut changer son emoji : l'app
  propose des emojis de commerces (boulangerie, pharmacie, boucherie…), sans
  oublier l'emoji par défaut `🏪`, et accepte n'importe quel autre emoji.
- Renommer un 🏪 _magasin_ conserve son emoji. Un 🏪 _magasin_ créé avant les
  emojis affiche l'emoji attribué d'après son nom.
- Le changement est partagé en temps réel avec le 👥 _groupe_. Une personne qui
  n'est pas 🧑‍🤝‍🧑 _membre_ du 👥 _groupe_ ne peut pas le faire (`NOT_FOUND`).

Les tests lisent ce tableau : ajouter une ligne ajoute un cas de test.

| Nom          | Emoji |
| ------------ | ----- |
| Boulangerie  | `🥖`  |
| Pharmacie    | `💊`  |
| Boucherie    | `🥩`  |
| Poissonnerie | `🐟`  |
| Supermarché  | `🛒`  |
| Marché       | `🥬`  |
| Bricolage    | `🔧`  |
| Chez Gus     | `🏪`  |

```gherkin
Scénario: Gus laisse l'app choisir l'emoji de la boulangerie, puis le change
  Étant donné que l'👑 admin et Gus sont dans le 👥 groupe "Famille"
  Quand Gus crée le 🏪 magasin "Boulangerie" sans choisir d'emoji
  Alors le 🏪 magasin "Boulangerie" affiche l'emoji de la baguette
  Quand Gus crée le 🏪 magasin "Chez Gus" en choisissant l'emoji de la maison
  Alors le 🏪 magasin "Chez Gus" affiche l'emoji de la maison
  Quand Gus change l'emoji de "Boulangerie" pour celui du croissant
  Alors l'👑 admin voit l'emoji du croissant devant "Boulangerie" sans recharger la page
```

## MAG-006 — Organiser les 🏪 _magasins_ et le catalogue sans quitter la 📝 _liste_

Depuis l'onglet « `Liste` », tout 🧑‍🤝‍🧑 _membre_ ouvre en une action
l'organisation de la 📝 _liste_, qui réunit :

- tous les 🏪 _magasins_ du 👥 _groupe_, y compris les vides, dans leur ordre,
  chacun avec le nombre de ses 🛒 _éléments_ à faire ou la mention « vide » ;
- les actions pour créer, renommer, réordonner et supprimer un 🏪 _magasin_
  (MAG-001, MAG-002) et changer son emoji (MAG-005) ;
- l'accès au catalogue des 🛒 _éléments_ du 👥 _groupe_ (EMJ-006).

« Terminé », comme le retour du téléphone, ramène à la 📝 _liste_, dans le
nouvel ordre. Le retour depuis le catalogue ramène à l'organisation de la
📝 _liste_.

```gherkin
Scénario: L'👑 admin organise ses 🏪 magasins depuis la 📝 liste
  Étant donné que la 📝 liste contient le 🏪 magasin "Primeur" avec "Pommes"
  Et un 🏪 magasin vide "Pharmacie"
  Quand l'👑 admin organise la 📝 liste
  Alors il voit "Primeur" avec « 1 à faire » et "Pharmacie" avec « vide »
  Quand il renomme "Primeur" en "Spar"
  Et qu'il touche « Terminé »
  Alors la 📝 liste affiche le 🏪 magasin "Spar" avec "Pommes"
```
