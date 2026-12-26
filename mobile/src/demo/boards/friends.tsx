import { DeleteSpecialDialog } from '@/friends/delete-special';
import { EndFriendshipDialog } from '@/friends/end-dialog';
import { BlockDialog, LikesSheet, MoreSheet, ReportedSheet, ReportSheet } from '@/friends/sheets';
import { firstReactions, ME, myReview, type Reactions } from '../data';
import { friendPosts } from '../friends';
import { stage } from '../stage';
import { findRestaurant, saveSpecial, type Demo, type Post, type Rating } from '../store';
import { at, type Area } from './board';

const withDemo = (demo: Partial<Demo>) => () => stage('collecting', {}, demo);
const rating: Rating = { scores: [4.5, 4.5, 4, 5], comment: 'Bea hatte recht: Mittagsmenü top, der Espresso eher nicht.', photos: [3] };
const withSpecial = (forFriends: boolean) => () => {
  stage('collecting');
  saveSpecial({ id: 'special-1', restaurantId: 'titus', date: new Date(2026, 11, 16), forFriends, rating });
};

const [byMo] = friendPosts;
/** Eine eigene Karte, zu der die anderen schon etwas gesagt haben. */
const own: Post = {
  id: 'own', by: ME, occasion: 'Festmahl mit 5 Leuten · gestern',
  story: { content: 'rating', design: 'lot', color: 'copper', restaurant: findRestaurant('broyhan'), scores: myReview.scores, text: myReview.comment, photo: 0 },
};
const said: Reactions = {
  likes: ['Mo', 'Bea', 'Lucas'],
  comments: [{ id: 0, by: 'Lucas', when: 'gestern', text: 'Nächstes Mal teilen wir uns die Ente.' }, { id: 1, by: 'Bea', when: 'vor 10 Min.', text: 'Die Soße! Ganz genau.' }],
};
const withOwn = withDemo({ shared: [own], reactions: { ...firstReactions, own: said } });

export const friendsArea: Area = {
  title: 'Feed, Freunde und Sonderfestmahl',
  boards: [
    at('B5.05', 'Feed', '/feed'),
    at('B5.05b', 'Noch keine Freunde', '/feed', withDemo({ friends: [] })),
    at('B5.05c', 'Meine Freunde', '/my-friends'),
    at('B5.05d', 'Meine Freunde, jemand blockiert', '/my-friends', withDemo({ friends: ['Bea', 'Lucas'], blocked: ['Mo'] })),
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
    at('B5.11b', 'Wem gefällt das?', '/feed', undefined, <LikesSheet post={byMo} />),
    at('B5.12', 'Seite vom Beitrag', `/post/${byMo.id}`),
    at('B5.12b', 'Kommentare', `/post/${byMo.id}?at=comments`),
    at('B5.12c', 'Noch kein Kommentar', '/post/Lucas-broyhan?at=comments'),
    at('B5.13', 'Menü am Beitrag', '/feed', undefined, <MoreSheet post={byMo} />),
    at('B5.13b', 'Beitrag melden', '/feed', undefined, <ReportSheet post={byMo} />),
    at('B5.13c', 'Gemeldet', '/feed', undefined, <ReportedSheet post={byMo} />),
    at('B5.13d', 'Person blockieren', '/feed', undefined, <BlockDialog post={byMo} />),
    at('B5.13e', 'Menü am Kommentar', '/post/own?at=comments', withOwn, <MoreSheet post={own} comment={said.comments[0]} />),
    at('B5.13f', 'Menü am eigenen Beitrag', '/feed', withOwn, <MoreSheet post={own} />),
    at('B5.13g', 'Nicht mehr teilen (im Menü antippen)', '/feed', withOwn, <MoreSheet post={own} />),
  ],
};
