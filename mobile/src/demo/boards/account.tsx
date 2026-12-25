import { DeleteAccountDialog } from '@/profile/delete-dialog';
import { changePush, mute } from '@/settings/push';
import { PictureSheet } from '@/sheets/picture';
import { stage, twentyGroups } from '../stage';
import { changeNewGroup, createGroup, initialDemo, makeGroup, setDemo, signOut, startFresh, type Demo } from '../store';
import { ME } from '../data';
import { at, type Area } from './board';

/** Ganz neues Konto, noch ohne alles. */
const fresh = () => {
  signOut();
  startFresh(initialDemo.profile);
};
const founding = () => {
  fresh();
  changeNewGroup({ name: 'Die Connoisseure' });
};
const withDemo = (demo: Partial<Demo>) => () => stage('collecting', {}, demo);
/** Stürzt beim Anzeigen ab, damit die Fehlerseite erscheint. */
const Crash = (): never => {
  throw new Error('Testabsturz aus „Alle Screens“');
};
const emptyPicture = <PictureSheet of="profile" onPick={() => {}} />;
const trial = makeGroup({ id: 'pr', name: 'Probelauf', initials: 'PR', members: [ME] });

export const accountAreas: Area[] = [
  {
    title: 'Willkommen und Anmelden',
    boards: [
      at('B2.01', 'Willkommen: Vorschlagen', '/welcome', signOut),
      at('B2.02', 'Willkommen: Auslosen', '/welcome?slide=1', signOut),
      at('B2.03', 'Willkommen: Bewerten', '/welcome?slide=2', signOut),
      at('B2.04', 'Anmelden', '/login', signOut),
      at('B2.04b', 'Anmelden ohne Internet', '/login', () => { signOut(); setDemo({ condition: 'offline' }); }),
      at('B2.04c', 'Anmelden auf Android', '/login?phone=android', signOut),
      at('B2.05', 'E-Mail eingeben', '/login/email', signOut),
      at('B2.05b', 'E-Mail unvollständig', '/login/email?email=tom@beispiel', signOut),
      at('B2.06', 'Code eingeben', '/login/code?code=48', signOut),
      at('B2.06b', 'Code falsch', '/login/code?code=482913&state=wrong', signOut),
      at('B2.06c', 'Code abgelaufen', '/login/code?code=482913&state=expired', signOut),
      at('B2.06d', 'Code wird geprüft (geht gleich weiter)', '/login/code?code=482917&state=checking', signOut),
      at('B2.07', 'Profil anlegen', '/create-profile', signOut),
      at('B2.07b', 'Profilbild wählen', '/create-profile', signOut, emptyPicture),
      at('B2.07c', 'Name fehlt', '/create-profile?name=', signOut),
    ],
  },
  {
    title: 'Einladung und neue Gruppe',
    boards: [
      at('B2.08', 'Noch keine Gruppe', '/', fresh),
      at('B2.09', 'Einladungscode eingeben', '/join?code=K7M2 Q9XA', fresh),
      at('B2.09b', 'Code unbekannt (auf „Weiter“ tippen)', '/join?code=K7M2 Q9XZ', fresh),
      at('B2.10', 'Einladung', '/invite/open', fresh),
      at('B2.10b', 'Einladung abgelaufen', '/invite/expired', fresh),
      at('B2.10c', 'Einladung widerrufen', '/invite/revoked', fresh),
      at('B2.10d', 'Einladung aufgebraucht', '/invite/used', fresh),
      at('B2.10e', 'Schon Mitglied', '/invite/member'),
      at('B2.10f', 'Einladung lädt', '/invite/loading', fresh),
      at('B2.10g', 'Gruppe ist voll', '/invite/full', fresh),
      at('B2.10h', 'Schon in 20 Gruppen', '/invite/open', twentyGroups),
      at('B2.11', 'Gruppe gründen', '/new-group', founding),
      at('B2.12', 'Regeln', '/new-group/rules', founding),
      at('B2.12b', 'Regeln anpassen', '/new-group/adjust', founding),
      at('B2.13', 'Leute einladen', '/new-group/invite', () => { founding(); createGroup(); }),
    ],
  },
  {
    title: 'Profil, Postfach und Einstellungen',
    boards: [
      at('B2.14', 'Profil', '/profile'),
      at('B2.14b', 'Profil lädt', '/profile', withDemo({ condition: 'loading' })),
      at('B2.14c', 'Profil eines neuen Kontos', '/profile', fresh),
      at('B2.15', 'Profil bearbeiten', '/edit-profile'),
      at('B2.15b', 'Name zu lang', '/edit-profile?name=Thomas Alexander von Hohenlinden'),
      at('B2.16', 'Einstellungen', '/settings'),
      at('B2.17', 'Benachrichtigungen', '/settings/notifications'),
      at('B2.17b', 'Push ist im Handy aus', '/settings/notifications', () => { stage('collecting'); changePush({ allowed: false }); }),
      at('B2.17c', 'Alle Benachrichtigungen aus', '/settings/notifications', () => { stage('collecting'); changePush({ on: false }); }),
      at('B2.18', 'Benachrichtigungen einer Gruppe', '/settings/notifications/dc'),
      at('B2.18b', 'Gruppe stumm', '/settings/notifications/dc', () => { stage('collecting'); mute('dc', true); }),
      at('B2.19', 'Sprache', '/settings/language'),
      at('B2.19b', 'Darstellung', '/settings/appearance'),
      at('B2.20', 'Konto', '/settings/account'),
      at('B2.20b', 'Konto mit Apple', '/settings/account', withDemo({ profile: { ...initialDemo.profile, via: 'Apple' } })),
      at('B2.21', 'Hilfe & Regeln', '/settings/help'),
      at('B2.22', 'Postfach', '/inbox'),
      at('B2.22b', 'Postfach leer', '/inbox', fresh),
      at('B2.22c', 'Postfach lädt', '/inbox', withDemo({ condition: 'loading' })),
      at('B2.22d', 'Postfach offline', '/inbox', withDemo({ condition: 'offline' })),
      at('B2.23', 'Rechtliches', '/legal'),
      at('B2.24', 'Rechtstext', '/legal/privacy'),
      at('B2.25', 'Konto löschen', '/delete-account'),
      at('B2.25b', 'Konto löschen als einziger Admin', '/delete-account/admin', () => { stage('collecting'); setDemo(({ groups }) => ({ groups: [...groups, trial] })); }),
      at('B2.26', 'Löschen bestätigen', '/delete-account', undefined, <DeleteAccountDialog />),
      at('B2.27', 'Konto gelöscht', '/goodbye', signOut),
      at('B2.28', 'App abgestürzt', '/', undefined, <Crash />),
    ],
  },
];
