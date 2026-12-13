# Liste de magasinage

Chaque 👥 _groupe_ a une 📝 _liste_ partagée. Les 🛒 _éléments_ cochés passent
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

## EMJ-002 — L'👑 _administrateur_ passe en revue les emojis personnalisés

Tout 🧑‍🤝‍🧑 _membre_ qui a un 👤 _compte_ choisit l'emoji d'un 🛒 _élément_ depuis
la 📝 _liste_ (EMJ-005) ; ce choix est un emoji personnalisé, commun à tous les
👥 _groupes_. L'👑 _administrateur_ les passe en revue depuis la section
« Catalogue » de sa page 👤 _compte_. Cette section n'existe que pour lui : un
🙂 _utilisateur_ ou un 🎟️ _invité_ ne la voit pas.

- La section « Emojis personnalisés » liste les emojis personnalisés,
  quel que soit celui qui les a choisis. L'👑 _administrateur_ peut en changer
  un, ce qui le remplace dans toutes les 📝 _listes_, ou le retirer, ce qui
  rétablit l'emoji attribué automatiquement.
- Tout 🛒 _élément_ ajouté sans emoji reconnu apparaît dans la section
  « En attente », tant qu'il n'a pas d'emoji personnalisé. L'👑 _administrateur_
  peut lui en attribuer un, ce qui le déplace dans « Emojis personnalisés » et
  l'applique dans toutes les 📝 _listes_.
- Un 🛒 _élément_ qui reçoit un emoji personnalisé, y compris depuis une
  📝 _liste_, quitte la section « En attente ».
- Retirer l'emoji personnalisé d'un 🛒 _élément_ qui n'a pas d'emoji attribué
  automatiquement le remet dans la section « En attente ».

```gherkin
Scénario: L'👑 admin personnalise un emoji et un élément en attente
  Étant donné que l'👑 admin a ajouté "Lait" et "Truc inconnu" à une 📝 liste
  Et qu'un 🧑‍🤝‍🧑 membre a changé l'emoji de "Lait" depuis la 📝 liste
  Quand l'👑 admin ouvre la section « Catalogue » de son 👤 compte
  Alors "Lait" apparaît dans « Emojis personnalisés » et "Truc inconnu" dans « En attente »
  Quand l'👑 admin attribue un emoji personnalisé à "Truc inconnu"
  Alors "Truc inconnu" apparaît dans « Emojis personnalisés »
  Et son nouvel emoji s'affiche dans la 📝 liste
  Quand l'👑 admin retire l'emoji personnalisé de "Lait"
  Alors "Lait" retrouve son emoji automatique dans la 📝 liste
  Quand l'👑 admin retire l'emoji personnalisé de "Truc inconnu"
  Alors "Truc inconnu" revient dans la section « En attente »
```

## EMJ-003 — L'👑 _administrateur_ retrouve n'importe quel 🛒 _élément_ des 📝 _listes_

Statut : obsolète depuis le 2026-12-13. Remplacée par EMJ-005.

## EMJ-005 — Un 🧑‍🤝‍🧑 _membre_ change l'emoji d'un 🛒 _élément_ depuis la 📝 _liste_

L'emoji attribué automatiquement à un 🛒 _élément_ vient d'un mot de son nom :
il peut être inadapté (un classeur « souple » reçoit l'emoji d'une soupe). Tout
🧑‍🤝‍🧑 _membre_ d'un 👥 _groupe_ qui a un 👤 _compte_ (👑 _administrateur_ ou
🙂 _utilisateur_) peut donc changer l'emoji d'un 🛒 _élément_ de la 📝 _liste_ de
son 👥 _groupe_, à faire ou fait. Un 🎟️ _invité_ ne le peut pas, ni un
🧑‍🤝‍🧑 _membre_ pour un 🛒 _élément_ d'un 👥 _groupe_ dont il ne fait pas partie.

- Le nouvel emoji devient un emoji personnalisé, que l'👑 _administrateur_
  retrouve dans son « Catalogue » (EMJ-002). Il s'applique à tous les
  🛒 _éléments_ de même nom, sans tenir compte des majuscules, des accents ni du
  singulier ou du pluriel, dans toutes les 📝 _listes_ de tous les 👥 _groupes_,
  y compris ceux ajoutés ensuite.

```gherkin
Scénario: Un membre corrige l'emoji d'un élément deviné à tort
  Étant donné qu'un 🧑‍🤝‍🧑 membre a ajouté "Classeur plastique souple" à la 📝 liste
  Quand il change l'emoji de ce 🛒 élément depuis la 📝 liste
  Alors le 🛒 élément affiche le nouvel emoji dans la 📝 liste
  Et un autre 🧑‍🤝‍🧑 membre du 👥 groupe le voit aussi
  Et l'👑 admin le retrouve dans « Emojis personnalisés »
```

## EMJ-004 — L'👑 _administrateur_ oublie un 🛒 _élément_

