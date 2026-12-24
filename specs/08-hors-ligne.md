# Modifier sans réseau

Dans un 🏪 _magasin_ sans réseau, un 🧑‍🤝‍🧑 _membre_ continue d'utiliser l'app :
ses changements sont gardés sur l'appareil comme 📤 _modifications en attente_,
puis envoyés au 👥 _groupe_ au retour du réseau. L'ouverture de l'app sans
réseau est décrite par UI-007.

## OFF-001 — Modifier la 📝 _liste_ et les 🧾 _dépenses_ sans réseau

Sans réseau, un 🧑‍🤝‍🧑 _membre_ peut modifier les données déjà consultées sur
l'appareil. Chaque changement s'affiche aussitôt et devient une
📤 _modification en attente_.

| Données                     | Possible sans réseau                                                      | Attend le réseau                                    |
| --------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------- |
| 🛒 _éléments_               | ajouter, renommer, déplacer, cocher, décocher, supprimer, changer l'emoji | vider les 🛒 _éléments_ faits                       |
| 🏪 _magasins_               | ajouter, renommer, réordonner, y ranger un 🛒 _élément_, changer l'emoji  | supprimer                                           |
| 📍 _listes secondaires_     | ouvrir, modifier leurs 🛒 _éléments_ et leurs 🏪 _magasins_               | créer, renommer, supprimer                          |
| 🧾 _dépenses_               | ajouter, modifier, supprimer                                              | changer la devise et la ⚖️ _répartition_ par défaut |
| 🤝 _remboursements_         | valider, modifier, supprimer                                              |                                                     |
| 👥 _groupe_ et 🧑‍🤝‍🧑 _membres_ |                                                                           | tout                                                |

- Une action qui attend le réseau ne peut pas être demandée sans lui : elle
  redevient possible à son retour, et rien n'est envoyé d'ici là. Il en va de
  même pour créer un 👥 _groupe_ et pour la page `/account`.
- Tant que le serveur n'a pas répondu à la création d'un ✉️ _lien d'invitation_
  ou au vidage des 🛒 _éléments_ faits, l'action ne peut pas être demandée une
  deuxième fois.
- Un 🛒 _élément_, un 🏪 _magasin_ ou une 🧾 _dépense_ ajouté sans réseau se
  modifie comme les autres avant même d'être envoyé.
- Un 🛒 _élément_ ajouté sans réseau rejoint son 🏪 _magasin_ et sa place retenus
  (MAG-003, ORD-001) et reçoit son emoji (EMJ-001, EMJ-005).
- L'emoji d'un 🛒 _élément_ se change depuis la 📝 _liste_, par les
  🧑‍🤝‍🧑 _membres_ qui ont un 👤 _compte_, et vaut aussitôt pour les
  🛒 _éléments_ de même nom et les propositions (EMJ-005). Le catalogue du
  👥 _groupe_ (EMJ-006) attend le réseau.
- Le total des 🧾 _dépenses_, les soldes et les 🤝 _remboursements_ proposés
  tiennent compte des 📤 _modifications en attente_.
- Une 🧾 _dépense_ ajoutée sans réseau garde la date de sa saisie, pas celle de
  son envoi.

```gherkin
Scénario: faire ses courses dans une pharmacie sans réseau
  Étant donné que la 📝 liste contient "Pansement" et "Sirop"
  Et que je n'ai plus de réseau
  Quand je renomme "Pansement" en "Pansements"
  Et que je coche "Sirop"
  Et que j'ajoute "Aspirine"
  Et que j'ajoute une 🧾 dépense "Pharmacie" de 12,50 €
  Alors je vois ces changements aussitôt
  Quand le réseau revient
  Alors les autres 🧑‍🤝‍🧑 membres voient "Pansements" et "Aspirine" à faire, "Sirop" fait et la 🧾 dépense "Pharmacie" de 12,50 €
```

## OFF-002 — Chaque 📤 _modification en attente_ est envoyée une seule fois

Au retour du réseau, les 📤 _modifications en attente_ partent d'elles-mêmes,
dans l'ordre où elles ont été faites.

- Elles survivent à la fermeture de l'app et au redémarrage de l'appareil : elles
  partent à la prochaine ouverture de l'app avec du réseau.
- Une 📤 _modification en attente_ ne s'applique qu'une fois, même si le réseau
  se coupe pendant l'envoi et que l'app doit la renvoyer : une 🧾 _dépense_
  n'est jamais enregistrée en double.
- Tant qu'il en reste, l'app indique leur nombre.

```gherkin
Scénario: fermer l'app avant le retour du réseau
  Étant donné que j'ai ajouté une 🧾 dépense "Pharmacie" de 12,50 € sans réseau
  Quand je ferme l'app puis la rouvre, toujours sans réseau
  Alors je vois encore la 🧾 dépense "Pharmacie"
  Et l'app indique 1 📤 modification en attente
  Quand le réseau revient
  Alors le 👥 groupe a une seule 🧾 dépense "Pharmacie"
  Et l'app n'indique plus de 📤 modification en attente
```

## OFF-003 — Dans la 📝 _liste_, la dernière modification reçue l'emporte

