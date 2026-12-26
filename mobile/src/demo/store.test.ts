import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// Node kennt weder „@/“ noch Importe ohne Endung.
const withEnding = (name: string) => (name.startsWith('@/') ? new URL(`../${name.slice(2)}.ts`, import.meta.url).href : /^\.\/\w+$/.test(name) ? `${name}.ts` : name);
registerHooks({ resolve: (name, context, next) => next(withEnding(name), context) });
const { likedBy, ME, othersLots } = await import('./data.ts');
const { addDays } = await import('./dates.ts');
const { myScore } = await import('./history.ts');
const {
  addComment, addPhoto, answerDate, blockPerson, bookTable, changeFeastDate, changeRules, closePot, drawLot, finishDraw, getGroup, initialDemo, nextDeadline, nextPhoto, openVeto, othersRate, photo, rateFeast, reactionsTo, readyToDraw, removeComment, removeMember, saveSpecial,
  setDemo, setFeastDate, setOwnPhotos, startFeast, startRound, toggleLike, unblockPerson, unsharePost, updateGroup, useDemo, vetoNeeds,
} = await import('./store.ts');

const [connoisseure] = initialDemo.groups;
const begin = (groupId: string, patch = {}) => {
  setDemo({ ...initialDemo, groupId });
  updateGroup(patch);
};

/** Vom vollen bis zum leeren Topf. */
function playRound() {
  updateGroup({ lots: getGroup().members });
  closePot();
  for (let turn = 1; getGroup().phase !== 'finished'; turn++) {
    const { members, rules, date, answerBy } = getGroup();
    assert.ok(turn <= members.length, 'the pot never gets empty');
    if (rules.planned) {
      assert.equal(getGroup().phase, 'closed');
      setFeastDate(date, answerBy);
      answerDate(true);
      readyToDraw();
    }
    assert.equal(getGroup().phase, 'ready');
    finishDraw(drawLot());
    bookTable(date);
    startFeast(members, ['Gast']);
    rateFeast({ scores: [4, 3, 5, 4], comment: 'Gut', photos: [] });
    othersRate(members.filter((name) => !getGroup().rated.includes(name)));
  }
}

for (const planned of [true, false]) {
  test(`a ${planned ? 'planned' : 'spontaneous'} round gives everyone one turn, then the next one starts later`, () => {
    for (const { id } of initialDemo.groups) {
      begin(id, { phase: 'finished' });
      startRound(nextDeadline(getGroup()));
      changeRules({ planned });
      playRound();
      const { members, round, rounds, date } = getGroup();
      assert.equal(rounds[0].no, round);
      assert.deepEqual(rounds[0].feasts.map(({ by }) => by).sort(), [...members].sort());
      const lastFeast = addDays(date, -14);
      assert.ok(nextDeadline(getGroup()) > lastFeast);
    }
  });
}

test('losing the last lot ends the round instead of drawing from an empty pot', () => {
  const done = [connoisseure.rounds[0].feasts[0]];
  const drawn = { ...othersLots.Lucas, by: 'Lucas' };
  for (const patch of [{ phase: 'closed', lots: ['Lucas'] }, { phase: 'ready', lots: ['Lucas'] }, { phase: 'booked', lots: [], drawn }]) {
    begin('dc', { ...patch, done });
    removeMember('Lucas');
    assert.equal(getGroup().phase, 'finished');
    begin('dc', { ...patch, done: [] });
    removeMember('Lucas');
    assert.equal(getGroup().phase, 'collecting');
  }
});

test('a feast ends with the last missing rating, or when the last person missing leaves', () => {
  const running = { phase: 'running', drawn: { ...othersLots.Lucas, by: 'Lucas' }, lots: ['Peer'], attending: ['Lucas', 'Bea', ME], rated: ['Lucas'], guests: ['Jana'] };
  begin('dc', running);
  assert.equal(othersRate(['Bea']), undefined);
  assert.equal(getGroup().phase, 'running');
  const feast = rateFeast({ scores: [4, 3, 5, 4], comment: 'Gut', photos: [] });
  assert.deepEqual(feast?.reviews?.map(({ by }) => by), ['Lucas', 'Bea', ME, 'Jana']);
  assert.deepEqual(getGroup().done, [feast]);

  begin('dc', { ...running, rated: ['Lucas', ME], myRating: { scores: [4, 3, 5, 4], comment: 'Gut', photos: [] } });
  removeMember('Bea');
  assert.equal(getGroup().done.length, 1);
});

test('photos taken before rating stay with the feast, next to those of the others', () => {
  begin('dc', { phase: 'running', drawn: { ...othersLots.Lucas, by: 'Lucas' }, attending: ['Lucas', 'Bea', ME], rated: ['Lucas'], photos: [photo(5, 'Lucas')] });
  addPhoto(0);
  addPhoto(1);
  setOwnPhotos([1]);
  rateFeast({ scores: [4, 3, 5, 4], comment: 'Gut', photos: [] });
  assert.deepEqual(getGroup().photos.map((item) => [item.photo, item.by.name]), [[1, ME], [5, 'Lucas']]);
});

