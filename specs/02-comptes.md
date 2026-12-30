# Comptes

Qui peut entrer dans l'app, et avec quelle sorte de 👤 _compte_ :
👑 _administrateur_, 🙂 _utilisateur_ ou 🎟️ _invité_ (voir le
[lexique](01-lexique.md)).

## ACC-001 — Le premier 👤 _compte_ devient 👑 _administrateur_

Au premier lancement, la page `/setup` crée le 👤 _compte_ de
l'👑 _administrateur_. Les 👤 _comptes_ suivants sont des 🙂 _utilisateurs_,
et `/setup` n'est plus accessible.

```gherkin
Scénario: Premier lancement
  Étant donné qu'aucun 👤 compte n'existe
  Quand quelqu'un crée un 👤 compte sur /setup
  Alors ce 👤 compte est 👑 administrateur
  Et le 👤 compte créé ensuite est un simple 🙂 utilisateur
```

## ACC-002 — Les inconnus ne peuvent pas créer de 👤 _compte_

Sans 📨 _lien d'inscription_ ni ✉️ _lien d'invitation_, il est impossible de
créer un 👤 _compte_. La page de connexion ne propose pas d'inscription.

## ACC-003 — Un 🎟️ _invité_ peut créer un 👤 _compte_ et garde ses 👥 _groupes_

Un 🎟️ _invité_ qui a rejoint un 👥 _groupe_ peut créer un 👤 _compte_. Il
reste le même 🧑‍🤝‍🧑 _membre_ de ses 👥 _groupes_ : il y retrouve les
🛒 _éléments_ qu'il a ajoutés, ses 🧾 _dépenses_, ses parts, son solde et
sa part dans la répartition par défaut, et peut créer ses propres
👥 _groupes_. S'il se connecte à un 👤 _compte_ déjà 🧑‍🤝‍🧑 _membre_ du même
👥 _groupe_, leurs parts et leurs soldes s'additionnent. Un 🎟️ _invité_ qui n'a rejoint aucun
👥 _groupe_ ne peut pas créer de 👤 _compte_.

```gherkin
Scénario: Gus passe d'🎟️ invité à 🙂 utilisateur
  Étant donné que Gus a rejoint le 👥 groupe "Famille" en 🎟️ invité
  Quand Gus crée un 👤 compte depuis le lien "Créer un compte"
  Alors son prénom est prérempli
  Et il voit toujours le 👥 groupe "Famille"
  Et il peut créer un nouveau 👥 groupe

Scénario: Gus garde sa répartition et son solde
  Étant donné que la répartition par défaut du 👥 groupe est 60 % pour Ana et 40 % pour Gus, 🎟️ invité
  Et qu'Ana a payé une 🧾 dépense de 100,00 €
  Quand Gus crée un 👤 compte
  Alors la répartition par défaut est toujours 60 % et 40 %
  Et le 👥 groupe compte un seul Gus, qui doit 40,00 €
```

## ACC-004 — Seul l'👑 _administrateur_ crée des 📨 _liens d'inscription_

Depuis la page `/account`, l'👑 _administrateur_ crée un 📨 _lien d'inscription_
qui permet à un ami de créer un 👤 _compte_ sans passer par un 👥 _groupe_.
Il lui donne un nom, entre 1 et 80 caractères (espaces superflus retirés), pour
savoir à qui il l'a envoyé, par exemple « Zoé ». Un nom vide ou trop long est
refusé (`INVALID_ARGUMENT`). Si un 🙂 _utilisateur_ ou un 🎟️ _invité_ tente de créer un
📨 _lien d'inscription_, il reçoit `FORBIDDEN`. Recevoir et utiliser un tel lien
reste ouvert à tous (voir ACC-005). Une fois créé, le 📨 _lien d'inscription_
se copie ou se partage avec le partage de l'appareil, comme un
✉️ _lien d'invitation_ (INV-006).

## ACC-005 — Un 📨 _lien d'inscription_ sert une seule fois, pendant 7 jours

Un 📨 _lien d'inscription_ permet de créer **un** 👤 _compte_. Il est
inutilisable après usage ou après 7 jours. Un lien inventé est refusé.
Après la création du 👤 _compte_, la page invite à confirmer son adresse
e-mail.