Un 🛒 _élément_ ajouté une seule fois, comme « Pantalon de travail », peut ne
pas mériter d'emoji ni de suggestion. Depuis la section « Catalogue » de sa
page 👤 _compte_, l'👑 _administrateur_ oublie un 🛒 _élément_ :

- en l'ignorant dans la section « En attente » ;
- en l'oubliant dans la section « Emojis personnalisés », ce qui retire aussi
  son emoji personnalisé. C'est le cas d'un 🛒 _élément_ dont un
  🧑‍🤝‍🧑 _membre_ a changé l'emoji depuis la 📝 _liste_ (EMJ-005), qui a donc
  quitté « En attente » ;
- en le cherchant par son nom dans la section « Suggestions mémorisées », qui
  retrouve tout 🛒 _élément_ proposé lors de l'ajout, quel que soit son emoji,
  même s'il n'est ni « En attente » ni dans « Emojis personnalisés ».

Un 🛒 _élément_ oublié quitte la section, n'est plus proposé lors de l'ajout,
dans aucun 👥 _groupe_, et reprend son emoji attribué automatiquement. Les
🛒 _éléments_ déjà présents dans les 📝 _listes_ restent en place.

```gherkin
Scénario: L'👑 admin ignore un élément en attente et il n'est plus suggéré
  Étant donné que le 🧑‍🤝‍🧑 membre a ajouté "Pantalon de travail" puis l'a coché
  Et que le panneau d'ajout propose "Pantalon de travail"
  Quand l'👑 admin ignore "Pantalon de travail" dans la section « En attente » de son 👤 compte
  Alors "Pantalon de travail" disparaît de la section « En attente »
  Et le panneau d'ajout ne le propose plus

Scénario: L'👑 admin oublie un élément dont l'emoji a été changé depuis la liste
  Étant donné que le 🧑‍🤝‍🧑 membre a ajouté "Pantalon de travail", changé son emoji depuis la 📝 liste, puis l'a coché
  Et que le panneau d'ajout propose "Pantalon de travail"
  Quand l'👑 admin l'oublie dans la section « Emojis personnalisés » de son 👤 compte
  Alors "Pantalon de travail" disparaît de la section « Emojis personnalisés »
  Et le panneau d'ajout ne le propose plus

Scénario: L'👑 admin retrouve par son nom un élément proposé sans emoji personnalisé
  Étant donné que le 🧑‍🤝‍🧑 membre a ajouté "Truc" puis l'a retiré de la 📝 liste
  Et que le panneau d'ajout propose "Truc"
  Quand l'👑 admin cherche "truc" dans la section « Suggestions mémorisées » de son 👤 compte
  Et l'oublie
  Alors le panneau d'ajout ne propose plus "Truc"
```

## SUG-001 — Proposer les 🛒 _éléments_ courants lors de l'ajout

À l'ouverture du panneau d'ajout (bouton `+` sur téléphone ou formulaire sur
ordinateur), l'app propose des 🛒 _éléments_ courants pour le 👥 _groupe_
(les 🛒 _éléments_ les plus souvent ajoutés par le 👥 _groupe_, complétés par
des produits du quotidien).

- Dès qu'un 🧑‍🤝‍🧑 _membre_ commence à saisir un nom, les suggestions se filtrent
  et s'enrichissent à partir de l'historique du 👥 _groupe_ et du catalogue
  d'emojis (éléments par défaut et emojis personnalisés).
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

- L'ajout d'un 🏪 _magasin_ dans la gestion des 🏪 _magasins_ passe par le
  bouton `+` en bas à droite sur téléphone (qui ouvre le panneau d'ajout) et par
  le formulaire dans la page sur ordinateur.
- Une 📝 _liste_ a au plus 50 🏪 _magasins_.
- Deux 🏪 _magasins_ d'une même 📝 _liste_ n'ont pas le même nom (sans tenir
  compte des majuscules ni des accents).
- Supprimer un 🏪 _magasin_ conserve ses 🛒 _éléments_ et les remet hors
  🏪 _magasin_.

```gherkin
Scénario: Gus range le pain à la boulangerie
  Étant donné que l'👑 admin et Gus sont dans le 👥 groupe "Famille"
  Et que la 📝 liste contient "Lait" et "Pain" et un 🏪 magasin vide "Boulangerie"
  Quand Gus saisit "Pain" pour le déplacer
  Alors le 🏪 magasin "Boulangerie" apparaît en bas de la 📝 liste
  Quand Gus dépose "Pain" dans "Boulangerie"
  Alors l'👑 admin voit "Pain" dans le 🏪 magasin "Boulangerie" sans recharger la page
```

## MAG-002 — Réordonner les 🏪 _magasins_ avec leurs 🛒 _éléments_

Un 🧑‍🤝‍🧑 _membre_ peut réordonner les 🏪 _magasins_ en les faisant glisser dans
la gestion des 🏪 _magasins_. Chaque 🏪 _magasin_ garde ses 🛒 _éléments_ dans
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
