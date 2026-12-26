import { router } from 'expo-router';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Tile } from '@/components/card';
import { Icon } from '@/components/icon';
import { List, ListRow } from '@/components/list';
import { closeOverlay, Dialog, openOverlay, Sheet, showToast } from '@/components/overlay';
import { Text } from '@/components/text';
import { called, ME, person, type Comment } from '@/demo/data';
import { blockPerson, reactionsTo, removeComment, setDemo, unsharePost, useDemo, type Post } from '@/demo/store';
import { plural } from '@/lib/format';

// Was sich an einem Beitrag und seinen Kommentaren öffnet.

/** Wem ein Beitrag gefällt. */
export function LikesSheet({ post: { id, by } }: { post: Post }) {
  const state = useDemo();
  const { likes } = reactionsTo(state, id);
  const how = (name: string) => (name === ME ? undefined : state.friends.includes(name) || by === ME ? 'Ihr seid befreundet' : `Befreundet mit ${by}`);
  return (
    <Sheet title={`Gefällt ${plural(likes.length, 'Person', 'Leuten')}`} leading={<Icon name="heart" size={24} color="accent" filled />}>
      <List look="sunken" inset={68}>
        {likes.map((name) => <ListRow key={name} strong leading={<Avatar person={person(name)} />} title={called(name)} subtitle={how(name)} />)}
      </List>
    </Sheet>
  );
}

/** Worum es geht: um einen Kommentar oder, ohne ihn, um den Beitrag selbst. */
type About = { post: Post; comment?: Comment };
const authorOf = ({ post, comment }: About) => (comment ?? post).by;
const kindOf = ({ comment }: About) => (comment ? 'Kommentar' : 'Beitrag');

/** Das „…“ an einem Beitrag oder Kommentar. */
export function MoreSheet(about: About) {
  const { post, comment } = about;
  const { restaurant } = post.story;
  const by = authorOf(about);
  const kind = kindOf(about);
  const mine = by === ME;
  const go = () => {
    closeOverlay();
    router.push(`/restaurant/${restaurant.id}`);
  };
  const unshare = () => {
    closeOverlay();
    stopSharing(post, () => {
      router.dismissTo('/feed');
      showToast('Nicht mehr geteilt.', { icon: 'feedOff' });
    });
  };
  const remove = () => {
    if (!comment) return;
    const { reactions } = useDemo.getState();
    closeOverlay();
    removeComment(post.id, comment.id);
    // Liegt über dem Feld für den nächsten Kommentar.
    showToast('Kommentar gelöscht.', { icon: 'trash', bottom: 82, action: { label: 'Rückgängig', onPress: () => setDemo({ reactions }) } });
  };
  return (
    <Sheet
      title={mine ? `Dein ${kind}` : by}
      subtitle={<Text v="bodyS" color="muted" numberOfLines={2}>{comment ? `„${comment.text}“` : `${restaurant.name} · ${post.occasion.split(' · ').at(-1)}`}</Text>}
      leading={!mine && <Avatar person={person(by)} size={48} />}
    >
      {(!comment || !mine) && (
        <List look="sunken">
          {!comment && <ListRow icon="restaurant" tone="primary" title="Zum Restaurant" onPress={go} />}
          {!mine && <ListRow icon="flag" title={`${kind} melden`} subtitle={`${by} erfährt davon nichts.`} onPress={() => openOverlay(<ReportSheet {...about} />)} />}
        </List>
      )}
      <List look="sunken">
        {comment && (mine || post.by === ME) && <ListRow icon="trash" danger title="Kommentar löschen" onPress={remove} />}
        {!comment && mine && <ListRow icon="feedOff" danger title="Nicht mehr teilen" onPress={unshare} />}
        {!mine && <ListRow icon="ban" danger title={`${by} blockieren`} onPress={() => openOverlay(<BlockDialog {...about} />)} />}
      </List>
    </Sheet>
  );
}

/** Nimmt eine eigene Karte aus dem Feed. Gingen dabei Likes oder Kommentare verloren, fragt die App vorher. */
export function stopSharing(post: Post, first?: () => void) {
  const { likes, comments } = reactionsTo(useDemo.getState(), post.id);
  const lost = [likes.length > 0 && plural(likes.length, 'Like', 'Likes'), comments.length > 0 && plural(comments.length, 'Kommentar', 'Kommentare')].filter(Boolean);
  const stop = () => {
    first?.();
    unsharePost(post.id);
  };
  if (lost.length === 0) return stop();
  openOverlay(
    <Dialog
      icon="feedOff"
      title="Nicht mehr teilen?"
      text={`${lost.join(' und ')} ${likes.length + comments.length === 1 ? 'geht' : 'gehen'} dabei verloren. Deine Bewertung bleibt.`}
      confirm={{ label: 'Nicht mehr teilen', onPress: stop }}
    />,
  );
}

const reasons = ['Beleidigend oder verletzend', 'Zeigt jemanden, der das nicht will', 'Werbung oder Spam', 'Etwas anderes'];

export function ReportSheet(about: About) {
  return (
    <Sheet title="Was stimmt nicht?" subtitle={`Wir schauen uns den ${kindOf(about)} an. ${authorOf(about)} erfährt nicht, wer ihn gemeldet hat.`}>
      <List look="sunken" inset={16}>
        {reasons.map((reason) => <ListRow key={reason} title={reason} onPress={() => openOverlay(<ReportedSheet {...about} />)} />)}
      </List>
    </Sheet>
  );
}

export function ReportedSheet(about: About) {
  const by = authorOf(about);
  return (
    <Sheet
      title="Danke, ist angekommen."
      subtitle={`Wir schauen uns den ${kindOf(about)} so schnell wie möglich an. ${by} erfährt davon nichts.`}
      leading={<Tile icon="check" tone="success" size={48} round />}
    >
      <Button label="Fertig" onPress={closeOverlay} />
      <Button variant="outline" label={`${by} blockieren`} onPress={() => openOverlay(<BlockDialog {...about} />)} />
    </Sheet>
  );
}

export function BlockDialog(about: About) {
  const by = authorOf(about);
  const friend = useDemo((state) => state.friends.includes(by));
  const block = () => {
    // Mit der Person verschwinden auch ihre Beiträge.
    if (about.post.by === by) router.dismissTo('/feed');
    blockPerson(by);
    showToast(`${by} ist blockiert.`, { icon: 'ban', bottom: 82 });
  };
  return (
    <Dialog
      icon="ban"
      title={`${by} blockieren?`}
      text={`${friend ? 'Ihr seid dann keine Freunde mehr und seht' : 'Ihr seht dann'} nichts mehr voneinander im Feed. In euren Gruppen ändert sich nichts.`}
      confirm={{ label: 'Blockieren', onPress: block }}
    />
  );
}
