# Listes secondaires

Pour un week-end ou de petites vacances, un 👥 _groupe_ garde ses
🧑‍🤝‍🧑 _membres_ et ses 🧾 _dépenses_ communes, mais fait ses courses ailleurs. Il ajoute une
📍 _liste secondaire_ à côté de sa 🏠 _liste principale_, qui l'attend telle
quelle pour le retour.

## LST-001 — Ajouter une 📍 _liste secondaire_ à un 👥 _groupe_

Chaque 👥 _groupe_ a une 🏠 _liste principale_ dès sa création. Elle ne se
supprime pas. Tout 🧑‍🤝‍🧑 _membre_ peut ajouter une 📍 _liste secondaire_ en lui
donnant un nom ; elle s'ouvre aussitôt, vide, et tous les 🧑‍🤝‍🧑 _membres_ la
voient en temps réel.

- Le nom n'est pas vide et fait au plus 80 caractères. Deux
  📍 _listes secondaires_ d'un même 👥 _groupe_ n'ont pas le même nom (sans tenir compte
  des majuscules ni des accents).
- Un 👥 _groupe_ a au plus 10 📍 _listes secondaires_.
- Une personne qui n'est pas 🧑‍🤝‍🧑 _membre_ du 👥 _groupe_ ne peut ni les voir,
  ni les modifier (`NOT_FOUND`).

```gherkin
Scénario: L'👑 admin prépare ses courses chez Papy
  Étant donné que l'👑 admin et Gus sont dans le 👥 groupe "Famille"
  Et que la 🏠 liste principale contient "Pommes"
  Quand l'👑 admin crée la 📍 liste secondaire "Chez Papy"
  Alors "Chez Papy" est ouverte et vide
  Et Gus voit "Chez Papy" parmi les 📝 listes du 👥 groupe sans recharger la page
```

## LST-002 — Chaque 📝 _liste_ a ses 🛒 _éléments_ et ses 🏪 _magasins_

La 🏠 _liste principale_ et chaque 📍 _liste secondaire_ sont indépendantes :
chacune a ses 🛒 _éléments_ à faire et faits, ses 🏪 _magasins_, l'ordre et le
🏪 _magasin_ retenus pour ses 🛒 _éléments_ (ORD-001, MAG-003), et ses propres
limites (ITM-003, MAG-001).

- Un même 🛒 _élément_ peut être à faire dans plusieurs 📝 _listes_ à la fois.
  L'ajouter, le cocher ou le retirer dans l'une ne change rien aux autres.
- Une 📝 _liste_ propose les 🛒 _éléments_ courants du 👥 _groupe_ (SUG-001), même
  ceux qui sont déjà à faire dans une autre.
- Un 🛒 _élément_ ne se range que dans un 🏪 _magasin_ de sa 📝 _liste_.
- L'historique, le catalogue et les emojis des 🛒 _éléments_ (EMJ-005,
  EMJ-006), ainsi que les 🧾 _dépenses_, restent communs au 👥 _groupe_. Le
  🏪 _magasin_ proposé pour une 🧾 _dépense_ (EXP-004) peut venir de n'importe
  quelle 📝 _liste_.

```gherkin
Scénario: Les pommes de Toulouse et celles de chez Papy
  Étant donné que la 🏠 liste principale contient "Pommes" dans le 🏪 magasin "Primeur"
  Et que la 📍 liste secondaire "Chez Papy" est ouverte
  Quand l'👑 admin ajoute "Pommes" à "Chez Papy"
  Alors "Pommes" est hors 🏪 magasin dans "Chez Papy"
  Quand il coche "Pommes" dans "Chez Papy"
  Et qu'il revient à la 🏠 liste principale
  Alors "Pommes" y est toujours à faire, dans "Primeur"
```

## LST-003 — Passer d'une 📝 _liste_ à l'autre

Depuis l'onglet « `Liste` », un 🧑‍🤝‍🧑 _membre_ voit toutes les 📝 _listes_ du
👥 _groupe_ avec, pour chacune, le nombre de ses 🛒 _éléments_ à faire, et
ouvre celle de son choix. Une 📍 _liste secondaire_ ouverte affiche son nom et
celui de son 👥 _groupe_.

- L'app rouvre la dernière 📝 _liste_ ouverte sur l'appareil. Chaque
  🧑‍🤝‍🧑 _membre_ choisit la sienne sans changer celle des autres.
- Sans réseau, toutes les 📝 _listes_ s'ouvrent et se modifient (OFF-001).

```gherkin
Scénario: L'👑 admin note une course pour le retour
  Étant donné que la 📍 liste secondaire "Chez Papy" est ouverte et contient "Piles"
  Quand l'👑 admin ouvre la 🏠 liste principale et y ajoute "Ampoule"
  Et qu'il rouvre "Chez Papy"
  Alors il voit "Piles" et pas "Ampoule"
  Quand il recharge la page
  Alors "Chez Papy" est toujours ouverte
```

## LST-004 — Renommer une 📍 _liste secondaire_

Tout 🧑‍🤝‍🧑 _membre_ peut renommer une 📍 _liste secondaire_, avec les mêmes
règles de nom qu'à la création. Le nouveau nom est partagé en temps réel.

```gherkin
Scénario: L'👑 admin renomme la 📝 liste de chez Papy
  Étant donné que le 👥 groupe "Famille" a la 📍 liste secondaire "Papy"
  Quand l'👑 admin la renomme "Chez Papy"
  Alors Gus voit "Chez Papy" sans recharger la page
```

## LST-005 — Supprimer une 📍 _liste secondaire_

Tout 🧑‍🤝‍🧑 _membre_ peut supprimer une 📍 _liste secondaire_, après
confirmation. S'il y reste des 🛒 _éléments_ à faire, il choisit :

- de les garder : ils rejoignent la 🏠 _liste principale_, chacun dans son
  🏪 _magasin_ habituel (MAG-003), en dernière place. Un 🛒 _élément_ déjà à
  faire dans la 🏠 _liste principale_ n'y est pas ajouté en double ;
- ou de tout supprimer.

Les 🛒 _éléments_ faits et les 🏪 _magasins_ de la 📍 _liste secondaire_ sont
supprimés avec elle. Les 🧾 _dépenses_ du 👥 _groupe_ ne changent pas. Qui
avait cette 📝 _liste_ ouverte retrouve la 🏠 _liste principale_.

Si garder les 🛒 _éléments_ dépasse la limite de la 🏠 _liste principale_
(ITM-003), la suppression est refusée et rien ne change.

```gherkin
Scénario: L'👑 admin rentre de chez Papy
  Étant donné que la 🏠 liste principale contient "Pommes"
  Et que la 📍 liste secondaire "Chez Papy" contient "Pommes" et "Piles" à faire
  Quand l'👑 admin supprime "Chez Papy" en gardant ses 🛒 éléments
  Alors la 🏠 liste principale contient une fois "Pommes", puis "Piles"
  Et "Chez Papy" n'existe plus pour aucun 🧑‍🤝‍🧑 membre
```