test('a new date asks everyone again, a new deadline alone does not', () => {
  begin('dc', { phase: 'closed' });
  const { date, answerBy } = getGroup();
  setFeastDate(date, answerBy);
  answerDate(true);
  const { yes } = getGroup();
  changeFeastDate(date, addDays(answerBy, -1));
  assert.deepEqual(getGroup().yes, yes);
  assert.equal(getGroup().moved, null);
  changeFeastDate(addDays(date, 1), answerBy, 'Cerell');
  assert.deepEqual([getGroup().yes, getGroup().no], [['Cerell'], []]);
  assert.deepEqual(getGroup().moved, { by: 'Cerell', from: date });
});

test('a veto always waits for exactly one more vote', () => {
  const names = [ME, ...connoisseure.members.filter((name) => name !== ME)];
  for (let size = 3; size <= names.length; size++) {
    begin('dc', { phase: 'drawn', members: names.slice(0, size), drawn: { ...othersLots.Lucas, by: names[2] } });
    openVeto(names[1]);
    assert.equal(getGroup().veto?.support.length, vetoNeeds(getGroup()) - 1);
  }
});

test('switching between planned and spontaneous takes a sealed pot along', () => {
  begin('dc', { phase: 'closed' });
  changeRules({ planned: false });
  assert.equal(getGroup().phase, 'ready');
  changeRules({ planned: true });
  assert.equal(getGroup().phase, 'closed');
});

test('the card of a special feast keeps the look someone chose for it', () => {
  setDemo(initialDemo);
  const save = (photos: number[], card?: Parameters<typeof saveSpecial>[1]) => {
    saveSpecial({ id: 'special', restaurantId: 'titus', date: new Date(), forFriends: true, rating: { scores: [4, 4, 4, 4], comment: 'Gut', photos } }, card);
    const [{ story }] = useDemo.getState().shared;
    return [story.design, story.color, story.photo];
  };
  assert.deepEqual(save([]), ['words', 'copper', undefined]);
  assert.deepEqual(save([3, 5]), ['lot', 'copper', 3], 'the first photo changes the card');
  assert.deepEqual(save([3, 5], { content: 'detail', design: 'band', color: 'cream', photo: 5 }), ['band', 'cream', 5]);
  assert.deepEqual(save([5]), ['band', 'cream', 5]);
  assert.deepEqual(save([4]), ['band', 'cream', 4], 'a deleted photo is replaced');
  assert.deepEqual(save([4], { content: 'rating', design: 'plate', color: 'green', photo: undefined }), ['plate', 'green', undefined]);
  assert.deepEqual(save([4, 5]), ['plate', 'green', undefined], 'shared without a photo on purpose');
});

test('likes and comments stay with their post, blocked people disappear from them', () => {
  setDemo(initialDemo);
  const now = () => {
    const { likes, comments } = reactionsTo(useDemo.getState(), 'Mo-clichy');
    return [likedBy(likes), comments.map(({ by }) => by).join()];
  };
  assert.deepEqual(now(), ['Gefällt Bea und 3 weiteren', 'Jana,Mo,Bea']);
  toggleLike('Mo-clichy');
  addComment('Mo-clichy', 'Lecker!');
  assert.deepEqual(now(), ['Gefällt dir und 4 weiteren', `Jana,Mo,Bea,${ME}`]);
  blockPerson('Bea');
  assert.deepEqual(now(), ['Gefällt dir und 3 weiteren', `Jana,Mo,${ME}`]);
  assert.ok(!useDemo.getState().friends.includes('Bea'));
  removeComment('Mo-clichy', reactionsTo(useDemo.getState(), 'Mo-clichy').comments[2].id);
  toggleLike('Mo-clichy');
  unblockPerson('Bea');
  assert.deepEqual(now(), ['Gefällt Bea und 3 weiteren', 'Jana,Mo,Bea']);
});

test('a card taken out of the feed loses its likes, a special feast stays in the own feed', () => {
  setDemo(initialDemo);
  saveSpecial({ id: 'special', restaurantId: 'titus', date: new Date(), forFriends: true, rating: { scores: [4, 4, 4, 4], comment: 'Gut', photos: [] } });
  toggleLike('special');
  unsharePost('special');
  const { shared, specials } = useDemo.getState();
  assert.deepEqual([shared[0].hidden, specials[0].forFriends], [true, false]);
  assert.deepEqual(reactionsTo(useDemo.getState(), 'special'), { likes: [], comments: [] });
});

test('the own score to compare with: the special feast, else the visit with the group, nothing without a visit', () => {
  setDemo(initialDemo);
  const mine = (id: string) => myScore(useDemo.getState(), id)?.toFixed(1);
  assert.deepEqual([mine('clichy'), mine('titus')], ['4.6', undefined]);
  for (const id of ['clichy', 'titus']) saveSpecial({ id, restaurantId: id, date: new Date(), forFriends: false, rating: { scores: [2, 2, 2, 2], comment: 'Na ja', photos: [] } });
  assert.deepEqual([mine('clichy'), mine('titus')], ['2.0', '2.0']);
});

test('the next placeholder photo is always a new one', () => {
  assert.deepEqual([nextPhoto([]), nextPhoto([0, 1]), nextPhoto([1, 0, 3])], [0, 2, 2]);
});
