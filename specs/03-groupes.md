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

Vérifiée sans e2e : règle serveur, elle porte sur ce que le
serveur renvoie et non sur une action.

## GRP-010 — Chaque 🧑‍🤝‍🧑 _membre_ a sa 🎨 _couleur de membre_

En entrant dans un 👥 _groupe_ (en le créant, ou par un ✉️ _lien d'invitation_,
y compris pour un 🎟️ _invité_), un 🧑‍🤝‍🧑 _membre_ reçoit une 🎨 _couleur de membre_
différente de celle des autres 🧑‍🤝‍🧑 _membres_ du 👥 _groupe_. Elle ne change
plus tant qu'il en fait partie, même quand d'autres 🧑‍🤝‍🧑 _membres_ s'en vont.
Les 🧑‍🤝‍🧑 _membres_ entrés avant l'arrivée des 🎨 _couleurs de membre_ reçoivent la leur
dès qu'un 🧑‍🤝‍🧑 _membre_ ouvre le 👥 _groupe_, dans l'ordre de leur arrivée.

## GRP-011 — Une personne garde sa 🎨 _couleur de membre_ d'un 👥 _groupe_ à l'autre

Quand la 🎨 _couleur de membre_ qu'une personne a déjà dans ses autres 👥 _groupes_
(la plus ancienne) est libre dans le 👥 _groupe_ qu'elle rejoint, elle la
garde. Sinon elle reçoit une autre 🎨 _couleur de membre_ libre : la règle d'unicité
(GRP-010) l'emporte.

Vérifiée sans e2e : règle serveur, la couleur est attribuée
sans action de la personne.

## GRP-012 — Au-delà de 10 🧑‍🤝‍🧑 _membres_, les 🎨 _couleurs de membre_ se partagent

Un 👥 _groupe_ peut compter plus de 🧑‍🤝‍🧑 _membres_ que de 🎨 _couleurs de membre_
(10). Un nouvel arrivant reçoit alors une 🎨 _couleur de membre_ parmi les moins
utilisées du 👥 _groupe_, de sorte que le partage reste équilibré.

Vérifiée sans e2e : règle serveur, il faudrait plus de 10
personnes dans le test.

## GRP-013 — Les 🧑‍🤝‍🧑 _membres_ voient la 🎨 _couleur de membre_ de chacun

Le serveur renvoie la 🎨 _couleur de membre_ de chaque 🧑‍🤝‍🧑 _membre_ avec le
👥 _groupe_. Elle accompagne l'avatar du 🧑‍🤝‍🧑 _membre_ partout où le
👥 _groupe_ le montre : liste des 🧑‍🤝‍🧑 _membres_, 🧾 _dépenses_ et
⚖️ _répartitions_, et l'avatar du 🧑‍🤝‍🧑 _membre_ connecté dans l'en-tête.

## GRP-014 — Regrouper les paramètres du 👥 _groupe_ en quatre sous-pages

Un 👥 _groupe_ dispose de trois onglets : « `Liste` », « `Comptes` » et
« Paramètres ». L'onglet « Paramètres » rassemble tous les réglages du
👥 _groupe_ et donne accès à quatre sous-pages dans cet ordre :

1. « `Membres` » : les 🧑‍🤝‍🧑 _membres_, leurs rôles et le
   ✉️ _lien d'invitation_ ;
2. « `Dépenses` » : la devise et la ⚖️ _répartition_ par défaut des
   🧾 _dépenses_ (EXP-002) ;
3. « `Magasins` » : la gestion et l'ordre des 🏪 _magasins_ (MAG-001, MAG-002) ;
4. « Catalogue d'articles » : le catalogue des 🛒 _éléments_ du 👥 _groupe_ et
   leurs emojis (EMJ-005, EMJ-006).

L'onglet « Paramètres » affiche aussi directement le ✉️ _lien d'invitation_
(INV-007) pour qui peut inviter (INV-005), sans devoir ouvrir la sous-page
« `Membres` », ainsi que les actions pour quitter ou supprimer le 👥 _groupe_.
La sous-page « `Membres` » affiche également le ✉️ _lien d'invitation_. Chaque
sous-page dispose d'un retour vers l'onglet « Paramètres ».

```gherkin
Scénario: L'👑 admin parcourt les quatre sous-pages de paramètres et retrouve le ✉️ lien d'invitation
  Étant donné que l'👑 admin a ouvert son 👥 groupe "Famille"
  Quand il ouvre l'onglet « Paramètres »
  Alors il voit les liens vers « Membres », « Dépenses », « Magasins » et « Catalogue d’articles »
  Et il crée un ✉️ lien d'invitation directement depuis l'onglet « Paramètres »
  Quand il ouvre la sous-page « Membres »
  Alors il voit la liste des 🧑‍🤝‍🧑 membres et le même ✉️ lien d'invitation
  Quand il revient en arrière
  Alors il retrouve l'onglet « Paramètres »
```
