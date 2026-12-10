(() => {
  'use strict';
  const options = window.__fixtureOptions || {};
  const db = structuredClone(window.__fixtureData);
  for (const table of ['decision_rounds', 'decision_votes', 'restaurant_contacts', 'rule_polls', 'rule_poll_questions', 'rule_poll_options', 'rule_poll_votes', 'rule_poll_comments']) db[table] ||= [];
  db.saved_restaurants.forEach(entry => { entry.proposed_at ??= null; });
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
          if (options.noRulePolls && table.startsWith('rule_poll')) return result(null, {code: 'PGRST205', message: `Could not find the table 'public.${table}' in the schema cache`});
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
      const openProposals = () => db.saved_restaurants.filter(entry => entry.proposed_at && !entry.shared_at);
      const createFromProposal = saved => {
        const created = {
          id: `meal-${saved.id}`, restaurant_name: saved.restaurant_name, place: saved.place,
          maps_url: saved.maps_url, note: saved.note, creator_member_id: saved.member_id,
          is_neutral: false, status: 'waiting', created_at: new Date().toISOString(), started_at: null, completed_at: null
        };
        db.meals.unshift(created);
        saved.shared_at = new Date().toISOString();
        db.saved_restaurants.forEach(entry => { entry.proposed_at = null; });
        return created.id;
      };
      const guestLink = (mealId, memberId) => {
        db.meal_guest_links ||= [];
        let link = db.meal_guest_links.find(entry => entry.meal_id === mealId && entry.member_id === memberId);
        if (!link) db.meal_guest_links.push(link = {token: crypto.randomUUID(), meal_id: mealId, member_id: memberId});
        return link.token;
      };
      const running = () => db.decision_rounds.find(round => round.status === 'voting');
      if (name === 'save_push_subscription') {
        db.push_subscriptions = db.push_subscriptions || [];
        const existing = db.push_subscriptions.find(entry => entry.endpoint === args.p_endpoint);
        const events = args.p_events || existing?.events || ['meal_created', 'vote_started', 'rating_needed', 'meal_completed'];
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
          guest = {id: `guest-${db.members.length + 1}`, display_name: guestName, is_active: true, is_guest: true, created_at: new Date().toISOString()};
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
          if (saved) { saved.shared_at = null; saved.proposed_at = null; }
          else db.saved_restaurants.unshift({id: `restored-${meal.id}`, member_id: meal.creator_member_id, restaurant_name: meal.restaurant_name, place: meal.place, maps_url: meal.maps_url, note: meal.note, created_at: new Date().toISOString(), shared_at: null, proposed_at: null});
        }
        db.meals = db.meals.filter(entry => entry.id !== meal.id);
        return result(null);
      }
      if (name === 'propose_saved_restaurant') {
        const saved = db.saved_restaurants.find(entry => entry.id === args.p_saved_restaurant_id
          && entry.member_id === args.p_member_id && !entry.shared_at);
        if (running()) return result(null, {message: 'A vote is running. Proposals cannot be changed now.'});
        if (!saved) return result(null, {message: 'Saved restaurant was not found or was already used.'});
        db.saved_restaurants.filter(entry => entry.member_id === args.p_member_id).forEach(entry => { entry.proposed_at = null; });
        saved.proposed_at = new Date().toISOString();
        return result(null);
      }
      if (name === 'start_decision_vote') {
        if (openProposals().length < 2 || running()) return result(null, {message: 'Cannot start a vote.'});
        db.decision_rounds.push({id: 'round-1', status: 'voting', started_by_member_id: args.p_member_id});
        return result('round-1');
      }
      if (name === 'cast_decision_vote') {
        if (!running() || !openProposals().some(entry => entry.id === args.p_saved_restaurant_id)) return result(null, {message: 'Cannot vote.'});
        db.decision_votes = db.decision_votes.filter(vote => vote.member_id !== args.p_member_id);
        db.decision_votes.push({round_id: args.p_round_id, member_id: args.p_member_id, saved_restaurant_id: args.p_saved_restaurant_id});
        return result(null);
      }
      if (name === 'finish_decision_vote') {
        const counts = {};
        db.decision_votes.forEach(vote => { counts[vote.saved_restaurant_id] = (counts[vote.saved_restaurant_id] || 0) + 1; });
        const winnerId = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
        const winner = openProposals().find(entry => entry.id === winnerId);
        if (!running() || !winner) return result(null, {message: 'No votes have been cast yet.'});
        running().status = 'closed';
        return result(createFromProposal(winner));
      }
      if (name === 'cancel_decision_vote') {
        if (!running()) return result(null, {message: 'This vote is not running.'});
        running().status = 'cancelled';
        return result(null);
      }
      if (name === 'decide_randomly') {
        const last = db.meals.find(entry => !entry.is_neutral && entry.creator_member_id)?.creator_member_id;
        const winner = openProposals().find(entry => entry.member_id !== last);
        if (running() || !winner) return result(null, {message: 'No eligible proposals.'});
        return result(createFromProposal(winner));
      }
      const ruleQuestionOpen = questionId => {
        const question = db.rule_poll_questions.find(entry => entry.id === questionId);
        return question && db.rule_polls.find(poll => poll.id === question.poll_id)?.status === 'open';
      };
      if (name === 'cast_rule_poll_vote') {
        if (!ruleQuestionOpen(args.p_question_id) || !db.rule_poll_options.some(entry => entry.id === args.p_option_id && entry.question_id === args.p_question_id)) {
          return result(null, {message: 'This poll is closed or the option does not belong to the question.'});
        }
        db.rule_poll_votes = db.rule_poll_votes.filter(vote => !(vote.question_id === args.p_question_id && vote.member_id === args.p_member_id));
        db.rule_poll_votes.push({question_id: args.p_question_id, member_id: args.p_member_id, option_id: args.p_option_id, voted_at: new Date().toISOString()});
        return result(null);
      }
      if (name === 'clear_rule_poll_vote') {
        if (!ruleQuestionOpen(args.p_question_id)) return result(null, {message: 'This poll is closed.'});
        db.rule_poll_votes = db.rule_poll_votes.filter(vote => !(vote.question_id === args.p_question_id && vote.member_id === args.p_member_id));
        return result(null);
      }
      if (name === 'add_rule_poll_comment') {
        const body = String(args.p_body || '').trim();
        if (!ruleQuestionOpen(args.p_question_id) || !body) return result(null, {message: 'Cannot comment.'});
        const id = `comment-${db.rule_poll_comments.length + 1}`;
        db.rule_poll_comments.push({id, question_id: args.p_question_id, member_id: args.p_member_id, body, created_at: new Date().toISOString()});
        return result(id);
      }
      if (name === 'delete_rule_poll_comment') {
        const comment = db.rule_poll_comments.find(entry => entry.id === args.p_comment_id && entry.member_id === args.p_member_id);
        if (!comment) return result(null, {message: 'Only your own comments can be deleted.'});
        db.rule_poll_comments = db.rule_poll_comments.filter(entry => entry !== comment);
        return result(null);
      }
      if (name === 'set_rule_poll_status') {
        const poll = db.rule_polls.find(entry => entry.id === args.p_poll_id);
        if (!poll) return result(null, {message: 'Poll was not found.'});
        Object.assign(poll, args.p_open
          ? {status: 'open', closed_at: null, closed_by_member_id: null}
          : {status: 'closed', closed_at: new Date().toISOString(), closed_by_member_id: args.p_member_id});
        return result(null);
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
