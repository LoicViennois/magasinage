# Specs

Ce dossier décrit ce que l'app doit faire. C'est la source de vérité : le
code et les tests en découlent, et la CI vérifie à chaque pull request que
l'app s'y conforme.

## Langues

Ce dossier est entièrement en français : noms de fichiers, exigences, termes
métier. Tout le reste est en anglais : code, tests, messages de commit, titre
et description des pull requests, commentaire de conformité. Les exigences y
apparaissent avec leur titre français.

## Lexique

Les termes métier (👤 _compte_, 👥 _groupe_, 📝 _liste_…) sont définis dans
[01-lexique.md](01-lexique.md), chacun avec une icône. Dans les specs, chaque mention
d'un terme s'écrit avec son icône suivie du terme en italique : 👥 _groupe_.
Dans un scénario Gherkin, sans italique : `👥 groupe`.

`pnpm specs:check` échoue sur une icône sans son terme, un terme en italique
sans son icône, ou une icône absente du lexique. Il signale aussi (💬) les
termes écrits sans icône, qui sont peut-être des mentions oubliées. Un nouveau
terme s'ajoute au lexique avec une icône et ses formes avant d'être employé.

## Écrire une exigence

Un fichier par domaine, nommé en français et numéroté dans l'ordre de
lecture : `01-lexique.md` d'abord, puis `02-comptes.md`, `03-groupes.md`…
Un nouveau domaine prend le numéro suivant.
Chaque exigence est une section `##` avec un identifiant stable :

```markdown
## EXP-001 — Ajouter une dépense

Un 🧑‍🤝‍🧑 _membre_ du 👥 _groupe_ peut saisir une dépense : montant, payeur,
participants.
```

- **L'identifiant ne change jamais**, même si le titre change, et n'est
  jamais réutilisé (voir « Retirer une exigence »).
- **Scénario** : un bloc `gherkin` en français (Étant donné / Quand / Alors)
  pour un parcours vu par l'utilisateur. Il est vérifié par un test
  Playwright.
- **Table de décision** : un tableau markdown d'exemples. Les tests Vitest le
  lisent directement (`inject("specTables")["INV-002"]`), donc ajouter une
  ligne ajoute un cas de test.
- **Invariant** : une règle toujours vraie (« la somme des soldes vaut 0 »),
  vérifiée sur des entrées aléatoires.
- **Lacune assumée** : la ligne `Statut : non testé` dit qu'aucun test ne
  couvre encore l'exigence. Elle reste signalée ⚠️ dans le rapport.

- **Vérifiée sans e2e** : chaque exigence a au moins un test 🌐 `e2e`, qui
  montre qu'on peut la vivre dans l'app et pas seulement sur le serveur. Si
  c'est impossible ou sans intérêt, la section se termine par la ligne
  `Vérifiée sans e2e : <raison>`, par exemple « règle serveur, … ». Une action
  qu'une personne peut faire a toujours un test 🌐 `e2e`.

Une exigence décrit le comportement attendu, pas les bugs à éviter. On
écrit « Après la création du 👤 _compte_, la page invite à confirmer son
adresse e-mail », pas « la page n'affiche plus que le lien est déjà
utilisé ». Un bug corrigé se traduit par une exigence précisée, quand il
révèle un comportement qu'elle ne décrivait pas, et par un test qui le
vérifie.

## Retirer une exigence

Une exigence abandonnée n'est pas supprimée : on garde son titre et on
remplace son contenu par une ligne de statut, avec la date et ce qui la
remplace éventuellement.

```markdown
## ITM-004 — Retirer un élément de la liste

Statut : obsolète depuis le 2026-11-17. Remplacée par ITM-007.
```

- Son identifiant reste réservé : le réutiliser fait échouer `pnpm specs:check`
  (identifiant défini deux fois), tout comme supprimer la section.
- Les tests qui la citent doivent être supprimés ou réaffectés, en déclarant
  `test-change: ITM-004 spec` dans la PR.
- Le rapport de PR la compte à part (🪦) et la liste en bas, hors de la
  matrice.

## Relier les tests

Chaque test cite les exigences qu'il vérifie dans son titre :

```ts
test("a member can revoke an invite link @INV-004", async () => {
```

`pnpm specs:check` échoue si un test cite un identifiant inconnu, ou si une
exigence ajoutée ou modifiée sur la branche n'a aucun test, ou si une exigence
n'a pas de test 🌐 `e2e` sans dire pourquoi (`Vérifiée sans e2e : …`).

