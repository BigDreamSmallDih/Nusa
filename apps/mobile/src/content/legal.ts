import { SUPPORT_EMAIL } from '@nusa/shared';

export interface LegalSection {
  title: string;
  body: string[];
}

export interface LegalDocument {
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
}

const UPDATED = '4 December 2026';

export const PRIVACY: LegalDocument = {
  title: 'Privacy Policy',
  updated: UPDATED,
  intro: 'NUSA is an independent messenger. This page explains in plain language what we collect, why, and the choices you have.',
  sections: [
    {
      title: 'What we collect',
      body: [
        'Account: your Google account email and name (from Google Sign-In), plus the username, display name and profile picture you choose.',
        'Messages: the text, photos and files you send, who they were sent to, and delivery and read status.',
        'Device: a push-notification token for your phone, so we can alert you about new messages.',
        'Settings: your notification and read-receipt preferences.',
      ],
    },
    {
      title: 'How we use it',
      body: [
        'To sign you in, deliver your messages, show who you are to the people you chat with, and send notifications you have allowed.',
        'We do not sell your data and we do not show ads.',
      ],
    },
    {
      title: 'Security',
      body: [
        'Everything travels over HTTPS/TLS and the app keeps your session in your phone’s secure storage.',
        'Messages are NOT end-to-end encrypted. They are stored on our server so they can be delivered and synced, which means the service operator could technically access them.',
      ],
    },
    {
      title: 'Who can see what',
      body: [
        'People you chat with see your display name, username and profile picture. Anyone signed in can find you by username in search.',
        'Read receipts are shown to the other person unless you turn them off in Settings.',
      ],
    },
    {
      title: 'Keeping and deleting data',
      body: [
        'Messages and account data are kept while your account exists. To ask for your account and data to be deleted, email ' + SUPPORT_EMAIL + ' from the Google account you signed in with.',
      ],
    },
    {
      title: 'Service providers',
      body: ['We use Google (sign-in), Fly.io (hosting), Neon (database) and Expo (push notifications and app builds) to run NUSA. They process data only to provide those services.'],
    },
    {
      title: 'Children',
      body: ['NUSA is not intended for children under 13 (or the minimum age in your country). If you believe a child has an account, contact us and we will remove it.'],
    },
    {
      title: 'Contact',
      body: ['Questions or requests: ' + SUPPORT_EMAIL],
    },
  ],
};

export const TERMS: LegalDocument = {
  title: 'Terms of Service',
  updated: UPDATED,
  intro: 'By using NUSA you agree to these terms. Please read them; they are short.',
  sections: [
    {
      title: 'Using NUSA',
      body: ['You need a Google account to sign in. You are responsible for what you send and for keeping your phone secure.'],
    },
    {
      title: 'Be respectful',
      body: [
        'Do not use NUSA to harass, threaten or defraud anyone, send spam or malware, share illegal content, or impersonate others (including NUSA staff).',
        'Accounts that break these rules may be limited or removed.',
      ],
    },
    {
      title: 'Official accounts',
      body: ['A blue check means the account is operated by the NUSA team. Names that imitate NUSA are reserved and cannot be chosen by other users.'],
    },
    {
      title: 'Your content',
      body: ['You keep ownership of what you send. You allow NUSA to store and deliver it so the service works.'],
    },
    {
      title: 'No guarantees',
      body: ['NUSA is provided “as is”. We try to keep it reliable but cannot promise it will always be available or free of errors. Do not rely on it for emergencies.'],
    },
    {
      title: 'Changes',
      body: ['We may update these terms and the Privacy Policy. Continuing to use NUSA after a change means you accept it.'],
    },
    {
      title: 'Contact',
      body: [SUPPORT_EMAIL],
    },
  ],
};
