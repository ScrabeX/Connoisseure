import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// Node kennt weder „@/“ noch Importe ohne Endung.
const withEnding = (name: string) => (name.startsWith('@/') ? new URL(`../${name.slice(2)}.ts`, import.meta.url).href : /^\.\/\w+$/.test(name) ? `${name}.ts` : name);
registerHooks({ resolve: (name, context, next) => next(withEnding(name), context) });
const { ME, othersLots } = await import('./data.ts');
const { addDays } = await import('./dates.ts');
const {
  answerDate, bookTable, changeFeastDate, changeRules, closePot, drawLot, finishDraw, getGroup, initialDemo, nextDeadline, openVeto, othersRate, rateFeast, readyToDraw, removeMember, setDemo, setFeastDate, startFeast,
  startRound, updateGroup, vetoNeeds,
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
