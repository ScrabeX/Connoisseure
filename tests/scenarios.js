// Realistische Testdaten für die dev-Version (demo/demo.js) und die GUI-Checks (gui-check.cjs).
// Eine Testgruppe mit 7 Leuten, alten Fressungen mit Bewertungen, Fotos und Kartenpunkten
// und je einem Fall pro Rotations-Zustand. Grundlage sind Toms Testdaten aus tests/preview.cjs (Branch claude/unslop).
// Läuft im Browser (window.ConnoisseureScenarios) und in Node (module.exports).
(function (root, factory) {
  const scenarios = factory();
  if (typeof module === 'object' && module.exports) module.exports = scenarios;
  else root.ConnoisseureScenarios = scenarios;
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';
  const names = ['Tom', 'Bea', 'Lucas', 'Cerell', 'Peer', 'Sophie', 'Daniel'];
  const idOf = name => `m${names.indexOf(name) + 1}`;
  const daysFromNow = days => new Date(Date.now() + days * 86400000).toISOString();
  const at = (days, hour) => { const date = new Date(Date.now() + days * 86400000); date.setHours(hour, 0, 0, 0); return date.toISOString(); };
  const osmLink = (lat, lon) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`;
  const comments = ['Gerne wieder.', 'Die Soße allein war die Anfahrt wert.', 'Service etwas langsam, Essen top.', 'Preis-Leistung unschlagbar.',
    'Laut, aber gemütlich.', 'Nachtisch hätte ich mir sparen können.'];

  const proposals = {
    Tom: {restaurant_name: 'Izakaya Taka', place: 'Berlin-Kreuzberg', maps_url: osmLink(52.4986, 13.4189), note: 'Holzkohle-Yakitori und Sake bis Mitternacht.'},
    Lucas: {restaurant_name: 'Brasserie Colette', place: 'Berlin-Mitte', maps_url: osmLink(52.5316, 13.3847), note: 'Steak Frites, salzige Butter und ein Sommelier mit Humor.'},
    Sophie: {restaurant_name: 'Zum Goldenen Kalb', place: 'Berlin-Prenzlauer Berg', maps_url: osmLink(52.5389, 13.4246), note: 'Perfekt für die letzte Fressung vor Weihnachten.'},
    Daniel: {restaurant_name: 'Trattoria Da Vito', place: 'Berlin-Neukölln', maps_url: osmLink(52.4811, 13.4352), note: 'Pasta wie bei Nonna.'}
  };
  const finishedMeals = [
    {host: 'Bea', restaurant_name: 'Mamas Küche', place: 'Berlin-Wedding', lat: 52.5502, lon: 13.3591, days: -70, note: 'Die beste Lasagne der Stadt.',
      raters: {Tom: [5, 4, 4, 5], Lucas: [4.5, 4, 3.5, 4], Peer: [4, 5, 4, 4.5], Cerell: [4.5, 4.5, 4, 4]}, photos: ['Bea', 'Tom']},
    {host: 'Cerell', restaurant_name: 'Ramen Jun', place: 'Berlin-Friedrichshain', lat: 52.5121, lon: 13.4542, days: -42, note: 'Tonkotsu, bis der Löffel steht.',
      raters: {Tom: [4.5, 3, 3, 4], Sophie: [5, 3.5, 3, 4.5], Daniel: [4, 3, 2.5, 4]}, photos: ['Cerell', 'Sophie']},
    {host: 'Peer', restaurant_name: 'Shabba', place: 'Berlin-Schöneberg', lat: 52.4897, lon: 13.3527, days: -14, note: 'Levante-Küche zum Teilen.',
      raters: {Bea: [3.5, 4, 4.5, 3], Daniel: [4, 4, 4, 3.5], Lucas: [3, 3.5, 4, 3], Cerell: [3.5, 3, 4, 3]}, photos: ['Peer']}
  ];
  const photoPath = (mealId, name) => `${mealId}/${idOf(name)}-demo${name === 'Sophie' ? '-portrait' : ''}.jpg`;

  function baseData() {
    const meals = [];
    const participants = [];
    const ratings = [];
    const doneEntries = finishedMeals.map(({host, raters, days, lat, lon, photos, ...meal}, index) => {
      const mealId = `meal-${idOf(host)}`;
      meals.push({id: mealId, ...meal, maps_url: osmLink(lat, lon), latitude: lat, longitude: lon, creator_member_id: idOf(host), is_neutral: false,
        status: 'completed', created_at: daysFromNow(days - 7), started_at: daysFromNow(days), completed_at: daysFromNow(days + 1)});
      [host, ...Object.keys(raters).filter(name => name !== host)].forEach(name => participants.push({meal_id: mealId, member_id: idOf(name)}));
      const hostRating = raters[host] || [4, 4, 4, 4];
      Object.entries({[host]: hostRating, ...raters}).forEach(([name, [food, service, ambience, value]], position) => ratings.push({
        meal_id: mealId, member_id: idOf(name), food, service, ambience, value_for_money: value,
        comment: comments[(index + position) % comments.length], rated_at: daysFromNow(days + 1),
        photo_path: photos.includes(name) ? photoPath(mealId, name) : null}));
      return {id: `entry-${idOf(host)}`, rotation_id: 'rot-1', member_id: idOf(host), restaurant_name: meal.restaurant_name, place: meal.place,
        maps_url: osmLink(lat, lon), note: meal.note, state: 'done', away: false, ticket_used: false, late: false, meal_id: mealId,
        drawn_at: daysFromNow(days - 7), submitted_at: daysFromNow(-90)};
    });
    const potEntries = Object.entries(proposals).map(([name, proposal]) => ({id: `entry-${idOf(name)}`, rotation_id: 'rot-1', member_id: idOf(name),
      ...proposal, state: 'pot', away: name === 'Daniel', ticket_used: false, late: false, meal_id: null, drawn_at: null, submitted_at: daysFromNow(-90)}));
    return {
      members: names.map((display_name, index) => ({id: `m${index + 1}`, display_name, is_active: true, can_draw: display_name === 'Cerell', created_at: daysFromNow(-400)})),
      meals,
      meal_participants: participants,
      ratings,
      saved_restaurants: [
        {id: 'saved-1', member_id: idOf('Cerell'), restaurant_name: 'Kin Dee', place: 'Berlin-Tiergarten', maps_url: null, note: 'Thai, unbedingt reservieren.', created_at: daysFromNow(-20), shared_at: null},
        {id: 'saved-2', member_id: idOf('Cerell'), restaurant_name: 'Lode & Stijn', place: 'Berlin-Kreuzberg', maps_url: null, note: null, created_at: daysFromNow(-5), shared_at: null},
        {id: 'saved-3', member_id: idOf('Tom'), restaurant_name: 'Nur Toms Merkliste', place: 'Berlin', maps_url: null, note: 'Darf bei anderen nicht auftauchen.', created_at: daysFromNow(-5), shared_at: null}
      ],
      rotations: [{id: 'rot-1', number: 1, status: 'running', paused: false, next_draw_on: null, submit_until: null}],
      rotation_entries: [...doneEntries, ...potEntries],
      rotation_draws: [],
      rotation_reports: [],
      restaurant_contacts: [{place_key: 'brasserie colette|berlin-mitte', phone: '+49 30 1234567', website: 'https://example.org',
        opening_hours: 'Tu-Sa 18:00-23:00', osm_ref: 'node/1', updated_at: daysFromNow(-1)}]
    };
  }
  const storagePaths = db => db.ratings.filter(rating => rating.photo_path).flatMap(rating => [rating.photo_path, `${rating.photo_path}-thumb.jpg`]);

  function draw(db, name) {
    const entry = db.rotation_entries.find(item => item.member_id === idOf(name) && item.state === 'pot');
    Object.assign(entry, {state: 'drawn', meal_id: 'meal-drawn', drawn_at: daysFromNow(-2)});
    db.meals.unshift({id: 'meal-drawn', restaurant_name: entry.restaurant_name, place: entry.place, maps_url: entry.maps_url, note: entry.note,
      creator_member_id: entry.member_id, is_neutral: false, status: 'waiting', created_at: daysFromNow(-2), started_at: null, completed_at: null});
    db.rotation_draws.push({id: 'draw-1', rotation_id: entry.rotation_id, status: 'done', opened_by: idOf('Cerell'), opened_at: daysFromNow(-2),
      drawn_by: idOf('Cerell'), drawn_entry_id: entry.id, skipped_entry_ids: [], closed_at: daysFromNow(-2)});
    return db.meals[0];
  }
  function newRotation(db, submitted) {
    db.rotations = [{...db.rotations[0], status: 'finished'}, {id: 'rot-2', number: 2, status: 'collecting', paused: false, next_draw_on: null, submit_until: at(5, 20)}];
    db.rotation_entries = db.rotation_entries.filter(entry => entry.state === 'done').concat(submitted.map(name => ({
      id: `entry-2-${idOf(name)}`, rotation_id: 'rot-2', member_id: idOf(name), restaurant_name: `Geheimtipp von ${name}`, place: 'Berlin', maps_url: null,
      note: 'Verdeckt, bis alle abgegeben haben.', state: 'pot', away: false, ticket_used: false, late: false, meal_id: null, drawn_at: null, submitted_at: daysFromNow(-1)})));
    return db;
  }
  function runningMeal(db) {
    const meal = draw(db, 'Lucas');
    Object.assign(meal, {status: 'running', started_at: daysFromNow(0)});
    ['Lucas', 'Cerell', 'Bea', 'Sophie', 'Tom'].forEach(name => db.meal_participants.push({meal_id: meal.id, member_id: idOf(name)}));
    db.ratings.push({meal_id: meal.id, member_id: idOf('Bea'), food: 4.5, service: 4, ambience: 5, value_for_money: 3.5, comment: 'Die Butter!', rated_at: daysFromNow(0), photo_path: null});
    return meal;
  }

  // Jeder Fall: Titel, was man sieht/tun kann, als wer man startet, und die Daten.
  const list = {
    sammeln: {title: 'Vorschläge sammeln', member: 'Cerell',
      hint: 'Neue Rotation, Frist in 5 Tagen. Bea, Lucas und Peer haben abgegeben, du noch nicht.',
      build: () => newRotation(baseData(), ['Bea', 'Lucas', 'Peer'])},
    abgegeben: {title: 'Abgegeben', member: 'Cerell',
      hint: 'Du hast abgegeben und kannst deinen Vorschlag ändern, bis die Rotation startet.',
      build() {
        const db = newRotation(baseData(), ['Bea', 'Lucas', 'Peer']);
        db.rotation_entries.push({id: 'entry-2-m4', rotation_id: 'rot-2', member_id: idOf('Cerell'), ...proposals.Tom, state: 'pot', away: false,
          ticket_used: false, late: false, meal_id: null, drawn_at: null, submitted_at: daysFromNow(0)});
        return db;
      }},
    ziehen: {title: 'Ziehung bereit', member: 'Cerell',
      hint: 'Alle haben abgegeben, niemand ist dran. Als Cerell kannst du ziehen, Daniel ist gerade weg.',
      build: baseData},
    ticket: {title: 'Goldenes Ticket frei', member: 'Tom',
      hint: 'Die Rotation läuft und dein Vorschlag liegt im Topf. Du kannst ihn einmal mit dem goldenen Ticket tauschen.',
      build: baseData},
    gezogen: {title: 'Lucas ist gezogen', member: 'Cerell',
      hint: 'Lucas ist dran, die Fressung wartet auf den Start. Wechsle zu Lucas, um sie zu starten.',
      build() { const db = baseData(); draw(db, 'Lucas'); return db; }},
    veto: {title: 'Veto läuft', member: 'Cerell',
      hint: 'Bea hat gegen Lucas’ Vorschlag ein Veto eingelegt. Du kannst zustimmen oder ablehnen.',
      build() {
        const db = baseData();
        const meal = draw(db, 'Lucas');
        db.rotation_reports.push({id: 'report-1', entry_id: db.rotation_entries.find(entry => entry.meal_id === meal.id).id, kind: 'veto',
          reported_by: idOf('Bea'), status: 'open', created_at: daysFromNow(-1), votes: [{member_id: idOf('Bea'), agree: true}, {member_id: idOf('Peer'), agree: true}]});
        return db;
      }},
    bewerten: {title: 'Fressung läuft', member: 'Cerell',
      hint: 'Die Fressung bei Lucas läuft, Bea hat schon bewertet, du noch nicht.',
      build() { const db = baseData(); runningMeal(db); return db; }},
    bewertet: {title: 'Selbst bewertet', member: 'Cerell',
      hint: 'Du hast bewertet und siehst jetzt die anderen Bewertungen. Lucas, Sophie und Tom fehlen noch.',
      build() {
        const db = baseData();
        const meal = runningMeal(db);
        db.ratings.push({meal_id: meal.id, member_id: idOf('Cerell'), food: 4, service: 3.5, ambience: 4.5, value_for_money: 3, comment: 'Steak top, Pommes kalt.', rated_at: daysFromNow(0), photo_path: null});
        return db;
      }},
    letzte: {title: 'Letzte Bewertung fehlt', member: 'Tom',
      hint: 'Alle außer dir haben bewertet. Deine Bewertung schließt die Fressung ab, dann ist wieder Ziehung: Wechsle danach zu Cerell und zieh live.',
      build() {
        const db = baseData();
        const meal = runningMeal(db);
        [['Cerell', 4, 3.5, 4.5, 3], ['Lucas', 4.5, 4, 4, 4], ['Sophie', 3.5, 4, 4, 3.5]].forEach(([name, food, service, ambience, value]) => db.ratings.push(
          {meal_id: meal.id, member_id: idOf(name), food, service, ambience, value_for_money: value, comment: null, rated_at: daysFromNow(0), photo_path: null}));
        return db;
      }},
    vorbei: {title: 'Rotation durch', member: 'Cerell',
      hint: 'Alle waren dran. Jetzt kann eine neue Rotation mit Frist gestartet werden.',
      build() { const db = baseData(); db.rotation_entries.forEach(entry => { entry.state = 'done'; }); return db; }},
    statistik: {title: 'Zweite Rotation', member: 'Cerell',
      hint: 'Rotation 1 ist vorbei, in Rotation 2 war schon Peer dran. In der Statistik kannst du rechts zwischen den Rotationen wählen.',
      build() {
        const db = baseData();
        db.rotations = [{...db.rotations[0], status: 'finished'}, {id: 'rot-2', number: 2, status: 'running', paused: false, next_draw_on: null, submit_until: null}];
        db.rotation_entries.filter(entry => entry.state === 'pot' || entry.member_id === idOf('Peer')).forEach(entry => { entry.rotation_id = 'rot-2'; });
        return db;
      }},
    leer: {title: 'Neue Gruppe', member: 'Cerell',
      hint: 'Noch keine Fressung, keine Rotation. So sieht die App für eine frische Gruppe aus.',
      build() {
        const db = baseData();
        Object.assign(db, {meals: [], meal_participants: [], ratings: [], rotation_entries: [], rotations: [{id: 'rot-1', number: 1, status: 'collecting', paused: false, next_draw_on: null, submit_until: null}]});
        return db;
      }}
  };
  // Nummer des Screens im Claude-Design-Canvas („1a · Sammeln – Vorschlag offen“ …), aus Sicht von memberId.
  function designStep(db, memberId) {
    const rotation = db.rotations.find(item => item.status !== 'finished');
    if (!rotation) return null;
    const entries = db.rotation_entries.filter(entry => entry.rotation_id === rotation.id);
    if (rotation.status === 'collecting') return entries.some(entry => entry.member_id === memberId) ? '1b' : '1a';
    const turn = entries.find(entry => entry.state === 'drawn');
    if (!turn) return entries.some(entry => entry.state === 'pot') ? '2' : '5';
    const meal = db.meals.find(item => item.id === turn.meal_id);
    if (meal?.status === 'running') return db.ratings.some(rating => rating.meal_id === meal.id && rating.member_id === memberId) ? '4b' : '4a';
    return turn.member_id === memberId ? '3a' : '3b';
  }

  const scenarios = {};
  Object.entries(list).forEach(([key, scenario]) => {
    scenarios[key] = {key, title: scenario.title, hint: scenario.hint, member: idOf(scenario.member), build() {
      const db = scenario.build();
      return {db, options: {storagePaths: storagePaths(db), drawOrder: ['m3', 'm1', 'm6', 'm7', 'm2', 'm4', 'm5']}};
    }};
  });
  return {names, idOf, designStep, scenarios, defaultScenario: 'ziehen'};
});
