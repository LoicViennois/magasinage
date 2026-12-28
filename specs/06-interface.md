# Interface

Exigences qui s'appliquent à toutes les pages.

## UI-001 — Le thème suit le système et retient le choix

Par défaut, l'app suit le thème clair ou sombre du système. Un choix
explicite (Clair, Sombre, Système) est conservé d'une visite à l'autre.

## UI-002 — Chaque page est accessible (WCAG 2.2 AA)

Aucune violation axe de niveau A ou AA sur les pages visitées par les
tests : contraste, libellés, navigation au clavier, attributs ARIA.

## UI-003 — L'app est en français

La langue de la page est `fr` et tous les textes affichés existent en
français et en anglais.

## UI-004 — Les formulaires acceptent le remplissage automatique

Le navigateur ou un gestionnaire de mots de passe peut remplir les champs
d'un formulaire, parfois après avoir brièvement retiré le focus du champ. Un
champ laissé vide n'affiche donc son message d'erreur qu'à l'envoi du
formulaire, pas quand il perd le focus. Un message d'erreur disparaît dès que
son champ est rempli correctement, et un seul clic suffit pour envoyer le
formulaire.

```gherkin
Scénario: Rita se connecte avec son gestionnaire de mots de passe
  Étant donné que Rita a ouvert la page de connexion
  Quand elle touche le champ e-mail puis le quitte sans rien saisir
  Alors aucun message d'erreur ne s'affiche
  Quand son gestionnaire de mots de passe remplit l'e-mail et le mot de passe
  Alors un seul clic sur « Se connecter » la connecte

Scénario: Rita envoie le formulaire vide
  Étant donné que Rita a ouvert la page de connexion
  Quand elle clique sur « Se connecter » sans rien saisir
  Alors l'e-mail et le mot de passe affichent un message d'erreur
```

## UI-005 — Un envoi refusé place le focus sur le premier champ en erreur

Quand un formulaire est envoyé avec des champs invalides, le focus va sur le
premier champ en erreur, dans l'ordre de la page. Un lecteur d'écran annonce
alors ce champ avec son message d'erreur.

```gherkin
Scénario: Rita oublie son mot de passe dans le formulaire
  Étant donné que Rita a ouvert la page de connexion
  Quand elle clique sur « Se connecter » sans rien saisir
  Alors le focus est sur le champ e-mail
  Quand elle saisit son e-mail et clique sur « Se connecter »
  Alors le focus est sur le champ mot de passe
```

## UI-006 — L'app s'installe sur l'écran d'accueil

L'app peut être installée depuis le navigateur, sur téléphone comme sur
ordinateur. Installée, elle s'ouvre dans sa propre fenêtre, sans barre
d'adresse, avec son nom, son icône (y compris l'icône adaptative d'Android)
et sa couleur.

## UI-007 — Sans réseau, l'app s'ouvre quand même

Une fois l'app ouverte une première fois, ses fichiers restent sur
l'appareil : elle s'ouvre sans attendre le réseau, et même sans réseau. Ce
qu'elle montre alors dépend de la page et de la personne.

| Page ouverte sans réseau                                                                              | Ce qui s'affiche                                                                           |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| ses 👥 _groupes_ ou une 📝 _liste_ déjà consultée, par une personne connectée sur l'appareil          | les données de la dernière connexion et les 📤 _modifications en attente_, avec un bandeau |
| une page qui a besoin du réseau : connexion, inscription, mot de passe oublié, ✉️ _lien d'invitation_ | la page « Hors connexion »                                                                 |
| les pages d'une personne connectée, quand personne ne l'est sur l'appareil                            | la page « Hors connexion »                                                                 |

Avec les données de la dernière connexion, le bandeau indique que l'app est
hors connexion et de quand datent ces données. On peut les modifier dans les
limites d'OFF-001. C'est aussi le cas quand le réseau se coupe alors que l'app
est déjà ouverte, et quand on recharge la page sans réseau.
Au retour du réseau, les données se mettent à jour d'elles-mêmes et le bandeau
disparaît.
Seule la réponse du serveur compte : quand il répond, l'app n'est pas hors
connexion, même si l'appareil annonce qu'il n'a pas de réseau.
Quand le réseau répond lentement, l'app affiche aussi d'abord ces données,
sans attendre.
Ouverte ainsi, l'app garde la personne connectée : elle passe d'une page à
l'autre, y compris avec le bouton retour, sans repasser par la connexion.

La page « Hors connexion » est dans la langue de l'app, au lieu de l'erreur
du navigateur. Elle propose de réessayer et recharge la page d'elle-même au
retour du réseau.

Se déconnecter efface les données de l'appareil.

