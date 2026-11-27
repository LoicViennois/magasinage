import { appConfig } from "#/config";
// Source of truth for UI strings. Other locales must match this shape,
// which TypeScript enforces through the `Messages` type.
export const en = {
  common: {
    loading: "Loading…",
    cancel: "Cancel",
    save: "Save",
    delete: "Delete",
    back: "Back",
    retry: "Try again",
    goHome: "Go to the home page",
    done: "Done",
  },
  auth: {
    signInTab: "Sign in",
    signUpTab: "Create account",
    signInTitle: "Welcome back",
    signInDescription: "Sign in to access your groups.",
    signUpTitle: "Create your account",
    signUpDescription: "Sign up to share lists with your friends and family.",
    name: "Name",
    email: "Email",
    password: "Password",
    newPassword: "New password",
    passwordHint: "At least 8 characters.",
    signIn: "Sign in",
    signUp: "Create account",
    signOut: "Sign out",
    or: "or",
    sendMagicLink: "Email me a sign-in link",
    forgotPassword: "Forgot your password?",
    forgotTitle: "Reset your password",
    forgotDescription:
      "Enter your email and we will send you a link to choose a new password.",
    sendResetLink: "Send reset link",
    resetEmailSent:
      "If an account exists for this email, a reset link is on its way.",
    resetTitle: "Choose a new password",
    resetPassword: "Update password",
    resetDone: "Your password has been updated. You can now sign in.",
    resetInvalid: "This reset link is invalid or has expired.",
    backToSignIn: "Back to sign in",
    magicLinkSent: "Check your inbox: we sent you a sign-in link.",
    verifyEmailSent:
      "Check your inbox: confirm your email address to finish signing up.",
    accountMenu: "Account menu",
    account: "Account",
    nameUpdated: "Name updated.",
    validation: {
      nameRequired: "Enter your name.",
      nameTooLong: "Use at most 80 characters.",
      emailInvalid: "Enter a valid email address.",
      passwordTooShort: "Use at least 8 characters.",
    },
    errors: {
      INVALID_EMAIL_OR_PASSWORD: "Incorrect email or password.",
      EMAIL_NOT_VERIFIED:
        "Confirm your email address first. We just sent you a new link.",
      USER_ALREADY_EXISTS: "An account already exists for this email.",
      USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
        "An account already exists for this email.",
      SIGN_UP_NOT_ALLOWED:
        "Accounts are created from an invitation. Ask someone for an invite link.",
      PASSWORD_TOO_SHORT: "Use at least 8 characters.",
      INVALID_TOKEN: "This link is invalid or has expired.",
    },
  },
  setup: {
    title: "Welcome!",
    description:
      "Create the administrator account. You will then create groups and invite people.",
    submit: "Create the administrator account",
  },
  accountList: {
    sectionTitle: "Accounts",
    noEmail: "No email",
    createdOn: (date: string) => `Created on ${date}`,
    kinds: { admin: "Administrator", user: "User", guest: "Guest" },
    loadMore: "Show more",
    delete: (name: string) => `Delete ${name}’s account`,
    deleteConfirm: (name: string) =>
      `${name} will no longer be able to sign in and will leave all their groups. This cannot be undone.`,
    deleteAction: "Delete",
    deleted: (name: string) => `${name}’s account deleted`,
  },
  signupInvite: {
    sectionTitle: "Invite someone to create an account",
    sectionHint:
      "For friends who are not in a group yet. Each link works once, for 7 days.",
    nameLabel: "Who is it for?",
    namePlaceholder: "Zoé",
    nameHint: "A name to recognize the link, up to 80 characters.",
    nameRequired: "Name the link.",
    nameTooLong: "Use at most 80 characters.",
    create: "Create a sign-up link",
    linkLabel: "Sign-up link",
    listTitle: "Your sign-up links",
    unnamed: "Unnamed link",
    loadMore: "Show more links",
    status: { pending: "Pending", used: "Used", expired: "Expired" },
    expires: (date: string) => `Expires on ${date}`,
    expired: (date: string) => `Expired on ${date}`,
    usedBy: (name: string | undefined, date: string | undefined) =>
      [name ? `By ${name}` : "", date ? `on ${date}` : ""]
        .filter(Boolean)
        .join(" ") || "Account created",
    copyLink: (name: string) => `Copy the link for ${name}`,
    revokeLink: (name: string) => `Revoke the link for ${name}`,
    deleteLink: (name: string) => `Delete the link for ${name}`,
    title: "Create your account",
    description: "You have been invited to create an account.",
    invalid: "This sign-up link is invalid, expired or already used.",
  },
  guest: {
    badge: "Guest",
    banner:
      "You are a guest on this device. Create an account to find your groups on all your devices and create your own.",
    createAccount: "Create an account",
    nameLabel: "Your first name",
    namePlaceholder: "So others know who you are",
    join: "Join as a guest",
    haveAccount: "I already have an account",
    accountTitle: "Create your account",
    accountDescription:
      "Your groups and items move to your account, which works on all your devices.",
    verifyFromThisBrowser:
      "Check your inbox and open the confirmation link in this browser to keep your groups.",
    signInInstead: "Already have an account? Sign in, your groups will follow.",
  },
  theme: {
    menu: "Theme",
    light: "Light",
    dark: "Dark",
    system: "System",
  },
  shell: {
    home: "Home",
    build: "Version",
    skipToContent: "Skip to content",
  },
  groups: {
    title: "Your groups",
    description: "Each group shares its own list with its members.",
    empty: "You are not in any group yet.",
    emptyHint: "Create one, or ask someone for an invite link.",
    createLabel: "New group name",
    create: "Create group",
    createTitle: "Create a group",
    owner: "Owner",
    member: "Member",
    listTab: "List",
    membersTab: "Members",
    membersCount: (count: number) =>
      count === 1 ? "1 member" : `${count} members`,
    invite: "Create an invite link",
    inviteHeading: "Invite people",
    inviteHint:
      "Anyone with this link can join the group for 7 days, even without an account. The same link works for everyone.",
    inviteLinkLabel: "Invite link",
    copy: "Copy link",
    share: "Share",
    shareText: (group: string) => `Join “${group}” on ${appConfig.name}`,
    copied: "Link copied",
    // The round button of the members tab, on a phone.
    newInviteLink: "New invite link",
    sendInviteLink: "Send the invite link",
    copyInviteLink: "Copy the invite address",
    revoke: "Revoke",
    revokeLink: "Revoke link",
    revokeLinkConfirm:
      "Nobody will be able to join the group with this link. Members who already joined stay.",
    linkExpires: (date: string) => `Expires on ${date}`,
    removeMember: (name: string) => `Remove ${name} from the group`,
    removeMemberConfirm: (name: string) =>
      `${name} will lose access to the group and its list. A new invite is needed to come back.`,
    removeMemberAction: "Remove",
    makeOwner: (name: string) => `Make ${name} an owner`,
    you: "(you)",
    leave: "Leave group",
    leaveConfirm: "Leave this group? You will need a new invite to come back.",
    delete: "Delete group",
    deleteConfirm:
      "Delete this group and its list for everyone? This cannot be undone.",
    validation: {
      nameRequired: "Enter a group name.",
    },
  },
  items: {
    addLabel: "Item",
    addTitle: "Add an item",
    add: "Add",
    empty: "Nothing on the list.",
    completedHeading: (count: number) => `Done (${count})`,
    clearCompleted: "Clear done items",
    markDone: (text: string) => `Mark “${text}” as done`,
    remove: (text: string) => `Remove “${text}”`,
    move: (text: string) => `Move “${text}”`,
    moveInstructions:
      "To move an item, press Space or Enter, then the up and down arrows. Press Space or Enter again to drop it, or Escape to cancel.",
    movePickedUp: (text: string) => `“${text}” picked up.`,
    moveOver: (text: string, position: number, total: number) =>
      `“${text}” at position ${position} of ${total}.`,
    moveDropped: (text: string, position: number, total: number) =>
      `“${text}” dropped at position ${position} of ${total}.`,
    moveCancelled: (text: string) => `“${text}” back in its place.`,
  },
  invite: {
    title: "Join a group",
    invitedTo: (group: string) => `You are invited to join “${group}”.`,
    alreadyMember: (group: string) => `You are already a member of “${group}”.`,
    join: "Join the group",
    open: "Open the group",
    invalid: "This invite link is invalid or has expired.",
  },
  offline: {
    title: "Offline",
    description:
      "Check your internet connection. The page reloads by itself when the network is back.",
  },
  emails: {
    linkLifetime: (duration: string) => `This link works for ${duration}.`,
    hours: (count: number) => `${count} hour${count === 1 ? "" : "s"}`,
    minutes: (count: number) => `${count} minute${count === 1 ? "" : "s"}`,
    fallback: "Button not working? Copy this link into your browser:",
    verifyEmail: {
      subject: "Confirm your email address",
      preview: (app: string) =>
        `One click to finish creating your ${app} account.`,
      heading: "Confirm your email address",
      intro: (app: string) =>
        `Welcome to ${app}! Confirm your address to finish creating your account and start sharing lists.`,
      action: "Confirm my address",
      note: "If you did not create an account, you can ignore this email.",
    },
    resetPassword: {
      subject: "Reset your password",
      preview: (app: string) =>
        `Choose a new password for your ${app} account.`,
      heading: "Reset your password",
      intro: (app: string) =>
        `Someone asked to reset the password of your ${app} account. Choose a new one with the button below.`,
      action: "Choose a new password",
      note: "If you did not ask for this, you can ignore this email: your password stays the same.",
    },
    magicLink: {
      subject: "Your sign-in link",
      preview: (app: string) => `Sign in to ${app} without a password.`,
      heading: (app: string) => `Sign in to ${app}`,
      intro: "Use the button below to sign in. No password needed.",
      action: "Sign in",
      note: "If you did not ask for this link, you can ignore this email: nobody can sign in without it.",
    },
  },
  errors: {
    UNAUTHENTICATED: "Your session has expired. Please sign in again.",
    FORBIDDEN: "You are not allowed to do this.",
    ACCOUNT_REQUIRED: "Create an account to do this.",
    NOT_FOUND: "This item does not exist or is no longer available.",
    INVALID_ARGUMENT: "Some information is invalid.",
    CONFLICT: "This action is not possible right now.",
    RATE_LIMITED: "Too many attempts. Please wait a moment and try again.",
    unknown: "Something went wrong. Please try again.",
    pageTitle: "Something went wrong",
    notFoundTitle: "Page not found",
    notFoundDescription: "The page you are looking for does not exist.",
  },
};
