/**
 * All user-facing English strings. Add `es.ts` with the same shape for Spanish.
 * Use `{name}` placeholders and the `t()` helper in ./index.ts.
 */
export const en = {
  app: {
    name: "PairFit",
    tagline: "Train together, stay on track.",
    notMedicalAdvice: "Not medical advice.",
  },
  nav: {
    today: "Today",
    plan: "Plan",
    progress: "Progress",
    partner: "Partner",
    settings: "Settings",
  },
  auth: {
    loginTitle: "Welcome back",
    signupTitle: "Create your account",
    email: "Email",
    password: "Password",
    passwordHint: "At least 8 characters.",
    displayName: "Your name",
    logIn: "Log in",
    signUp: "Create account",
    signOut: "Sign out",
    haveAccount: "Already have an account? Log in",
    needAccount: "First time here? Create an account",
    errors: {
      invalidCredentials: "That email and password don't match.",
      notAllowed: "This app is private. That email isn't on the list.",
      weakPassword: "Use at least 8 characters.",
      alreadyExists: "There's already an account for that email. Try logging in.",
      generic: "Something went wrong. Please try again.",
      invalidInput: "Please check the fields and try again.",
    },
  },
  install: {
    title: "Install PairFit on your iPhone",
    intro: "PairFit works best as a Home Screen app. Notifications only work when you open it from the icon.",
    step1: "Open this page in Safari.",
    step2: "Tap the Share button (the square with an arrow).",
    step3: "Scroll down and tap “Add to Home Screen”, then “Add”.",
    step4: "Close Safari and open PairFit from its new icon.",
    step5: "In Settings → Notifications, tap “Enable notifications”.",
    note: "The Home Screen app has its own login, separate from Safari. You'll log in once more there.",
    banner: "Install PairFit on your Home Screen for the full app.",
    bannerCta: "How to install",
    continueInBrowser: "Continue in the browser",
    alreadyInstalled: "You're using the installed app. You're all set.",
  },
  placeholder: {
    comingSoon: "Coming in a later milestone.",
    today: "Your session for today will appear here once your plan is set up.",
    plan: "Your training plan will appear here.",
    progress: "Charts of your lifts, sets and streaks will appear here.",
    partner: "Pair with your partner to see each other's workouts.",
  },
  settings: {
    title: "Settings",
    appearance: "Appearance",
    accent: "Accent colour",
    mode: "Mode",
    modes: { light: "Light", dark: "Dark", system: "System" },
    accents: {
      red: "Red",
      blue: "Blue",
      black: "Black",
      pink: "Pink",
      purple: "Purple",
      green: "Green",
    },
    account: "Account",
    signedInAs: "Signed in as {email}",
    notifications: "Notifications",
    notificationsLater: "Push notifications arrive in milestone 5.",
    saved: "Saved",
  },
  offline: {
    title: "You're offline",
    body: "PairFit needs a connection for this page. Workout logging will work offline in a later update.",
    retry: "Try again",
  },
} as const;

export type Messages = typeof en;