Quand plusieurs 🧑‍🤝‍🧑 _membres_ ont modifié la même chose entre-temps, une
📤 _modification en attente_ de la 📝 _liste_ s'applique à l'état actuel du
👥 _groupe_ :

| Entre-temps, un autre 🧑‍🤝‍🧑 _membre_ a…              | 📤 _Modification en attente_                        | Résultat                                                |
| ------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------- |
| renommé le 🛒 _élément_                           | renommer le même 🛒 _élément_                       | le nom reçu en dernier                                  |
| changé l'emoji du 🛒 _élément_ ou du 🏪 _magasin_ | changer le même emoji                               | l'emoji reçu en dernier                                 |
| supprimé le 🛒 _élément_                          | le cocher, le renommer, le déplacer, le supprimer   | il reste supprimé, sans message                         |
| supprimé ou coché le 🛒 _élément_ voisin          | déplacer un 🛒 _élément_ avant lui                  | le 🛒 _élément_ déplacé va à la fin de son 🏪 _magasin_ |
| créé un 🏪 _magasin_ du même nom                  | créer ce 🏪 _magasin_ et y ranger des 🛒 _éléments_ | un seul 🏪 _magasin_, avec les 🛒 _éléments_ de chacun  |
| supprimé un 🏪 _magasin_ ou en a ajouté un autre  | réordonner les 🏪 _magasins_                        | l'ordre choisi, le 🏪 _magasin_ ajouté allant à la fin  |
| supprimé la 📍 _liste secondaire_                 | y ajouter un 🛒 _élément_ ou un 🏪 _magasin_        | il n'est pas ajouté, et l'app le signale (OFF-005)      |

## OFF-004 — Une 🧾 _dépense_ modifiée entre-temps n'est pas écrasée

Si un autre 🧑‍🤝‍🧑 _membre_ a modifié ou supprimé une 🧾 _dépense_ depuis la
version que je voyais, ma modification ou ma suppression de cette
🧾 _dépense_ n'est pas appliquée. La version du 👥 _groupe_ reste, et l'app me
le signale (OFF-005). La même règle vaut pour un 🤝 _remboursement_ enregistré.

```gherkin
Scénario: deux 🧑‍🤝‍🧑 membres corrigent la même 🧾 dépense
  Étant donné une 🧾 dépense "Courses" de 40,00 €
  Et que je n'ai plus de réseau
  Quand je passe "Courses" à 45,00 €
  Et qu'entre-temps Gus passe "Courses" à 42,00 €
  Et que le réseau revient
  Alors "Courses" vaut 42,00 €
  Et l'app me signale que ma modification de "Courses" n'a pas été enregistrée
```

## OFF-005 — Une 📤 _modification en attente_ refusée est signalée

Quand le serveur refuse une 📤 _modification en attente_ (par exemple l'ajout
d'une 🧾 _dépense_ à un 👥 _groupe_ dont je ne suis plus 🧑‍🤝‍🧑 _membre_, ou d'un
🛒 _élément_ à une 📝 _liste_ pleine), l'app annule son affichage et la signale : ce que je voulais faire, avec
le montant s'il s'agit d'une 🧾 _dépense_, et la raison du refus. Le message
reste, même après la fermeture de l'app, jusqu'à ce que je le ferme.

- Un 🛒 _élément_ qui n'existe plus pour moi ne donne aucun message (OFF-003).
- Un refus n'empêche pas l'envoi des 📤 _modifications en attente_ suivantes.
- Un 👥 _groupe_ dont je ne suis plus 🧑‍🤝‍🧑 _membre_ ne reçoit aucune de mes
  📤 _modifications en attente_ (`NOT_FOUND`).

## OFF-006 — Les 📤 _modifications en attente_ appartiennent à un 👤 _compte_

- Se déconnecter avec des 📤 _modifications en attente_ demande une
  confirmation, qui indique combien seront perdues ; confirmer les efface de
  l'appareil.
- Se déconnecter attend le réseau : sans réseau, je reste connecté et mes
  📤 _modifications en attente_ sont gardées.
- Si la session expire, elles restent sur l'appareil et partent quand la même
  personne se reconnecte.
- Une autre personne qui se connecte sur l'appareil ne les voit pas, et elles ne
  sont pas envoyées en son nom.

## OFF-007 — Un 🤝 _remboursement_ n'est validé qu'une fois

Valider un 🤝 _remboursement_ n'est accepté que si la dette existe encore au
moment où le serveur reçoit la validation : le payeur doit encore au moins ce
montant au 👥 _groupe_, et le 👥 _groupe_ doit encore au moins ce montant au
bénéficiaire. Sinon, les soldes ne changent pas et l'app me le signale
(OFF-005).

```gherkin
Scénario: deux 🧑‍🤝‍🧑 membres valident le même 🤝 remboursement
  Étant donné que Gus me doit 20,00 €
  Et que je n'ai plus de réseau
  Quand je valide le 🤝 remboursement de Gus de 20,00 €
  Et qu'entre-temps Gus valide le même 🤝 remboursement
  Et que le réseau revient
  Alors un seul 🤝 remboursement est enregistré et tous les soldes valent 0,00 €
  Et l'app me signale que ma validation n'a pas été enregistrée
```