```gherkin
Scénario : ouvrir une 📝 liste sans réseau
  Étant donné que j'ai ouvert la 📝 liste d'un 👥 groupe qui contient « Lait »
  Et que je n'ai plus de réseau
  Quand je rouvre l'app sur cette 📝 liste
  Alors je vois « Lait »
  Et un bandeau indique que je suis hors connexion
  Et je peux cocher « Lait »
  Quand le réseau revient
  Alors le bandeau disparaît

Scénario : perdre le réseau pendant ses courses
  Étant donné que j'ai ouvert la 📝 liste d'un 👥 groupe qui contient « Lait »
  Quand je n'ai plus de réseau
  Alors un bandeau indique que je suis hors connexion
  Quand je recharge la page toujours sans réseau
  Alors je vois « Lait »
  Et un bandeau indique que je suis hors connexion
  Et je peux cocher « Lait »
  Quand le réseau revient
  Alors le bandeau disparaît

Scénario : naviguer après avoir rouvert l'app
  Étant donné que je suis connecté et que j'ai un 👥 groupe
  Quand je rouvre l'app sur mes 👥 groupes
  Et que j'ouvre la 📝 liste de ce 👥 groupe
  Et que je reviens en arrière
  Alors je vois mes 👥 groupes, sans repasser par la connexion

Scénario : ouvrir une page qui a besoin du réseau
  Étant donné que j'ai déjà ouvert l'app
  Et que je n'ai plus de réseau
  Quand j'ouvre la page « mot de passe oublié »
  Alors je vois la page « Hors connexion »
  Quand je clique sur « Réessayer » toujours sans réseau
  Alors je vois encore la page « Hors connexion »
  Quand le réseau revient
  Alors la page demandée s'affiche d'elle-même

Scénario : se déconnecter efface les données de l'appareil
  Étant donné que j'ai ouvert la 📝 liste d'un 👥 groupe
  Quand je me déconnecte
  Et que je rouvre l'app sur cette 📝 liste sans réseau
  Alors je vois la page « Hors connexion »
  Et je ne vois plus la 📝 liste
```

## UI-008 — Les mises à jour s'installent d'elles-mêmes

Quand une nouvelle version est publiée, l'app la télécharge en arrière-plan
et l'applique quand personne ne la regarde : autre onglet, app en
arrière-plan, téléphone verrouillé. Il n'y a rien à cliquer. L'app cherche
une nouvelle version quand elle revient au premier plan ou quand le réseau
revient, au plus une fois toutes les 5 minutes. Une app restée ouverte
longtemps en cherche aussi une toutes les heures, quand le réseau est là. En
attendant, la page ouverte continue de fonctionner avec sa version.

Vérifiée sans e2e : il faudrait publier une nouvelle version
pendant le test.

## UI-009 — Le numéro de build est visible

Statut : obsolète depuis le 2026-12-15. Le numéro de build reste affiché dans la fenêtre « À propos ».

## UI-010 — L'écran de lancement est vert, quel que soit le thème

À l'ouverture de l'app installée, l'écran de lancement affiché par le
téléphone a le fond vert de l'app. Le téléphone ne permet qu'une seule
couleur, qui ne peut suivre ni le thème du système ni celui choisi dans
l'app : le vert ne fait de flash ni en clair ni en sombre.

## UI-011 — Les e-mails ont la mise en page de l'app

Chaque e-mail envoyé par l'app a une version HTML et une version texte, pour
les messageries qui n'affichent pas le HTML. La version HTML reprend
l'identité de l'app : son icône et son nom en en-tête, une carte blanche aux
coins arrondis, et le lien présenté comme un bouton vert. Sous le bouton, le
même lien est écrit en clair, pour le copier si le bouton ne s'ouvre pas.
Les deux versions disent combien de temps le lien reste valable. Le texte
respecte les contrastes WCAG AA, et l'e-mail reste lisible sur un téléphone.

Comme l'app (UI-003), les e-mails sont en français, objet compris.

Les tests lisent ce tableau : ajouter une ligne ajoute un cas de test.

| E-mail                 | Objet                            | Validité du lien |
| ---------------------- | -------------------------------- | ---------------- |
| confirmation d'adresse | Confirmez votre adresse e-mail   | 1 heure          |
| nouveau mot de passe   | Réinitialisez votre mot de passe | 1 heure          |
| 🔗 _lien de connexion_ | Votre lien de connexion          | 5 minutes        |

Vérifiée sans e2e : elle porte sur le contenu des e-mails, hors
de l'app.

## UI-012 — Les contrôles interactifs affichent un curseur cohérent

Sur ordinateur, tout contrôle cliquable actif (bouton, onglet, entrée de
menu, case à cocher, lien) affiche un curseur pointeur (`pointer`). Les
poignées et zones déplaçables par glisser-déposer affichent un curseur de
saisie (`grab`), et les contrôles désactivés n'affichent pas de curseur
pointeur.

## UI-013 — Hors connexion, la barre du haut mène au code et aux autres projets

Comme sur les autres sites de loicviennois.com, la barre du haut des pages
hors connexion montre l'icône GitHub, qui mène au code source de l'app, puis
le thème, puis le logo de loicviennois.com, qui mène à
https://www.loicviennois.com/ et s'annonce « D’autres projets de Loïc
Viennois ». Une fois connecté, ces deux liens laissent la place au menu du
👤 _compte_, pour ne pas surcharger la barre.

