import { DeleteSpecialDialog } from '@/friends/delete-special';
import { EndFriendshipDialog } from '@/friends/end-dialog';
import { stage } from '../stage';
import { saveSpecial, type Demo, type Rating } from '../store';
import { at, type Area } from './board';

const withDemo = (demo: Partial<Demo>) => () => stage('collecting', {}, demo);
const rating: Rating = { scores: [4.5, 4.5, 4, 5], comment: 'Bea hatte recht: Mittagsmenü top, der Espresso eher nicht.', photos: [3] };
const withSpecial = (forFriends: boolean) => () => {
  stage('collecting');
  saveSpecial({ id: 'special-1', restaurantId: 'titus', date: new Date(2026, 11, 16), forFriends, rating });
};

export const friendsArea: Area = {
  title: 'Freunde und Sonderfestmahl',
  boards: [
    at('B5.05', 'Freunde', '/friends'),
    at('B5.05b', 'Noch keine Freunde', '/friends', withDemo({ friends: [] })),
    at('B5.05c', 'Meine Freunde', '/my-friends'),
    at('B5.06', 'Freund hinzufügen', '/add-friend?code=NEL3 21QX'),
    at('B5.06b', 'Code scannen (auf den Code tippen)', '/scan'),
    at('B5.06c', 'Mein Freundescode', '/my-code'),
    at('B5.06d', 'Aus einer Gruppe anfragen', '/from-group?group=dc', withDemo({ asked: ['Peer'] })),
    at('B5.06e', 'Code unbekannt (auf „Anfrage senden“ tippen)', '/add-friend?code=NEL3 21QZ'),
    at('B5.06f', 'Anfrage gesendet (auf „Anfrage senden“ tippen)', '/add-friend?code=NEL3 21QX'),
    at('B5.07', 'Profil von Bea', '/friend/Bea'),
    at('B5.07b', 'Freundschaft beenden', '/friend/Bea', () => stage('collecting'), <EndFriendshipDialog name="Bea" />),
    at('B5.08', 'Sonderfestmahl: Wo warst du?', '/special/new?q=Titus'),
    at('B5.09', 'Sonderfestmahl bewerten', '/special/rate?restaurant=titus', withDemo({ drafts: { titus: rating } })),
    at('B5.09b', 'Sonderfestmahl bearbeiten', '/special/rate?id=special-1', withSpecial(true)),
    at('B5.09c', 'Sonderfestmahl gesichert, gleich teilen', '/feast/share?feast=special-1', withSpecial(false)),
    at('B5.10', 'Sonderfestmahl im Detail', '/special/special-1', withSpecial(true)),
    at('B5.10b', 'Sonderfestmahl löschen', '/special/special-1', withSpecial(true), <DeleteSpecialDialog id="special-1" />),
  ],
};