Un 🎟️ _invité_ peut lui aussi utiliser un 📨 _lien d'inscription_ : il garde
alors ses 👥 _groupes_, comme en ACC-003, et le lien est consommé, même si
l'🎟️ _invité_ aurait pu créer son 👤 _compte_ sans lui.

```gherkin
Scénario: Lou, 🎟️ invité, crée son 👤 compte avec un 📨 lien d'inscription
  Étant donné que Lou a rejoint le 👥 groupe "Voisins" en 🎟️ invité
  Et que l'👑 administrateur lui envoie un 📨 lien d'inscription
  Quand Lou crée un 👤 compte depuis ce lien, dans le même navigateur
  Et confirme son adresse e-mail
  Alors il voit toujours le 👥 groupe "Voisins"
  Et il peut créer un nouveau 👥 groupe
  Et le 📨 lien d'inscription ne fonctionne plus
```

## ACC-006 — Un 🎟️ _invité_ utilise les 📝 _listes_ mais ne crée ni 👥 _groupe_ ni invitation

Un 🎟️ _invité_ peut ajouter et cocher des 🛒 _éléments_. Il ne peut pas créer
de 👥 _groupe_, créer ni révoquer de ✉️ _lien d'invitation_ (INV-004), ni
devenir 🔑 _propriétaire_ (`ACCOUNT_REQUIRED`).

## ACC-007 — L'app est réservée aux personnes connectées

Une page protégée redirige vers la connexion, puis revient à la page
demandée. Si la page demandée est la connexion elle-même, on arrive sur
l'accueil. Une personne déjà connectée qui revient sur la connexion, par
exemple avec le bouton retour, arrive directement sur la page demandée ; seul
un 🎟️ _invité_ y reste, pour se connecter à un 👤 _compte_ existant. Côté serveur, tout appel anonyme est refusé (`UNAUTHENTICATED`).

## ACC-008 — Réinitialiser son mot de passe

Depuis « Mot de passe oublié », un 🙂 _utilisateur_ reçoit l'e-mail
« Réinitialisez votre mot de passe », avec un lien valable 1 heure pour choisir
un nouveau mot de passe (au moins 8 caractères). L'ancien mot de passe ne
fonctionne plus.

```gherkin
Scénario: Rita a oublié son mot de passe
  Étant donné que Rita est une 🙂 utilisatrice
  Quand elle demande un lien depuis « Mot de passe oublié »
  Et qu'elle choisit un nouveau mot de passe depuis l'e-mail reçu
  Alors elle se connecte avec le nouveau mot de passe
  Et l'ancien est refusé
```

## ACC-009 — Confirmer son adresse e-mail

Un 👤 _compte_ créé avec un e-mail et un mot de passe n'est utilisable qu'après
avoir ouvert le lien de confirmation reçu par e-mail. Pour un 🎟️ _invité_ qui
crée son 👤 _compte_, ce lien doit être ouvert dans le même navigateur pour
garder ses 👥 _groupes_.

## ACC-010 — Changer son nom

Depuis la page `/account`, toute personne connectée avec un 👤 _compte_ peut
modifier son nom (entre 1 et 80 caractères, espaces superflus retirés). Le
nouveau nom apparaît dans le menu du 👤 _compte_ et parmi les 🧑‍🤝‍🧑 _membres_
de ses 👥 _groupes_. Un nom vide ou trop long est refusé (`INVALID_ARGUMENT`).

```gherkin
Scénario: Changer son nom depuis la page Compte
  Étant donné qu'un 👤 compte connecté s'appelle "Admin"
  Quand il change son nom pour "Loïc" sur /account
  Alors son nouveau nom "Loïc" s'affiche sur /account et dans ses 👥 groupes
```

## ACC-011 — Un 🔗 _lien de connexion_ n'est envoyé qu'à un 👤 _compte_ existant

