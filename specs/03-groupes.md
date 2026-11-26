# Groupes

Un 👥 _groupe_ réunit des personnes qui partagent une 📝 _liste_. Chaque
🧑‍🤝‍🧑 _membre_ est 🔑 _propriétaire_ ou simple 🧑‍🤝‍🧑 _membre_. Connaître
l'identifiant d'un 👥 _groupe_ ne donne aucun accès : il faut en être
🧑‍🤝‍🧑 _membre_.

## GRP-001 — Créer un 👥 _groupe_

Un 🙂 _utilisateur_ crée un 👥 _groupe_ en lui donnant un nom. Il en devient
🔑 _propriétaire_ et le voit sur sa page d'accueil. Les espaces autour du nom
sont retirés.

```gherkin
Scénario: L'👑 admin crée un 👥 groupe
  Étant donné que je suis connecté
  Quand je crée le 👥 groupe "Famille"
  Alors la page du 👥 groupe "Famille" s'ouvre
  Et je suis 🔑 propriétaire du 👥 groupe
```

## GRP-002 — Une personne extérieure ne voit rien d'un 👥 _groupe_

Une personne qui n'est pas 🧑‍🤝‍🧑 _membre_ ne peut ni lire le 👥 _groupe_, ni
lire ou modifier sa 📝 _liste_, ni créer de ✉️ _lien d'invitation_. Elle
reçoit `NOT_FOUND`, comme si le 👥 _groupe_ n'existait pas.

## GRP-003 — Seuls les 🔑 _propriétaires_ gèrent le 👥 _groupe_

Un simple 🧑‍🤝‍🧑 _membre_ ne peut pas retirer quelqu'un ni supprimer le
👥 _groupe_ (`FORBIDDEN`).

## GRP-004 — Le dernier 🔑 _propriétaire_ ne peut pas partir

Un 👥 _groupe_ garde toujours au moins un 🔑 _propriétaire_. Le dernier doit
nommer quelqu'un d'autre ou supprimer le 👥 _groupe_ (`CONFLICT`).

## GRP-005 — Le nom d'un 👥 _groupe_ est obligatoire

Un nom vide ou fait uniquement d'espaces est refusé (`INVALID_ARGUMENT`).
80 caractères maximum.

## GRP-006 — Supprimer un 👥 _groupe_ efface toutes ses données

Le 👥 _groupe_ disparaît immédiatement. Ses 🧑‍🤝‍🧑 _membres_,
✉️ _liens d'invitation_ et 🛒 _éléments_ sont effacés en arrière-plan.

## GRP-007 — Un 🧑‍🤝‍🧑 _membre_ retiré perd l'accès immédiatement

Dès qu'un 🔑 _propriétaire_ retire un 🧑‍🤝‍🧑 _membre_, celui-ci ne peut plus
rien lire ni modifier dans le 👥 _groupe_ (`NOT_FOUND`).

## GRP-008 — Renommer un 👥 _groupe_

Un 🔑 _propriétaire_ peut renommer le 👥 _groupe_, avec les mêmes règles de nom
qu'à la création. Un simple 🧑‍🤝‍🧑 _membre_ ne peut pas.

## GRP-009 — Les 🧑‍🤝‍🧑 _membres_ ne voient pas l'e-mail des autres

Le serveur renvoie le nom, l'avatar, la sorte et le rôle de chaque
🧑‍🤝‍🧑 _membre_, jamais son e-mail, même à un 🔑 _propriétaire_. Un
🙂 _utilisateur_ ne voit que son propre e-mail. Seul l'👑 _administrateur_
voit les e-mails des 👤 _comptes_, caviardés (ACC-015).
