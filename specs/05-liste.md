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

## EMJ-002 — L'👑 _administrateur_ gère le catalogue d'emojis

Seul l'👑 _administrateur_ peut personnaliser l'emoji d'un 🛒 _élément_, depuis
la section « Catalogue » de sa page 👤 _compte_. Un simple 🙂 _utilisateur_ ou
un 🎟️ _invité_ ne peut pas modifier l'emoji d'un 🛒 _élément_.

- La section « Par défaut » liste les 🛒 _éléments_ dotés d'un emoji par défaut
  et propose un champ de recherche.
- Attribuer un emoji personnalisé à un 🛒 _élément_ qui en a déjà un par défaut
  le déplace dans la section « Emojis personnalisés » et remplace son emoji
  dans toutes les 📝 _listes_.
- Tout 🛒 _élément_ ajouté sans emoji par défaut apparaît dans la section
  « En attente » ; l'👑 _administrateur_ peut lui attribuer un emoji
  personnalisé, ce qui le déplace dans « Emojis personnalisés » et l'applique
  dans toutes les 📝 _listes_.
- Retirer un emoji personnalisé rétablit l'emoji par défaut s'il en existe un.

```gherkin
Scénario: L'👑 admin personnalise un emoji par défaut et un élément en attente
  Étant donné que l'👑 admin a ajouté "Lait" et "Truc inconnu" à une 📝 liste
  Quand l'👑 admin ouvre la section « Catalogue » de son 👤 compte
  Et attribue un emoji personnalisé à "Lait" depuis la section « Par défaut »
  Et attribue un emoji personnalisé à "Truc inconnu" depuis la section « En attente »
  Alors "Lait" et "Truc inconnu" apparaissent dans « Emojis personnalisés »
  Et leurs nouveaux emojis s'affichent dans la 📝 liste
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

## MAG-001 — Ranger la 📝 _liste_ par 🏪 _magasin_

Un 🧑‍🤝‍🧑 _membre_ crée un 🏪 _magasin_ dans la 📝 _liste_ en lui donnant un
nom et en y rangeant un 🛒 _élément_ à faire (MAG-004) : un 🏪 _magasin_ ne se
crée pas sans 🛒 _élément_. Le 🏪 _magasin_ se place à la fin de la 📝 _liste_,
et se déplace comme un 🛒 _élément_ (ITM-004) : les 🛒 _éléments_ à faire placés sous lui,
jusqu'au 🏪 _magasin_ suivant, sont à acheter dans ce 🏪 _magasin_. Tous les
🧑‍🤝‍🧑 _membres_ voient les mêmes 🏪 _magasins_, en temps réel.

- Un 🏪 _magasin_ ne se coche pas et n'est jamais proposé en suggestion.
- Une 📝 _liste_ a au plus 20 🏪 _magasins_, qui ne comptent pas dans la limite
  de 500 🛒 _éléments_ (ITM-003).
- Deux 🏪 _magasins_ d'une même 📝 _liste_ n'ont pas le même nom (sans tenir
  compte des majuscules ni des accents).
- Retirer un 🏪 _magasin_ laisse ses 🛒 _éléments_ dans la 📝 _liste_.
- Un 🏪 _magasin_ qui n'a plus aucun 🛒 _élément_ reste connu de la 📝 _liste_
  (MAG-004).

```gherkin
Scénario: Gus range le pain à la boulangerie
  Étant donné que l'👑 admin et Gus sont dans le 👥 groupe "Famille"
  Et que la 📝 liste contient "Lait" puis "Pain"
  Quand Gus range "Pain" dans un nouveau 🏪 magasin "Boulangerie"
  Alors l'👑 admin voit "Lait", puis le 🏪 magasin "Boulangerie", puis "Pain"