Depuis la page de connexion, on peut demander un 🔗 _lien de connexion_ par
e-mail : il arrive dans l'e-mail « Votre lien de connexion » et reste valable
5 minutes. Il n'est envoyé que si l'adresse est celle d'un 👤 _compte_ existant,
et il ne crée jamais de 👤 _compte_. Sinon, aucun e-mail ne part, mais la page
affiche le même message, pour ne pas révéler quelles adresses ont un
👤 _compte_. Un 🎟️ _invité_ crée son 👤 _compte_ depuis « Créer un compte »
(ACC-003), pas avec un 🔗 _lien de connexion_.

```gherkin
Scénario: Une adresse inconnue ne reçoit rien
  Étant donné qu'aucun 👤 compte n'utilise l'adresse de Zoé
  Quand Zoé demande un 🔗 lien de connexion pour son adresse
  Alors la page lui dit de consulter sa boîte mail
  Mais aucun e-mail ne lui est envoyé

Scénario: Un 🎟️ invité ne reçoit rien pour une adresse sans 👤 compte
  Étant donné que Gus a rejoint un 👥 groupe en 🎟️ invité
  Quand Gus demande un 🔗 lien de connexion pour une adresse sans 👤 compte
  Alors la page lui dit de consulter sa boîte mail
  Mais aucun e-mail n'est envoyé à cette adresse

Scénario: Lina se connecte avec un 🔗 lien de connexion
  Étant donné que Lina est une 🙂 utilisatrice
  Quand Lina demande un 🔗 lien de connexion pour son adresse
  Et qu'elle ouvre le lien reçu par e-mail
  Alors elle est connectée
```

## ACC-012 — Un seul formulaire pour se connecter par mot de passe ou par 🔗 _lien de connexion_

La page de connexion n'a qu'un champ e-mail, partagé par les deux façons de se
connecter : « Se connecter » utilise le mot de passe, « Recevoir un lien de
connexion » envoie un 🔗 _lien de connexion_ (ACC-011) sans demander de mot de
passe. Le champ e-mail et le champ mot de passe sont présents dès l'ouverture
de la page, avec les valeurs `autocomplete` `username` et `current-password`,
pour qu'un gestionnaire de mots de passe les remplisse en une fois.

```gherkin
Scénario: Lina demande un 🔗 lien de connexion sans mot de passe
  Étant donné que Lina a ouvert la page de connexion
  Alors la page n'a qu'un champ e-mail
  Quand elle saisit son adresse et clique sur « Recevoir un lien de connexion »
  Alors la page lui dit de consulter sa boîte mail
  Et le champ mot de passe n'affiche aucun message d'erreur

Scénario: Lina demande un 🔗 lien de connexion sans adresse
  Étant donné que Lina a ouvert la page de connexion
  Quand elle clique sur « Recevoir un lien de connexion » sans rien saisir
  Alors le champ e-mail affiche un message d'erreur et prend le focus
  Et le champ mot de passe n'affiche aucun message d'erreur
```

## ACC-013 — L'👑 _administrateur_ garde la trace de tous ses 📨 _liens d'inscription_

Sur la page `/account`, l'👑 _administrateur_ voit tous les
📨 _liens d'inscription_ qu'il a créés, dans un historique qui va du plus
récent au plus ancien, avec leur nom et leur état :

| État       | Ce qui s'affiche                                        | Actions possibles          |
| ---------- | ------------------------------------------------------- | -------------------------- |
| en attente | « Expire le … »                                         | copier, partager, révoquer |
| utilisé    | « Utilisé par … le … », avec le nom du 👤 _compte_ créé | supprimer                  |
| expiré     | « Expiré le … »                                         | supprimer                  |

Un lien utilisé ou expiré reste dans l'historique jusqu'à ce que
l'👑 _administrateur_ le supprime, pour faire le ménage. Révoquer un lien en
attente le rend inutilisable et le retire de l'historique. L'historique
s'affiche par pages de 20 liens.

```gherkin
Scénario: L'👑 administrateur voit que Zoé a utilisé son 📨 lien d'inscription
  Étant donné que l'👑 administrateur a créé un 📨 lien d'inscription nommé "Zoé"
  Alors l'historique affiche "Zoé", en attente
  Quand Zoé crée son 👤 compte depuis ce lien
  Alors l'historique affiche toujours "Zoé", utilisé par Zoé
  Quand l'👑 administrateur supprime ce lien
  Alors l'historique n'affiche plus "Zoé"
```

