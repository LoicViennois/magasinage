import { appConfig } from "#/config";
import type { Messages } from "./messages";

export const fr: Messages = {
  common: {
    loading: "Chargement…",
    cancel: "Annuler",
    save: "Enregistrer",
    delete: "Supprimer",
    back: "Retour",
    retry: "Réessayer",
    goHome: "Revenir à l’accueil",
    done: "Terminé",
  },
  auth: {
    signInTab: "Connexion",
    signUpTab: "Créer un compte",
    signInTitle: "Bon retour",
    signInDescription: "Connectez-vous pour retrouver vos groupes.",
    signUpTitle: "Créer votre compte",
    signUpDescription:
      "Inscrivez-vous pour partager des listes avec vos proches.",
    name: "Nom",
    email: "E-mail",
    password: "Mot de passe",
    newPassword: "Nouveau mot de passe",
    passwordHint: "Au moins 8 caractères.",
    signIn: "Se connecter",
    signUp: "Créer le compte",
    signOut: "Se déconnecter",
    or: "ou",
    sendMagicLink: "Recevoir un lien de connexion",
    forgotPassword: "Mot de passe oublié ?",
    forgotTitle: "Réinitialiser le mot de passe",
    forgotDescription:
      "Saisissez votre e-mail, nous vous enverrons un lien pour choisir un nouveau mot de passe.",
    sendResetLink: "Envoyer le lien",
    resetEmailSent:
      "Si un compte existe pour cet e-mail, un lien de réinitialisation vient d’être envoyé.",
    resetTitle: "Choisir un nouveau mot de passe",
    resetPassword: "Mettre à jour",
    resetDone:
      "Votre mot de passe a été mis à jour. Vous pouvez vous connecter.",
    resetInvalid: "Ce lien de réinitialisation est invalide ou a expiré.",
    backToSignIn: "Retour à la connexion",
    magicLinkSent:
      "Consultez votre boîte mail : un lien de connexion vous attend.",
    verifyEmailSent:
      "Consultez votre boîte mail : confirmez votre adresse pour terminer l’inscription.",
    accountMenu: "Menu du compte",
    account: "Compte",
    nameUpdated: "Nom mis à jour.",
    validation: {
      nameRequired: "Saisissez votre nom.",
      nameTooLong: "Utilisez au plus 80 caractères.",
      emailInvalid: "Saisissez une adresse e-mail valide.",
      passwordTooShort: "Utilisez au moins 8 caractères.",
    },
    errors: {
      INVALID_EMAIL_OR_PASSWORD: "E-mail ou mot de passe incorrect.",
      EMAIL_NOT_VERIFIED:
        "Confirmez d’abord votre adresse e-mail. Un nouveau lien vient de vous être envoyé.",
      USER_ALREADY_EXISTS: "Un compte existe déjà pour cet e-mail.",
      USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
        "Un compte existe déjà pour cet e-mail.",
      SIGN_UP_NOT_ALLOWED:
        "Les comptes se créent à partir d’une invitation. Demandez un lien d’invitation.",
      PASSWORD_TOO_SHORT: "Utilisez au moins 8 caractères.",
      INVALID_TOKEN: "Ce lien est invalide ou a expiré.",
    },
  },
  setup: {
    title: "Bienvenue !",
    description:
      "Créez le compte administrateur. Vous pourrez ensuite créer des groupes et inviter vos proches.",
    submit: "Créer le compte administrateur",
  },
  accountList: {
    sectionTitle: "Comptes",
    noEmail: "Pas d’e-mail",
    createdOn: (date: string) => `Créé le ${date}`,
    kinds: { admin: "Administrateur", user: "Utilisateur", guest: "Invité" },
    loadMore: "Afficher plus",
    delete: (name: string) => `Supprimer le compte de ${name}`,
    deleteConfirm: (name: string) =>
      `${name} ne pourra plus se connecter et quittera tous ses groupes. Cette action est définitive.`,
    deleteAction: "Supprimer",
    deleted: (name: string) => `Compte de ${name} supprimé`,
  },
  signupInvite: {
    sectionTitle: "Inviter quelqu’un à créer un compte",
    sectionHint:
      "Pour les proches qui ne sont dans aucun groupe. Chaque lien sert une seule fois, pendant 7 jours.",
    nameLabel: "Pour qui ?",
    namePlaceholder: "Zoé",
    nameHint: "Un nom pour reconnaître le lien, 80 caractères au plus.",
    nameRequired: "Donnez un nom au lien.",
    nameTooLong: "Utilisez au plus 80 caractères.",
    create: "Créer un lien d’inscription",
    linkFor: (name: string) => `Lien pour ${name}`,
    shareTitle: "Créer votre compte",
    shareText: "Vous êtes invité·e à créer un compte.",
    revokeConfirm: "Plus personne ne pourra créer de compte avec ce lien.",
    listTitle: "Vos liens d’inscription",
    unnamed: "Lien sans nom",
    loadMore: "Afficher plus de liens",
    status: { pending: "En attente", used: "Utilisé", expired: "Expiré" },
    expires: (date: string) => `Expire le ${date}`,
    expired: (date: string) => `Expiré le ${date}`,
    usedBy: (name: string | undefined, date: string | undefined) =>
      [name ? `Par ${name}` : "", date ? `le ${date}` : ""]
        .filter(Boolean)
        .join(" ") || "Compte créé",
    copyLink: (name: string) => `Copier le lien pour ${name}`,
    shareLink: (name: string) => `Partager le lien pour ${name}`,
    revokeLink: (name: string) => `Révoquer le lien pour ${name}`,
    deleteLink: (name: string) => `Supprimer le lien pour ${name}`,
    title: "Créer votre compte",
    description: "Vous êtes invité·e à créer un compte.",
    invalid: "Ce lien d’inscription est invalide, expiré ou déjà utilisé.",
  },
  guest: {
    badge: "Invité",
    banner:
      "Vous êtes invité·e sur cet appareil. Créez un compte pour retrouver vos groupes sur tous vos appareils et créer les vôtres.",
    createAccount: "Créer un compte",
    nameLabel: "Votre prénom",
    namePlaceholder: "Pour que les autres sachent qui vous êtes",
    join: "Rejoindre en invité",
    haveAccount: "J’ai déjà un compte",
    accountTitle: "Créer votre compte",
    accountDescription:
      "Vos groupes et éléments passent sur votre compte, utilisable sur tous vos appareils.",
    verifyFromThisBrowser:
      "Consultez votre boîte mail et ouvrez le lien de confirmation dans ce navigateur pour conserver vos groupes.",
    signInInstead:
      "Vous avez déjà un compte ? Connectez-vous, vos groupes suivront.",
  },
  theme: {
    menu: "Thème",
    light: "Clair",
    dark: "Sombre",
    system: "Système",
  },
  shell: {
    home: "Accueil",
    skipToContent: "Aller au contenu",
    moreProjects: "D’autres projets de Loïc Viennois",
    repository: "Code source sur GitHub",
  },
  about: {
    title: "À propos",
    build: "version",
    copyright: "Copyright © 2026",
    feedback: "Donnez votre avis",
    bugOrIdea: "Un bug ou une idée ?",
    openIssue: "Ouvrir une issue sur GitHub",
    sayHi: "Envie de dire bonjour ? Écrivez-moi :",
    coffee: "Offrez-moi un café",
    free: "L’app est gratuite et le restera. Si elle vous plaît, vous pouvez m’offrir un café !",
    sponsor: "Me soutenir sur GitHub Sponsors",
    licenseBefore: "Ce programme est un logiciel libre, publié sous ",
    license: "licence MIT",
    licenseAfter:
      ". Vous pouvez l’utiliser, le copier, le modifier et le distribuer, à condition de garder la mention du copyright.",
  },
  groups: {
    title: "Vos groupes",
    description: "Chaque groupe partage sa propre liste avec ses membres.",
    empty: "Vous n’êtes dans aucun groupe pour l’instant.",
    emptyHint: "Créez-en un, ou demandez un lien d’invitation.",
    createLabel: "Nom du nouveau groupe",
    create: "Créer le groupe",
    createTitle: "Créer un groupe",
    owner: "Propriétaire",
    member: "Membre",
    listTab: "Liste",
    expensesTab: "Comptes",
    membersTab: "Membres",
    nameLabel: "Nom du groupe",
    rename: "Renommer le groupe",
    views: "Navigation du groupe",
    membersCount: (count: number) =>
      count === 1 ? "1 membre" : `${count} membres`,
    invite: "Créer un lien d’invitation",
    inviteHeading: "Inviter dans le groupe",
    inviteHint:
      "Toute personne ayant ce lien peut rejoindre le groupe pendant 7 jours, même sans compte.",
    copy: "Copier le lien",
    // The invite link's buttons, short to sit side by side on a phone.
    copyShort: "Copier",
    deleteShort: "Supprimer",
    share: "Partager",
    shareText: (group: string) =>
      `Rejoignez « ${group} » sur ${appConfig.name}`,
    copied: "Lien copié",
    // The round button of the members tab, on a phone.
    newInviteLink: "Nouveau lien d’invitation",
    sendInviteLink: "Envoyer le lien d’invitation",
    copyInviteLink: "Copier l’adresse d’invitation",
    revoke: "Révoquer",
    deleteLink: "Supprimer le lien",
    revokeLinkConfirm:
      "Plus personne ne pourra rejoindre le groupe avec ce lien. Les membres déjà entrés restent.",
    linkExpires: (date: string) => `Expire le ${date}`,
    removeMember: (name: string) => `Retirer ${name} du groupe`,
    removeMemberConfirm: (name: string) =>
      `${name} n’aura plus accès au groupe ni à sa liste. Les dépenses passées et les soldes existants restent inchangés. Une nouvelle invitation sera nécessaire pour revenir.`,
    removeMemberAction: "Retirer",
    makeOwner: (name: string) => `Nommer ${name} propriétaire`,
    you: "(vous)",
    leave: "Quitter le groupe",
    leaveConfirm:
      "Quitter ce groupe ? Il vous faudra une nouvelle invitation pour revenir.",
    delete: "Supprimer le groupe",
    deleteConfirm:
      "Supprimer ce groupe et sa liste pour tout le monde ? Cette action est définitive.",
    validation: {
      nameRequired: "Saisissez un nom de groupe.",
    },
  },
  items: {
    addLabel: "Élément",
    placeholder: "Nom de l'élément",
    addTitle: "Ajouter un élément",
    add: "Ajouter",
    empty: "La liste est vide.",
    completedLabel: "Fait",
    completedHeading: (count: number) => `Fait (${count})`,
    clearCompleted: "Effacer les éléments faits",
    markDone: (text: string) => `Marquer « ${text} » comme fait`,
    remove: (text: string) => `Retirer « ${text} »`,
    removed: (text: string) => `« ${text} » retiré`,
    undo: "Annuler",
    rename: (text: string) => `Renommer « ${text} »`,
    renameLabel: "Nouveau nom",
    actions: (text: string) => `Actions pour « ${text} »`,
    renameAction: "Renommer",
    removeAction: "Supprimer",
    move: (text: string) => `Déplacer « ${text} »`,
    moveInstructions:
      "Pour déplacer un élément, appuyez sur Espace ou Entrée, puis sur les flèches haut et bas. Appuyez de nouveau sur Espace ou Entrée pour le déposer, ou sur Échap pour annuler.",
    movePickedUp: (text: string) => `« ${text} » saisi.`,
    moveOver: (text: string, position: number, total: number) =>
      `« ${text} » en position ${position} sur ${total}.`,
    moveDropped: (text: string, position: number, total: number) =>
      `« ${text} » déposé en position ${position} sur ${total}.`,
    moveCancelled: (text: string) => `« ${text} » remis à sa place.`,
    changeEmoji: (text: string, emoji: string) =>
      `Changer l’emoji de « ${text} » (${emoji})`,
    emojiPickerTitle: (text: string) => `Emoji pour « ${text} »`,
    emojiNeedsAccount:
      "Créez un compte pour changer les emojis des éléments de vos groupes.",
    emojiSearchLabel: "Chercher ou saisir un emoji",
    emojiSearchPlaceholder: "Chercher (pomme, lait…) ou coller un emoji",
    emojiUseCustom: (emoji: string) => `Utiliser ${emoji}`,
    emojiEmpty: "Aucun emoji trouvé. Vous pouvez coller n’importe quel emoji.",
    emojiChoose: (label: string, emoji: string) => `${label} (${emoji})`,
    emojiCategories: {
      produce: "Fruits et légumes",
      dairy: "Crèmerie et œufs",
      bakery: "Boulangerie et céréales",
      protein: "Viandes, poissons et protéines",
      pantry: "Épicerie",
      drinks: "Boissons",
      household: "Maison et hygiène",
    },
    suggestions: {
      heading: "Suggestions",
      pairedHint: "Souvent achetés ensemble",
      add: (text: string) => `Ajouter « ${text} »`,
    },
  },
  places: {
    emojiSearchPlaceholder: "Chercher (boulangerie, loyer…) ou coller un emoji",
    categories: {
      shops: "Commerces",
      eating: "Restauration",
      home: "Maison et factures",
      transport: "Transport et voyage",
      leisure: "Loisirs",
      health: "Santé et famille",
    },
  },
  lists: {
    title: "Listes",
    switch: "Changer de liste",
    main: "Liste principale",
    secondary: "Listes secondaires",
    toDo: (count: number) =>
      count === 0 ? "rien à faire" : `${count} à faire`,
    add: "Nouvelle liste secondaire",
    nameLabel: "Nom de la liste",
    create: "Créer",
    actions: (name: string) => `Actions pour la liste « ${name} »`,
    removeTitle: (name: string) => `Supprimer « ${name} » ?`,
    removeLeft: (count: number) =>
      count === 1
        ? "Il reste 1 élément à faire. Les magasins de cette liste seront supprimés, les dépenses restent dans les comptes."
        : `Il reste ${count} éléments à faire. Les magasins de cette liste seront supprimés, les dépenses restent dans les comptes.`,
    removeEmpty:
      "Ses magasins seront supprimés aussi. Les dépenses restent dans les comptes.",
    keepItems: "Les garder dans la liste principale",
    removeAll: "Tout supprimer",
    remove: "Supprimer la liste",
    removed: (name: string) => `Liste « ${name} » supprimée`,
    needsNetwork: "Créer, renommer ou supprimer une liste demande du réseau.",
  },
  stores: {
    emojiLabel: (emoji: string) => `Emoji du magasin (${emoji})`,
    manageTitle: "Magasins",
    manageHint: "Créez des magasins pour classer vos articles.",
    addLabel: "Nom du magasin",
    add: "Ajouter",
    empty: "Aucun magasin pour l’instant.",
    organize: "Organiser la liste",
    toDo: (count: number) => (count === 0 ? "vide" : `${count} à faire`),
    created: (name: string) => `Magasin « ${name} » ajouté`,
    deleted: (name: string) => `Magasin « ${name} » supprimé`,
    duplicate: "Un magasin porte déjà ce nom.",
    rename: (name: string) => `Renommer « ${name} »`,
    renameLabel: "Nouveau nom du magasin",
    remove: (name: string) => `Supprimer le magasin « ${name} »`,
    move: (name: string) => `Déplacer « ${name} »`,
    moveInstructions:
      "Pour réordonner un magasin, appuyez sur Espace ou Entrée, puis sur les flèches haut et bas. Appuyez de nouveau sur Espace ou Entrée pour le déposer, ou sur Échap pour annuler.",
    dropHint: "Déposer ici",
    unsectioned: "Sans magasin",
    unsectionedDropHint: "Retirer du magasin",
    newStore: "Nouveau magasin",
    newStorePrompt: (item: string) =>
      `Indiquez le nom du magasin dans lequel ranger « ${item} ».`,
    createAndMove: "Créer",
    moveOverStore: (item: string, store: string) =>
      `« ${item} » au-dessus du magasin « ${store} ».`,
    moveDroppedStore: (item: string, store: string) =>
      `« ${item} » déplacé dans « ${store} ».`,
  },
  expenses: {
    emojiLabel: (emoji: string) => `Emoji de la dépense (${emoji})`,
    title: "Comptes",
    reimbursementsTitle: "Soldes",
    openReimbursementsAriaLabel: "Voir les soldes et les remboursements",
    youOwe: (amount: string) => `Vous devez ${amount}`,
    owedToYou: (amount: string) => `On vous doit ${amount}`,
    youAreSettled: "Vous êtes à l’équilibre",
    pendingReimbursementsCount: (count: number) =>
      count === 1 ? "1 virement" : `${count} virements`,
    completedSettlementsHeading: "Remboursements effectués",
    totalExpenses: "Dépenses totales",
    expenseCount: (count: number) =>
      count === 1 ? "1 dépense" : `${count} dépenses`,
    settingsTitle: "Réglages des comptes",
    settingsNeedNetwork:
      "Pas de réseau : ces réglages pourront être enregistrés à son retour.",
    settingsHint:
      "Choisissez la devise du groupe et la répartition par défaut des nouvelles dépenses.",
    currencyTitle: "Devise",
    currencyHint:
      "Utilisée pour afficher toutes les dépenses, les soldes et les remboursements.",
    currencies: {
      EUR: "Euro (€)",
      CAD: "Dollar canadien ($ CA)",
      USD: "Dollar américain ($ US)",
      CHF: "Franc suisse (CHF)",
      GBP: "Livre sterling (£)",
    },
    defaultSplitTitle: "Répartition par défaut",
    defaultSplitHint: "Proposée automatiquement à chaque ajout de dépense.",
    splitEqual: "Parts égales",
    splitEqualHint: "Partage chaque dépense à parts égales entre les membres.",
    splitCustom: "Pourcentages personnalisés",
    splitCustomHint:
      "Définissez la part de chaque membre (le total doit faire 100 %).",
    presetsLabel: "Répartitions rapides",
    splitUnitLabel: "Mode de répartition",
    splitUnitPercent: "%",
    percentageFor: (name: string) => `Pourcentage pour ${name}`,
    amountFor: (name: string) => `Montant pour ${name}`,
    includeMember: (name: string) => `Inclure ${name} dans la répartition`,
    autoCalculatedHint: "Auto",
    manualEditedHint: "Modifié",
    totalPercentage: (total: string) => `Total : ${total} %`,
    totalAmountSplit: (current: string, target: string) =>
      `Total : ${current} / ${target}`,
    percentageSumError: "La somme des pourcentages doit faire 100 %.",
    amountSumError:
      "La somme des montants doit correspondre au montant de la dépense.",
    addTitle: "Ajouter une dépense",
    editTitle: "Modifier la dépense",
    addButton: "Ajouter une dépense",
    saveExpense: "Enregistrer",
    labelField: "Libellé",
    labelPlaceholder: "Ex. Courses, Boulangerie…",
    labelRequired: "Saisissez un libellé.",
    lastStoreHint: (store: string) => `Dernier magasin coché : ${store}`,
    suggestionsHeading: "Libellés courants",
    chooseSuggestion: (label: string) => `Utiliser « ${label} »`,
    unselectSuggestion: (label: string) => `Désélectionner « ${label} »`,
    clearLabel: "Effacer le libellé",
    amountField: "Montant",
    amountPlaceholder: "0,00",
    amountInvalid: "Saisissez un montant valide supérieur à 0.",
    paidByField: "Payé par",
    dateField: "Date",
    dateInvalid: "Choisissez une date entre 2000 et aujourd’hui.",
    splitSectionTitle: "Répartition",
    splitDefaultSummary: (summary: string) => `Par défaut : ${summary}`,
    splitCustomSummary: (summary: string) => `Personnalisée : ${summary}`,
    equalPartsLabel: "Parts égales",
    customizeSplit: "Modifier la répartition",
    hideSplit: "Masquer la répartition",
    resetSplit: "Rétablir par défaut",
    atLeastOneParticipant: "Sélectionnez au moins un membre.",
    balancesHeading: "Soldes",
    formerMember: "Ancien membre",
    settledStatus: "À l’équilibre",
    allSettled: "Tout est équilibré !",
    settlementsHeading: "Remboursements",
    owesTo: (from: string, to: string) => `${from} doit à ${to}`,
    validateSettlement: "Valider",
    validateSettlementLabel: (from: string, to: string, amount: string) =>
      `Valider le remboursement de ${from} à ${to} (${amount})`,
    settlementRecorded: (from: string, to: string, amount: string) =>
      `Remboursement enregistré : ${from} → ${to} (${amount})`,
    historyHeading: "Dépenses",
    empty: "Aucune dépense pour l’instant.",
    paidBySummary: (name: string) => `Payé par ${name}`,
    reimbursementEntryTitle: (from: string, to: string) => `${from} → ${to}`,
    reimbursementEntrySubtitle: "Remboursement effectué",
    editExpense: (label: string) => `Modifier « ${label} »`,
    viewExpenseDetail: (label: string) => `Voir le détail de « ${label} »`,
    detailTitle: "Détail de la dépense",
    paidOn: (date: string) => `Payée le ${date}`,
    splitBreakdownHeading: "Détail de la répartition",
    editButton: "Modifier",
    editSettlementTitle: "Modifier le remboursement",
    editSettlement: (title: string) => `Modifier le remboursement « ${title} »`,
    fromField: "Payé par",
    toField: "Reçu par",
    sameMemberError: "Choisissez deux membres différents.",
    removeExpense: (label: string) => `Supprimer « ${label} »`,
    removedExpense: (label: string) => `« ${label} » supprimée`,
    removedSettlement: "Remboursement supprimé",
    loadMore: "Afficher plus",
    expenseAdded: (label: string) => `Dépense « ${label} » ajoutée`,
    expenseUpdated: (label: string) => `Dépense « ${label} » mise à jour`,
  },
  emojiCatalog: {
    sectionTitle: "Catalogue d’articles",
    linkHint: "Emojis et articles proposés",
    sectionHint:
      "Les éléments proposés à l’ajout dans ce groupe, avec leur emoji. Touchez un emoji pour le changer dans ce groupe. Retirez un élément ajouté pour qu’il ne soit plus proposé.",
    searchLabel: "Rechercher dans le catalogue",
    searchPlaceholder: "Rechercher un élément (lait, classeur…)",
    empty: "Aucun élément ne correspond.",
    defaultBadge: "Par défaut",
    remove: (label: string) => `Retirer « ${label} » du catalogue`,
    removed: (label: string) => `« ${label} » retiré du catalogue`,
    showMore: (count: number) => `Afficher plus (${count} de plus)`,
  },
  invite: {
    title: "Rejoindre un groupe",
    invitedTo: (group: string) =>
      `Vous êtes invité·e à rejoindre « ${group} ».`,
    alreadyMember: (group: string) => `Vous êtes déjà membre de « ${group} ».`,
    join: "Rejoindre le groupe",
    open: "Ouvrir le groupe",
    invalid: "Ce lien d’invitation est invalide ou a expiré.",
  },
  offline: {
    title: "Hors connexion",
    description:
      "Vérifiez votre connexion internet. La page se recharge d’elle-même au retour du réseau.",
    banner: (date: string) => `Hors connexion : données du ${date}.`,
    bannerNoDate: "Hors connexion.",
    willSend:
      "Vos modifications seront envoyées au retour du réseau. Les boutons grisés l’attendent aussi.",
    waiting: (count: number) =>
      count === 1
        ? "1 modification en attente, envoyée au retour du réseau."
        : `${count} modifications en attente, envoyées au retour du réseau.`,
    sending: (count: number) =>
      count === 1
        ? "Envoi de 1 modification en attente…"
        : `Envoi de ${count} modifications en attente…`,
    refusedTitle: (count: number) =>
      count === 1
        ? "1 modification n’a pas été enregistrée"
        : `${count} modifications n’ont pas été enregistrées`,
    dismiss: "J’ai compris",
    signOutTitle: "Se déconnecter ?",
    signOutNeedsNetwork: "Pas de réseau : vous êtes toujours connecté(e).",
    signOutLoses: (count: number) =>
      count === 1
        ? "1 modification en attente n’a pas encore été envoyée. Elle sera perdue."
        : `${count} modifications en attente n’ont pas encore été envoyées. Elles seront perdues.`,
    changes: {
      addItem: (text: string) => `Ajouter « ${text} » à la liste`,
      renameItem: (text: string) => `Renommer un élément en « ${text} »`,
      checkItem: (text: string) => `Cocher « ${text} »`,
      uncheckItem: (text: string) => `Décocher « ${text} »`,
      moveItem: (text: string) => `Déplacer « ${text} »`,
      removeItem: (text: string) => `Supprimer « ${text} »`,
      setItemEmoji: (text: string, emoji: string) =>
        `Changer l’emoji de « ${text} » en ${emoji}`,
      addStore: (name: string) => `Ajouter le magasin « ${name} »`,
      renameStore: (name: string) => `Renommer un magasin en « ${name} »`,
      setStoreEmoji: (name: string, emoji: string) =>
        `Changer l’emoji du magasin « ${name} » en ${emoji}`,
      reorderStores: "Réordonner les magasins",
      addExpense: (label: string, amount: string) =>
        `Ajouter la dépense « ${label} » de ${amount}`,
      updateExpense: (label: string, amount: string) =>
        `Modifier la dépense « ${label} » (${amount})`,
      removeExpense: (label: string, amount: string) =>
        `Supprimer « ${label} » (${amount})`,
      restoreExpense: (label: string, amount: string) =>
        `Rétablir « ${label} » (${amount})`,
      settle: (label: string, amount: string) =>
        `Valider le remboursement « ${label} » (${amount})`,
      updateSettlement: (label: string, amount: string) =>
        `Modifier le remboursement « ${label} » (${amount})`,
    },
  },
  emails: {
    linkLifetime: (duration: string) => `Ce lien est valable ${duration}.`,
    hours: (count: number) => `${count} heure${count === 1 ? "" : "s"}`,
    minutes: (count: number) => `${count} minute${count === 1 ? "" : "s"}`,
    fallback:
      "Le bouton ne fonctionne pas ? Copiez ce lien dans votre navigateur :",
    verifyEmail: {
      subject: "Confirmez votre adresse e-mail",
      preview: (app: string) =>
        `Un clic pour terminer la création de votre compte ${app}.`,
      heading: "Confirmez votre adresse e-mail",
      intro: (app: string) =>
        `Bienvenue sur ${app} ! Confirmez votre adresse pour terminer la création de votre compte et commencer à partager vos listes.`,
      action: "Confirmer mon adresse",
      note: "Si vous n’avez pas créé de compte, vous pouvez ignorer cet e-mail.",
    },
    resetPassword: {
      subject: "Réinitialisez votre mot de passe",
      preview: (app: string) =>
        `Choisissez un nouveau mot de passe pour votre compte ${app}.`,
      heading: "Réinitialisez votre mot de passe",
      intro: (app: string) =>
        `Quelqu’un a demandé à réinitialiser le mot de passe de votre compte ${app}. Choisissez-en un nouveau avec le bouton ci-dessous.`,
      action: "Choisir un nouveau mot de passe",
      note: "Si vous n’êtes pas à l’origine de cette demande, vous pouvez ignorer cet e-mail : votre mot de passe reste le même.",
    },
    magicLink: {
      subject: "Votre lien de connexion",
      preview: (app: string) => `Connectez-vous à ${app} sans mot de passe.`,
      heading: (app: string) => `Connexion à ${app}`,
      intro:
        "Utilisez le bouton ci-dessous pour vous connecter, sans mot de passe.",
      action: "Se connecter",
      note: "Si vous n’avez pas demandé ce lien, vous pouvez ignorer cet e-mail : personne ne peut se connecter sans lui.",
    },
  },
  refusals: {
    SIGNED_OUT: "Votre session a expiré. Reconnectez-vous.",
    ACCOUNT_REQUIRED: "Créez un compte pour faire cela.",
    ADMIN_ONLY: "Seul l’administrateur peut faire cela.",
    OWNER_ONLY: "Seul un propriétaire du groupe peut faire cela.",
    RATE_LIMITED: "Trop de tentatives. Patientez un instant puis réessayez.",
    CHANGE_ID_INVALID: "Cette modification est illisible. Refaites-la.",
    CHANGED_MEANWHILE:
      "Un autre membre a fait une modification entre-temps : sa version est gardée.",
    ALREADY_SETTLED:
      "Ce remboursement a déjà été validé, ou la dette a baissé entre-temps.",
    ACCOUNT_NOT_FOUND: "Ce compte n’existe plus.",
    OWN_ACCOUNT: "Vous ne pouvez pas supprimer votre propre compte.",
    SIGNUP_LINK_NOT_FOUND: "Ce lien d’inscription n’existe plus.",
    GROUP_NOT_FOUND: "Ce groupe n’existe plus, ou vous n’en faites pas partie.",
    TOO_MANY_GROUPS:
      "Vous avez atteint le nombre maximum de groupes. Quittez-en un d’abord.",
    GROUP_FULL: "Ce groupe est complet.",
    LAST_OWNER:
      "Partir n’est pas possible : vous êtes le seul propriétaire. Nommez un autre propriétaire ou supprimez le groupe.",
    MEMBER_NOT_FOUND: "Cette personne ne fait plus partie du groupe.",
    OWN_MEMBERSHIP: "Pour vous retirer du groupe, quittez-le.",
    OWN_ROLE:
      "Vous ne pouvez pas changer votre propre rôle. Demandez à un autre propriétaire.",
    GUEST_AS_OWNER: "Un invité doit créer un compte pour devenir propriétaire.",
    INVITE_LINK_NOT_FOUND: "Ce lien d’invitation n’existe plus.",
    INVITE_LINK_INVALID:
      "Ce lien d’invitation est invalide ou a expiré. Demandez-en un nouveau.",
    ITEM_NOT_FOUND: "Cet élément n’est plus dans la liste.",
    LIST_FULL: "La liste est pleine. Cochez ou supprimez d’abord des éléments.",
    DONE_ITEM_MOVED: "Cet élément est fait. Décochez-le pour le déplacer.",
    STORE_NOT_FOUND: "Ce magasin n’existe plus.",
    REMOVED_STORE_NOT_FOUND: "Il est trop tard pour annuler cette suppression.",
    TOO_MANY_STORES:
      "La liste a atteint son nombre maximum de magasins. Supprimez-en un d’abord.",
    LIST_NOT_FOUND: "Cette liste n’existe plus.",
    TOO_MANY_LISTS: "Le groupe a atteint son maximum de 10 listes secondaires.",
    LIST_NAME_TAKEN: "Une liste porte déjà ce nom.",
    STORE_NAME_TAKEN: "Un magasin porte déjà ce nom.",
    NOT_AN_EMOJI: "Ce n’est pas un emoji. Choisissez-en un autre.",
    TOO_MANY_EMOJIS: "Le groupe a atteint son nombre maximum d’emojis choisis.",
    DEFAULT_ITEM: "Cet article fait partie du catalogue de base et y reste.",
    EXPENSE_NOT_FOUND: "Cette dépense n’existe plus.",
    REMOVED_EXPENSE_NOT_FOUND:
      "Il est trop tard pour annuler cette suppression.",
    NOT_AN_EXPENSE: "C’est un remboursement, pas une dépense.",
    AMOUNT_INVALID:
      "Le montant doit être supérieur à zéro, sans être trop élevé.",
    DATE_INVALID: "La date doit être entre l’an 2000 et aujourd’hui.",
    PAYER_NOT_MEMBER:
      "La personne qui a payé ne fait plus partie du groupe. Choisissez-en une autre.",
    NO_MEMBERS: "Le groupe n’a aucun membre pour partager cette dépense.",
    NO_PARTICIPANT:
      "Choisissez au moins une personne pour partager cette dépense.",
    PARTICIPANT_NOT_MEMBER:
      "Une personne de la répartition ne fait plus partie du groupe.",
    DUPLICATE_PARTICIPANT:
      "La même personne figure deux fois dans la répartition.",
    SHARES_MISSING: "Indiquez la part de chaque membre.",
    SHARE_AMOUNT_INVALID: "Une part ne peut pas être négative.",
    SHARE_AMOUNTS_SUM:
      "La somme des parts doit être égale au montant de la dépense.",
    SHARE_PERCENTAGE_INVALID: "Une part doit être entre 0 et 100 %.",
    SHARE_PERCENTAGES_SUM: "La somme des parts doit être égale à 100 %.",
    REIMBURSEMENT_NOT_FOUND: "Ce remboursement n’existe plus.",
    NOT_A_REIMBURSEMENT: "C’est une dépense, pas un remboursement.",
    REIMBURSEMENT_TO_SELF:
      "Un remboursement se fait entre deux personnes différentes.",
    REIMBURSEMENT_NOT_MEMBER:
      "L’une de ces deux personnes ne fait plus partie du groupe.",
    TEXT_REQUIRED: "Ce texte ne peut pas être vide.",
    TEXT_TOO_LONG: "Ce texte est trop long. Raccourcissez-le.",
  },
  errors: {
    UNAUTHENTICATED: "Votre session a expiré. Reconnectez-vous.",
    FORBIDDEN: "Vous n’avez pas le droit de faire cela.",
    ACCOUNT_REQUIRED: "Créez un compte pour faire cela.",
    NOT_FOUND: "Cet élément n’existe pas ou n’est plus disponible.",
    INVALID_ARGUMENT: "Certaines informations sont invalides.",
    CONFLICT: "Cette action n’est pas possible pour le moment.",
    CHANGED_MEANWHILE:
      "Un autre membre a fait une modification entre-temps : sa version est gardée.",
    ALREADY_SETTLED:
      "Ce remboursement a déjà été validé, ou la dette a baissé entre-temps.",
    RATE_LIMITED: "Trop de tentatives. Patientez un instant puis réessayez.",
    unknown: "Une erreur est survenue. Réessayez.",
    pageTitle: "Une erreur est survenue",
    notFoundTitle: "Page introuvable",
    notFoundDescription: "La page que vous cherchez n’existe pas.",
  },
};