```

## MAG-002 — Déplacer un 🏪 _magasin_ avec ses 🛒 _éléments_

Déplacer un 🏪 _magasin_ emporte ses 🛒 _éléments_ à faire, dans le même ordre.
Un 🏪 _magasin_ se place avant un autre 🏪 _magasin_, tout en haut de la
📝 _liste_ ou à la fin : il ne coupe jamais un autre 🏪 _magasin_ en deux.

- Placé avant un autre 🏪 _magasin_ ou à la fin, un 🏪 _magasin_ laisse en tête
  les 🛒 _éléments_ qui n'étaient sous aucun 🏪 _magasin_.
- Placé tout en haut, un 🏪 _magasin_ prend ses 🛒 _éléments_, puis tous ceux qui
  n'étaient sous aucun 🏪 _magasin_.

```gherkin
Scénario: L'👑 admin passe au marché avant la boulangerie
  Étant donné que la 📝 liste contient le 🏪 magasin "Boulangerie" avec "Pain"
  Et le 🏪 magasin "Marché" avec "Pommes" puis "Poireaux"
  Quand l'👑 admin déplace "Marché" avant "Boulangerie"
  Alors la 📝 liste affiche "Marché", "Pommes", "Poireaux", "Boulangerie", "Pain"
```

```gherkin
Scénario: L'👑 admin range tout "Lait" et "Piles" sous un nouveau 🏪 magasin
  Étant donné que la 📝 liste contient "Lait" puis "Piles"
  Et le 🏪 magasin "Biocoop"
  Quand l'👑 admin déplace "Biocoop" tout en haut de la 📝 liste
  Alors la 📝 liste affiche "Biocoop", "Lait", "Piles"
```

## MAG-003 — Un 🛒 _élément_ retrouve son 🏪 _magasin_

L'ordre retenu (ORD-001) tient compte des 🏪 _magasins_ : quand un 🛒 _élément_
déplacé sous un 🏪 _magasin_ est ajouté de nouveau à la 📝 _liste_ et que ce
🏪 _magasin_ y est, l'🛒 _élément_ se range dans ce 🏪 _magasin_.

```gherkin
Scénario: Le pain retourne à la boulangerie
  Étant donné que la 📝 liste contient le 🏪 magasin "Boulangerie"
  Et que l'👑 admin a déplacé "Pain" juste sous "Boulangerie"
  Et que "Pain" a été retiré
  Quand l'👑 admin ajoute le 🏪 magasin "Marché" puis "Pain"
  Alors "Pain" se place juste sous "Boulangerie"
```

## MAG-004 — Ranger un 🛒 _élément_ dans un 🏪 _magasin_ existant ou nouveau

Un 🏪 _magasin_ sans 🛒 _élément_ à faire reste connu de la 📝 _liste_ : un
🧑‍🤝‍🧑 _membre_ peut y ranger un 🛒 _élément_ plus tard, sans le recréer.
Un 🛒 _élément_ à faire se range d'un seul geste dans un 🏪 _magasin_ existant,
où il se place à la fin, ou dans un nouveau 🏪 _magasin_ créé à cette occasion.

- Seul un 🛒 _élément_ à faire de la 📝 _liste_ peut être rangé : ni un 🛒 _élément_
  coché, ni un 🏪 _magasin_.
- Créer un 🏪 _magasin_ en y rangeant un 🛒 _élément_ respecte les règles de
  MAG-001 (20 au plus, noms uniques).

```gherkin
Scénario: Gus crée la boulangerie en y rangeant le pain
  Étant donné que la 📝 liste contient "Lait" puis "Pain"
  Quand Gus range "Pain" dans un nouveau 🏪 magasin "Boulangerie"
  Alors la 📝 liste affiche "Lait", puis le 🏪 magasin "Boulangerie", puis "Pain"
```

```gherkin
Scénario: Gus range un 🛒 élément dans un 🏪 magasin vide
  Étant donné que la 📝 liste contient "Lait" et le 🏪 magasin "Marché" sans 🛒 élément
  Quand Gus range "Lait" dans le 🏪 magasin "Marché"
  Alors la 📝 liste affiche le 🏪 magasin "Marché", puis "Lait"
```
