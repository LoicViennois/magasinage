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
