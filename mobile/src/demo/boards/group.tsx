import { showToast } from '@/components/overlay';
import { MakeAdminDialog, MemberSheet, RemoveAdminDialog, RemoveMemberDialog } from '@/groups/member-sheet';
import { PlanningSheet } from '@/groups/planning-sheet';
import { RevokeDialog } from '@/groups/revoke-dialog';
import { t } from '@/lib/i18n';
import { ClosePotDialog } from '@/sheets/close-pot';
import { GroupMenuSheet } from '@/sheets/group-menu';
import { LeaveDialog } from '@/sheets/leave-group';
import { PictureSheet } from '@/sheets/picture';
import { RemoveLotDialog } from '@/sheets/remove-lot';
import { ME } from '../data';
import { asMember, stage } from '../stage';
import { initialDemo, leaveGroup, MAX_MEMBERS } from '../store';
import { at, home, type Area } from './board';

const asOnlyAdmin = () => stage('collecting', { admins: [ME] });

const { members } = initialDemo.groups[0];
const fifty = [...members, ...Array.from({ length: MAX_MEMBERS - members.length }, (_, i) => `Mitglied ${members.length + i + 1}`)];

export const groupArea: Area = {
  title: 'Gruppe verwalten',
  boards: [
    at('B6.01', 'Gruppe verwalten', '/group/manage'),
    home('B6.02', 'Gruppenmenü als Admin', 'collecting', {}, <GroupMenuSheet />),
    home('B6.02b', 'Gruppenmenü als Mitglied', 'collecting', asMember, <GroupMenuSheet />),
    at('B6.03', 'Gruppe einrichten', '/group/setup'),
    at('B6.03b', 'Gruppenbild wählen', '/group/setup', undefined, <PictureSheet of="group" onPick={() => {}} />),
    at('B6.04', 'Einladungen', '/group/invites'),
    at('B6.04b', 'Keine Einladung', '/group/invites', () => stage('collecting', { invites: [], oldInvites: [] })),
    at('B6.04c', 'Keine Einladung, als Mitglied', '/group/invite', () => stage('collecting', { ...asMember, invites: [] })),
    at('B6.04d', 'Gruppe ist voll', '/group/invites', () => stage('collecting', { members: fifty })),
    at('B6.05', 'Neue Einladung', '/group/new-invite'),
    at('B6.05b', 'Einladung teilen', '/group/invite'),
    at('B6.05c', 'Einladung widerrufen', '/group/invites', undefined, <RevokeDialog code="K7M2 Q9XA" />),
    at('B6.06', 'Mitglieder', '/group/members'),
    at('B6.06b', 'Aktionen für ein Mitglied', '/group/members', undefined, <MemberSheet name="Lucas" />),
    at('B6.06d', 'Zum Admin machen', '/group/members', undefined, <MakeAdminDialog name="Lucas" />),
    at('B6.06e', 'Einziger Admin', '/group/members', asOnlyAdmin, <MemberSheet name={ME} />),
    at('B6.06h', 'Mitglied entfernen', '/group/members', undefined, <RemoveMemberDialog name="Daniel" />),
    at('B6.06j', 'Aktionen für einen Admin', '/group/members', undefined, <MemberSheet name="Cerell" />),
    at('B6.06k', 'Admin entfernen', '/group/members', undefined, <RemoveAdminDialog name="Cerell" />),
    at('B6.07', 'Regeln', '/group/rules'),
    at('B6.07b', 'Gewichte', '/group/weights'),
    at('B6.07c', 'Fristen und Erinnerungen', '/group/deadlines'),
    at('B6.07d', 'Planung', '/group/rules', undefined, <PlanningSheet />),
    at('B6.08', 'Runde verwalten', '/round/manage'),
    at('B6.08b', 'Los herausnehmen', '/round/manage', undefined, <RemoveLotDialog name="Peer" />),
    at('B6.08d', 'Topf schließen', '/round/manage', undefined, <ClosePotDialog />),
    at('B6.09', 'Gruppe verlassen', '/group/manage', undefined, <LeaveDialog />),
    at('B6.09b', 'Verlassen als einziger Admin', '/group/manage', asOnlyAdmin, <LeaveDialog />),
    at('B6.09c', 'Gruppe ist verlassen', '/', () => {
      stage('collecting');
      leaveGroup();
      showToast(t('Du hast „{name}“ verlassen.', { name: 'Die Connoisseure' }), { icon: 'logout' });
    }),
  ],
};
