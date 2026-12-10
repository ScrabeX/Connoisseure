(() => {
  'use strict';
  const options = window.__fixtureOptions || {};
  const db = structuredClone(window.__fixtureData);
  for (const table of ['rotation_entries', 'rotation_draws', 'rotation_reports', 'restaurant_contacts']) db[table] ||= [];
  db.rotations ||= [{id: 'rot-1', number: 1, status: 'collecting', paused: false, next_draw_on: null, submit_until: null}];
  const calls = [];
  let authListener;
  let session = options.signedOut ? null : {access_token: 'local-fixture-token'};
  const errors = {};
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const fixture = window.__fixture = {db, calls, errors};
  const result = (data, error = null) => ({data: structuredClone(data), error});
  const query = table => {
    let inserted;
    let changed;
    let operation = 'select';
    const filters = [];
    let single = false;
    let columns = '';
    const builder = {
      select(value = '') { columns = value; return builder; },
      order() { return builder; },
      insert(value) { inserted = value; operation = 'insert'; return builder; },
      update(value) { changed = value; operation = 'update'; return builder; },
      delete() { operation = 'delete'; return builder; },
      eq(column, value) { filters.push([column, value]); return builder; },
      not(column) { filters.push([column, undefined, 'notnull']); return builder; },
      is(column) { filters.push([column, undefined, 'isnull']); return builder; },
      single() { single = true; return builder; },
      then(resolve, reject) {
        return (async () => {
          calls.push({table, operation, value: inserted || changed, filters});
          if (table === 'members' && !inserted) await wait(options.membersDelay || 0);
          if (errors[table]) return result(null, {message: errors[table]});
          if (options.noPhotoColumn && columns.includes('photo_path')) return result(null, {code: '42703', message: 'column ratings.photo_path does not exist'});
          if (options.noGuestColumn && columns.includes('is_guest')) return result(null, {code: '42703', message: 'column members.is_guest does not exist'});
          if (options.noContactsTable && table === 'restaurant_contacts') return result(null, {code: '42P01', message: 'relation "public.restaurant_contacts" does not exist'});
          if (options.noLocationColumns && columns.includes('latitude')) return result(null, {code: '42703', message: 'column meals.latitude does not exist'});
          if (inserted) {
            const entry = {id: `fixture-${db[table].length + 1}`, created_at: new Date().toISOString(), ...inserted};
            db[table].unshift(entry);
            return result(single ? entry : [entry]);
          }
          const matches = entry => filters.every(([column, value, kind]) => kind === 'notnull' ? entry[column] != null : kind === 'isnull' ? entry[column] == null : entry[column] === value);
          if (operation === 'delete') {
            db[table] = db[table].filter(entry => !matches(entry));
            return result(null);
          }
          if (operation === 'update') {
            db[table].filter(matches).forEach(entry => Object.assign(entry, changed));
            return result(null);
          }
          return result(db[table].filter(matches));
        })().then(resolve, reject);
      }
    };
    return builder;
  };
  // Storage: hochgeladene Blobs bleiben im Speicher, vorhandene Pfade liefern ein kleines SVG.
  const storageObjects = fixture.storage = new Map((options.storagePaths || []).map(entry => [entry, null]));
  // Jeder Pfad bekommt einen eigenen Farbton, damit Galerie-Screenshots unterscheidbar sind.
  const placeholderPhoto = entry => {
    const hue = Array.from(entry).reduce((sum, character) => (sum * 31 + character.charCodeAt(0)) % 360, 17);
    const [width, height] = entry.includes('portrait') ? [300, 400] : [400, 300];
    return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="hsl(${hue} 45% 55%)"/><circle cx="${width / 2}" cy="${height / 2}" r="${Math.min(width, height) / 4}" fill="hsl(${(hue + 40) % 360} 50% 35%)"/></svg>`)}`;
  };
  const storage = {
    from(bucket) {
      return {
        async upload(path, blob, uploadOptions) {
          calls.push({storage: 'upload', bucket, path, size: blob.size, type: blob.type, options: uploadOptions});
          if (errors.upload) return result(null, {message: errors.upload});
          if (storageObjects.has(path)) return result(null, {message: 'The resource already exists'});
          storageObjects.set(path, blob);
          return result({path});
        },
        async remove(paths) {
          calls.push({storage: 'remove', bucket, paths});
          paths.forEach(entry => storageObjects.delete(entry));
          return result(null);
        },
        async createSignedUrls(paths) {
          calls.push({storage: 'sign', bucket, paths});
          return {data: paths.map(entry => ({path: entry, error: storageObjects.has(entry) ? null : 'Object not found',
            signedUrl: storageObjects.has(entry) ? (storageObjects.get(entry) ? URL.createObjectURL(storageObjects.get(entry)) : placeholderPhoto(entry)) : null})), error: null};
        }
      };
    }
  };
  const client = {
    storage,
    from: query,
    auth: {
      async getSession() { return result({session}); },
      onAuthStateChange(listener) {
        authListener = listener;
        return {data: {subscription: {unsubscribe() {}}}};
      },
      async signInWithPassword() {
        calls.push({operation: 'login'});
        if (options.loginError) return result(null, {code: 'invalid_credentials', message: 'Invalid login credentials'});
        session = {access_token: 'local-fixture-token'};
        setTimeout(() => authListener('SIGNED_IN', session), 0);
        return result({session});
      },
      async signOut() {
        calls.push({operation: 'logout'});
        if (errors.logout) return result(null, {message: errors.logout});
        session = null;
        authListener('SIGNED_OUT', null);
        return result(null);
      }
    },
    async rpc(name, args) {
      calls.push({rpc: name, args});
      if (errors[name]) return result(null, {message: errors[name]});
      const meal = db.meals.find(entry => entry.id === args.p_meal_id);
      const guestLink = (mealId, memberId) => {
        db.meal_guest_links ||= [];
        let link = db.meal_guest_links.find(entry => entry.meal_id === mealId && entry.member_id === memberId);
        if (!link) db.meal_guest_links.push(link = {token: crypto.randomUUID(), meal_id: mealId, member_id: memberId});
        return link.token;
      };
      if (name === 'save_push_subscription') {
        db.push_subscriptions = db.push_subscriptions || [];
        const existing = db.push_subscriptions.find(entry => entry.endpoint === args.p_endpoint);
        const events = args.p_events || existing?.events || ['meal_created', 'rotation', 'rating_needed', 'meal_completed'];
        db.push_subscriptions = db.push_subscriptions.filter(entry => entry.endpoint !== args.p_endpoint);
        db.push_subscriptions.push({endpoint: args.p_endpoint, member_id: args.p_member_id, events});
        return result(events);
      }
      if (name === 'delete_push_subscription') {
        db.push_subscriptions = (db.push_subscriptions || []).filter(entry => entry.endpoint !== args.p_endpoint);
        return result(null);
      }
      if (name === 'send_push_test') return result(null);
      if (name === 'set_restaurant_contact') {
        if (options.noContactsTable) return result(null, {code: 'PGRST202', message: 'Could not find the function public.set_restaurant_contact'});
        const existing = db.restaurant_contacts.find(entry => entry.place_key === args.p_place_key);
        const entry = {place_key: args.p_place_key, phone: args.p_phone || null, website: args.p_website || null,
          opening_hours: args.p_opening_hours || null, osm_ref: args.p_osm_ref || existing?.osm_ref || null,
          updated_at: new Date().toISOString()};
        db.restaurant_contacts = db.restaurant_contacts.filter(item => item !== existing);
        db.restaurant_contacts.push(entry);
        return result(null);
      }
      if (name === 'set_meal_location') {
        if (options.noLocationColumns) return result(null, {code: 'PGRST202', message: 'Could not find the function public.set_meal_location'});
        if (!meal || meal.status !== 'completed') return result(null, {message: 'Meal was not found.'});
        if (meal.latitude == null) Object.assign(meal, {latitude: args.p_latitude, longitude: args.p_longitude});
        return result(null);
      }
      if (name === 'add_meal_guest') {
        const key = value => value.trim().toLowerCase();
        const guestName = (args.p_display_name || '').replace(/\s+/g, ' ').trim();
        if (!meal || meal.status !== 'running') return result(null, {message: 'Guests can only be added to a running meal.'});
        if (!guestName) return result(null, {message: 'Guest name must be 1 to 60 characters.'});
        if (db.members.some(entry => !entry.is_guest && key(entry.display_name) === key(guestName))) return result(null, {message: 'A member with this name already exists.'});
        let guest = db.members.find(entry => entry.is_guest && key(entry.display_name) === key(guestName));
        if (!guest) {
          guest = {id: `guest-${db.members.length + 1}`, display_name: guestName, is_active: false, is_guest: true, created_at: new Date().toISOString()};
          db.members.push(guest);
        }
        if (db.meal_participants.some(entry => entry.meal_id === meal.id && entry.member_id === guest.id)) return result(null, {message: 'This guest is already part of the meal.'});
        db.meal_participants.push({meal_id: meal.id, member_id: guest.id});
        return result([{guest_id: guest.id, link_token: guestLink(meal.id, guest.id)}]);
      }
      if (name === 'meal_guest_link') {
        const guest = db.members.find(entry => entry.id === args.p_guest_id && entry.is_guest);
        if (!meal || meal.status !== 'running' || !guest || !db.meal_participants.some(entry => entry.meal_id === meal.id && entry.member_id === guest.id)) {
          return result(null, {message: 'Guest is not part of this running meal.'});
        }
        return result(guestLink(meal.id, guest.id));
      }
      if (name === 'guest_meal') {
        const link = (db.meal_guest_links || []).find(entry => entry.token === args.p_token);
        if (!link) return result(null);
        const linkedMeal = db.meals.find(entry => entry.id === link.meal_id);
        const guest = db.members.find(entry => entry.id === link.member_id);
        return result({guest_name: guest.display_name, restaurant_name: linkedMeal.restaurant_name, place: linkedMeal.place, status: linkedMeal.status,
          has_rated: db.ratings.some(entry => entry.meal_id === link.meal_id && entry.member_id === link.member_id)});
      }
      if (name === 'submit_guest_rating') {
        const link = (db.meal_guest_links || []).find(entry => entry.token === args.p_token);
        if (!link) return result(null, {message: 'Guest link is not valid.'});
        const linkedMeal = db.meals.find(entry => entry.id === link.meal_id);
        if (linkedMeal.status !== 'running') return result(null, {message: 'Meal is not running anymore.'});
        if (db.ratings.some(entry => entry.meal_id === link.meal_id && entry.member_id === link.member_id)) return result(null, {message: 'Already rated.'});
        if (!args.p_comment?.trim()) return result(null, {message: 'A comment is required.'});
        db.ratings.push({meal_id: link.meal_id, member_id: link.member_id, rated_at: new Date().toISOString(),
          food: args.p_food, service: args.p_service, ambience: args.p_ambience, value_for_money: args.p_value_for_money, comment: args.p_comment.trim()});
        const selected = db.meal_participants.filter(entry => entry.meal_id === linkedMeal.id);
        if (selected.every(entry => db.ratings.some(review => review.meal_id === linkedMeal.id && review.member_id === entry.member_id))) {
          linkedMeal.status = 'completed';
          linkedMeal.completed_at = new Date().toISOString();
        }
        return result(null);
      }
      if (name === 'set_meal_rating_photo') {
        const rating = db.ratings.find(entry => entry.meal_id === args.p_meal_id && entry.member_id === args.p_member_id);
        if (!storageObjects.has(args.p_photo_path) || !args.p_photo_path.startsWith(`${args.p_meal_id}/${args.p_member_id}-`)) return result(null, {message: 'Invalid photo path.'});
        if (!rating || rating.photo_path) return result(null, {message: 'Rating was not found or already has a photo.'});
        rating.photo_path = args.p_photo_path;
        return result(null);
      }
      if (name === 'cancel_waiting_meal') {
        if (!meal || meal.status !== 'waiting' || (!meal.is_neutral && meal.creator_member_id !== args.p_actor_member_id)) {
          return result(null, {message: 'Only the creator may cancel a waiting meal.'});
        }
        if (!meal.is_neutral) {
          const saved = db.saved_restaurants.find(entry => entry.member_id === meal.creator_member_id
            && entry.restaurant_name === meal.restaurant_name && entry.place === meal.place);
          if (saved) { saved.shared_at = null; }
          else db.saved_restaurants.unshift({id: `restored-${meal.id}`, member_id: meal.creator_member_id, restaurant_name: meal.restaurant_name, place: meal.place, maps_url: meal.maps_url, note: meal.note, created_at: new Date().toISOString(), shared_at: null});
        }
        db.meals = db.meals.filter(entry => entry.id !== meal.id);
        return result(null);
      }
      // ---- Rotation (bildet die Regeln aus 20261210170000_rotation_draw.sql nach) ----
      const rotationNames = ['get_rotation', 'submit_rotation_entry', 'set_rotation_away', 'set_rotation_paused', 'set_rotation_draw_date',
        'open_rotation_draw', 'join_rotation_draw', 'cancel_rotation_draw', 'perform_rotation_draw', 'report_rotation_entry',
        'vote_rotation_report', 'withdraw_rotation_report', 'skip_rotation_turn', 'start_rotation', 'set_rotation_submit_until'];
      if (rotationNames.includes(name)) {
        if (options.noRotation) return result(null, {code: 'PGRST202', message: `Could not find the function public.${name}`});
        const fail = message => result(null, {message});
        const now = () => new Date().toISOString();
        const key = value => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
        const activeIds = () => db.members.filter(member => member.is_active).map(member => member.id);
        const minAttendance = () => Math.min(4, Math.max(1, activeIds().length));
        const sync = () => {
          const rotation = db.rotations.find(entry => entry.status !== 'finished');
          if (!rotation) return null;
          const entries = db.rotation_entries.filter(entry => entry.rotation_id === rotation.id);
          entries.forEach(entry => {
            if (entry.state === 'drawn' && db.meals.find(item => item.id === entry.meal_id)?.status === 'completed') entry.state = 'done';
          });
          if (rotation.status === 'collecting' && activeIds().every(id => entries.some(entry => entry.member_id === id))) {
            rotation.status = 'running';
            rotation.started_at = now();
          } else if (rotation.status === 'running' && !entries.some(entry => ['pot', 'drawn', 'replace'].includes(entry.state))) {
            rotation.status = 'finished';
            return null;
          }
          return rotation;
        };
        const active = sync();
        const me = args.p_member_id;
        if (name === 'start_rotation') {
          if (active) return fail('Es läuft schon eine Rotation.');
          if (!args.p_submit_until) return fail('Die Frist muss heute oder später sein.');
          db.rotations.push({id: `rot-${db.rotations.length + 1}`, number: db.rotations.length + 1, status: 'collecting', paused: false, next_draw_on: null, submit_until: args.p_submit_until});
          return result(null);
        }
        const rotation = active || db.rotations.slice().sort((a, b) => b.number - a.number)[0] || null;
        if (name === 'get_rotation' && !rotation) return result({rotation: null, min_attendance: minAttendance(), entries: [], draw: null, reports: []});
        if (name !== 'get_rotation' && !active) return fail('Gerade läuft keine Rotation. Startet zuerst eine neue.');
        const entries = () => db.rotation_entries.filter(entry => entry.rotation_id === rotation.id);
        const createMeal = entry => {
          const meal = {id: `meal-${entry.id}-${db.meals.length}`, restaurant_name: entry.restaurant_name, place: entry.place, maps_url: entry.maps_url,
            note: entry.note, creator_member_id: entry.member_id, is_neutral: false, status: 'waiting', created_at: now(), started_at: null, completed_at: null};
          db.meals.unshift(meal);
          Object.assign(entry, {state: 'drawn', meal_id: meal.id, drawn_at: entry.drawn_at || now()});
        };
        const release = (entry, state) => {
          db.meals = db.meals.filter(meal => !(meal.id === entry.meal_id && meal.status === 'waiting'));
          Object.assign(entry, {state, meal_id: null});
          if (state === 'pot') entry.drawn_at = null;
          db.rotation_reports.filter(report => report.entry_id === entry.id && report.status === 'open').forEach(report => { report.status = 'withdrawn'; });
        };
        const resolve = report => {
          const needed = Math.floor(activeIds().length / 2) + 1;
          const yes = report.votes.filter(vote => vote.agree).length;
          const no = report.votes.filter(vote => !vote.agree).length;
          if (yes >= needed) {
            report.status = 'accepted';
            release(db.rotation_entries.find(entry => entry.id === report.entry_id), report.kind === 'no_table' ? 'pot' : 'replace');
            return 'accepted';
          }
          if (no > activeIds().length - needed) { report.status = 'rejected'; return 'rejected'; }
          return 'open';
        };
        if (name === 'get_rotation') {
          const hidden = rotation.status === 'collecting';
          const draw = db.rotation_draws.filter(entry => entry.rotation_id === rotation.id && (entry.status === 'open' || entry.status === 'done')).sort((a, b) => (b.status === 'open') - (a.status === 'open') || String(b.opened_at).localeCompare(String(a.opened_at)))[0] || null;
          return result({
            rotation: {id: rotation.id, number: rotation.number, status: rotation.status, paused: rotation.paused, next_draw_on: rotation.next_draw_on, submit_until: rotation.submit_until || null},
            min_attendance: minAttendance(),
            entries: entries().filter(entry => entry.state !== 'dropped').map(entry => hidden && entry.member_id !== me && entry.state !== 'done'
              ? {...entry, restaurant_name: null, place: null, maps_url: null, note: null}
              : {...entry}),
            draw: draw && {...draw, present: [...draw.present], skipped_entry_ids: [...(draw.skipped_entry_ids || [])]},
            reports: db.rotation_reports.filter(report => report.status === 'open' && entries().some(entry => entry.id === report.entry_id))
          });
        }
        if (name === 'submit_rotation_entry') {
          const own = entries().find(entry => entry.member_id === me);
          const newKey = key(args.p_restaurant_name);
          if (own?.state === 'done') return fail('Du warst in dieser Rotation schon dran.');
          if (own?.state === 'drawn') return fail('Du bist schon gezogen. Dein Vorschlag steht bei den ausstehenden Fressungen.');
          if (own?.state === 'pot' && own.ticket_used) return fail('Dein goldenes Ticket ist schon eingelöst. Dein Vorschlag bleibt fix, bis du dran bist.');
          if (own?.state === 'pot' && db.rotation_draws.some(draw => draw.rotation_id === rotation.id && draw.status === 'open')) return fail('Gerade wird gezogen. Ändern geht erst danach wieder.');
          if (db.meals.some(meal => key(meal.restaurant_name) === newKey)) return fail('Dort wart ihr schon. In die Rotation kommen nur Restaurants, die die Gruppe noch nicht kennt.');
          if (entries().some(entry => entry.member_id !== me && key(entry.restaurant_name) === newKey)) return fail('Dieses Restaurant hat schon jemand vorgeschlagen. Such dir bitte ein anderes aus.');
          const fields = {restaurant_name: args.p_restaurant_name, place: args.p_place, maps_url: args.p_maps_url, note: args.p_note};
          if (!own) {
            db.rotation_entries.push({id: `entry-${me}-${db.rotation_entries.length + 1}`, rotation_id: rotation.id, member_id: me, state: 'pot', away: false, ticket_used: false, meal_id: null, drawn_at: null, submitted_at: now(), ...fields});
          } else {
            if (own.state === 'pot') own.ticket_used = true;
            Object.assign(own, fields);
            if (own.state === 'replace') createMeal(own);
          }
          sync();
          return result(null);
        }
        if (name === 'set_rotation_away') {
          const own = entries().find(entry => entry.member_id === me);
          if (!own) return fail('Du hast in dieser Rotation noch keinen Vorschlag.');
          own.away = Boolean(args.p_away);
          return result(null);
        }
        if (name === 'set_rotation_paused') {
          rotation.paused = Boolean(args.p_paused);
          if (rotation.paused) db.rotation_draws.filter(draw => draw.status === 'open').forEach(draw => { draw.status = 'cancelled'; });
          return result(null);
        }
        if (name === 'set_rotation_draw_date') { rotation.next_draw_on = args.p_date; return result(null); }
        if (name === 'set_rotation_submit_until') {
          if (rotation.status !== 'collecting') return fail('Die Frist lässt sich nur ändern, solange Vorschläge gesammelt werden.');
          rotation.submit_until = args.p_submit_until;
          return result(null);
        }
        if (name === 'open_rotation_draw') {
          if (rotation.status !== 'running') return fail('Gezogen wird erst, wenn alle ihren Vorschlag abgegeben haben.');
          if (rotation.paused) return fail('Der Topf ist gerade eingefroren.');
          if (entries().some(entry => ['drawn', 'replace'].includes(entry.state))) return fail('Die aktuelle Fressung steht noch aus.');
          if (activeIds().some(id => !entries().some(entry => entry.member_id === id))) return fail('Erst müssen alle einen Vorschlag im Topf haben.');
          let draw = db.rotation_draws.find(entry => entry.status === 'open');
          if (!draw) {
            draw = {id: `draw-${db.rotation_draws.length + 1}`, rotation_id: rotation.id, status: 'open', opened_by: me, opened_at: now(), present: [], skipped_entry_ids: [], drawn_entry_id: null};
            db.rotation_draws.push(draw);
          }
          if (!draw.present.includes(me)) draw.present.push(me);
          return result(draw.id);
        }
        const draw = db.rotation_draws.find(entry => entry.id === args.p_draw_id);
        if (name === 'join_rotation_draw') {
          if (draw?.status !== 'open') return fail('Diese Ziehung ist schon vorbei.');
          draw.present = draw.present.filter(id => id !== me);
          if (args.p_present !== false) draw.present.push(me);
          return result(null);
        }
        if (name === 'cancel_rotation_draw') { if (draw?.status === 'open') draw.status = 'cancelled'; return result(null); }
        if (name === 'perform_rotation_draw') {
          if (draw?.status !== 'open') return fail('Diese Ziehung ist schon vorbei.');
          if (!draw.present.includes(me)) return fail('Ziehen darf nur, wer bei der Ziehung dabei ist.');
          if (draw.present.length < minAttendance()) return fail(`Für die Ziehung müssen mindestens ${minAttendance()} dabei sein.`);
          // Deterministisch: options.drawOrder legt die Reihenfolge fest, sonst der erste im Topf.
          const pot = entries().filter(entry => entry.state === 'pot');
          const order = (options.drawOrder || []).map(id => pot.find(entry => entry.member_id === id)).filter(Boolean).concat(pot);
          const skipped = [];
          const picked = order.find(entry => { if (entry.away) { if (!skipped.includes(entry.id)) skipped.push(entry.id); return false; } return true; });
          if (!picked) return fail('Alle im Topf sind gerade länger weg.');
          createMeal(picked);
          Object.assign(draw, {status: 'done', drawn_by: me, drawn_entry_id: picked.id, skipped_entry_ids: skipped, closed_at: now()});
          return result(picked.id);
        }
        if (name === 'report_rotation_entry') {
          const entry = entries().find(item => item.id === args.p_entry_id);
          const meal = db.meals.find(item => item.id === entry?.meal_id);
          if (entry?.state !== 'drawn' || meal?.status !== 'waiting') return fail('Melden geht nur, solange die gezogene Fressung noch nicht gestartet ist.');
          if (db.rotation_reports.some(report => report.entry_id === entry.id && report.status === 'open')) return fail('Dazu läuft schon eine Meldung.');
          const report = {id: `report-${db.rotation_reports.length + 1}`, entry_id: entry.id, kind: args.p_kind, reported_by: me, status: 'open', created_at: now(), votes: [{member_id: me, agree: true}]};
          db.rotation_reports.push(report);
          resolve(report);
          return result(report.id);
        }
        const report = db.rotation_reports.find(entry => entry.id === args.p_report_id);
        if (name === 'vote_rotation_report') {
          if (report?.status !== 'open') return fail('Über diese Meldung ist schon entschieden.');
          report.votes = report.votes.filter(vote => vote.member_id !== me).concat({member_id: me, agree: Boolean(args.p_agree)});
          return result(resolve(report));
        }
        if (name === 'withdraw_rotation_report') {
          if (report?.status !== 'open' || report.reported_by !== me) return fail('Nur wer gemeldet hat, kann die Meldung zurückziehen.');
          report.status = 'withdrawn';
          return result(null);
        }
        if (name === 'skip_rotation_turn') {
          const entry = entries().find(item => item.member_id === me && item.state === 'drawn');
          if (!entry || db.meals.find(item => item.id === entry.meal_id)?.status !== 'waiting') return fail('Du bist gerade nicht dran.');
          release(entry, 'pot');
          return result(null);
        }
      }
      if (name === 'start_meal') {
        if (!meal || meal.creator_member_id !== args.p_actor_member_id || meal.status !== 'waiting') {
          return result(null, {message: 'Only the creator may start a waiting meal.'});
        }
      } else if (name === 'start_neutral_meal') {
        if (!meal || !meal.is_neutral || meal.status !== 'waiting'
          || !db.members.some(member => member.id === args.p_actor_member_id && member.is_active)
          || !args.p_participant_ids.length) {
          return result(null, {message: 'Only an active member may start a neutral waiting meal.'});
        }
      }
      if (name === 'start_meal' && db.rotation_entries.some(entry => entry.meal_id === meal.id)) {
        if (!args.p_participant_ids.includes(meal.creator_member_id)) return result(null, {message: 'Ohne die gezogene Person gibt es keine Fressung.'});
        if (args.p_participant_ids.length < Math.min(4, db.members.filter(member => member.is_active).length)) return result(null, {message: 'Mindestens 4 müssen dabei sein.'});
      }
      if (name === 'start_meal' || name === 'start_neutral_meal') {
        meal.status = 'running';
        meal.started_at = new Date().toISOString();
        db.meal_participants.push(...args.p_participant_ids.map(member_id => ({meal_id: meal.id, member_id})));
      } else if (name === 'submit_meal_rating') {
        const selected = db.meal_participants.filter(entry => entry.meal_id === meal.id);
        if (meal.status !== 'running' || !selected.some(entry => entry.member_id === args.p_member_id)) {
          return result(null, {message: 'Only selected participants may rate a running meal.'});
        }
        if (db.ratings.some(entry => entry.meal_id === meal.id && entry.member_id === args.p_member_id)) {
          return result(null, {message: 'Already rated.'});
        }
        db.ratings.push({
          meal_id: meal.id, member_id: args.p_member_id, rated_at: new Date().toISOString(),
          food: args.p_food, service: args.p_service, ambience: args.p_ambience,
          value_for_money: args.p_value_for_money, comment: args.p_comment
        });
        if (selected.every(entry => db.ratings.some(review => review.meal_id === meal.id && review.member_id === entry.member_id))) {
          meal.status = 'completed';
          meal.completed_at = new Date().toISOString();
        }
      } else {
        throw new Error(`Unexpected fixture RPC: ${name}`);
      }
      return result(null);
    }
  };
  fixture.emitAuth = nextSession => authListener('SIGNED_IN', nextSession);
  window.supabase = {createClient: () => client};
})();
