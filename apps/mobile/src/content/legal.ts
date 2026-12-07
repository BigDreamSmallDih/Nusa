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

const UPDATED = '7 December 2026';

export const PRIVACY: LegalDocument = {
  title: 'Privacy Policy',
  updated: UPDATED,
  intro: 'NUSA is an independent messenger. This page explains in plain language what we collect, why, and the choices you have. This is a plain-language draft that has not been reviewed by a lawyer.',
  sections: [
    {
      title: 'What we collect',
      body: [
        'Account: your Google account email and name (from Google Sign-In), plus the username, display name and profile picture you choose.',
        'Messages: the text, photos and files you send, who they were sent to, and delivery and read status. For one-to-one text messages that are end-to-end encrypted we only hold scrambled text we cannot read (see Security).',
        'Encryption key: the public half of your encryption key. The private half never leaves your phone.',
        'Channels: which channels you follow and the posts you publish in channels you manage.',
        'Activity: a short status you choose to set (for example “Listening to…”). It is empty unless you set it.',
        'Find codes: when you create a one-time find code we store it until it expires or is used.',
        'Calls: that a call was made (who, when, and how it ended) so it can ring and be shown correctly. We never record or store call audio.',
        'Device: a push-notification token for your phone, so we can alert you about new messages.',
        'Settings: your notification, read-receipt, search-visibility and activity-visibility preferences.',
      ],
    },
    {
      title: 'How we use it',
      body: [
        'To sign you in, deliver your messages and calls, show who you are to the people you chat with, post channel updates, and send notifications you have allowed.',
        'We do not sell your data and we do not show ads.',
      ],
    },
    {
      title: 'Security',
      body: [
        'Everything travels over HTTPS/TLS and the app keeps your session in your phone’s secure storage.',
        'Text messages in one-to-one chats are end-to-end encrypted when both people use a version of NUSA that supports it. The message is locked on your phone and can only be unlocked on the other person’s phone, so our server stores and forwards text it cannot read. The chat screen shows a lock when this is on.',
        'What is NOT end-to-end encrypted: group messages, channel posts, photos and files, and information about a conversation such as who talked to whom and when. These are protected in transit and stored on our server, so the service operator could technically access them.',
        'Your encryption key lives only on one phone. If you sign in on a new phone or clear the app’s data, earlier encrypted messages cannot be read there, and we cannot recover them. Notifications for encrypted messages do not show their text.',
        'Voice calls are sent directly between the two phones where possible. If the network does not allow that, a relay server may forward the audio without being able to store it. Calls are protected in transit but we do not claim they are end-to-end verified.',
      ],
    },
    {
      title: 'Who can see what',
      body: [
        'People you chat with see your display name, username and profile picture. Anyone signed in can find you by name or username in search unless you turn that off in Settings → Privacy.',
        'A one-time find code lets one person find you even when search is off. It stops working once used or after it expires.',
        'Your Activity is visible on your profile unless you turn it off in Settings → Activity. Channels you follow are not shown to other people.',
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
      body: ['We use Google (sign-in and STUN for calls), Fly.io (hosting), Neon (database) and Expo (push notifications and app builds) to run NUSA. They process data only to provide those services.'],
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
  intro: 'By using NUSA you agree to these terms. Please read them; they are short. This is a plain-language draft that has not been reviewed by a lawyer.',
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
      title: 'Channels',
      body: [
        'The official NUSA channel is followed by every account by default so important notices reach you. You can unfollow it or mute it at any time.',
        'Only the channel’s owner can post. You are responsible for what you publish in a channel you run, and the rules in “Be respectful” apply to it.',
      ],
    },
    {
      title: 'Calls',
      body: ['Voice calls need the microphone and a working connection. You may not record, or use calls to harass or threaten anyone. Calls are not suitable for emergencies.'],
    },
    {
      title: 'Encryption',
      body: [
        'End-to-end encryption protects the text of one-to-one chats so we cannot read it. It is limited to that: groups, channels, files and photos are not end-to-end encrypted.',
        'Because the key stays on your phone, we cannot restore encrypted messages if you lose it, and we cannot read them to help with disputes. If a message is reported to us, we can only act on what the reporter shows us.',
      ],
    },
    {
      title: 'Your content',
      body: ['You keep ownership of what you send. You allow NUSA to store and deliver it so the service works. For end-to-end encrypted messages this means storing and forwarding the scrambled text.'],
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