```gherkin
Scénario: Rita découvre les autres projets, puis se connecte
  Étant donné que Rita a ouvert la page de connexion
  Alors la barre du haut montre le lien « Code source sur GitHub »
  Et le lien « D’autres projets de Loïc Viennois », qui mène à https://www.loicviennois.com/
  Quand elle se connecte
  Alors la barre du haut montre le menu du 👤 compte
  Et ne montre plus ces deux liens
```

## UI-014 — Un étal de fruits et légumes en fond de page

Comme le ciel étoilé de loicviennois.com, chaque page a son fond : de petits
dessins de fruits et légumes, discrets, toujours aux mêmes places. Toucher le
fond de la page, hors de tout contrôle, y dépose un nouveau dessin, qui
apparaît en grand puis se fond parmi les autres. Toucher un contrôle n'en
dépose aucun.

```gherkin
Scénario: Rita tapote le fond de la page
  Étant donné que Rita a ouvert la page de connexion
  Quand elle touche le fond de la page, sous le formulaire
  Alors un nouveau dessin apparaît sous son doigt
  Quand elle touche le bouton « Se connecter »
  Alors aucun nouveau dessin n'apparaît
```

## UI-015 — La barre du haut ouvre « À propos »

Comme sur les autres sites de loicviennois.com, la barre du haut montre un
bouton « À propos », avant le thème : entre l'icône GitHub et le thème hors
connexion, et toujours là une fois connecté, à côté du menu du 👤 _compte_.
Il ouvre une fenêtre qui montre :

- le nom de l'app et sa version, qui mène au code de cette version ;
- le copyright de Loïc Viennois, qui mène à https://www.loicviennois.com/ ;
- de quoi donner son avis : ouvrir une issue sur GitHub, ou écrire à
  contact@loicviennois.com ;
- de quoi offrir un café, sur GitHub Sponsors ;
- la licence MIT de l'app, qui mène au fichier de la licence.

```gherkin
Scénario: Rita lit « À propos », avant et après s'être connectée
  Étant donné que Rita a ouvert la page de connexion
  Quand elle touche « À propos » dans la barre du haut
  Alors une fenêtre « À propos » montre la version de l'app
  Et les liens pour ouvrir une issue, écrire à contact@loicviennois.com, offrir un café et lire la licence MIT
  Quand elle ferme la fenêtre et se connecte
  Alors la barre du haut montre toujours « À propos », à côté du menu du 👤 compte
  Et « À propos » ouvre la même fenêtre
```

## UI-016 — Un refus dit pourquoi

Quand le serveur refuse une action, l'app affiche la raison précise de ce
refus : la règle qui bloque ou, si l'objet visé n'existe plus, lequel. Quand
le 🙂 _utilisateur_ peut y remédier, le message dit comment.

```gherkin
Scénario: Le dernier 🔑 propriétaire essaie de quitter son 👥 groupe
  Étant donné que Rita est la seule 🔑 propriétaire du 👥 groupe "Famille"
  Quand elle confirme vouloir quitter le 👥 groupe
  Alors un message dit qu'elle est la seule 🔑 propriétaire
  Et l'invite à nommer quelqu'un d'autre ou à supprimer le 👥 groupe
  Et elle fait toujours partie du 👥 groupe
```

```gherkin
Scénario: Un 🧑‍🤝‍🧑 membre donne à un 🏪 magasin un nom déjà pris
  Étant donné un 👥 groupe avec les 🏪 magasins "Marché" et "Boulangerie"
  Quand un 🧑‍🤝‍🧑 membre renomme "Marché" en "Boulangerie"
  Alors un message dit qu'un 🏪 magasin porte déjà ce nom
  Et le 🏪 magasin s'appelle toujours "Marché"
```

## UI-017 — La mesure d'audience ne reçoit aucune donnée privée

En production, et seulement là, l'app mesure son audience avec Umami : pages
vues et performances. Rien de privé n'en sort. Les adresses envoyées, page
précédente comprise quand elle vient de l'app, perdent leurs paramètres et
leur ancre, et chaque identifiant ou jeton de leur chemin est masqué. Une
partie de chemin que l'app ne connaît pas est masquée aussi. Une adresse venue
d'un autre site reste telle quelle.

| Page ouverte                             | Adresse envoyée              |
| ---------------------------------------- | ---------------------------- |
| la 📝 _liste_ d'un 👥 _groupe_           | `/groups/:id`                |
| les 🤝 _remboursements_ d'un 👥 _groupe_ | `/groups/:id/reimbursements` |
| le catalogue d'un 👥 _groupe_            | `/groups/:id/catalog`        |
| un ✉️ _lien d'invitation_                | `/invite/:token`             |
| un lien de création de 👤 _compte_       | `/signup/:token`             |
| la réinitialisation du mot de passe      | `/reset-password`            |

Une mise à jour (UI-008) recharge la page sans compter une page vue de plus.
L'app respecte « Ne pas me pister ». La mesure d'audience bloquée ou
injoignable ne change rien à l'app, hors connexion compris.

```gherkin
Scénario: Rita ouvre l'app hors production
  Étant donné que l'app ne tourne pas en production
  Quand elle ouvre la page de connexion puis un ✉️ lien d'invitation
  Alors rien n'est envoyé au serveur de mesure d'audience
```
