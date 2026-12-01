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