Le rapport indique le type de test qui couvre chaque exigence :

| Type      | Fichiers           | Ce que ça vérifie                                                              |
| --------- | ------------------ | ------------------------------------------------------------------------------ |
| 🌐 `e2e`  | `e2e/`             | L'app dans un vrai navigateur, comme un utilisateur                            |
| 🗄️ `int`  | `convex/*.test.ts` | Les fonctions Convex avec leur base de données en mémoire : règles et sécurité |
| 🧩 `unit` | `src/**/*.test.ts` | Du code isolé, sans base de données ni navigateur (calculs, formatage)         |

## Chaque action est faisable dans l'app

Pendant les tests 🌐 `e2e`, l'app note les fonctions d'écriture du serveur
appelées depuis ses écrans et acceptées. `pnpm specs:reach` échoue si l'une
d'elles n'est jamais appelée : soit aucun écran ne la propose, soit aucun test
ne l'essaie. Une fonction que l'app appelle d'elle-même le dit dans son
commentaire de code : `@noscreen <raison>`.

Une action qui manque seulement à certaines personnes échappe à ce contrôle :
elle se décrit dans un scénario de l'exigence.

## Tests protégés

Ajouter un test est toujours permis. **Modifier ou supprimer** un test qui
cite une exigence demande une raison, déclarée dans la description de la PR,
et la CI vérifie la preuve correspondante :

| Déclaration                      | Quand                                           | Preuve vérifiée                                                               |
| -------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------- |
| `test-change: EXP-002 bugfix`    | Le test laissait passer un bug, il est renforcé | Le nouveau test **échoue sur main sur une assertion** et passe sur la branche |
| `test-change: EXP-002 refactor`  | Sélecteurs, helpers, mise en forme              | Le test garde au moins autant d'assertions                                    |
| `test-change: EXP-002 spec`      | Le comportement attendu a changé                | La section `EXP-002` a changé dans `specs/`                                   |
| `test-change: EXP-002 weak-test` | Le test était mal écrit                         | Approbation humaine : label `test-change-approved`                            |

Les déclarations sont en anglais, comme le reste de la description de la PR.
Sans raison ou sans preuve, le check « Traceability and protected tests »
échoue et la PR est bloquée.

### La preuve `bugfix`

Le job « Bug fix tests fail on main » prend le code de main, y copie les
fichiers de test de la branche, et lance le test seul. Seul un échec
d'**assertion** compte : un `expect(...)` qui n'est pas vérifié. Tout autre
échec est refusé, parce qu'il ne montre pas que le test détecte le bug :

| Sur main, le test…                                         | Verdict |
| ---------------------------------------------------------- | ------- |
| échoue sur un `expect(...)`                                | ✅      |
| passe                                                      | ❌      |
| ne tourne pas (titre introuvable)                          | ❌      |
| ne charge pas (import d'une fonction absente de main)      | ❌      |
| plante hors d'un `expect` (`TypeError`…)                   | ❌      |
| dépasse son délai, ou une action (`click`…) ne trouve rien | ❌      |

Un bug qui fait planter l'app se prouve donc avec un `expect` explicite :
`await expect(promesse).resolves.toEqual(...)` côté Vitest,
`await expect(bouton).toBeVisible()` avant de cliquer côté Playwright. Pour un
test piloté par une table, il suffit qu'une ligne échoue, toujours sur une
assertion.

## Ce que montre une pull request

Le job « Spec report » publie un commentaire en anglais, mis à jour à chaque
push :

- le compte des exigences conformes ✅, conformes sans test 🌐 `e2e` ☑️, en
  échec ❌ et sans test ⚠️ ;
- les fonctions d'écriture jamais appelées depuis l'app 📱 ;
- les exigences en échec, avec le type de test et le message d'erreur ;
- les exigences nouvelles ou modifiées par la PR ;
- le verdict sur chaque test protégé modifié ;
- la matrice complète, repliée.

## En local

```bash
pnpm specs:check        # traçabilité
pnpm specs:reach        # actions faites depuis l'app, après pnpm test:e2e:parallel
pnpm specs:guard        # tests protégés modifiés ou supprimés par rapport à main
pnpm test:e2e:report    # tests E2E avec vidéos et traces, ouvre le rapport HTML
```

En local, `pnpm specs:guard` ne connaît pas la description de la PR : tout
test protégé modifié y apparaît refusé. Pour vérifier une déclaration avant de
pousser : `PR_BODY="test-change: EXP-002 refactor" pnpm specs:guard`.