## ACC-014 — L'👑 _administrateur_ voit tous les 👤 _comptes_

Sur la page `/account`, l'👑 _administrateur_ voit tous les 👤 _comptes_ de
l'app, du plus récent au plus ancien : leur nom, leur sorte
(👑 _administrateur_, 🙂 _utilisateur_ ou 🎟️ _invité_), leur date de création
et leur e-mail caviardé (voir ACC-015). Les 👤 _comptes_ s'affichent par pages
de 20, avec un bouton « Afficher plus ». Si un 🙂 _utilisateur_ ou un
🎟️ _invité_ demande ces 👤 _comptes_, il reçoit `FORBIDDEN`.

```gherkin
Scénario: L'👑 administrateur consulte les 👤 comptes
  Étant donné que Zélie a créé un 👤 compte avec un 📨 lien d'inscription
  Quand l'👑 administrateur ouvre /account
  Alors il voit le 👤 compte de Zélie parmi les 👤 comptes, avec son nom et la sorte « Utilisateur »
  Et l'e-mail de Zélie n'apparaît pas en clair
```

## ACC-015 — L'e-mail des 👤 _comptes_ est caviardé

En ACC-014, le serveur ne renvoie jamais l'e-mail en clair. Il n'en garde que
la première lettre de l'adresse, la première lettre du domaine et la dernière
partie du domaine, séparées par `•••`. Le masque a toujours trois points, pour
ne pas révéler la longueur. Un 🎟️ _invité_ n'a pas d'e-mail : en base, il a
seulement une adresse de remplissage, qui n'est jamais affichée. La page indique
« Pas d’e-mail » (`—` dans la table).

| Sorte       | E-mail                   | E-mail caviardé |
| ----------- | ------------------------ | --------------- |
| utilisateur | camille.martin@gmail.com | c•••@g•••.com   |
| utilisateur | zelie@example.fr         | z•••@e•••.fr    |
| utilisateur | e.durand@mail.orange.fr  | e•••@m•••.fr    |
| utilisateur | al@x.io                  | a•••@x•••.io    |
| invité      | temp@abc123.com          | —               |

## ACC-016 — L'👑 _administrateur_ supprime un 👤 _compte_

Sur la page `/account`, l'👑 _administrateur_, et lui seul, peut supprimer un
👤 _compte_ parmi ceux qu'il voit (ACC-014), 🙂 _utilisateur_ ou 🎟️ _invité_,
après confirmation. Dès la suppression, la personne ne peut plus rien lire ni
modifier (`UNAUTHENTICATED`), ne peut plus se connecter et n'est plus
🧑‍🤝‍🧑 _membre_ d'aucun 👥 _groupe_. Ses 👥 _groupes_ continuent sans elle :

| Ce qui reste dans le 👥 _groupe_                      | Ce que devient le 👥 _groupe_                                                   |
| ----------------------------------------------------- | ------------------------------------------------------------------------------- |
| au moins un 🔑 _propriétaire_                         | rien ne change                                                                  |
| aucun 🔑 _propriétaire_, au moins un 🙂 _utilisateur_ | le premier 🙂 _utilisateur_ entré dans le 👥 _groupe_ devient 🔑 _propriétaire_ |
| seulement des 🎟️ _invités_                            | le 👥 _groupe_ est supprimé (GRP-006)                                           |
| personne                                              | le 👥 _groupe_ est supprimé (GRP-006)                                           |

Un 🙂 _utilisateur_ ou un 🎟️ _invité_ qui tente de supprimer un 👤 _compte_
reçoit `FORBIDDEN`. L'👑 _administrateur_ ne peut pas supprimer son propre
👤 _compte_ (`INVALID_ARGUMENT`).

```gherkin
Scénario: L'👑 administrateur supprime le 👤 compte de Zélie
  Étant donné que Zélie a un 👤 compte
  Quand l'👑 administrateur supprime le 👤 compte de Zélie sur /account et confirme
  Alors le 👤 compte de Zélie n'apparaît plus parmi les 👤 comptes
  Et Zélie ne peut plus se connecter
```
