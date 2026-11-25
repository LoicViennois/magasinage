# Invitations de groupe

Un ✉️ _lien d'invitation_ fait entrer quelqu'un dans un 👥 _groupe_, avec ou
sans 👤 _compte_.

## INV-001 — Un ✉️ _lien d'invitation_ ajoute la personne comme 🧑‍🤝‍🧑 _membre_

Ouvrir un ✉️ _lien d'invitation_ valide ajoute la personne au 👥 _groupe_
avec le rôle de simple 🧑‍🤝‍🧑 _membre_. L'ouvrir une deuxième fois ne change
rien.

## INV-002 — Un ✉️ _lien d'invitation_ expiré ou inventé est refusé

Un ✉️ _lien d'invitation_ expire après 7 jours. Un lien expiré ou inventé
renvoie `NOT_FOUND`. Les tests lisent ce tableau : ajouter une ligne ajoute
un cas de test.

| Lien    | Âge (jours) | Résultat  |
| ------- | ----------- | --------- |
| valide  | 0           | membre    |
| valide  | 6           | membre    |
| valide  | 8           | NOT_FOUND |
| inventé | 0           | NOT_FOUND |

## INV-003 — Rejoindre en 🎟️ _invité_ avec son seul prénom

Sans 👤 _compte_, on rejoint un 👥 _groupe_ en donnant juste son prénom, et on
voit immédiatement la 📝 _liste_.

```gherkin
Scénario: Gus rejoint "Famille" sans 👤 compte
  Étant donné qu'un 🔑 propriétaire a créé un ✉️ lien d'invitation pour "Famille"
  Quand Gus ouvre le lien et saisit le prénom "Gus"
  Alors Gus voit la 📝 liste du 👥 groupe "Famille"
```

## INV-004 — Révoquer un ✉️ _lien d'invitation_

Un 🧑‍🤝‍🧑 _membre_ du 👥 _groupe_ peut révoquer un ✉️ _lien d'invitation_. Il
devient alors inutilisable.

## INV-005 — Tout 🧑‍🤝‍🧑 _membre_ non 🎟️ _invité_ peut créer un ✉️ _lien d'invitation_

Tout 🧑‍🤝‍🧑 _membre_ du 👥 _groupe_ qui n'est pas 🎟️ _invité_ — qu'il soit
🔑 _propriétaire_ ou simple 🧑‍🤝‍🧑 _membre_ — peut créer un
✉️ _lien d'invitation_. Un 🎟️ _invité_ ne le peut pas (voir ACC-006), ni une
personne extérieure au 👥 _groupe_ (voir GRP-002).

## INV-006 — Partager un ✉️ _lien d'invitation_

Une fois le ✉️ _lien d'invitation_ créé, un bouton « Partager » ouvre le
partage de l'appareil (messagerie, e-mail…) avec un court message et le lien,
pour l'envoyer sans le copier. Le bouton « Copier le lien » reste proposé à
côté. Un appareil qui ne sait pas partager n'affiche que « Copier le lien ».

L'icône du bouton est celle du partage de l'appareil : celle d'Apple sur
iPhone, iPad et Mac, celle d'Android ailleurs. Les tests lisent ce tableau :
ajouter une ligne ajoute un cas de test.

| Appareil | Icône   |
| -------- | ------- |
| iPhone   | Apple   |
| iPad     | Apple   |
| Mac      | Apple   |
| Android  | Android |
| Windows  | Android |

```gherkin
Scénario: L'👑 admin envoie le ✉️ lien d'invitation par messagerie
  Étant donné que l'👑 admin est sur un téléphone Android qui sait partager
  Et qu'il a créé un ✉️ lien d'invitation pour "Famille"
  Quand il clique sur « Partager »
  Alors le partage du téléphone s'ouvre avec le ✉️ lien d'invitation
  Et le bouton porte l'icône de partage d'Android
```
