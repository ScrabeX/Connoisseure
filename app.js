(() => {
  'use strict';

  const SUPABASE_URL = 'https://lgqglihtxpexuhndeimo.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_mHQon-OPIGD1PaF9NP-nTw_4dL7C5CR';
  const GROUP_EMAIL = 'connoisseur.pro@gmx.de';
  const MEMBER_STORAGE_KEY = 'connoisseure.member-id';
  // Ein Plädoyer passt so in die Hero-Karte; die Datenbank erlaubt mehr.
  const NOTE_MAX_LENGTH = 200;
  const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
  const NOMINATIM_REQUEST_INTERVAL = 1000;
  const NOMINATIM_CACHE_TTL = 24 * 60 * 60 * 1000;
  const NOMINATIM_CACHE_LIMIT = 20;
  const OSM_INITIAL_MAP_URL = 'https://www.openstreetmap.org/export/embed.html?bbox=13.34%2C52.49%2C13.44%2C52.55&layer=mapnik';
  const NOMINATIM_CACHE_STORAGE_KEY = 'connoisseure.nominatim-search-cache';
  const NOMINATIM_RATE_LIMIT_KEY = 'connoisseure.nominatim-next-request-at';
  const NOMINATIM_COOLDOWN_KEY = 'connoisseure.nominatim-cooldown-until';
  const APP_VERSION = new URL(document.currentScript?.src || window.location.href).searchParams.get('v');
  const PULL_REFRESH_THRESHOLD = 70;
  const PULL_REFRESH_MAX = 110;
  const VIEW_IDS = new Set(['dashboard', 'history', 'map', 'photos', 'saved', 'stats', 'details']);
  // Der Reiter „Fressung“ heißt intern weiter „dashboard“, weil Push-Benachrichtigungen auf #dashboard verlinken.
  const VIEW_LABELS = {dashboard: 'Fressung', history: 'Historie', map: 'Karte', photos: 'Fotos', saved: 'Merkliste', stats: 'Statistik'};
  // Karte: Leaflet wird erst geladen, wenn jemand die Karte öffnet (SRI-gesichert vom CDN).
  const LEAFLET_JS = {url: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js', integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo='};
  const LEAFLET_CSS = {url: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css', integrity: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY='};
  // Standard-Kacheln der OpenStreetMap Foundation: ohne Key, Nutzung laut Tile Usage Policy mit Attribution.
  const MAP_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const MAP_ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>-Mitwirkende';
  const MEAL_LOCATION_STORAGE_KEY = 'connoisseure.meal-locations';
  const GEOCODE_RETRY_AFTER = 7 * 24 * 60 * 60 * 1000;
  const GEOCODE_SESSION_LIMIT = 20;
  // Kontaktdaten (Telefon, Website, Öffnungszeiten) kommen aus OpenStreetMap über die Overpass-API.
  const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
  const OVERPASS_RADIUS_METERS = 80;
  const CONTACT_STORAGE_KEY = 'connoisseure.restaurant-contacts.v1';
  // „Nichts gefunden“ wird gemerkt; nach 30 Tagen schaut die App noch einmal nach.
  const CONTACT_RETRY_AFTER = 30 * 24 * 60 * 60 * 1000;
  const SCORE_TIERS = [
    {key: 'top', min: 4.5, label: 'ab 4,5'},
    {key: 'good', min: 3.5, label: 'ab 3,5'},
    {key: 'ok', min: 2.5, label: 'ab 2,5'},
    {key: 'low', min: -Infinity, label: 'darunter'}
  ];
  const SEARCH_HINT = 'Ab drei Buchstaben erscheinen Vorschläge. „Suchen“ sucht zusätzlich gründlicher.';
  const CATEGORY_DEFS = [
    {key: 'food', label: 'Essen', award: 'Bestes Essen', weight: 3},
    {key: 'service', label: 'Service', award: 'Bester Service'},
    {key: 'ambience', label: 'Ambiente', award: 'Bestes Ambiente'},
    {key: 'value_for_money', label: 'Preis-Leistung', award: 'Beste Preis-Leistung'}
  ];
  const PHOTO_BUCKET = 'rating-photos';
  const PHOTO_MAX_SIDE = 1600;
  const PHOTO_TARGET_BYTES = 450 * 1024;
  const PHOTO_THUMB_SIDE = 480;
  // Signierte URLs bleiben einen Tag gültig und werden lokal gemerkt: Gleiche URL = Treffer im Browser-Cache.
  const PHOTO_SIGNED_URL_SECONDS = 24 * 60 * 60;
  const PHOTO_URL_CACHE_KEY = 'connoisseure.photoUrls.v1';
  const PHOTO_URL_CACHE_LIMIT = 400;
  const PUSH_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/push`;
  const PUSH_KEY_STORAGE_KEY = 'connoisseure.push-public-key';
  const PUSH_EVENTS = [
    {key: 'meal_created', label: 'Neue Fressung', hint: 'Wenn jemand eine Fressung anlegt'},
    {key: 'rotation', label: 'Rotation & Ziehung', hint: 'Neue Runde, wer gezogen wurde und Meldungen zum Bestätigen'},
    {key: 'rating_needed', label: 'Bewertung fällig', hint: 'Wenn eine Fressung mit dir startet, und abends eine Erinnerung, falls du noch nicht bewertet hast'},
    {key: 'meal_completed', label: 'Ergebnis da', hint: 'Wenn alle bewertet haben'}
  ];
  const AVATAR_COLORS = ['#e1ae60', '#f0d49c', '#e4beb2', '#bfd1ca', '#b8c6df', '#d8c3df'];
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const icon = name => `<svg class="icon" aria-hidden="true"><use href="#icon-${name}"/></svg>`;
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);

  let supabase;
  let authSubscription;
  let activeToken = null;
  let activationFailed = false;
  let activationId = 0;
  let currentMember = null;
  let members = [];
  // Gastkritiker: einmalig dabei, bewerten mit, sind aber keine festen Mitglieder.
  let guests = [];
  let guestFeatureAvailable = true;
  let ratingMember = null;
  let photoMemberId = null;
  let ratingGuestToken = null;
  let startGuestNames = [];
  let meals = [];
  let savedRestaurants = [];
  let rotationState = null;
  let rotationAvailable = true;
  let rotationPollTimer = null;
  let rotationReveal = null;
  let participants = [];
  let ratings = [];
  let selectedMealId = null;
  let ratingValues = {};
  let ratingPhoto = null;
  let photoFeatureAvailable = true;
  let serviceWorkerRegistration = null;
  let pushEvents = null;
  let locationColumnsAvailable = true;
  let locationRpcAvailable = true;
  let leafletPromise = null;
  let restaurantMap = null;
  let mapMarkerLayer = null;
  let mapFittedPlaces = 0;
  let mapMovedByUser = false;
  let mapFitting = false;
  let geocodeRunning = false;
  let geocodeAttempts = 0;
  let mealLocationCache = null;
  let restaurantContacts = new Map();
  let contactsTableAvailable = true;
  let localContactCache = null;
  const contactLookups = new Map();
  const persistedLocationIds = new Set();
  const signedPhotoUrls = new Map();
  const missingPhotoPaths = new Set();
  const photoQueue = new Set();
  let photoObserver = null;
  let photoFlushTimer = null;
  let photoViewerItems = [];
  let photoViewerIndex = 0;
  let toastTimer;
  let modalOpener = null;
  let modalOpenerAction = null;
  let accountReturnSelector = '.account-menu summary';
  let nominatimRequestQueue = Promise.resolve();
  let nominatimNextRequestAt = 0;
  let nominatimCooldownUntil = 0;
  let nominatimCacheLoaded = false;
  let photonAutocompleteTimer;
  let photonAutocompleteRequestId = 0;
  let photonSuggestionCenter = {lat: 52.52, lon: 13.405};
  let currentViewId = 'dashboard';
  let currentRouteKey = 'dashboard';
  let initialRouteRestored = false;
  const nominatimSearchCache = new Map();

  function setMessage(element, message, {status = false} = {}) {
    element.textContent = message || '';
    element.hidden = !message;
    element.classList.toggle('status-message', status);
    element.setAttribute('role', status ? 'status' : 'alert');
  }

  function toast(message, {error = false, brief = false} = {}) {
    const dialogMessage = $('dialog[open] .modal-message');
    if (error && dialogMessage) {
      setMessage(dialogMessage, message);
      return;
    }
    const element = $('#toast');
    $('#toastMessage').textContent = message;
    $('#toastMessage').setAttribute('role', error ? 'alert' : 'status');
    $('#toastMessage').setAttribute('aria-live', error ? 'assertive' : 'polite');
    element.classList.toggle('error', error);
    // Erfolgsmeldungen verschwinden von selbst; nur Fehler bekommen einen Schließen-Knopf.
    $('#dismissToast').hidden = !error;
    element.hidden = false;
    element.classList.remove('is-visible');
    void element.offsetWidth;
    element.classList.add('is-visible');
    clearTimeout(toastTimer);
    if (!error) {
      const duration = brief ? 1600 : Math.min(4500, 1800 + message.length * 30);
      toastTimer = setTimeout(hideToast, duration);
    }
  }

  function hideToast() {
    clearTimeout(toastTimer);
    $('#toast').hidden = true;
    $('#toast').classList.remove('is-visible');
  }

  function authErrorMessage(error) {
    const message = String(error?.message || '');
    if (error?.code === 'invalid_credentials' || /invalid login credentials|invalid email or password/i.test(message)) {
      return 'Der Gruppen-PIN ist nicht korrekt. Bitte versuche es erneut.';
    }
    if (/email not confirmed/i.test(message)) {
      return 'Das Gruppen-Konto ist noch nicht bestätigt. Bitte prüfe die Supabase-Auth-Einstellung.';
    }
    return `Anmeldung fehlgeschlagen: ${message || 'Unbekannter Authentifizierungsfehler.'}`;
  }

  function databaseErrorMessage(action, error) {
    const message = String(error?.message || 'Unbekannter Datenbankfehler.');
    if (error?.code === '23505' || /duplicate key|unique constraint/i.test(message)) {
      return 'Dieser Vorname wird bereits verwendet (Groß-/Kleinschreibung wird ignoriert). Wähle den vorhandenen aktiven Vornamen oder trage einen anderen ein.';
    }
    if (error?.code === '42501' || /row-level security|permission denied|not allowed|policy/i.test(message)) {
      return `${action} wurde durch Supabase-RLS abgelehnt. Prüfe die Gruppenmitgliedschaft und Richtlinien. (${message})`;
    }
    return `${action} fehlgeschlagen: ${message}`;
  }

  function showAuth(message = '', authenticated = false) {
    $$('dialog[open]').forEach(dialog => dialog.close());
    document.body.classList.remove('is-authenticated');
    $('#authScreen').hidden = false;
    $('#memberScreen').hidden = true;
    setMessage($('#authMessage'), message);
    if ($('#failedLogout')) $('#failedLogout').hidden = !authenticated;
  }

  function showMemberGate(message = '') {
    document.body.classList.remove('is-authenticated');
    $('#authScreen').hidden = true;
    $('#memberScreen').hidden = false;
    setMessage($('#memberMessage'), message);
    $('#cancelMemberChange').hidden = !currentMember;
    $('#memberLogout').hidden = false;
    populateMemberSelect();
    requestAnimationFrame(() => ($('#memberChoiceWrap').hidden ? $('#newMemberName') : $('#memberSelect')).focus());
  }

  function showApplication() {
    $('#authScreen').hidden = true;
    $('#memberScreen').hidden = true;
    document.body.classList.add('is-authenticated');
    updateProfile();
  }

  function memberAvatar(member, className = 'avatar') {
    const name = String(member?.display_name || '?').trim();
    const initials = name.split(/\s+/).slice(0, 2).map(part => Array.from(part)[0] || '').join('').toLocaleUpperCase('de-DE') || '?';
    const hash = Array.from(String(member?.id || name)).reduce((value, character) => (value * 31 + character.charCodeAt(0)) >>> 0, 7);
    const color = AVATAR_COLORS[hash % AVATAR_COLORS.length];
    return `<span class="${className}" style="background:${color}" aria-hidden="true">${escapeHtml(initials)}</span>`;
  }

  function updateProfile() {
    if (!currentMember) return;
    $$('.profile').forEach(profile => {
      profile.innerHTML = `${memberAvatar(currentMember)}<div class="profile-info"><strong>${escapeHtml(currentMember.display_name)}</strong><div class="small">Team Connoisseure</div></div><div class="account-actions">${renderRotationAccountActions()}<button type="button" data-account-action="notifications">Benachrichtigungen</button><button type="button" data-account-action="change">Vorname wechseln</button><button type="button" data-account-action="logout">Abmelden</button></div>`;
    });
  }

  function populateMemberSelect() {
    const select = $('#memberSelect');
    const activeMembers = members.filter(member => member.is_active);
    $('#memberChoiceWrap').hidden = activeMembers.length === 0;
    $('#chooseMember').hidden = activeMembers.length === 0;
    select.replaceChildren();
    activeMembers.forEach(member => {
      const option = document.createElement('option');
      option.value = member.id;
      option.textContent = member.display_name;
      if (member.id === currentMember?.id || member.id === getStoredMemberId()) option.selected = true;
      select.appendChild(option);
    });
    updateSelectedMemberName();
  }

  function updateSelectedMemberName() {
    $('#selectedMemberName').textContent = members.find(member => member.id === $('#memberSelect').value)?.display_name || '';
  }

  function getStoredMemberId() {
    try {
      return localStorage.getItem(MEMBER_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  function storeMemberId(id) {
    try {
      localStorage.setItem(MEMBER_STORAGE_KEY, id);
    } catch {
      toast('Der Browser kann die Mitgliedsauswahl nicht speichern. Wähle den Namen nach dem nächsten Login erneut aus.');
    }
  }

  async function fetchMembers() {
    const columns = 'id,display_name,is_active,created_at';
    let result = guestFeatureAvailable
      ? await supabase.from('members').select(`${columns},is_guest`).order('display_name', {ascending: true})
      : null;
    // Solange die Gäste-Migration noch nicht eingespielt ist, läuft die App ohne Gäste weiter.
    if (!result || (result.error && (result.error.code === '42703' || /is_guest/.test(result.error.message || '')))) {
      guestFeatureAvailable = false;
      result = await supabase.from('members').select(columns).order('display_name', {ascending: true});
    }
    const {data, error} = result;
    if (error) throw new Error(databaseErrorMessage('Mitglieder konnten nicht geladen werden', error));
    members = (data || []).filter(member => !member.is_guest);
    guests = (data || []).filter(member => member.is_guest);
  }

  async function fetchRatings() {
    const columns = 'meal_id,member_id,food,service,ambience,value_for_money,comment,rated_at';
    if (photoFeatureAvailable) {
      const result = await supabase.from('ratings').select(`${columns},photo_path`);
      // Solange die Foto-Migration noch nicht eingespielt ist, läuft die App ohne Fotos weiter.
      if (!result.error || !(result.error.code === '42703' || /photo_path/.test(result.error.message || ''))) return result;
      photoFeatureAvailable = false;
    }
    return supabase.from('ratings').select(columns);
  }

  async function fetchMeals() {
    const columns = 'id,restaurant_name,place,maps_url,note,creator_member_id,is_neutral,status,created_at,started_at,completed_at';
    if (locationColumnsAvailable) {
      const result = await supabase.from('meals').select(`${columns},latitude,longitude`).order('created_at', {ascending: false});
      // Ohne Standort-Migration (oder ohne Leserecht auf die Spalten) läuft die Karte mit Kartenlinks und lokalem Cache weiter.
      if (!result.error) return result;
      locationColumnsAvailable = false;
    }
    return supabase.from('meals').select(columns).order('created_at', {ascending: false});
  }

  async function fetchWorkspaceData(memberId = currentMember?.id) {
    const contactsRequest = fetchRestaurantContacts();
    const rotationLoaded = fetchRotation(memberId);
    const [mealsResult, participantsResult, ratingsResult, savedRestaurantsResult] = await Promise.all([
      fetchMeals(),
      supabase.from('meal_participants')
        .select('meal_id,member_id,selected_at'),
      fetchRatings(),
      supabase.from('saved_restaurants')
        .select('id,member_id,restaurant_name,place,maps_url,note,created_at,shared_at')
        .eq('member_id', memberId)
        .order('created_at', {ascending: false})
    ]);
    if (mealsResult.error) throw new Error(databaseErrorMessage('Fressungen konnten nicht geladen werden', mealsResult.error));
    if (participantsResult.error) throw new Error(databaseErrorMessage('Teilnehmende konnten nicht geladen werden', participantsResult.error));
    if (ratingsResult.error) throw new Error(databaseErrorMessage('Bewertungen konnten nicht geladen werden', ratingsResult.error));
    if (savedRestaurantsResult.error) throw new Error(databaseErrorMessage('Merkliste konnte nicht geladen werden', savedRestaurantsResult.error));
    meals = mealsResult.data || [];
    participants = participantsResult.data || [];
    ratings = ratingsResult.data || [];
    savedRestaurants = savedRestaurantsResult.data || [];
    // Gäste kommen während einer Fressung dazu (auch auf anderen Handys): unbekannte Teilnehmende nachladen.
    if (participants.some(participant => !members.some(member => member.id === participant.member_id) && !guests.some(guest => guest.id === participant.member_id))) {
      await fetchMembers();
    }
    await rotationLoaded;
    await contactsRequest;
  }

  // Kontaktdaten sind optional: Fehlt die Tabelle (Migration noch nicht eingespielt), merkt sich die App
  // gefundene Nummern nur auf dem Gerät. Andere Fehler lassen die bisher geladenen Daten stehen.
  async function fetchRestaurantContacts() {
    if (!contactsTableAvailable) return;
    let data;
    let error;
    try {
      ({data, error} = await supabase.from('restaurant_contacts')
        .select('place_key,phone,website,opening_hours,osm_ref,updated_at'));
    } catch {
      return;
    }
    if (error) {
      if (/42P01|PGRST205|restaurant_contacts/i.test(`${error.code || ''} ${error.message || ''}`)) contactsTableAvailable = false;
      return;
    }
    restaurantContacts = new Map((data || []).map(entry => [entry.place_key, entry]));
  }

  async function enterApplication(member) {
    setMessage($('#memberMessage'), '');
    $('#chooseMember').disabled = true;
    $('#createMember').disabled = true;
    try {
      await fetchWorkspaceData(member.id);
      currentMember = member;
      storeMemberId(member.id);
      showApplication();
      render();
      restoreRoute();
      void syncPushSubscription();
    } catch (error) {
      showMemberGate(error.message);
    } finally {
      $('#chooseMember').disabled = false;
      $('#createMember').disabled = false;
    }
  }

  async function activateSession(nextSession) {
    if (nextSession && nextSession.access_token === activeToken && !activationFailed) return;
    const id = ++activationId;
    if (!nextSession) {
      activeToken = null;
      activationFailed = false;
      currentMember = null;
      members = [];
      meals = [];
      participants = [];
      ratings = [];
      savedRestaurants = [];
      rotationState = null;
      stopRotationPoll();
      showAuth();
      return;
    }
    activeToken = nextSession.access_token;
    activationFailed = false;
    try {
      await fetchMembers();
      if (id !== activationId) return;
      const savedId = getStoredMemberId();
      const savedMember = members.find(member => member.id === savedId && member.is_active);
      if (savedMember) {
        await enterApplication(savedMember);
      } else {
        currentMember = null;
        showMemberGate();
      }
    } catch (error) {
      if (id === activationId) {
        activationFailed = true;
        showAuth(error.message, true);
      }
    }
  }

  function parseRoute(hash = window.location.hash) {
    const [view, id] = hash.replace(/^#/, '').split('/');
    return {viewId: VIEW_IDS.has(view) ? view : null, mealId: id ? decodeURIComponent(id) : null};
  }

  function routeKey(viewId, mealId) {
    return viewId === 'details' && mealId ? `details/${encodeURIComponent(mealId)}` : viewId;
  }

  // Beim ersten Laden (z. B. Link auf eine Fressung) die angefragte Ansicht wiederherstellen.
  function restoreRoute() {
    if (initialRouteRestored) {
      setView('dashboard', {historyMode: 'replace'});
      return;
    }
    initialRouteRestored = true;
    const {viewId, mealId} = parseRoute();
    const meal = mealById(mealId);
    if (viewId === 'details' && meal) {
      renderDetails(meal, {navigate: false});
      setView('details', {historyMode: 'replace', mealId: meal.id});
    } else {
      setView(viewId && viewId !== 'details' ? viewId : 'dashboard', {historyMode: 'replace'});
    }
  }

  function navOwner(viewId) {
    if (viewId === 'map' || viewId === 'photos') return 'history';
    if (viewId !== 'details') return viewId;
    return mealById(selectedMealId)?.status === 'completed' ? 'history' : 'dashboard';
  }

  function setView(viewId, {historyMode = 'push', mealId = null} = {}) {
    if (!VIEW_IDS.has(viewId)) return;
    const key = routeKey(viewId, mealId);
    if (historyMode === 'push' && key !== currentRouteKey) {
      const origin = viewId === 'details' ? (currentViewId === 'details' ? window.history.state?.origin : currentViewId) : null;
      window.history.pushState({viewId, mealId, origin}, '', `#${key}`);
    } else if (historyMode === 'replace') {
      window.history.replaceState({viewId, mealId}, '', `#${key}`);
    }
    currentViewId = viewId;
    currentRouteKey = key;
    $$('.view').forEach(view => view.classList.toggle('active', view.id === viewId));
    const owner = navOwner(viewId);
    $$('[data-view]').forEach(button => {
      const active = button.dataset.view === owner;
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    if (viewId === 'details') {
      const origin = window.history.state?.origin;
      $('#detailBackLabel').textContent = VIEW_LABELS[origin || owner];
    }
    if (viewId === 'map' && document.body.classList.contains('is-authenticated')) void showMap();
    if (document.body.classList.contains('is-authenticated')) {
      $(`#${viewId} h1`)?.focus({preventScroll: true});
    }
    window.scrollTo({top: 0, behavior: 'instant'});
  }

  function leaveDetails() {
    const origin = window.history.state?.origin;
    if (origin) window.history.back();
    else setView(navOwner('details'));
  }

  function initializeNavigation() {
    const {viewId: requestedView} = parseRoute();
    const initialView = requestedView && requestedView !== 'details' ? requestedView : 'dashboard';
    currentViewId = initialView;
    currentRouteKey = initialView;
    if (requestedView !== 'details') {
      window.history.replaceState({viewId: initialView}, '', `${window.location.pathname}${window.location.search}#${initialView}`);
    }
    window.addEventListener('popstate', event => {
      const route = parseRoute();
      const viewId = VIEW_IDS.has(event.state?.viewId) ? event.state.viewId : (route.viewId || 'dashboard');
      const mealId = event.state?.mealId || route.mealId;
      if (viewId === 'details') {
        const meal = mealById(mealId);
        if (!meal) {
          setView('dashboard', {historyMode: 'replace'});
          return;
        }
        renderDetails(meal, {navigate: false});
        setView('details', {historyMode: 'none', mealId: meal.id});
        return;
      }
      setView(viewId, {historyMode: 'none'});
    });
    setView(initialView, {historyMode: 'none'});
  }

  function openModal(id, opener) {
    const dialog = $(`#${id}`);
    modalOpener = opener || document.activeElement;
    modalOpenerAction = modalOpener.dataset.action
      ? {action: modalOpener.dataset.action, id: modalOpener.dataset.id}
      : null;
    const message = dialog.querySelector('.modal-message');
    if (message) setMessage(message, '');
    $('#toast').hidden = true;
    dialog.showModal();
    document.body.classList.add('modal-open');
    const firstControl = dialog.querySelector('[data-modal-initial-focus]')
      || dialog.querySelector('.modal-body input:not(:disabled), .modal-body button, .modal-body textarea');
    firstControl?.focus();
  }

  function closeModal(id) {
    $(`#${id}`).close();
  }

  function keepModalInputVisible() {
    const dialog = $('dialog[open]');
    const input = document.activeElement;
    const body = dialog?.querySelector('.modal-body');
    if (!body?.contains(input) || !input.matches('input, textarea, select')) return;
    const fieldBounds = input.getBoundingClientRect();
    const bodyBounds = body.getBoundingClientRect();
    if (fieldBounds.bottom > bodyBounds.bottom - 12) {
      body.scrollTop += fieldBounds.bottom - bodyBounds.bottom + 12;
    } else if (fieldBounds.top < bodyBounds.top + 12) {
      body.scrollTop += fieldBounds.top - bodyBounds.top - 12;
    }
  }

  function memberById(id) {
    return members.find(member => member.id === id) || guests.find(guest => guest.id === id) || {id, display_name: 'Unbekanntes Mitglied'};
  }

  function guestBadge(member) {
    return member?.is_guest ? ' <span class="guest-badge">Gast</span>' : '';
  }

  function mealHasGuests(meal) {
    return mealParticipants(meal.id).some(participant => memberById(participant.member_id).is_guest);
  }

  function mealById(id) {
    return meals.find(meal => meal.id === id);
  }

  function mealParticipants(mealId) {
    return participants.filter(participant => participant.meal_id === mealId);
  }

  function mealRatings(mealId) {
    return ratings.filter(rating => rating.meal_id === mealId);
  }

  function memberRating(mealId, memberId) {
    return ratings.find(rating => rating.meal_id === mealId && rating.member_id === memberId);
  }

  function formatScore(score) {
    return Number(score).toLocaleString('de-DE', {minimumFractionDigits: 1, maximumFractionDigits: 1});
  }

  function formatDate(value, options = {day: 'numeric', month: 'long', year: 'numeric'}) {
    if (!value) return 'Datum unbekannt';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'Datum unbekannt' : date.toLocaleDateString('de-DE', options);
  }

  function relativeTime(value) {
    const date = new Date(value);
    if (!value || Number.isNaN(date.getTime())) return '';
    const startOfDay = day => new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
    const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86400000);
    if (days <= 0) return 'heute';
    if (days === 1) return 'gestern';
    if (days < 7) return `vor ${days} Tagen`;
    if (days < 14) return 'letzte Woche';
    return formatDate(value, {day: 'numeric', month: 'short', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'});
  }

  function avatarStack(memberIds, limit = 5) {
    const shown = memberIds.slice(0, limit).map(id => memberAvatar(memberById(id), 'avatar avatar-sm')).join('');
    const more = memberIds.length > limit ? `<span class="avatar avatar-sm avatar-more" aria-hidden="true">+${memberIds.length - limit}</span>` : '';
    return memberIds.length ? `<span class="avatar-stack" aria-hidden="true">${shown}${more}</span>` : '';
  }

  function renderProgress(avatarIds, doneCount, total) {
    const percent = total ? Math.round(doneCount / total * 100) : 0;
    return `<div class="pending-progress">${avatarStack(avatarIds)}<div class="progress-line" aria-hidden="true"><i style="width:${percent}%"></i></div></div>`;
  }

  function cardTitle(meal, tag = 'h3') {
    return `<${tag} class="card-title-wrap"><button type="button" class="card-title" data-action="details" data-id="${escapeHtml(meal.id)}">${escapeHtml(meal.restaurant_name)}</button></${tag}>`;
  }

  function mealStatus(meal) {
    if (meal.status === 'waiting') return '<span class="status waiting">Wartet auf Start</span>';
    if (meal.status === 'running') return '<span class="status running">Bewertung läuft</span>';
    return `<span class="status complete">${icon('check')}Abgeschlossen</span>`;
  }

  function validMapsUrl(value) {
    if (!value) return null;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
    } catch {
      return null;
    }
  }

  function weightedScore(values) {
    const totalWeight = CATEGORY_DEFS.reduce((sum, category) => sum + (category.weight ?? 1), 0);
    return values.reduce((sum, value, index) => sum + value * (CATEGORY_DEFS[index].weight ?? 1), 0) / totalWeight;
  }

  function renderCategoryLabel(category) {
    const weight = category.weight ?? 1;
    return `${category.label}${weight > 1 ? ` <span class="rating-weight" title="${weight}-fach gewichtet">x${weight}</span>` : ''}`;
  }

  function renderRatingSummary(reviews) {
    return `<div class="rating-summary">${CATEGORY_DEFS.map(category => {
      const values = reviews.map(review => Number(review[category.key])).filter(Number.isFinite);
      const average = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
      return `<div><b>${average === null ? '—' : `${formatScore(average)} ★`}</b>${renderCategoryLabel(category)}</div>`;
    }).join('')}</div>`;
  }

  // In Scores zählt die eigene Bewertung der vorschlagenden Person nicht, außer bei neutralen Fressungen.
  function countedRatings(meal) {
    return mealRatings(meal.id).filter(rating => isNeutralMeal(meal) || rating.member_id !== meal.creator_member_id);
  }

  function mealScore(meal) {
    const externalScores = countedRatings(meal)
      .map(rating => {
        const values = CATEGORY_DEFS.map(category => Number(rating[category.key]));
        return values.every(Number.isFinite)
          ? weightedScore(values)
          : null;
      })
      .filter(score => score !== null);
    return externalScores.length
      ? externalScores.reduce((sum, score) => sum + score, 0) / externalScores.length
      : null;
  }

  function isNeutralMeal(meal) {
    return Boolean(meal.is_neutral || meal.creator_member_id === null);
  }

  function renderStars(score) {
    if (!Number.isFinite(score)) return '';
    return Array.from({length: 5}, (_, index) => {
      const remaining = score - index;
      const state = remaining >= 1 ? '' : remaining >= 0.5 ? 'half' : 'empty';
      return `<span class="star ${state}">${icon('star')}${state === 'half' ? `<span class="star-fill">${icon('star')}</span>` : ''}</span>`;
    }).join('');
  }

  // Was muss ich bei dieser Fressung tun? Grundlage für Sortierung und Nav-Badge.
  function mealNeedsMe(meal) {
    if (meal.status === 'waiting') return isNeutralMeal(meal) || meal.creator_member_id === currentMember.id;
    if (meal.status === 'running') {
      return mealParticipants(meal.id).some(participant => participant.member_id === currentMember.id)
        && !memberRating(meal.id, currentMember.id);
    }
    return false;
  }

  function renderPendingCard(meal) {
    const neutral = isNeutralMeal(meal);
    const creator = neutral ? null : memberById(meal.creator_member_id);
    const canStart = neutral || meal.creator_member_id === currentMember.id;
    const fromRotation = Boolean(rotationEntryForMeal(meal.id));
    const selectedParticipants = mealParticipants(meal.id);
    const selected = selectedParticipants.some(participant => participant.member_id === currentMember.id);
    const hasRated = Boolean(memberRating(meal.id, currentMember.id));
    const ratedCount = selectedParticipants.filter(participant => memberRating(meal.id, participant.member_id)).length;
    let action = '';
    let state = '';
    if (meal.status === 'waiting') {
      const phoneHref = telHref(contactFor(meal)?.phone);
      const call = phoneHref ? `<a class="secondary call-link" href="${escapeHtml(phoneHref)}" aria-label="${escapeHtml(`${meal.restaurant_name} anrufen`)}">${icon('phone')}Anrufen</a>` : '';
      action = call + (canStart
        ? `<button class="start-btn" data-action="start" data-id="${escapeHtml(meal.id)}">${icon('arrow')}Fressung starten</button>${fromRotation ? '' : `<button class="ghost subtle" data-action="cancel-meal" data-id="${escapeHtml(meal.id)}">Abbrechen</button>`}`
        : '');
      state = canStart
        ? (fromRotation ? `Du organisierst und startest, sobald ihr da seid (mind. ${minAttendance()})` : 'Du startest, sobald ihr da seid')
        : `${neutral ? 'Jemand' : escapeHtml(creator.display_name)} ${fromRotation ? 'organisiert und startet' : 'startet'} die Fressung`;
    } else if (selected && !hasRated) {
      action = `<button class="rate-btn" data-action="rate" data-id="${escapeHtml(meal.id)}">${icon('star')}Jetzt bewerten</button>`;
      state = `${ratedCount} von ${selectedParticipants.length} Bewertungen`;
    } else {
      state = selected
        ? `${icon('check')}Du hast bewertet · ${ratedCount} von ${selectedParticipants.length} Bewertungen`
        : `Du warst nicht dabei · ${ratedCount} von ${selectedParticipants.length} bewertet`;
    }
    const place = meal.place ? escapeHtml(meal.place) : 'Ort nicht angegeben';
    const note = meal.note ? `<p class="pending-note">${escapeHtml(meal.note)}</p>` : '';
    const needsMe = mealNeedsMe(meal);
    return `<article class="pending ${meal.status === 'running' ? 'started' : 'waiting'}${needsMe ? ' needs-me' : ''}" data-card-action="details" data-id="${escapeHtml(meal.id)}">
      <div class="pending-top"><div>${cardTitle(meal)}<p class="meta">${place} · ${neutral ? 'neutrale Fressung' : `von ${escapeHtml(creator.display_name)}${fromRotation ? ' · gezogen' : ''}`}</p></div>${mealStatus(meal)}</div>
      ${note}
      ${meal.status === 'running' ? renderProgress(selectedParticipants.map(participant => participant.member_id), ratedCount, selectedParticipants.length) : ''}
      <div class="pending-foot"><span class="small pending-state-text">${state}</span>${action ? `<div class="pending-actions">${action}</div>` : ''}</div>
    </article>`;
  }

  function scoreBadge(score) {
    return score === null
      ? '<span class="score-badge is-empty" title="Kein Restaurant-Score">—</span>'
      : `<span class="score-badge" role="img" aria-label="${formatScore(score)} von 5 Sternen">${icon('star')}${formatScore(score)}</span>`;
  }

  function renderMealRow(meal) {
    const creator = isNeutralMeal(meal) ? null : memberById(meal.creator_member_id);
    const score = mealScore(meal);
    return `<article class="meal" data-card-action="details" data-id="${escapeHtml(meal.id)}">
      <div>${cardTitle(meal)}<p class="meta">${escapeHtml(meal.place || 'Ort nicht angegeben')} · ${creator ? `von ${escapeHtml(creator.display_name)}` : 'neutral'} · ${escapeHtml(relativeTime(meal.completed_at || meal.created_at))}</p></div>
      ${scoreBadge(score)}
    </article>`;
  }

  function renderHistoryCard(meal) {
    const creator = isNeutralMeal(meal) ? null : memberById(meal.creator_member_id);
    const score = mealScore(meal);
    const count = mealRatings(meal.id).length;
    const photoCount = mealRatings(meal.id).filter(review => review.photo_path).length;
    return `<article class="card history-card" data-card-action="details" data-id="${escapeHtml(meal.id)}">
      <div class="history-card-top"><div>${cardTitle(meal, 'h2')}<p class="meta">${escapeHtml(formatDate(meal.completed_at || meal.created_at))} · ${escapeHtml(meal.place || 'Ort nicht angegeben')}</p></div>${scoreBadge(score)}</div>
      ${meal.note ? `<p class="history-note">${escapeHtml(meal.note)}</p>` : ''}
      <div class="history-card-foot">${avatarStack(mealParticipants(meal.id).map(participant => participant.member_id))}<span class="small">${count} ${count === 1 ? 'Bewertung' : 'Bewertungen'}${photoCount ? ` · ${photoCount} ${photoCount === 1 ? 'Foto' : 'Fotos'}` : ''} · ${creator ? `von ${escapeHtml(creator.display_name)}` : 'neutral'}</span>${score === null ? '<span class="small">Kein Restaurant-Score</span>' : ''}</div>
    </article>`;
  }

  // Aktivität als Ereignisse (vorgeschlagen, gestartet, bewertet, abgeschlossen), neueste zuerst.
  function activityEvents() {
    const events = [];
    meals.forEach(meal => {
      const creator = isNeutralMeal(meal) ? null : memberById(meal.creator_member_id);
      const name = `<b>${escapeHtml(meal.restaurant_name)}</b>`;
      events.push({meal, at: meal.created_at, member: creator, text: creator ? `<b>${escapeHtml(creator.display_name)}</b> hat ${name} vorgeschlagen` : `${name} wurde als neutrale Fressung angelegt`});
      if (meal.started_at && meal.status !== 'waiting') events.push({meal, at: meal.started_at, member: null, mark: 'start', text: `${name} ist gestartet. Bewertung läuft`});
      if (meal.status === 'completed' && meal.completed_at) {
        const score = mealScore(meal);
        events.push({meal, at: meal.completed_at, member: null, mark: 'done', text: `${name} ist abgeschlossen${score === null ? '' : ` · ${formatScore(score)} ★`}`});
      }
    });
    ratings.forEach(rating => {
      const meal = mealById(rating.meal_id);
      if (!meal || !rating.rated_at) return;
      const member = memberById(rating.member_id);
      events.push({meal, at: rating.rated_at, member, text: `<b>${escapeHtml(member.display_name)}</b>${member.is_guest ? ' (Gast)' : ''} hat ${escapeHtml(meal.restaurant_name)} bewertet`});
    });
    return events
      .filter(event => !Number.isNaN(new Date(event.at).getTime()))
      .sort((left, right) => new Date(right.at) - new Date(left.at));
  }

  function renderActivity(event) {
    const mark = event.member
      ? memberAvatar(event.member, 'avatar avatar-sm')
      : `<span class="neutral-mark ${event.mark ? `is-${event.mark}` : ''}" aria-hidden="true">${icon(event.mark === 'done' ? 'check' : event.mark === 'start' ? 'arrow' : 'plus')}</span>`;
    const target = event.meal.status === 'completed' ? 'Ergebnisse' : 'Details';
    return `<button type="button" class="activity-item" data-action="open-meal" data-id="${escapeHtml(event.meal.id)}" aria-label="${escapeHtml(`${event.text.replace(/<[^>]+>/g, '')}, ${relativeTime(event.at)}. ${target} öffnen`)}">${mark}<span class="activity-text">${event.text}<span class="activity-time">${escapeHtml(relativeTime(event.at))}</span></span>${icon('chevron')}</button>`;
  }

  function updateNavBadges() {
    const mine = meals.filter(mealNeedsMe).length + rotationTodoCount();
    $$('[data-view="dashboard"]').forEach(button => {
      let badge = button.querySelector('.nav-badge');
      if (!mine) {
        badge?.remove();
        button.removeAttribute('aria-description');
        return;
      }
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'nav-badge';
        badge.setAttribute('aria-hidden', 'true');
        button.append(badge);
      }
      badge.textContent = String(mine);
      button.setAttribute('aria-description', `${mine} ${mine === 1 ? 'Sache wartet' : 'Sachen warten'} auf dich`);
    });
  }

  function renderDashboard() {
    const order = meal => (mealNeedsMe(meal) ? 0 : 2) + (meal.status === 'running' ? 0 : 1);
    const heroMealId = heroTurn()?.meal.id;
    const pending = meals.filter(meal => meal.status !== 'completed' && meal.id !== heroMealId)
      .sort((left, right) => order(left) - order(right) || new Date(right.created_at) - new Date(left.created_at));
    // Ohne offene Fressung zeigt der Reiter nur die Rotation (Vorschläge sammeln oder ziehen).
    $('#pendingWrap').hidden = !pending.length;
    $('#pendingTitle').textContent = heroMealId ? 'Weitere offene Fressungen' : 'Ausstehende Fressungen';
    $('#pendingList').innerHTML = pending.map(renderPendingCard).join('');
    $('#pendingSummary').textContent = `${pending.length} offen`;
  }

  function renderHistory() {
    const completed = meals.filter(meal => meal.status === 'completed')
      .slice()
      .sort((a, b) => new Date(b.completed_at || b.created_at) - new Date(a.completed_at || a.created_at));
    $('#history .history-grid').innerHTML = completed.length
      ? completed.map(renderHistoryCard).join('')
      : '<div class="empty-state">Noch keine abgeschlossenen Fressungen. Sobald alle Teilnehmenden bewertet haben, erscheint die Fressung hier.</div>';
    const activity = activityEvents().slice(0, 6);
    $('#activityList').innerHTML = activity.length ? activity.map(renderActivity).join('') : '<div class="empty-state">Noch keine Aktivität vorhanden.</div>';
  }

  // ---- Karte der besuchten Restaurants ----
  function validCoordinates(latitude, longitude) {
    if (latitude === null || latitude === undefined || latitude === '' || longitude === null || longitude === undefined || longitude === '') return null;
    const lat = Number(latitude);
    const lon = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || (lat === 0 && lon === 0)) return null;
    return {lat, lon};
  }

  // Koordinaten aus gespeicherten Kartenlinks lesen (OSM aus der Restaurantsuche, sonst Google Maps o. Ä.).
  function coordinatesFromMapsUrl(value) {
    const href = validMapsUrl(value);
    if (!href) return null;
    const url = new URL(href);
    const number = '(-?\\d{1,3}(?:\\.\\d+)?)';
    const fromOsm = validCoordinates(url.searchParams.get('mlat'), url.searchParams.get('mlon'));
    if (fromOsm) return fromOsm;
    const decoded = decodeURIComponent(href);
    const patterns = [
      new RegExp(`!3d${number}!4d${number}`),
      new RegExp(`[#&]map=\\d+(?:\\.\\d+)?/${number}/${number}`),
      new RegExp(`/@${number},${number}`)
    ];
    for (const pattern of patterns) {
      const match = decoded.match(pattern);
      const coordinates = match && validCoordinates(match[1], match[2]);
      if (coordinates) return coordinates;
    }
    for (const key of ['q', 'query', 'll', 'center', 'destination']) {
      const match = (url.searchParams.get(key) || '').match(new RegExp(`^\\s*${number}\\s*,\\s*${number}\\s*$`));
      const coordinates = match && validCoordinates(match[1], match[2]);
      if (coordinates) return coordinates;
    }
    return null;
  }

  function locationCache() {
    if (mealLocationCache) return mealLocationCache;
    try {
      const stored = JSON.parse(localStorage.getItem(MEAL_LOCATION_STORAGE_KEY) || '{}');
      mealLocationCache = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
    } catch {
      mealLocationCache = {};
    }
    return mealLocationCache;
  }

  function storeMealLocation(mealId, entry) {
    const cache = locationCache();
    cache[mealId] = entry;
    try {
      localStorage.setItem(MEAL_LOCATION_STORAGE_KEY, JSON.stringify(cache));
    } catch {
      return;
    }
  }

  function mealLocation(meal) {
    return validCoordinates(meal.latitude, meal.longitude)
      || coordinatesFromMapsUrl(meal.maps_url)
      || validCoordinates(locationCache()[meal.id]?.lat, locationCache()[meal.id]?.lon);
  }

  function scoreTier(score) {
    return score === null ? 'none' : SCORE_TIERS.find(tier => score >= tier.min).key;
  }

  function completedMeals() {
    return meals.filter(meal => meal.status === 'completed')
      .sort((a, b) => new Date(b.completed_at || b.created_at) - new Date(a.completed_at || a.created_at));
  }

  // Mehrere Besuche im selben Restaurant teilen sich einen Pin.
  function mapPlaces() {
    const places = new Map();
    const missing = [];
    completedMeals().forEach(meal => {
      const location = mealLocation(meal);
      if (!location) {
        missing.push(meal);
        return;
      }
      const key = `${location.lat.toFixed(4)},${location.lon.toFixed(4)}`;
      if (!places.has(key)) places.set(key, {key, location, meals: []});
      places.get(key).meals.push(meal);
    });
    return {places: [...places.values()].map(place => {
      const scores = place.meals.map(mealScore).filter(score => score !== null);
      return {...place, score: scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null};
    }), missing};
  }

  function geocodePending(meal) {
    if (mealLocation(meal)) return false;
    const missedAt = Number(locationCache()[meal.id]?.missedAt) || 0;
    return Date.now() - missedAt > GEOCODE_RETRY_AFTER;
  }

  function renderMapView() {
    if (!$('#map')) return;
    const {places, missing} = mapPlaces();
    const visits = places.reduce((sum, place) => sum + place.meals.length, 0);
    $('#mapSummary').textContent = `${places.length} ${places.length === 1 ? 'Restaurant' : 'Restaurants'}`;
    $('#mapSummary').hidden = !places.length;
    const searching = geocodeRunning && missing.some(geocodePending);
    $('#mapStatus').textContent = !completedMeals().length
      ? 'Noch keine abgeschlossenen Fressungen. Sobald die erste fertig bewertet ist, erscheint hier ihr Pin.'
      : searching
        ? `Suche Standorte für ${missing.length} ${missing.length === 1 ? 'Fressung' : 'Fressungen'} …`
        : `${visits} ${visits === 1 ? 'Fressung' : 'Fressungen'} auf der Karte. Tippe auf einen Pin.`;
    const missingWrap = $('#mapMissing');
    missingWrap.hidden = !missing.length || searching;
    if (!missingWrap.hidden) {
      $('#mapMissingList').innerHTML = missing.map(renderMealRow).join('');
      $('#mapMissingCount').textContent = String(missing.length);
    }
    if (restaurantMap) renderMapMarkers(places);
  }

  function loadLeaflet() {
    if (window.L?.map) return Promise.resolve(window.L);
    if (leafletPromise) return leafletPromise;
    leafletPromise = new Promise((resolve, reject) => {
      if (!document.querySelector('link[data-leaflet]')) {
        const stylesheet = document.createElement('link');
        stylesheet.rel = 'stylesheet';
        stylesheet.href = LEAFLET_CSS.url;
        stylesheet.integrity = LEAFLET_CSS.integrity;
        stylesheet.crossOrigin = 'anonymous';
        stylesheet.dataset.leaflet = 'true';
        // Vor styles.css einfügen, damit unsere Anpassungen gewinnen.
        document.head.insertBefore(stylesheet, document.querySelector('link[rel="stylesheet"]'));
      }
      const script = document.createElement('script');
      script.src = LEAFLET_JS.url;
      script.integrity = LEAFLET_JS.integrity;
      script.crossOrigin = 'anonymous';
      script.onload = () => (window.L?.map ? resolve(window.L) : reject(new Error('Leaflet fehlt.')));
      script.onerror = () => {
        script.remove();
        leafletPromise = null;
        reject(new Error('Die Kartenbibliothek konnte nicht geladen werden.'));
      };
      document.head.append(script);
    });
    return leafletPromise;
  }

  function mapPinIcon(L, place) {
    const label = place.score === null ? '–' : formatScore(place.score);
    const count = place.meals.length > 1 ? `<span class="map-pin-count">${place.meals.length}×</span>` : '';
    return L.divIcon({
      className: 'map-pin-wrap',
      html: `<span class="map-pin is-${scoreTier(place.score)}"><b>${escapeHtml(label)}</b></span>${count}`,
      iconSize: [44, 52],
      iconAnchor: [22, 48],
      popupAnchor: [0, -44]
    });
  }

  function mapPopup(place) {
    const first = place.meals[0];
    const node = document.createElement('div');
    node.className = 'map-popup';
    node.innerHTML = `<strong class="map-popup-title">${escapeHtml(first.restaurant_name)}</strong>
      ${first.place ? `<span class="map-popup-place">${escapeHtml(first.place)}</span>` : ''}
      <div class="map-popup-visits">${place.meals.map(meal => {
        const count = mealRatings(meal.id).length;
        return `<button type="button" class="map-popup-visit" data-meal-id="${escapeHtml(meal.id)}" aria-label="${escapeHtml(`${meal.restaurant_name} vom ${formatDate(meal.completed_at || meal.created_at)} öffnen`)}">
          <span class="map-popup-visit-text"><b>${escapeHtml(formatDate(meal.completed_at || meal.created_at))}</b><span>${count} ${count === 1 ? 'Bewertung' : 'Bewertungen'}</span></span>${scoreBadge(mealScore(meal))}${icon('chevron')}</button>`;
      }).join('')}</div>`;
    node.addEventListener('click', event => {
      const button = event.target.closest('[data-meal-id]');
      const meal = button && mealById(button.dataset.mealId);
      if (!meal) return;
      restaurantMap?.closePopup();
      renderDetails(meal);
    });
    return node;
  }

  function renderMapMarkers(places = mapPlaces().places) {
    const L = window.L;
    if (!restaurantMap || !L) return;
    const openKey = mapMarkerLayer.getLayers().find(marker => marker.isPopupOpen())?.options.placeKey;
    mapMarkerLayer.clearLayers();
    places.forEach(place => {
      const score = place.score === null ? 'ohne Score' : `${formatScore(place.score)} von 5 Sternen`;
      const marker = L.marker([place.location.lat, place.location.lon], {
        icon: mapPinIcon(L, place),
        title: `${place.meals[0].restaurant_name}, ${score}`,
        alt: `${place.meals[0].restaurant_name}, ${score}`,
        riseOnHover: true,
        placeKey: place.key,
        zIndexOffset: Math.round((place.score ?? 0) * 100)
      });
      const popupWidth = Math.max(180, Math.min(300, restaurantMap.getSize().x - 112));
      marker.bindPopup(() => mapPopup(place), {maxWidth: popupWidth, minWidth: Math.min(220, popupWidth), autoPanPaddingTopLeft: [60, 16], autoPanPaddingBottomRight: [16, 16], closeButton: true});
      marker.addTo(mapMarkerLayer);
      if (place.key === openKey) marker.openPopup();
    });
    // Auf alle Pins zoomen, auch wenn die Suche weitere findet. Hat jemand die Karte selbst bewegt, bleibt die Ansicht.
    if (places.length > mapFittedPlaces && !mapMovedByUser) {
      const bounds = L.latLngBounds(places.map(place => [place.location.lat, place.location.lon]));
      mapFitting = true;
      restaurantMap.fitBounds(bounds, {padding: [48, 48], maxZoom: 15, animate: false});
      mapFitting = false;
      mapFittedPlaces = places.length;
    }
    places.forEach(place => place.meals.forEach(persistMealLocation));
  }

  // Standort in der Datenbank nachtragen, damit andere Geräte nicht erneut suchen müssen (nur leere Felder).
  async function persistMealLocation(meal) {
    if (!locationColumnsAvailable || !locationRpcAvailable || persistedLocationIds.has(meal.id)) return;
    if (validCoordinates(meal.latitude, meal.longitude)) return;
    const location = mealLocation(meal);
    if (!location) return;
    persistedLocationIds.add(meal.id);
    const {error} = await supabase.rpc('set_meal_location', {
      p_meal_id: meal.id, p_member_id: currentMember.id, p_latitude: location.lat, p_longitude: location.lon
    });
    if (error) {
      if (/set_meal_location|function|PGRST202/i.test(`${error.code || ''} ${error.message || ''}`)) locationRpcAvailable = false;
      return;
    }
    meal.latitude = location.lat;
    meal.longitude = location.lon;
  }

  async function geocodeMeal(meal, knownPlaces) {
    const searchUrl = new URL(NOMINATIM_URL);
    const place = String(meal.place || '').trim();
    if (place) {
      searchUrl.searchParams.set('q', `${meal.restaurant_name}, ${place}`);
    } else if (knownPlaces.length) {
      // Ohne Ort nur in der Gegend suchen, in der ihr sonst unterwegs seid.
      const lats = knownPlaces.map(entry => entry.location.lat);
      const lons = knownPlaces.map(entry => entry.location.lon);
      searchUrl.searchParams.set('q', meal.restaurant_name);
      searchUrl.searchParams.set('viewbox', [Math.min(...lons) - 0.2, Math.max(...lats) + 0.2, Math.max(...lons) + 0.2, Math.min(...lats) - 0.2].join(','));
      searchUrl.searchParams.set('bounded', '1');
    } else {
      return null;
    }
    searchUrl.searchParams.set('format', 'jsonv2');
    searchUrl.searchParams.set('limit', '1');
    searchUrl.searchParams.set('accept-language', 'de');
    const response = await requestNominatim(searchUrl);
    if (response.status === 429 || response.status === 503) {
      storeNominatimCooldownEnd(Date.now() + 60_000);
      throw new Error('rate-limited');
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const results = await response.json();
    return Array.isArray(results) && results[0] ? validCoordinates(results[0].lat, results[0].lon) : null;
  }

  // Ältere Fressungen ohne Kartenlink: Standort über OpenStreetMap suchen (höchstens 1 Anfrage pro Sekunde).
  async function geocodeMissingMeals() {
    if (geocodeRunning) return;
    geocodeRunning = true;
    renderMapView();
    try {
      while (currentViewId === 'map' && geocodeAttempts < GEOCODE_SESSION_LIMIT && Date.now() >= nominatimCooldownEnd()) {
        const meal = completedMeals().find(geocodePending);
        if (!meal) break;
        geocodeAttempts += 1;
        const location = await geocodeMeal(meal, mapPlaces().places);
        storeMealLocation(meal.id, location ? {...location} : {missedAt: Date.now()});
        renderMapView();
      }
    } catch {
      // Suche später erneut; die Karte zeigt bis dahin, was sie hat.
    } finally {
      geocodeRunning = false;
      renderMapView();
    }
  }

  async function showMap() {
    const container = $('#restaurantMap');
    let L;
    try {
      if (!restaurantMap) container.classList.add('is-loading');
      L = await loadLeaflet();
    } catch (error) {
      container.classList.remove('is-loading');
      $('#mapStatus').textContent = `${error.message} Prüfe die Verbindung und öffne die Karte erneut.`;
      return;
    }
    container.classList.remove('is-loading');
    if (currentViewId !== 'map') return;
    if (!restaurantMap) {
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      restaurantMap = L.map(container, {zoomSnap: 0.5, tapTolerance: 20, worldCopyJump: true, fadeAnimation: !calm, zoomAnimation: !calm, markerZoomAnimation: !calm})
        .setView([photonSuggestionCenter.lat, photonSuggestionCenter.lon], 11);
      restaurantMap.on('dragstart', () => { mapMovedByUser = true; });
      restaurantMap.on('zoomstart', () => { if (!mapFitting) mapMovedByUser = true; });
      restaurantMap.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a>');
      L.tileLayer(MAP_TILE_URL, {maxZoom: 19, attribution: MAP_ATTRIBUTION}).addTo(restaurantMap);
      mapMarkerLayer = L.layerGroup().addTo(restaurantMap);
    }
    restaurantMap.invalidateSize({pan: false});
    renderMapView();
    void geocodeMissingMeals();
  }

  // ---- Kontaktdaten: „Jetzt anrufen“, Website, Öffnungszeiten ----
  // Gespeichert pro Restaurant („Name|Ort“), damit Vorschlag, Merkliste und Fressung dieselben Daten teilen.
  function normalizeContactPart(value) {
    return String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de-DE');
  }

  function contactKey(item) {
    return `${normalizeContactPart(item.restaurant_name)}|${normalizeContactPart(item.place)}`.slice(0, 500);
  }

  function localContacts() {
    if (localContactCache) return localContactCache;
    try {
      const stored = JSON.parse(localStorage.getItem(CONTACT_STORAGE_KEY) || '{}');
      localContactCache = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
    } catch {
      localContactCache = {};
    }
    return localContactCache;
  }

  function storeLocalContact(key, entry) {
    const cache = localContacts();
    cache[key] = entry;
    try {
      localStorage.setItem(CONTACT_STORAGE_KEY, JSON.stringify(cache));
    } catch {
      return;
    }
  }

  function contactFor(item) {
    const key = contactKey(item);
    return restaurantContacts.get(key) || localContacts()[key] || null;
  }

  function telHref(phone) {
    const digits = String(phone || '').replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
    return digits.replace(/\D/g, '').length >= 3 ? `tel:${digits}` : null;
  }

  function normalizeWebsite(value) {
    const text = String(value || '').trim();
    if (!text) return null;
    return validMapsUrl(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  }

  function websiteLabel(href) {
    try {
      const url = new URL(href);
      return url.hostname.replace(/^www\./, '') + (url.pathname.length > 1 ? url.pathname.replace(/\/$/, '') : '');
    } catch {
      return href;
    }
  }

  // OSM-Öffnungszeiten („Mo-Fr 12:00-22:00; Su off“) lesbar auf Deutsch, eine Zeile pro Regel.
  function openingHoursLines(value) {
    const days = {Mo: 'Mo', Tu: 'Di', We: 'Mi', Th: 'Do', Fr: 'Fr', Sa: 'Sa', Su: 'So', PH: 'Feiertage'};
    return String(value || '').split(/[;\n]/).map(part => part.trim()).filter(Boolean).map(part => part
      .replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, day => days[day])
      .replace(/\b(off|closed)\b/gi, 'geschlossen')
      .replace(/^24\/7$/, 'Rund um die Uhr')
      .replace(/(\d)-(\d)/g, '$1–$2')
      .replace(/([A-Za-zäöü])-([A-Za-zäöü])/g, '$1–$2')
      .replace(/,(?=\S)/g, ', '));
  }

  function contactLocation(item) {
    const direct = validCoordinates(item.latitude, item.longitude) || coordinatesFromMapsUrl(item.maps_url);
    if (direct) return direct;
    const key = contactKey(item);
    for (const meal of meals) {
      if (contactKey(meal) !== key) continue;
      const location = mealLocation(meal);
      if (location) return location;
    }
    return null;
  }

  function contactNeedsLookup(item) {
    const contact = contactFor(item);
    if (!contact) return true;
    if (contact.phone || contact.website || contact.opening_hours) return false;
    return Date.now() - (Date.parse(contact.updated_at) || 0) > CONTACT_RETRY_AFTER;
  }

  function simplifyName(value) {
    return String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function nameMatchScore(wanted, candidate) {
    const a = simplifyName(wanted);
    const b = simplifyName(candidate);
    if (!a || !b) return 0;
    if (a === b) return 3;
    if (a.replace(/ /g, '').includes(b.replace(/ /g, '')) || b.replace(/ /g, '').includes(a.replace(/ /g, ''))) return 2;
    const words = new Set(a.split(' ').filter(word => word.length >= 4 && !['restaurant', 'ristorante', 'gasthaus', 'cafe', 'bistro', 'pizzeria', 'trattoria', 'imbiss', 'kitchen', 'haus'].includes(word)));
    return b.split(' ').some(word => words.has(word)) ? 1 : 0;
  }

  function distanceMeters(a, b) {
    const rad = Math.PI / 180;
    const x = (b.lon - a.lon) * rad * Math.cos((a.lat + b.lat) / 2 * rad);
    const y = (b.lat - a.lat) * rad;
    return Math.sqrt(x * x + y * y) * 6371000;
  }

  function contactFromTags(tags = {}) {
    const first = value => String(value || '').split(';')[0].trim() || null;
    const phone = first(tags.phone || tags['contact:phone'] || tags['contact:mobile'] || tags.mobile);
    return {
      phone: phone && telHref(phone) ? phone.slice(0, 40) : null,
      website: normalizeWebsite(first(tags.website || tags['contact:website'] || tags.url))?.slice(0, 500) || null,
      opening_hours: String(tags.opening_hours || '').trim().slice(0, 500) || null
    };
  }

  const FOOD_AMENITIES = new Set(['restaurant', 'cafe', 'bar', 'pub', 'fast_food', 'biergarten', 'food_court', 'ice_cream']);

  // Passendes OSM-Objekt rund um den Standort: Name muss passen; ohne Namenstreffer nur ein
  // einzelnes Lokal direkt am Punkt (≤ 25 m), damit keine fremde Nummer angezeigt wird.
  async function lookupOverpassContact(name, location) {
    const query = `[out:json][timeout:15];nwr(around:${OVERPASS_RADIUS_METERS},${location.lat.toFixed(6)},${location.lon.toFixed(6)})[name];out tags center 60;`;
    const response = await fetch(OVERPASS_URL, {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'},
      body: `data=${encodeURIComponent(query)}`
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    const candidates = (Array.isArray(payload?.elements) ? payload.elements : []).map(element => {
      const point = validCoordinates(element.lat ?? element.center?.lat, element.lon ?? element.center?.lon);
      return {
        element,
        score: nameMatchScore(name, element.tags?.name) || nameMatchScore(name, element.tags?.brand),
        distance: point ? distanceMeters(location, point) : OVERPASS_RADIUS_METERS,
        food: FOOD_AMENITIES.has(element.tags?.amenity) || Boolean(element.tags?.cuisine)
      };
    });
    const named = candidates.filter(entry => entry.score > 0)
      .sort((a, b) => b.score - a.score || Number(b.food) - Number(a.food) || a.distance - b.distance);
    let match = named[0];
    if (!match) {
      const near = candidates.filter(entry => entry.food && entry.distance <= 25);
      if (near.length === 1) match = near[0];
    }
    if (!match) return {phone: null, website: null, opening_hours: null, osm_ref: null};
    return {...contactFromTags(match.element.tags), osm_ref: `${match.element.type}/${match.element.id}`};
  }

  // Ohne Standort: einmal Nominatim nach „Name, Ort“ fragen; extratags enthalten Telefon & Co.
  async function lookupNominatimContact(item) {
    const place = String(item.place || '').trim();
    if (!place) return {phone: null, website: null, opening_hours: null, osm_ref: null};
    const searchUrl = new URL(NOMINATIM_URL);
    searchUrl.searchParams.set('q', `${item.restaurant_name}, ${place}`);
    searchUrl.searchParams.set('format', 'jsonv2');
    searchUrl.searchParams.set('limit', '1');
    searchUrl.searchParams.set('extratags', '1');
    searchUrl.searchParams.set('accept-language', 'de');
    const response = await requestNominatim(searchUrl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const results = await response.json();
    const result = Array.isArray(results) ? results[0] : null;
    if (!result || !nameMatchScore(item.restaurant_name, result.name)) return {phone: null, website: null, opening_hours: null, osm_ref: null};
    const type = ['node', 'way', 'relation'].includes(result.osm_type) ? result.osm_type : null;
    return {...contactFromTags(result.extratags || {}), osm_ref: type && /^\d+$/.test(String(result.osm_id)) ? `${type}/${result.osm_id}` : null};
  }

  async function saveContact(key, contact) {
    const entry = {
      place_key: key,
      phone: contact.phone || null,
      website: contact.website || null,
      opening_hours: contact.opening_hours || null,
      osm_ref: contact.osm_ref || null,
      updated_at: new Date().toISOString()
    };
    if (contactsTableAvailable) {
      const {error} = await supabase.rpc('set_restaurant_contact', {
        p_member_id: currentMember.id, p_place_key: key, p_phone: entry.phone, p_website: entry.website,
        p_opening_hours: entry.opening_hours, p_osm_ref: entry.osm_ref
      });
      if (!error) {
        restaurantContacts.set(key, entry);
        return;
      }
      if (!/PGRST202|42P01|PGRST205|set_restaurant_contact|restaurant_contacts/i.test(`${error.code || ''} ${error.message || ''}`)) {
        throw new Error(databaseErrorMessage('Kontaktdaten konnten nicht gespeichert werden', error));
      }
      contactsTableAvailable = false;
    }
    storeLocalContact(key, entry);
  }

  function ensureContact(item) {
    if (!item || !contactNeedsLookup(item)) return;
    const key = contactKey(item);
    if (contactLookups.has(key)) return;
    const location = contactLocation(item);
    const lookup = (async () => {
      refreshContactBlocks(key);
      try {
        const found = location ? await lookupOverpassContact(item.restaurant_name, location) : await lookupNominatimContact(item);
        await saveContact(key, found);
      } catch {
        // Netzfehler/Überlastung: beim nächsten Öffnen erneut versuchen.
        contactLookups.set(key, 'failed');
        refreshContactBlocks(key);
        return;
      }
      contactLookups.delete(key);
      refreshContactBlocks(key);
      renderDashboard();
      renderNextMeal();
    })();
    contactLookups.set(key, lookup);
  }

  function renderContactBlock(item, {prominent = false} = {}) {
    const key = contactKey(item);
    const contact = contactFor(item);
    const phoneHref = telHref(contact?.phone);
    const website = normalizeWebsite(contact?.website);
    const hours = openingHoursLines(contact?.opening_hours);
    const lookup = contactLookups.get(key);
    const searching = lookup && lookup !== 'failed';
    const rows = [];
    if (phoneHref && !prominent) rows.push(`<div class="contact-row">${icon('phone')}<a href="${escapeHtml(phoneHref)}">${escapeHtml(contact.phone)}</a></div>`);
    if (website) rows.push(`<div class="contact-row">${icon('globe')}<a href="${escapeHtml(website)}" target="_blank" rel="noopener noreferrer">${escapeHtml(websiteLabel(website))} ↗</a></div>`);
    if (hours.length) rows.push(`<div class="contact-row contact-hours">${icon('clock')}<span>${hours.map(escapeHtml).join('<br>')}</span></div>`);
    const status = searching
      ? 'Suche Telefonnummer in OpenStreetMap …'
      : !contact && lookup === 'failed'
        ? 'OpenStreetMap ist gerade nicht erreichbar.'
        : contact && !phoneHref && !website && !hours.length
          ? 'Keine Telefonnummer in OpenStreetMap.'
          : !contact ? '' : !phoneHref ? 'Keine Telefonnummer bekannt.' : '';
    const call = phoneHref && prominent
      ? `<a class="call-btn" href="${escapeHtml(phoneHref)}">${icon('phone')}<span>Jetzt anrufen<small>${escapeHtml(contact.phone)}</small></span></a>`
      : '';
    return `<div class="contact-block${prominent ? ' is-prominent' : ''}" data-contact-key="${escapeHtml(key)}" data-contact-prominent="${prominent ? '1' : ''}">
      ${call}${rows.length ? `<div class="contact-rows">${rows.join('')}</div>` : ''}
      ${status ? `<span class="small contact-status" role="status">${escapeHtml(status)}</span>` : ''}
    </div>`;
  }

  function contactItemByKey(key) {
    return meals.find(meal => contactKey(meal) === key)
      || rotationEntries().find(entry => entry.restaurant_name && contactKey(entry) === key)
      || savedRestaurants.find(entry => contactKey(entry) === key)
      || null;
  }

  function refreshContactBlocks(key) {
    const item = contactItemByKey(key);
    if (!item) return;
    $$('.contact-block').filter(block => block.dataset.contactKey === key).forEach(block => {
      block.outerHTML = renderContactBlock(item, {prominent: Boolean(block.dataset.contactProminent)});
    });
  }

  async function cancelMeal(meal) {
    const neutral = isNeutralMeal(meal);
    const question = neutral
      ? `Neutrale Fressung „${meal.restaurant_name}“ wirklich abbrechen? Sie wird gelöscht.`
      : `Fressung „${meal.restaurant_name}“ wirklich abbrechen? Das Restaurant landet wieder auf deiner Merkliste.`;
    if (!window.confirm(question)) return;
    await runAction('cancel_waiting_meal', {p_meal_id: meal.id, p_actor_member_id: currentMember.id},
      neutral ? 'Fressung abgebrochen.' : 'Fressung abgebrochen. Das Restaurant liegt wieder auf deiner Merkliste.',
      'Fressung konnte nicht abgebrochen werden');
  }

  async function runAction(rpcName, args, successMessage, failureMessage) {
    try {
      const {error} = await supabase.rpc(rpcName, args);
      if (error) throw new Error(databaseErrorMessage(failureMessage, error));
      await refreshAndRender();
      if (successMessage) toast(successMessage, {brief: true});
      return true;
    } catch (error) {
      toast(error.message, {error: true});
      return false;
    }
  }

  // ---- Rotation ----
  // Jede Person gibt pro Rotation einen Vorschlag ab (verdeckt, bis alle abgegeben haben).
  // Danach zieht die ziehende Person (Cerell); die gezogene Person organisiert die Fressung.
  // Alle Regeln prüft die Datenbank (Migration 20261210170000_rotation_draw.sql), die App zeigt sie nur an.

  const REPORT_KINDS = {
    no_table: {label: 'Kein Tisch oder Ruhetag', effect: name => `${name} kommt zurück in den Topf und behält den Vorschlag. Es wird neu gezogen.`},
    closed: {label: 'Gibt es nicht mehr', effect: name => `${name} nennt sofort einen Ersatz und bleibt dran.`},
    veto: {label: 'Passt nicht (Veto)', effect: name => `${name} macht einen neuen Vorschlag und bleibt dran.`}
  };
  const ROTATION_POLL_MS = 4000;
  const ROTATION_REVEAL_KEY = 'connoisseure.revealed-draws';

  function isMissingFunction(error) {
    return ['PGRST202', '42883'].includes(error?.code) || /could not find the function|does not exist/i.test(String(error?.message || ''));
  }

  async function fetchRotation(memberId = currentMember?.id) {
    if (!memberId) return;
    const {data, error} = await supabase.rpc('get_rotation', {p_member_id: memberId});
    if (error) {
      if (isMissingFunction(error)) {
        rotationAvailable = false;
        rotationState = null;
        return;
      }
      throw new Error(databaseErrorMessage('Rotation konnte nicht geladen werden', error));
    }
    rotationAvailable = true;
    rotationState = data || null;
  }

  function rotationEntries() {
    return rotationState?.entries || [];
  }

  function myRotationEntry() {
    return rotationEntries().find(entry => entry.member_id === currentMember?.id) || null;
  }

  function rotationEntryForMeal(mealId) {
    return mealId ? rotationEntries().find(entry => entry.meal_id === mealId) || null : null;
  }

  function activeMemberCount() {
    return members.filter(member => member.is_active).length;
  }

  function reportMajority() {
    return Math.floor(activeMemberCount() / 2) + 1;
  }

  function minAttendance() {
    return rotationState?.min_attendance || Math.min(4, Math.max(1, activeMemberCount()));
  }

  // Darf ich gerade einen Vorschlag abgeben? Neu (3a) und als Ersatz (1b/1c) immer.
  // Beim Sammeln beliebig oft ändern, danach nur einmal pro Rotation (goldenes Ticket).
  function canSubmitEntry() {
    const rotation = rotationState?.rotation;
    if (!rotationAvailable || !rotation || rotation.status === 'finished') return false;
    const mine = myRotationEntry();
    if (!mine || mine.state === 'replace') return true;
    return changeIsFree(mine) || canUseTicket(mine);
  }

  // Vor der ersten Ziehung ist der Topf noch leer: Ändern kostet kein Ticket.
  function changeIsFree(entry) {
    return entry?.state === 'pot' && rotationState?.rotation?.status === 'collecting';
  }

  function canUseTicket(entry) {
    return entry?.state === 'pot' && !entry.ticket_used && rotationState?.rotation?.status === 'running';
  }

  // Solange das Ticket gilt, steht statt einer Erklärung der Ticket-Knopf da; die Regel nennt der Hinweis danach.
  const TICKET_BUTTON = '<button class="ticket-btn" data-action="rotation-submit">Ändern</button>';

  function ticketNote(entry) {
    if (entry.ticket_used) return 'Goldenes Ticket eingelöst. Dein Vorschlag bleibt fix, bis du dran bist.';
    return '';
  }

  function currentTurn() {
    return rotationEntries().find(entry => entry.state === 'drawn' || entry.state === 'replace') || null;
  }

  // Ziehen dürfen nur die Ziehenden (members.can_draw), ohne dass andere dabei sein müssen.
  function rotationDrawers() {
    return rotationState?.drawers || [];
  }

  function canDrawRotation() {
    return Boolean(currentMember) && rotationDrawers().includes(currentMember.id);
  }

  function rotationTodoCount() {
    const rotation = rotationState?.rotation;
    if (!rotation || !currentMember || rotation.status === 'finished') return 0;
    const mine = myRotationEntry();
    return (!mine ? 1 : 0)
      + (mine?.state === 'replace' ? 1 : 0)
      + (rotationState.reports || []).filter(report => !report.votes.some(vote => vote.member_id === currentMember.id)).length;
  }

  function restaurantKey(name) {
    return String(name || '').trim().replace(/\s+/g, ' ').toLowerCase();
  }

  function memberName(id) {
    return memberById(id)?.display_name || 'Jemand';
  }

  function memberChips(ids, {done = () => false, doneLabel = ''} = {}) {
    return `<ul class="member-chips">${ids.map(id => {
      const member = memberById(id);
      if (!member) return '';
      const isDone = done(id);
      return `<li class="member-chip${isDone ? ' is-done' : ''}">${memberAvatar(member, 'avatar avatar-sm')}<span>${escapeHtml(member.display_name)}</span>${isDone && doneLabel ? `<span class="small" role="img" aria-label="${doneLabel}">${icon('check')}</span>` : ''}</li>`;
    }).join('')}</ul>`;
  }

  function restaurantLine(entry) {
    const link = validMapsUrl(entry.maps_url);
    return `${escapeHtml(entry.place || 'Ort nicht angegeben')}${link ? ` · <a class="maps-link" href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">Karte ↗</a>` : ''}`;
  }

  function deadlineOverdue(rotation) {
    return Boolean(rotation.submit_until) && Date.now() >= new Date(rotation.submit_until).getTime();
  }

  function renderCollecting(rotation) {
    const active = members.filter(member => member.is_active);
    const submitted = new Set(rotationEntries().map(entry => entry.member_id));
    const missing = active.filter(member => !submitted.has(member.id));
    const overdue = deadlineOverdue(rotation);
    const deadline = `<div class="rotation-deadline${overdue ? ' is-overdue' : ''}"><p>${rotation.submit_until
      ? overdue
        ? `<b>Frist abgelaufen</b> (${escapeHtml(formatDeadline(rotation.submit_until))}). Es fehlen noch: ${missing.map(member => escapeHtml(member.display_name)).join(', ')}.`
        : `<b>Vorschläge bis ${escapeHtml(formatDeadline(rotation.submit_until))}</b>`
      : 'Noch keine Frist für die Vorschläge.'}</p><button class="link" data-action="rotation-deadline">${rotation.submit_until ? 'Frist ändern' : 'Frist festlegen'}</button></div>`;
    return `${deadline}${memberChips(active.map(member => member.id), {done: id => submitted.has(id), doneLabel: 'abgegeben'})}`;
  }

  // ---- Hero-Karten aller Phasen: Kopfzeile, Titel, Inhalt, Buttons. Mit `flip` dreht sich die Karte auf Tipp um. ----
  function renderHeroCard({classes = '', attributes = '', top, title, body = '', progress = '', actions = '', flip = null}) {
    const flipped = Boolean(flip) && flippedHeroKey === flip.key;
    const flipKey = flip ? escapeHtml(flip.key) : '';
    // Der sichtbare Titel gehört in den Namen des Knopfs, sonst hören Screenreader nur „… zeigen“.
    const heading = flip
      ? `<button type="button" class="card-title" data-action="flip-hero" data-flip-key="${flipKey}" aria-label="${title}${/[.?!]$/.test(title) ? ' ' : ': '}${flip.hint}">${title}</button>`
      : title;
    const front = `<article class="next-meal${classes ? ` ${classes}` : ''}"${attributes}${flip ? ` data-card-action="flip-hero" data-flip-key="${flipKey}"${flipped ? ' inert' : ''}` : ''}>
      <div class="next-meal-top">${top}</div>
      <h2 class="next-meal-title">${heading}</h2>
      ${body}
      ${progress || actions ? `<div class="next-meal-foot">${progress}${actions ? `<div class="next-meal-actions">${actions}</div>` : ''}</div>` : ''}
    </article>`;
    if (!flip) return front;
    return `<div class="next-meal-flip${flipped ? ' is-flipped' : ''}">${front}<article class="next-meal-back" data-card-action="flip-hero" data-flip-key="${flipKey}" aria-label="${flip.label}"${flipped ? '' : ' inert'}>
      <div class="next-meal-back-head"><span class="next-meal-kicker">${flip.kicker}</span><h2 class="next-meal-back-title">${flip.title}</h2></div>
      <button type="button" class="pill-btn is-icon next-meal-turn" data-action="flip-hero" data-flip-key="${flipKey}" aria-label="Karte zurückdrehen">${icon('rotate')}</button>
      ${flip.body}
    </article></div>`;
  }

  function renderRotationHero() {
    if (!rotationAvailable || !rotationState || !currentMember) return '';
    const rotation = rotationState.rotation;
    if (!rotation || rotation.status === 'finished') return renderNewRotationHero(rotation);
    if (rotation.status === 'collecting') return renderCollectingHero(rotation);
    const turn = currentTurn();
    return turn ? renderTurn(turn) : renderDrawArea(rotation);
  }

  function renderCollectingHero(rotation) {
    const mine = myRotationEntry();
    const deadline = !rotation.submit_until ? ''
      : deadlineOverdue(rotation) ? '<span class="status waiting">Frist abgelaufen</span>'
      : `<span class="status running">bis ${escapeHtml(new Date(rotation.submit_until).toLocaleDateString('de-DE', {weekday: 'short', day: 'numeric', month: 'short'}))}</span>`;
    const submittedIds = rotationEntries().map(entry => entry.member_id);
    const progress = `${renderProgress(submittedIds, submittedIds.length, activeMemberCount())}<p class="next-meal-state">${submittedIds.length} von ${activeMemberCount()} abgegeben</p>`;
    const flip = savedIdeasFlip(rotation);
    if (mine?.state === 'done') {
      return renderHeroCard({top: `<span class="eyebrow">Vorschläge sammeln</span>${deadline}`, title: 'Lehn dich zurück.',
        body: `<p class="next-meal-state">Du warst in dieser Rotation schon dran: <b>${escapeHtml(mine.restaurant_name)}</b>.</p>`, progress, flip});
    }
    if (mine) {
      const note = ticketNote(mine);
      return renderHeroCard({classes: 'rotation-own', top: `<span class="eyebrow">Dein Vorschlag</span>${deadline}`, title: escapeHtml(mine.restaurant_name),
        body: `<p class="meta">${restaurantLine(mine)}</p>${renderPlea(mine.note, mine.member_id)}${note ? `<p class="next-meal-state">${escapeHtml(note)}</p>` : ''}`, progress, flip});
    }
    return renderHeroCard({classes: 'needs-me', top: `<span class="eyebrow">Vorschläge sammeln</span>${deadline}`, title: 'Dein Vorschlag fehlt noch.',
      body: '<p class="next-meal-state">Nur Restaurants, die ihr noch nicht kennt.</p>', progress,
      actions: `<button class="pill-btn" data-action="rotation-submit">${icon('plus')}Vorschlag abgeben</button>`, flip});
  }

  // Rückseite beim Sammeln: Ideen aus der eigenen Merkliste, die die Gruppe noch nicht kennt.
  function savedIdeasFlip(rotation) {
    const known = new Set(meals.map(meal => restaurantKey(meal.restaurant_name)));
    const mine = myRotationEntry();
    const saved = savedRestaurants.filter(item => item.member_id === currentMember.id);
    const ideas = saved
      .filter(item => !item.shared_at && !known.has(restaurantKey(item.restaurant_name)) && restaurantKey(item.restaurant_name) !== restaurantKey(mine?.restaurant_name))
      .sort((left, right) => String(right.created_at).localeCompare(String(left.created_at)));
    const propose = canSubmitEntry() ? (mine ? 'Tauschen' : 'Vorschlagen') : '';
    const list = ideas.length
      ? `<ul class="hero-ideas">${ideas.slice(0, 3).map(item => `<li><div><b>${escapeHtml(item.restaurant_name)}</b><span class="small">${escapeHtml(item.place || 'Ort nicht angegeben')}</span></div>${propose ? `<button type="button" class="secondary" data-action="propose-saved" data-id="${escapeHtml(item.id)}">${propose}</button>` : ''}</li>`).join('')}</ul>`
      : `<p class="small">${saved.length ? 'Auf deiner Merkliste steht nichts, was ihr noch nicht kennt.' : 'Merk dir Restaurants, die ihr noch nicht kennt, dann stehen sie hier.'}</p>`;
    const change = changeIsFree(mine)
      ? '<button type="button" class="secondary hero-change-btn" data-action="rotation-submit">Andere Fressung vorschlagen</button>'
      : '';
    return {key: `collect:${rotation.id}`, hint: change ? 'Vorschlag ändern oder Ideen aus deiner Merkliste zeigen' : 'Ideen aus deiner Merkliste zeigen',
      label: change ? 'Vorschlag ändern und Ideen aus deiner Merkliste' : 'Ideen aus deiner Merkliste',
      kicker: `Rotation ${rotation.number} · Vorschläge`, title: 'Aus deiner Merkliste',
      body: `${list}<button type="button" class="link hero-back-link" data-action="open-saved">${ideas.length > 3 ? `Alle ${ideas.length} in der Merkliste` : 'Zur Merkliste'}${icon('arrow')}</button>${change}`};
  }

  // Rückseite vor der Ziehung: Nachlese der zuletzt abgeschlossenen Fressung.
  function lastMealFlip(rotation) {
    const [meal] = meals.filter(item => item.status === 'completed')
      .sort((left, right) => new Date(mealPhotoDate(right)) - new Date(mealPhotoDate(left)));
    if (!meal) return null;
    const score = mealScore(meal);
    const photos = mealPhotos(meal).slice(0, 3);
    const restaurant = escapeHtml(meal.restaurant_name);
    const host = isNeutralMeal(meal) ? 'neutrale Fressung' : `bei ${escapeHtml(memberName(meal.creator_member_id))}`;
    return {key: `draw:${rotation.id}`, hint: 'Nachlese zeigen', label: `Nachlese zu ${restaurant}`,
      kicker: `Zuletzt · ${escapeHtml(formatDate(mealPhotoDate(meal), {day: 'numeric', month: 'long'}))} · ${host}`,
      title: `${restaurant}${score === null ? '' : ` ${scoreBadge(score)}`}`,
      body: `${score === null ? '' : renderRatingSummary(countedRatings(meal))}${photos.length ? renderPhotoGrid(photos, `meal:${meal.id}`) : ''}
        <button type="button" class="link hero-back-link" data-action="open-meal" data-id="${escapeHtml(meal.id)}">Zur Fressung${icon('arrow')}</button>`};
  }

  // Rückseite nach der Runde: Auszeichnungen je Kategorie, Schlusslicht und wer am strengsten bewertet.
  function roundAwardsFlip(rotation) {
    const roundMeals = rotationEntries().map(entry => mealById(entry.meal_id)).filter(meal => meal?.status === 'completed');
    const awards = roundAwards(roundMeals);
    if (!awards.length) return null;
    const scores = roundMeals.map(mealScore).filter(score => score !== null);
    const average = scores.reduce((sum, score) => sum + score, 0) / scores.length;
    return {key: `recap:${rotation.id}`, hint: 'Auszeichnungen zeigen', label: `Auszeichnungen der Rotation ${rotation.number}`,
      kicker: `Rotation ${rotation.number} · ${roundMeals.length} ${roundMeals.length === 1 ? 'Fressung' : 'Fressungen'} · Ø ${formatScore(average)} ★`,
      title: 'Auszeichnungen',
      body: `<ul class="hero-awards">${awards.map(award => `<li><span class="small">${award.label}</span><span><b>${escapeHtml(award.name)}</b> <span class="hero-award-value">${formatScore(award.value)} ★</span></span></li>`).join('')}</ul>`};
  }

  // Gezählt wird wie beim Score: Die eigene Bewertung der vorschlagenden Person zählt nicht.
  function roundAwards(roundMeals) {
    const average = values => values.reduce((sum, value) => sum + value, 0) / values.length;
    const rated = roundMeals.map(meal => ({meal, reviews: countedRatings(meal), score: mealScore(meal)})).filter(item => item.score !== null);
    if (!rated.length) return [];
    const awards = CATEGORY_DEFS.map(category => {
      const [best] = rated
        .map(item => ({...item, value: average(item.reviews.map(review => Number(review[category.key])).filter(Number.isFinite))}))
        .filter(item => Number.isFinite(item.value))
        .sort((left, right) => right.value - left.value || right.score - left.score);
      return best && {label: category.award, name: best.meal.restaurant_name, value: best.value};
    }).filter(Boolean);
    const byScore = rated.slice().sort((left, right) => left.score - right.score);
    const [lowest, highest] = [byScore[0], byScore[byScore.length - 1]];
    if (lowest.score < highest.score) awards.push({label: 'Schlusslicht', name: lowest.meal.restaurant_name, value: lowest.score});
    const given = new Map();
    rated.forEach(({reviews}) => reviews.forEach(review => {
      const values = CATEGORY_DEFS.map(category => Number(review[category.key]));
      if (values.every(Number.isFinite)) given.set(review.member_id, [...(given.get(review.member_id) || []), weightedScore(values)]);
    }));
    const critics = [...given].map(([memberId, scores]) => ({name: memberName(memberId), value: average(scores)}))
      .sort((left, right) => left.value - right.value || left.name.localeCompare(right.name, 'de'));
    const [strictest, mildest] = [critics[0], critics[critics.length - 1]];
    // Erst wenn sich die angezeigten Werte unterscheiden, gibt es eine strengste und eine großzügigste Kritik.
    if (critics.length > 1 && formatScore(strictest.value) !== formatScore(mildest.value)) {
      awards.push({label: 'Strengste Kritik', ...strictest}, {label: 'Großzügigste Kritik', ...mildest});
    }
    return awards;
  }

  function renderNewRotationHero(last) {
    return renderHeroCard({top: `<span class="eyebrow">${last ? `Rotation ${last.number} ist durch` : 'Rotation'}</span><span class="status waiting">Wartet auf Start</span>`,
      title: last ? 'Alle waren dran.' : 'Noch keine Rotation.',
      body: `<p class="next-meal-state">Startet die nächste Runde und legt fest, bis wann alle ihren Vorschlag abgeben.</p>${last ? renderWinnerPanel() : ''}`,
      actions: `<button class="pill-btn" data-action="rotation-start">${icon('plus')}Neue Rotation starten</button>`,
      flip: last ? roundAwardsFlip(last) : null});
  }

  function renderWinnerPanel() {
    const [winner] = drawnEntries()
      .map(entry => ({entry, score: mealById(entry.meal_id) ? mealScore(mealById(entry.meal_id)) : null}))
      .filter(({score}) => score !== null)
      .sort((left, right) => right.score - left.score);
    if (!winner) return '';
    const {entry, score} = winner;
    return `<div class="next-meal-panel"><span class="eyebrow">Sieger der Runde</span><div class="rotation-winner">${memberAvatar(memberById(entry.member_id))}<div><b>${escapeHtml(entry.restaurant_name)}</b><span class="small">Vorschlag von ${escapeHtml(memberName(entry.member_id))}</span></div>${scoreBadge(score)}</div></div>`;
  }

  function renderReport(report, turn) {
    const kind = REPORT_KINDS[report.kind];
    const yes = report.votes.filter(vote => vote.agree).map(vote => vote.member_id);
    const no = report.votes.filter(vote => !vote.agree).map(vote => vote.member_id);
    const myVote = report.votes.find(vote => vote.member_id === currentMember.id);
    const name = memberName(turn.member_id);
    const actions = report.reported_by === currentMember.id
      ? `<button class="ghost subtle" data-action="report-withdraw" data-id="${escapeHtml(report.id)}">Meldung zurückziehen</button>`
      : `<button class="${myVote?.agree ? 'secondary is-chosen' : 'primary'}" data-action="report-vote" data-id="${escapeHtml(report.id)}" data-agree="true" aria-pressed="${Boolean(myVote?.agree)}">Stimmt</button><button class="secondary${myVote && !myVote.agree ? ' is-chosen' : ''}" data-action="report-vote" data-id="${escapeHtml(report.id)}" data-agree="false" aria-pressed="${Boolean(myVote && !myVote.agree)}">Stimmt nicht</button>`;
    return `<div class="rotation-report${myVote ? '' : ' needs-me'}">
      <p><b>${escapeHtml(memberName(report.reported_by))} meldet: ${escapeHtml(kind.label)}.</b> ${escapeHtml(kind.effect(name))}</p>
      <div class="pending-progress">${avatarStack(yes)}<span class="small">${yes.length} von ${reportMajority()} Zustimmungen nötig${no.length ? ` · ${no.length} dagegen` : ''}</span></div>
      <div class="pending-actions">${actions}</div>
    </div>`;
  }

  function renderTurn(turn) {
    const meal = mealById(turn.meal_id);
    const mine = turn.member_id === currentMember.id;
    const name = memberName(turn.member_id);
    const report = (rotationState.reports || []).find(entry => entry.entry_id === turn.id);
    // Frisch gezogen: Der Name läuft einmal kurz durch, dann steht das Ergebnis (bei allen gleich).
    const reveal = pendingReveal();
    const fresh = reveal?.entry.id === turn.id && turn.state === 'drawn';
    const eyebrow = fresh && !reveal.done ? '…' : mine ? 'Du bist dran' : `${escapeHtml(name)} ist dran`;
    const top = `<div class="rotation-who">${memberAvatar(memberById(turn.member_id))}<span class="eyebrow"${fresh ? ' id="drawRevealName" aria-live="polite"' : ''}>${eyebrow}</span></div>`;
    const card = turn.state === 'replace'
      ? renderHeroCard({classes: `rotation-turn${mine ? ' needs-me' : ''}`, top, title: 'Ersatz gesucht',
        body: `<p class="meta">vorher: ${escapeHtml(turn.restaurant_name)}</p><p class="next-meal-state">${mine ? 'Dein Vorschlag geht nicht. Nenn einen Ersatz, du bleibst dran.' : `${escapeHtml(name)} nennt einen Ersatz und bleibt dran.`}</p>`,
        actions: mine ? `<button class="pill-btn" data-action="rotation-submit">${icon('plus')}Ersatz eintragen</button>` : ''})
      // Gezogen, aber die Fressung ist (noch) nicht geladen; sonst übernimmt die Karte der nächsten Fressung.
      : renderHeroCard({classes: `rotation-turn${fresh ? ' is-fresh' : ''}`, top,
        title: meal ? `<button type="button" class="card-title" data-action="open-meal" data-id="${escapeHtml(meal.id)}">${escapeHtml(turn.restaurant_name)}</button>` : escapeHtml(turn.restaurant_name),
        body: `<p class="meta">${restaurantLine(turn)}</p>${fresh && reveal.done && reveal.skipped ? `<p class="small">${reveal.skipped}× neu gezogen, weil jemand länger weg ist</p>` : ''}<p class="next-meal-state">${mine ? 'Du organisierst und reservierst.' : `${escapeHtml(name)} organisiert und reserviert.`}</p>`,
        actions: report ? '' : `${mine ? '<button class="pill-btn is-quiet" data-action="rotation-skip">Ich kann nicht</button>' : ''}<button class="ghost subtle" data-action="rotation-report" data-id="${escapeHtml(turn.id)}">Geht nicht …</button>`});
    return `${card}${report ? renderReport(report, turn) : ''}`;
  }

  function formatDrawDate(value) {
    return new Date(`${value}T12:00:00`).toLocaleDateString('de-DE', {weekday: 'short', day: 'numeric', month: 'long'});
  }

  // Frist ist ein Zeitpunkt, z. B. „Do., 17. Dezember, 20:00 Uhr“.
  function formatDeadline(value) {
    const date = new Date(value);
    return `${date.toLocaleDateString('de-DE', {weekday: 'short', day: 'numeric', month: 'long'})}, ${date.toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit'})} Uhr`;
  }

  function todayIso() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  function renderDrawArea(rotation) {
    const entries = rotationEntries();
    const nextTurn = `<span class="eyebrow">Zug ${entries.filter(entry => entry.state === 'done').length + 1} von ${entries.length}</span>`;
    if (rotation.paused) {
      return renderHeroCard({classes: 'rotation-draw is-paused', top: `${nextTurn}<span class="status waiting">Pause</span>`, title: 'Der Topf ist eingefroren.',
        body: `<p class="next-meal-state">Danach geht es weiter, wo ihr aufgehört habt.</p>${renderPotPanel()}`,
        actions: '<button class="pill-btn" data-action="rotation-pause" data-paused="false">Weitermachen</button>', flip: lastMealFlip(rotation)});
    }
    const waitDate = rotation.next_draw_on && rotation.next_draw_on > todayIso() ? rotation.next_draw_on : null;
    const dateLabel = rotation.next_draw_on ? 'Termin ändern' : 'Termin festlegen';
    const mayDraw = canDrawRotation();
    const drawerNames = rotationDrawers().map(memberName).join(' oder ') || 'die ziehende Person';
    return renderHeroCard({classes: 'rotation-draw', top: `${nextTurn}${waitDate ? '' : `<span class="status waiting">${rotation.next_draw_on ? 'Heute' : 'Termin offen'}</span>`}`,
      title: waitDate ? `Nächste Ziehung: ${escapeHtml(formatDrawDate(waitDate))}` : rotation.next_draw_on ? 'Heute wird gezogen.' : 'Wer ist als Nächstes dran?',
      body: `<p class="next-meal-state">${mayDraw
        ? 'Du ziehst, auch wenn sonst niemand dabei ist. Die anderen bekommen danach eine Push-Nachricht, wer dran ist.'
        : `Gezogen wird von ${escapeHtml(drawerNames)}. Du bekommst eine Push-Nachricht, wer dran ist.`}</p>${renderPotPanel()}`,
      // Wie bei der Fressungs-Karte: Hauptknopf mit Text, Nebenaktion als runder Icon-Knopf in derselben Zeile.
      actions: mayDraw && !waitDate
        ? `<button class="pill-btn" data-action="draw-now">${icon('arrow')}Jetzt ziehen</button><button class="pill-btn is-icon is-quiet" data-action="draw-date" aria-label="${dateLabel}" title="${dateLabel}">${icon('clock')}</button>`
        : `<button class="pill-btn is-quiet" data-action="draw-date">${dateLabel}</button>`,
      flip: lastMealFlip(rotation)});
  }

  function renderPotPanel() {
    return renderMemberPanel('Noch im Topf', rotationEntries().filter(entry => entry.state === 'pot').map(entry => entry.member_id));
  }

  function renderMemberPanel(label, memberIds) {
    return memberIds.length ? `<div class="next-meal-panel"><span class="eyebrow">${label}</span>${memberChips(memberIds)}</div>` : '';
  }

  function renderTicketRow(mine) {
    return mine?.state === 'pot'
      ? `<div class="rotation-ticket-row"><p class="small">Dein Vorschlag: <b>${escapeHtml(mine.restaurant_name)}</b>. ${escapeHtml(ticketNote(mine))}</p>${canUseTicket(mine) ? TICKET_BUTTON : ''}</div>`
      : '';
  }

  function renderRotationAccountActions() {
    const rotation = rotationAvailable ? rotationState?.rotation : null;
    if (rotation?.status !== 'running') return '';
    const mine = myRotationEntry();
    const awayToggle = mine?.state === 'pot'
      ? `<button type="button" data-action="rotation-away" data-away="${mine.away ? 'false' : 'true'}">${mine.away ? 'Bin wieder da' : 'Bin länger weg'}</button>`
      : '';
    const pauseToggle = !rotation.paused ? '<button type="button" data-action="rotation-pause" data-paused="true">Pause einlegen</button>' : '';
    return `${awayToggle}${pauseToggle}`;
  }

  // ---- Nächste Fressung steht fest: Hero oben im Reiter, darunter der Topf mit den Reitern „Im Topf“ und „Gezogen“. ----
  function heroTurn() {
    const turn = currentTurn();
    const meal = turn?.state === 'drawn' ? mealById(turn.meal_id) : null;
    return meal && meal.status !== 'completed' ? {turn, meal} : null;
  }

  function rotationTurnLabel(entry) {
    const entries = rotationEntries();
    const turnNumber = entries
      .filter(other => other.state === 'done' || other.id === entry.id)
      .sort((left, right) => String(left.drawn_at || '').localeCompare(String(right.drawn_at || '')))
      .indexOf(entry) + 1;
    return `Rotation ${rotationState.rotation.number} · Zug ${turnNumber} von ${entries.length}`;
  }

  function renderPlea(note, memberId) {
    const name = memberName(memberId);
    return note
      ? `<blockquote class="plea"><span class="eyebrow">${memberId === currentMember.id ? 'Dein Plädoyer' : `${escapeHtml(possessiveName(name))} Plädoyer`}</span><p>„${escapeHtml(note)}“</p></blockquote>`
      : `<p class="plea-missing">${escapeHtml(name)} ist langweilig und hat kein Plädoyer geschrieben.</p>`;
  }

  function possessiveName(name) {
    return /[sßxz]$/i.test(name) ? `${name}’` : `${name}s`;
  }

  function renderNextMealActions(meal, mine) {
    const mealId = escapeHtml(meal.id);
    if (meal.status === 'running') {
      const selected = mealParticipants(meal.id);
      const ratedCount = selected.filter(participant => memberRating(meal.id, participant.member_id)).length;
      const canRate = selected.some(participant => participant.member_id === currentMember.id) && !memberRating(meal.id, currentMember.id);
      return `${renderProgress(selected.map(participant => participant.member_id), ratedCount, selected.length)}
        <p class="next-meal-state">Die Fressung läuft gerade · ${ratedCount} von ${selected.length} Bewertungen</p>
        ${canRate ? `<div class="next-meal-actions"><button class="pill-btn" data-action="rate" data-id="${mealId}">${icon('star')}Jetzt bewerten</button></div>` : ''}`;
    }
    const phoneHref = telHref(contactFor(meal)?.phone);
    const mapUrl = validMapsUrl(meal.maps_url);
    // Für alle sichtbar, starten darf aber nur die organisierende Person (prüft auch start_meal).
    return `<div class="next-meal-actions"><button class="pill-btn" data-action="${mine ? 'start' : 'start-not-organizer'}" data-id="${mealId}">${icon('arrow')}Fressung beginnen</button>`
      + (phoneHref ? `<a class="pill-btn is-icon" href="${escapeHtml(phoneHref)}" aria-label="${escapeHtml(`${meal.restaurant_name} anrufen`)}" title="Anrufen">${icon('phone')}</a>` : '')
      + (mapUrl ? `<a class="pill-btn is-icon is-quiet" href="${escapeHtml(mapUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Karte öffnen" title="Karte">${icon('pin')}</a>` : '')
      + '</div>';
  }

  function renderNextMealProblems(turn, mine) {
    const skip = mine
      ? '<button class="secondary" data-action="rotation-skip">Ich kann nicht</button>'
      : '';
    return `<details class="next-meal-more"><summary>${icon('chevron')}Klappt etwas nicht?</summary>
      <p class="small">${mine ? '„Ich kann nicht“: Du kommst zurück in den Topf, es wird neu gezogen. ' : ''}„Geht nicht“: kein Tisch, gibt es nicht mehr oder Veto. Die Mehrheit entscheidet.</p>
      <div class="next-meal-more-actions">${skip}<button class="secondary" data-action="rotation-report" data-id="${escapeHtml(turn.id)}">Geht nicht …</button></div>
    </details>`;
  }

  function renderNextMeal() {
    // Neu zeichnen (z. B. wenn die Telefonnummer nachgeladen ist) soll „Klappt etwas nicht?“ nicht wieder zuklappen.
    const problemsOpen = Boolean($('#nextMeal .next-meal-more')?.open);
    const hero = heroTurn();
    $('#nextMeal').innerHTML = hero ? renderMealHero(hero) : renderRotationHero();
    if (problemsOpen && $('#nextMeal .next-meal-more')) $('#nextMeal .next-meal-more').open = true;
    const card = $('#nextMeal .next-meal-flip');
    // Eine Karte ohne Rückseite setzt zurück, damit die nächste wieder vorne anfängt.
    if (!card) flippedHeroKey = null;
    else if (card.classList.contains('is-flipped')) hydratePhotos(card);
    else hintHeroFlip();
  }

  function renderMealHero({turn, meal}) {
    const mine = turn.member_id === currentMember.id;
    const name = memberName(turn.member_id);
    const report = (rotationState.reports || []).find(entry => entry.entry_id === turn.id);
    // Frisch gezogen: Der Name läuft einmal kurz durch, dann steht das Ergebnis (bei allen gleich).
    const reveal = pendingReveal();
    const fresh = reveal?.entry.id === turn.id;
    const who = fresh && !reveal.done ? '…' : mine ? 'Du bist dran' : `${escapeHtml(name)} ist dran`;
    const restaurant = escapeHtml(meal.restaurant_name);
    const running = meal.status === 'running';
    const card = renderHeroCard({classes: fresh ? 'is-fresh' : '',
      top: `<div class="rotation-who">${memberAvatar(memberById(turn.member_id))}<span class="eyebrow"${fresh ? ' id="drawRevealName" aria-live="polite"' : ''}>${who}</span></div>${mealStatus(meal)}`,
      title: restaurant,
      body: `${fresh && reveal.done && reveal.skipped ? `<p class="small">${reveal.skipped}× neu gezogen, weil jemand länger weg ist</p>` : ''}${renderPlea(meal.note, turn.member_id)}`,
      progress: renderNextMealActions(meal, mine),
      // Rückseite: vor dem Start Ort und Kontakt, danach die Bewertungen (am Tisch braucht niemand mehr die Telefonnummer).
      flip: {key: `meal:${meal.id}`, hint: running ? 'Bewertungen zeigen' : 'Details zeigen', label: `${running ? 'Bewertungen' : 'Details'} zu ${restaurant}`,
        kicker: rotationTurnLabel(turn), title: restaurant,
        body: running ? renderRatingsOverview(meal) : renderNextMealFacts(meal, report ? '' : renderNextMealProblems(turn, mine))}});
    return `${card}${report ? renderReport(report, turn) : ''}`;
  }

  // Pro Person nur die Gesamtnote; Noten gelten wie auf der Detailseite erst nach der eigenen Bewertung (sonst nur, wer fertig ist).
  function renderRatingsOverview(meal) {
    const visible = canSeeMealReviews(meal);
    const rows = mealParticipants(meal.id)
      .map(participant => ({member: memberById(participant.member_id), review: memberRating(meal.id, participant.member_id)}))
      .sort((left, right) => Boolean(right.review) - Boolean(left.review));
    const state = review => !review ? '<span class="pending-state">Offen</span>'
      : visible ? `<span class="review-total">${icon('star')}${formatScore(weightedScore(CATEGORY_DEFS.map(category => Number(review[category.key]))))}</span>`
      : `<span class="check">${icon('check')}Fertig</span>`;
    const list = `<ul class="hero-ratings">${rows.map(({member, review}) => `<li>${memberAvatar(member, 'avatar avatar-sm')}<b>${member.id === currentMember.id ? 'Du' : escapeHtml(member.display_name)}</b>${state(review)}</li>`).join('')}</ul>`;
    if (visible) return `${list}<button type="button" class="link hero-back-link" data-action="open-meal" data-id="${escapeHtml(meal.id)}">Alle Bewertungen${icon('arrow')}</button>`;
    const isParticipant = rows.some(({member}) => member.id === currentMember.id);
    return `${list}<p class="small">${isParticipant ? 'Die Noten siehst du, sobald du selbst bewertet hast.' : 'Du warst nicht dabei. Die Noten siehst du nach Abschluss.'}</p>`;
  }

  // Welche Hero-Karte umgedreht ist, z. B. „meal:<id>“ oder „draw:<rotation>“. Wechselt die Phase, passt der Schlüssel nicht mehr.
  let flippedHeroKey = null;
  // Bis die Karte einmal umgedreht wurde, hebt sich die umgeknickte Ecke einmal pro Besuch kurz an.
  const HERO_FLIP_LEARNED_KEY = 'connoisseure.hero-flip-learned';
  let heroFlipHintShown = false;

  function hintHeroFlip() {
    if (heroFlipHintShown) return;
    heroFlipHintShown = true;
    try {
      if (localStorage.getItem(HERO_FLIP_LEARNED_KEY)) return;
    } catch { /* egal */ }
    setTimeout(() => $('#nextMeal .next-meal')?.classList.add('hint-flip'), 1500);
  }

  function renderNextMealFacts(meal, problems) {
    const mapUrl = validMapsUrl(meal.maps_url);
    const place = mapUrl
      ? `<a href="${escapeHtml(mapUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(`${meal.place || meal.restaurant_name} auf der Karte öffnen`)}">${escapeHtml(meal.place || 'Karte öffnen')} ↗</a>`
      : `<span>${escapeHtml(meal.place || 'Kein Ort hinterlegt')}</span>`;
    return `<div class="next-meal-facts"><div class="contact-row">${icon('pin')}${place}</div>${renderContactBlock(meal, {prominent: meal.status === 'waiting'})}</div>
      ${problems}`;
  }

  function flipHeroCard(key) {
    const card = $('#nextMeal .next-meal-flip');
    if (!card || !key) return;
    flippedHeroKey = flippedHeroKey === key ? null : key;
    const flipped = Boolean(flippedHeroKey);
    try { localStorage.setItem(HERO_FLIP_LEARNED_KEY, '1'); } catch { /* egal */ }
    card.classList.toggle('is-flipped', flipped);
    card.querySelector('.next-meal').inert = flipped;
    card.querySelector('.next-meal-back').inert = !flipped;
    card.querySelector(flipped ? '.next-meal-turn' : '.next-meal-title .card-title').focus({preventScroll: true});
    // Die Rückseite bestimmt die Höhe der ganzen Karte: offen gelassen, würde sie die Vorderseite strecken.
    if (!flipped) {
      card.querySelectorAll('.next-meal-back details[open]').forEach(details => { details.open = false; });
      return;
    }
    // Was nur die Rückseite braucht, lädt erst beim Umdrehen: Kontaktdaten der wartenden Fressung, Fotos der Nachlese.
    const meal = key.startsWith('meal:') ? mealById(key.slice(5)) : null;
    if (meal?.status === 'waiting') ensureContact(meal);
    hydratePhotos(card);
  }

  let potView = 'pot';

  function renderPotCard(entry) {
    const name = escapeHtml(memberName(entry.member_id));
    return `<article class="pot-card">
      <div class="pot-card-head"><div><h3>${escapeHtml(entry.restaurant_name)}</h3><p class="meta">${restaurantLine(entry)}</p></div>${entry.away ? '<span class="pot-away">länger weg</span>' : ''}${entry.late ? '<span class="pot-away">erst ab der nächsten Ziehung</span>' : ''}</div>
      ${entry.note ? `<p class="pot-card-note">${name}: „${escapeHtml(entry.note)}“</p>` : ''}
      <div class="pot-card-foot">${memberAvatar(memberById(entry.member_id), 'avatar avatar-sm')}<span class="small">Vorschlag von ${name}</span></div>
    </article>`;
  }

  function renderDrawnItem(entry) {
    const meal = mealById(entry.meal_id);
    const badge = entry.state === 'done'
      ? (meal ? scoreBadge(mealScore(meal)) : '')
      : `<span class="status running">${meal?.status === 'running' ? 'Läuft' : 'Geplant'}</span>`;
    const title = meal
      ? `<button type="button" class="card-title" data-action="open-meal" data-id="${escapeHtml(meal.id)}">${escapeHtml(entry.restaurant_name)}</button>`
      : escapeHtml(entry.restaurant_name);
    return `<li class="drawn-item"${meal ? ` data-card-action="open-meal" data-id="${escapeHtml(meal.id)}"` : ''}><div><h3 class="card-title-wrap">${title}</h3><span class="small">Vorschlag von ${escapeHtml(memberName(entry.member_id))}</span></div>${badge}</li>`;
  }

  function drawnEntries() {
    return rotationEntries().filter(entry => entry.state === 'done' || entry.state === 'drawn')
      .sort((left, right) => String(right.drawn_at || '').localeCompare(String(left.drawn_at || '')));
  }

  function renderPotTabs(rotation) {
    const entries = rotationEntries();
    const pot = entries.filter(entry => entry.state === 'pot');
    const drawn = drawnEntries();
    const mine = myRotationEntry();
    const tab = (key, label) => `<button type="button" role="tab" class="view-tab${potView === key ? ' active' : ''}" data-action="pot-view" data-pot-view="${key}" aria-selected="${potView === key}">${label}</button>`;
    const panel = potView === 'drawn'
      ? (drawn.length ? `<ul class="drawn-list">${drawn.map(renderDrawnItem).join('')}</ul>` : '<p class="small">Noch niemand gezogen.</p>')
      : `${pot.length ? `<div class="pot-cards">${pot.map(renderPotCard).join('')}</div>` : '<p class="small">Der Topf ist leer.</p>'}${renderTicketRow(mine)}`;
    return `<div class="pot-view">
      <div class="view-tabs pot-tabs" role="tablist" aria-label="Topf">${tab('pot', `Im Topf (${pot.length})`)}${tab('drawn', `Gezogen (${drawn.length})`)}</div>
      <div role="tabpanel">${panel}</div>
    </div>`;
  }

  function renderRotation() {
    renderNextMeal();
    updateProfile();
    const wrap = $('#rotationWrap');
    wrap.hidden = false;
    if (rotationAvailable && rotationState && (!rotationState.rotation || rotationState.rotation.status === 'finished')) {
      // „Neue Rotation starten“ steht in der Hero-Karte; darunter, wie die letzte Rotation lief.
      const last = rotationState.rotation;
      const drawn = drawnEntries();
      wrap.hidden = !drawn.length;
      $('#rotationTitle').textContent = last ? `Rotation ${last.number}` : 'Rotation';
      $('#rotationSummary').hidden = true;
      $('#rotationHint').textContent = 'So lief die Runde.';
      $('#rotationContent').innerHTML = `<ul class="drawn-list">${drawn.map(renderDrawnItem).join('')}</ul>`;
      return;
    }
    if (!rotationAvailable || !rotationState?.rotation) {
      $('#rotationSummary').hidden = true;
      $('#rotationHint').textContent = '';
      $('#rotationContent').innerHTML = '<div class="empty-state">Die Rotation ist noch nicht eingerichtet. Dafür muss die Migration für die Rotation in Supabase ausgeführt werden.</div>';
      return;
    }
    const rotation = rotationState.rotation;
    const entries = rotationEntries();
    $('#rotationTitle').textContent = `Rotation ${rotation.number}`;
    $('#rotationSummary').hidden = false;
    wrap.classList.toggle('is-collecting', rotation.status === 'collecting');
    if (rotation.status === 'collecting') {
      $('#rotationSummary').textContent = `${entries.length} von ${activeMemberCount()} abgegeben`;
      $('#rotationHint').textContent = 'Vorschläge bleiben verdeckt, bis alle abgegeben haben. Dann kann gezogen werden.';
      $('#rotationContent').innerHTML = renderCollecting(rotation);
      return;
    }
    const done = entries.filter(entry => entry.state === 'done').length;
    $('#rotationSummary').textContent = `${done} von ${entries.length} erledigt`;
    $('#rotationHint').textContent = 'Wer gezogen wird, organisiert die nächste Fressung.';
    const mine = myRotationEntry();
    const late = rotation.submit_until && Date.now() >= new Date(rotation.submit_until).getTime();
    const join = !mine
      ? `<div class="rotation-cta needs-me"><p>${late
        ? 'Die Frist ist vorbei. Du kannst noch nachreichen: Dein Vorschlag zählt dann als goldenes Ticket und kommt erst nach der nächsten Ziehung in den Topf.'
        : 'Du bist neu dabei. Gib einen Vorschlag ab, dann kommst du direkt in den Topf.'}</p><button class="primary" data-action="rotation-submit">${icon('plus')}Vorschlag abgeben</button></div>`
      : '';
    $('#rotationContent').innerHTML = `${join}${renderPotTabs(rotation)}`;
    playReveal();
  }

  // ---- Auflösung der Ziehung: Alle, die die App öffnen, sehen einmal dieselbe kurze Auflösung. ----
  function revealedDraws() {
    try {
      return JSON.parse(localStorage.getItem(ROTATION_REVEAL_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function pendingReveal() {
    const draw = rotationState?.draw;
    if (draw?.status !== 'done' || !draw.drawn_entry_id) return null;
    if (rotationReveal?.drawId === draw.id) return rotationReveal;
    if (revealedDraws().includes(draw.id)) return null;
    const entry = rotationEntries().find(item => item.id === draw.drawn_entry_id);
    if (!entry) return null;
    const pool = rotationEntries().filter(item => item.state === 'pot' || item.id === entry.id);
    rotationReveal = {drawId: draw.id, entry, pool, skipped: (draw.skipped_entry_ids || []).length, done: false};
    return rotationReveal;
  }

  function playReveal() {
    const reveal = rotationReveal;
    if (!reveal || reveal.done || reveal.playing) return;
    const finish = () => {
      reveal.done = true;
      reveal.playing = false;
      localStorage.setItem(ROTATION_REVEAL_KEY, JSON.stringify([...revealedDraws(), reveal.drawId].slice(-20)));
      renderRotation();
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || reveal.pool.length < 2) {
      finish();
      return;
    }
    reveal.playing = true;
    const names = reveal.pool.map(item => memberName(item.member_id));
    let step = 0;
    const total = 14;
    const tick = () => {
      const target = $('#drawRevealName');
      if (!target) {
        finish();
        return;
      }
      target.textContent = names[step % names.length].toUpperCase();
      step += 1;
      if (step >= total) finish();
      else setTimeout(tick, 60 + step * 12);
    };
    tick();
  }

  // Solange über eine Meldung abgestimmt wird, schauen alle Geräte alle paar Sekunden nach dem Stand.
  function stopRotationPoll() {
    clearTimeout(rotationPollTimer);
    rotationPollTimer = null;
  }

  function scheduleRotationPoll() {
    stopRotationPoll();
    const report = (rotationState?.reports || []).length;
    if (!report) return;
    rotationPollTimer = setTimeout(async () => {
      if (document.hidden || !currentMember) {
        scheduleRotationPoll();
        return;
      }
      const before = JSON.stringify(rotationState);
      try {
        await fetchRotation();
      } catch {
        // Nächster Versuch beim nächsten Takt.
      }
      if (JSON.stringify(rotationState) !== before) {
        renderRotation();
        updateNavBadges();
      }
      scheduleRotationPoll();
    }, ROTATION_POLL_MS);
  }

  function openReportModal(entryId, opener) {
    const entry = rotationEntries().find(item => item.id === entryId);
    if (!entry) return;
    const name = memberName(entry.member_id);
    $('#reportTitle').textContent = `${entry.restaurant_name} geht nicht`;
    $('#reportOptions').innerHTML = Object.entries(REPORT_KINDS).map(([key, kind]) => `<button type="button" class="report-option" data-action="report-kind" data-kind="${key}" data-id="${escapeHtml(entry.id)}"><b>${escapeHtml(kind.label)}</b><span class="small">${escapeHtml(kind.effect(name))}</span></button>`).join('');
    $('#reportHint').textContent = `Die Gruppe bestätigt per Mehrheit (${reportMajority()} von ${activeMemberCount()}). Du stimmst automatisch zu.`;
    openModal('reportModal', opener);
  }

  // Ein Datums-Dialog für drei Zwecke: Ziehungstermin, Frist einer neuen Rotation, Frist ändern.
  const DATE_MODES = {
    draw: {title: 'Ziehungstermin', label: 'Gezogen wird am', description: 'Z. B. zwei Wochen vor der nächsten Fressung. Vorher kann nicht gezogen werden.', save: 'Speichern', clear: 'Termin entfernen'},
    start: {title: 'Neue Rotation starten', label: 'Vorschläge bis', description: 'Bis dahin gibt jede Person einen Vorschlag ab. Wer noch fehlt, wird 2 Tage, 1 Tag, 2 Stunden, 1 Stunde und 30 Minuten vorher erinnert.', save: 'Rotation starten', clear: '', withTime: true},
    deadline: {title: 'Frist für Vorschläge', label: 'Vorschläge bis', description: 'Bis dahin soll jede Person einen Vorschlag abgeben. Wer noch fehlt, wird 2 Tage, 1 Tag, 2 Stunden, 1 Stunde und 30 Minuten vorher erinnert.', save: 'Speichern', clear: 'Frist entfernen', withTime: true}
  };
  let dateModalMode = 'draw';

  function plusDaysIso(days) {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return localIso(date);
  }

  function localIso(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function openDateModal(mode, opener) {
    dateModalMode = mode;
    const config = DATE_MODES[mode];
    const rotation = rotationState?.rotation;
    const current = mode === 'draw' ? rotation?.next_draw_on : mode === 'deadline' ? rotation?.submit_until : null;
    $('#drawDateTitle').textContent = config.title;
    $('#drawDateLabel').textContent = config.label;
    $('#drawDateDescription').textContent = config.description;
    $('#saveDrawDate').textContent = config.save;
    $('#drawTimeField').hidden = !config.withTime;
    if (config.withTime) {
      // Frist: Standard eine Woche ab heute, 20:00 Uhr.
      const deadline = current ? new Date(current) : null;
      $('#drawDate').value = deadline ? localIso(deadline) : plusDaysIso(7);
      $('#drawTime').value = deadline ? `${String(deadline.getHours()).padStart(2, '0')}:${String(deadline.getMinutes()).padStart(2, '0')}` : '20:00';
    } else {
      $('#drawDate').value = current || '';
    }
    $('#drawDate').min = todayIso();
    $('#clearDrawDate').textContent = config.clear;
    $('#clearDrawDate').hidden = !config.clear || !current;
    openModal('drawDateModal', opener);
  }

  async function saveDrawDate(clear = false) {
    const value = clear ? null : $('#drawDate').value || null;
    if (!clear && !value) {
      toast('Wähl ein Datum aus.', {error: true});
      return;
    }
    const withTime = DATE_MODES[dateModalMode].withTime;
    const deadline = value && withTime ? new Date(`${value}T${$('#drawTime').value || '20:00'}:00`) : null;
    if (withTime && deadline && deadline.getTime() <= Date.now()) {
      toast('Die Frist muss in der Zukunft liegen.', {error: true});
      return;
    }
    if (!withTime && value && value < todayIso()) {
      toast('Das Datum muss heute oder später sein.', {error: true});
      return;
    }
    closeModal('drawDateModal');
    const me = currentMember.id;
    const deadlineIso = deadline ? deadline.toISOString() : null;
    if (dateModalMode === 'start') {
      await runAction('start_rotation', {p_member_id: me, p_submit_until: deadlineIso},
        `Rotation gestartet. Vorschläge bis ${formatDeadline(deadlineIso)}.`, 'Rotation konnte nicht gestartet werden');
    } else if (dateModalMode === 'deadline') {
      await runAction('set_rotation_submit_until', {p_member_id: me, p_submit_until: deadlineIso},
        deadlineIso ? `Vorschläge bis ${formatDeadline(deadlineIso)}.` : 'Frist entfernt.', 'Frist konnte nicht gespeichert werden');
    } else {
      await runAction('set_rotation_draw_date', {p_member_id: me, p_date: value},
        value ? `Ziehung am ${formatDrawDate(value)}.` : 'Termin entfernt.', 'Termin konnte nicht gespeichert werden');
    }
  }

  async function submitRotationEntry({restaurant, place, mapsUrl, note}) {
    const before = myRotationEntry();
    const statusBefore = rotationState?.rotation?.status;
    const {error} = await supabase.rpc('submit_rotation_entry', {
      p_member_id: currentMember.id,
      p_restaurant_name: restaurant,
      p_place: place,
      p_maps_url: mapsUrl || null,
      p_note: note
    });
    if (error) throw new Error(databaseErrorMessage('Vorschlag konnte nicht gespeichert werden', error));
    await refreshAndRender();
    // Vom Kartenrücken aus geändert: Die Karte dreht sich zurück und zeigt den neuen Vorschlag.
    if ($('#nextMeal .next-meal-flip.is-flipped')) flipHeroCard(flippedHeroKey);
    if (before?.state === 'replace') return 'Ersatz eingetragen. Die Fressung steht bei den ausstehenden Fressungen.';
    if (before?.state === 'pot' && statusBefore === 'running') return 'Vorschlag geändert. Dein goldenes Ticket ist eingelöst.';
    if (statusBefore === 'collecting' && rotationState?.rotation?.status === 'running') return 'Alle haben abgegeben. Die Rotation startet!';
    if (statusBefore === 'running') return 'Vorschlag abgegeben. Du bist im Topf.';
    return before ? 'Vorschlag geändert.' : 'Vorschlag abgegeben. Er bleibt verdeckt, bis alle abgegeben haben.';
  }

  async function proposeSavedRestaurant(id) {
    const item = savedRestaurants.find(entry => entry.id === id && entry.member_id === currentMember.id);
    if (!item || !canSubmitEntry()) return;
    let note = item.note?.trim();
    if (!note) {
      // Vorschläge brauchen eine Notiz für die Gruppe; Merkliste-Einträge haben evtl. keine.
      note = window.prompt(`Notiz für die Gruppe zu „${item.restaurant_name}“: Warum müssen wir genau dort hin?`, '')?.trim();
      if (!note) {
        toast('Ein Vorschlag braucht eine Notiz für die Gruppe.', {error: true});
        return;
      }
    }
    const mine = myRotationEntry();
    if (mine && mine.state !== 'replace' && !window.confirm(`Deinen Vorschlag „${mine.restaurant_name}“ durch „${item.restaurant_name}“ ersetzen?${changeIsFree(mine) ? '' : ' Das löst dein goldenes Ticket ein, danach bleibt er fix, bis du dran bist.'}`)) return;
    try {
      const message = await submitRotationEntry({restaurant: item.restaurant_name, place: item.place, mapsUrl: item.maps_url, note: note.slice(0, 2000)});
      toast(message);
    } catch (error) {
      toast(error.message, {error: true});
    }
  }

  async function drawRotation(button) {
    if (!window.confirm('Jetzt ziehen? Das Ergebnis gilt sofort, alle anderen bekommen eine Push-Nachricht.')) return;
    button.disabled = true;
    const ok = await runAction('draw_rotation', {p_member_id: currentMember.id}, '', 'Ziehung fehlgeschlagen');
    if (!ok) button.disabled = false;
  }

  // Ändern kostet das goldene Ticket: erst warnen, dann zerreißt es, dann kommt das Formular.
  function openProposal(opener) {
    if (canUseTicket(myRotationEntry())) openModal('ticketModal', opener);
    else openCreateModal({currentTarget: opener}, 'proposal');
  }

  async function redeemTicket() {
    const opener = modalOpener;
    const warning = $('#ticketModal');
    // Erst den Schließen-Handler des Hinweises abwarten, sonst gibt er das Scrollen hinter dem Formular wieder frei.
    const closed = new Promise(resolve => warning.addEventListener('close', resolve, {once: true}));
    closeModal('ticketModal');
    await closed;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) await playTicketTear();
    openCreateModal({currentTarget: opener}, 'proposal');
  }

  async function playTicketTear() {
    const ticket = '<div class="golden-ticket" aria-hidden="true"><span>Connoisseure</span><b>Goldenes Ticket</b><span>Einmal pro Rotation</span></div>';
    const dialog = document.createElement('dialog');
    dialog.className = 'ticket-tear';
    dialog.setAttribute('aria-label', 'Goldenes Ticket wird eingelöst');
    dialog.innerHTML = `<div class="golden-ticket-flight">${ticket}${ticket}</div>`;
    document.body.append(dialog);
    dialog.showModal();
    // Escape schließt den Dialog und bricht die Animationen ab; dann geht es direkt zum Formular.
    await Promise.allSettled(dialog.getAnimations({subtree: true}).map(animation => animation.finished));
    dialog.remove();
  }

  function handleRotationAction(action, target) {
    const me = currentMember.id;
    if (action === 'rotation-submit') openProposal(target);
    if (action === 'rotation-skip' && window.confirm('Du kannst nicht? Dann kommst du zurück in den Topf, behältst deinen Vorschlag, und es wird neu gezogen.')) {
      void runAction('skip_rotation_turn', {p_member_id: me}, 'Du bist zurück im Topf. Beim nächsten Treffen wird neu gezogen.', 'Das hat nicht geklappt');
    }
    if (action === 'rotation-report') openReportModal(target.dataset.id, target);
    if (action === 'pot-view') {
      potView = target.dataset.potView;
      renderRotation();
      $(`[data-action="pot-view"][data-pot-view="${potView}"]`)?.focus({preventScroll: true});
    }
    if (action === 'report-kind') {
      closeModal('reportModal');
      void runAction('report_rotation_entry', {p_member_id: me, p_entry_id: target.dataset.id, p_kind: target.dataset.kind},
        'Gemeldet. Jetzt muss die Mehrheit zustimmen.', 'Meldung konnte nicht gespeichert werden');
    }
    if (action === 'report-vote') {
      void runAction('vote_rotation_report', {p_member_id: me, p_report_id: target.dataset.id, p_agree: target.dataset.agree === 'true'},
        'Stimme gespeichert.', 'Stimme konnte nicht gespeichert werden');
    }
    if (action === 'report-withdraw') void runAction('withdraw_rotation_report', {p_member_id: me, p_report_id: target.dataset.id}, 'Meldung zurückgezogen.', 'Meldung konnte nicht zurückgezogen werden');
    if (action === 'draw-now') void drawRotation(target);
    if (action === 'draw-date') openDateModal('draw', target);
    if (action === 'rotation-start') openDateModal('start', target);
    if (action === 'rotation-deadline') openDateModal('deadline', target);
    if (action === 'rotation-away') {
      const away = target.dataset.away === 'true';
      void runAction('set_rotation_away', {p_member_id: me, p_away: away},
        away ? 'Wirst du gezogen, wird neu gezogen. Du bleibst im Topf.' : 'Willkommen zurück. Du kannst wieder gezogen werden.', 'Das hat nicht geklappt');
    }
    if (action === 'rotation-pause') {
      const paused = target.dataset.paused === 'true';
      if (paused && !window.confirm('Pause einlegen? Der Topf bleibt eingefroren, bis ihr weitermacht.')) return;
      void runAction('set_rotation_paused', {p_member_id: me, p_paused: paused}, paused ? 'Pause. Der Topf ist eingefroren.' : 'Weiter geht’s.', 'Das hat nicht geklappt');
    }
  }

  function renderSavedRestaurants() {
    const saved = savedRestaurants.filter(item => item.member_id === currentMember.id);
    const mine = myRotationEntry();
    const inRotation = item => mine && mine.state !== 'replace' && restaurantKey(mine.restaurant_name) === restaurantKey(item.restaurant_name);
    const canPropose = canSubmitEntry();
    $('#savedRestaurantsList').innerHTML = saved.length
      ? saved.map(item => `<article class="card saved-card${inRotation(item) ? ' is-proposed' : ''}">
          <div><div class="saved-title"><h2>${escapeHtml(item.restaurant_name)}</h2>${item.shared_at ? `<span class="status complete">${icon('check')}Geteilt</span>` : inRotation(item) ? '<span class="status running">In der Rotation</span>' : ''}</div>
            <p class="meta">${escapeHtml(item.place || 'Ort nicht angegeben')}${validMapsUrl(item.maps_url) ? ` · <a class="maps-link" href="${escapeHtml(validMapsUrl(item.maps_url))}" target="_blank" rel="noopener noreferrer">Karte ↗</a>` : ''}</p>
            ${item.note ? `<p class="saved-note">${escapeHtml(item.note)}</p>` : ''}
          </div>
          <div class="saved-actions">${item.shared_at || inRotation(item) || !canPropose
            ? ''
            : `<button class="primary" data-action="propose-saved" data-id="${escapeHtml(item.id)}">${mine?.state === 'replace' ? 'Als Ersatz nehmen' : 'Für die Rotation vorschlagen'}</button>`}
            <button class="ghost subtle" data-action="delete-saved" data-id="${escapeHtml(item.id)}">Löschen</button>
          </div>
        </article>`).join('')
      : '<div class="empty-state">Deine Merkliste ist noch leer. Merk dir Restaurants, die du irgendwann ausprobieren willst.</div>';
  }

  function renderRatingRow(category) {
    return `<div class="rating-row"><span class="rating-label" id="label-${category.key}">${renderCategoryLabel(category)}</span><output class="rating-value" id="value-${category.key}" aria-live="polite">Noch nicht bewertet</output><div class="rating-stars" role="group" aria-labelledby="label-${category.key}" aria-describedby="value-${category.key}" data-rating="${category.key}"></div></div>`;
  }

  function setupRatingStars(row) {
    let value = ratingValues[row.dataset.rating] ?? null;
    row.replaceChildren();
    const draw = () => {
      const zero = row.querySelector('.zero-rating');
      zero.classList.toggle('on', value === 0);
      zero.setAttribute('aria-pressed', String(value === 0));
      row.querySelectorAll('button[data-score]').forEach(button => {
        const score = Number(button.dataset.score);
        const selected = score === Math.ceil(value ?? 0);
        button.tabIndex = selected ? 0 : -1;
        if (score === 0) return;
        const half = value !== null && value % 1 !== 0 && score === Math.ceil(value);
        const star = button.querySelector('.star');
        star.classList.toggle('empty', value === null || score > Math.ceil(value));
        star.classList.toggle('half', half);
        star.querySelector('.star-fill').hidden = !half;
        button.setAttribute('aria-pressed', String(value !== null && selected));
      });
      $(`#value-${row.dataset.rating}`).textContent = value === null ? 'Noch nicht bewertet' : `${formatScore(value)} / 5`;
    };
    const zero = document.createElement('button');
    zero.type = 'button';
    zero.className = 'zero-rating';
    zero.dataset.score = '0';
    zero.textContent = '0';
    zero.setAttribute('aria-label', '0 Sterne');
    zero.addEventListener('click', () => {
      value = 0;
      ratingValues[row.dataset.rating] = value;
      draw();
    });
    row.appendChild(zero);
    for (let score = 1; score <= 5; score += 1) {
      const star = document.createElement('button');
      star.type = 'button';
      star.dataset.score = String(score);
      star.innerHTML = `<span class="star empty">${icon('star')}<span class="star-fill" hidden>${icon('star')}</span></span>`;
      star.setAttribute('aria-label', `${score} Sterne; linke Hälfte für ${formatScore(score - 0.5)} Sterne`);
      star.addEventListener('click', event => {
        const bounds = star.getBoundingClientRect();
        const half = event.detail !== 0 && event.clientX < bounds.left + bounds.width / 2;
        value = half ? score - 0.5 : score;
        ratingValues[row.dataset.rating] = value;
        draw();
      });
      row.appendChild(star);
    }
    row.addEventListener('keydown', event => {
      const steps = {ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5};
      if (!(event.key in steps) && event.key !== 'Home' && event.key !== 'End') return;
      event.preventDefault();
      value = event.key === 'Home' ? 0 : event.key === 'End' ? 5 : Math.min(5, Math.max(0, (value ?? 0) + steps[event.key]));
      ratingValues[row.dataset.rating] = value;
      draw();
      row.querySelector('button[tabindex="0"]').focus();
    });
    draw();
  }

  function loadImageSource(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => resolve({source: image, width: image.naturalWidth, height: image.naturalHeight, release: () => URL.revokeObjectURL(url)});
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Dieses Bild kann dein Browser nicht öffnen. Bitte wähle ein JPEG- oder PNG-Foto.'));
      };
      image.src = url;
    });
  }

  async function decodeImage(file) {
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file, {imageOrientation: 'from-image'});
        return {source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close?.()};
      } catch {
        // Fallback über <img>, z. B. für ältere Safari-Versionen.
      }
    }
    return loadImageSource(file);
  }

  function canvasToBlob(canvas, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Das Foto konnte nicht verkleinert werden.')), 'image/jpeg', quality);
    });
  }

  // Verkleinert das Foto auf höchstens 1600 px an der längsten Seite und speichert es als JPEG.
  // Dadurch werden auch HEIC-Fotos vom iPhone zu JPEG. Ziel sind einige hundert KB.
  async function prepareRatingPhoto(file) {
    if (!file.type.startsWith('image/') && !/\.(heic|heif|jpe?g|png|webp)$/i.test(file.name || '')) {
      throw new Error('Bitte wähle eine Bilddatei aus.');
    }
    const image = await decodeImage(file);
    try {
      let longest = Math.max(image.width, image.height);
      if (!longest) throw new Error('Das Foto ist leer oder beschädigt.');
      const attempts = [[PHOTO_MAX_SIDE, 0.82], [PHOTO_MAX_SIDE, 0.72], [1280, 0.72]];
      const render = async (maxSide, quality) => {
        const scale = Math.min(1, maxSide / longest);
        const size = {width: Math.round(image.width * scale), height: Math.round(image.height * scale)};
        const canvas = document.createElement('canvas');
        canvas.width = size.width;
        canvas.height = size.height;
        const context = canvas.getContext('2d');
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, size.width, size.height);
        context.imageSmoothingQuality = 'high';
        context.drawImage(image.source, 0, 0, size.width, size.height);
        const blob = await canvasToBlob(canvas, quality);
        canvas.width = 0;
        canvas.height = 0;
        return {blob, ...size};
      };
      let result;
      for (const [maxSide, quality] of attempts) {
        result = await render(maxSide, quality);
        if (result.blob.size <= PHOTO_TARGET_BYTES) break;
      }
      // Kleines Vorschaubild (ca. 30–60 KB) für Galerie-Raster und Bewertungen.
      const thumb = await render(PHOTO_THUMB_SIDE, 0.74).then(entry => entry.blob).catch(() => null);
      return {...result, thumb};
    } finally {
      image.release();
    }
  }

  function formatBytes(bytes) {
    return bytes >= 1024 * 1024
      ? `${(bytes / 1024 / 1024).toLocaleString('de-DE', {maximumFractionDigits: 1})} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  function clearRatingPhoto() {
    if (ratingPhoto?.previewUrl) URL.revokeObjectURL(ratingPhoto.previewUrl);
    ratingPhoto = null;
    $('#ratingPhoto').value = '';
    $('#ratingPhotoPreview').hidden = true;
    $('#ratingPhotoPreviewImage').removeAttribute('src');
    $('#pickRatingPhoto').hidden = false;
  }

  async function selectRatingPhoto(file) {
    if (!file) return;
    const button = $('#pickRatingPhoto');
    button.disabled = true;
    setMessage($('#ratingModal .modal-message'), 'Foto wird verkleinert …', {status: true});
    try {
      const prepared = await prepareRatingPhoto(file);
      clearRatingPhoto();
      ratingPhoto = {...prepared, previewUrl: URL.createObjectURL(prepared.blob)};
      $('#ratingPhotoPreviewImage').src = ratingPhoto.previewUrl;
      $('#ratingPhotoInfo').textContent = `${prepared.width} × ${prepared.height} px · ${formatBytes(prepared.blob.size)}`;
      $('#ratingPhotoPreview').hidden = false;
      button.hidden = true;
      setMessage($('#ratingModal .modal-message'), '');
    } catch (error) {
      $('#ratingPhoto').value = '';
      setMessage($('#ratingModal .modal-message'), error.message || 'Das Foto konnte nicht gelesen werden.');
    } finally {
      button.disabled = false;
    }
  }

  // Vorschaubild liegt neben dem Foto: <meal_id>/<member_id>-<zeit>-thumb.jpg
  function photoThumbPath(path) {
    return /\.jpg$/i.test(path || '') ? path.replace(/\.jpg$/i, '-thumb.jpg') : null;
  }

  async function uploadRatingPhoto(meal, prepared, memberId = currentMember.id) {
    const path = `${meal.id}/${memberId}-${Date.now()}.jpg`;
    const options = {contentType: 'image/jpeg', cacheControl: '31536000', upsert: false};
    const {error} = await supabase.storage.from(PHOTO_BUCKET).upload(path, prepared.blob, options);
    if (error) throw new Error(databaseErrorMessage('Foto-Upload', error));
    if (prepared.thumb) {
      // Ohne Vorschaubild zeigt die Galerie einfach das große Foto.
      try { await supabase.storage.from(PHOTO_BUCKET).upload(photoThumbPath(path), prepared.thumb, options); } catch { /* best effort */ }
    }
    return path;
  }

  async function removeUploadedPhoto(path) {
    try { await supabase.storage.from(PHOTO_BUCKET).remove([path, photoThumbPath(path)].filter(Boolean)); } catch { /* best effort */ }
  }

  async function attachRatingPhoto(meal, path, memberId = currentMember.id) {
    const {error} = await supabase.rpc('set_meal_rating_photo', {p_meal_id: meal.id, p_member_id: memberId, p_photo_path: path});
    if (error) {
      await removeUploadedPhoto(path);
      throw new Error(databaseErrorMessage('Foto konnte nicht an die Bewertung gehängt werden', error));
    }
  }

  async function addPhotoToOwnReview(meal, file) {
    if (!file || !meal) return;
    try {
      toast('Foto wird verkleinert und hochgeladen …');
      const prepared = await prepareRatingPhoto(file);
      const memberId = photoMemberId || currentMember.id;
      const path = await uploadRatingPhoto(meal, prepared, memberId);
      await attachRatingPhoto(meal, path, memberId);
      await refreshAndRender();
      toast('Foto hinzugefügt.');
    } catch (error) {
      toast(error.message, {error: true});
    }
  }

  function loadSignedPhotoUrls() {
    try {
      const now = Date.now();
      JSON.parse(localStorage.getItem(PHOTO_URL_CACHE_KEY) || '[]').forEach(([path, entry]) => {
        if (typeof path === 'string' && entry?.url && entry.expiresAt > now) signedPhotoUrls.set(path, entry);
      });
    } catch { /* Cache ist optional */ }
  }

  function storeSignedPhotoUrls() {
    try {
      const now = Date.now();
      const entries = [...signedPhotoUrls].filter(([, entry]) => entry.expiresAt > now).slice(-PHOTO_URL_CACHE_LIMIT);
      localStorage.setItem(PHOTO_URL_CACHE_KEY, JSON.stringify(entries));
    } catch { /* Cache ist optional */ }
  }

  function signedPhotoUrl(path) {
    const entry = path ? signedPhotoUrls.get(path) : null;
    return entry && entry.expiresAt > Date.now() ? entry.url : null;
  }

  // Signiert nur Pfade, für die noch keine gültige URL vorliegt (ein Request für bis zu 100 Fotos).
  async function signPhotoPaths(paths) {
    const missing = [...new Set(paths.filter(Boolean))].filter(path => !signedPhotoUrl(path) && !missingPhotoPaths.has(path));
    for (let start = 0; start < missing.length; start += 100) {
      const chunk = missing.slice(start, start + 100);
      const now = Date.now();
      const {data, error} = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(chunk, PHOTO_SIGNED_URL_SECONDS);
      if (error) continue;
      (data || []).forEach(entry => {
        const url = entry.signedUrl || entry.signedURL;
        if (url) signedPhotoUrls.set(entry.path, {url, expiresAt: now + (PHOTO_SIGNED_URL_SECONDS - 600) * 1000});
        else if (entry.error && entry.path) missingPhotoPaths.add(entry.path);
      });
    }
    if (missing.length) storeSignedPhotoUrls();
  }

  function markPhotoMissing(image) {
    image.closest('.review-photo, .photo-tile')?.classList.add('is-missing');
  }

  // Lädt Bilder erst, wenn sie in die Nähe des sichtbaren Bereichs kommen. Bevorzugt das Vorschaubild.
  async function flushPhotoQueue() {
    photoFlushTimer = null;
    const images = [...photoQueue].filter(image => image.isConnected);
    photoQueue.clear();
    if (!images.length) return;
    try {
      await signPhotoPaths(images.map(image => image.dataset.thumbPath || image.dataset.photoPath));
      await signPhotoPaths(images.filter(image => !signedPhotoUrl(image.dataset.thumbPath)).map(image => image.dataset.photoPath));
    } catch { /* fehlende URLs werden unten als fehlend markiert */ }
    images.forEach(image => {
      if (!image.isConnected) return;
      const url = signedPhotoUrl(image.dataset.thumbPath) || signedPhotoUrl(image.dataset.photoPath);
      if (!url) {
        markPhotoMissing(image);
        return;
      }
      if (image.getAttribute('src') !== url) image.src = url;
      if (image.dataset.thumbPath && url === signedPhotoUrl(image.dataset.photoPath) && !signedPhotoUrl(image.dataset.thumbPath)) {
        image.dataset.thumbFallback = 'true';
      }
    });
  }

  function queuePhoto(image) {
    photoQueue.add(image);
    if (!photoFlushTimer) photoFlushTimer = window.setTimeout(() => void flushPhotoQueue(), 30);
  }

  function hydratePhotos(container) {
    const images = [...container.querySelectorAll('img[data-photo-path]:not([data-photo-bound])')];
    images.forEach(image => {
      image.dataset.photoBound = 'true';
      image.addEventListener('error', () => markPhotoMissing(image), {once: true});
    });
    if (!('IntersectionObserver' in window)) {
      images.forEach(queuePhoto);
      return;
    }
    photoObserver ||= new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.target.isConnected) photoObserver.unobserve(entry.target);
        else if (entry.isIntersecting) {
          photoObserver.unobserve(entry.target);
          queuePhoto(entry.target);
        }
      });
    }, {rootMargin: '600px 0px'});
    images.forEach(image => photoObserver.observe(image));
  }

  function canSeeMealReviews(meal) {
    return meal.status === 'completed' || Boolean(memberRating(meal.id, currentMember.id));
  }

  function mealPhotoDate(meal) {
    return meal.completed_at || meal.started_at || meal.created_at;
  }

  function mealPhotos(meal) {
    return mealRatings(meal.id)
      .filter(review => review.photo_path)
      .sort((left, right) => new Date(left.rated_at) - new Date(right.rated_at))
      .map(review => ({review, meal, member: memberById(review.member_id)}));
  }

  // Nur Fotos von Fressungen, deren Bewertungen man sehen darf: abgeschlossen oder selbst bewertet.
  function photoGroups() {
    return meals
      .filter(meal => meal.status !== 'waiting' && canSeeMealReviews(meal))
      .map(meal => ({meal, photos: mealPhotos(meal)}))
      .filter(group => group.photos.length)
      .sort((left, right) => new Date(mealPhotoDate(right.meal)) - new Date(mealPhotoDate(left.meal)));
  }

  function hiddenPhotoCount() {
    return meals.filter(meal => !canSeeMealReviews(meal))
      .reduce((sum, meal) => sum + mealRatings(meal.id).filter(review => review.photo_path).length, 0);
  }

  function photoList(key) {
    if (key === 'all') return photoGroups().flatMap(group => group.photos);
    const meal = mealById(String(key || '').replace(/^meal:/, ''));
    return meal && canSeeMealReviews(meal) ? mealPhotos(meal) : [];
  }

  function photoLabel(item) {
    return `Foto von ${item.member.display_name} · ${item.meal.restaurant_name}`;
  }

  function renderPhotoTile(item, listKey) {
    const path = item.review.photo_path;
    const thumb = photoThumbPath(path);
    return `<button type="button" class="photo-tile" data-action="open-photo" data-id="${escapeHtml(path)}" data-photo-list="${escapeHtml(listKey)}" aria-label="${escapeHtml(`${photoLabel(item)} vergrößern`)}"><img data-photo-path="${escapeHtml(path)}"${thumb ? ` data-thumb-path="${escapeHtml(thumb)}"` : ''} alt="" loading="lazy" decoding="async">${memberAvatar(item.member, 'avatar avatar-sm photo-tile-who')}</button>`;
  }

  function renderPhotoGrid(items, listKey) {
    return `<div class="photo-grid">${items.map(item => renderPhotoTile(item, listKey)).join('')}</div>`;
  }

  function renderPhotoTabs(active) {
    const count = photoFeatureAvailable ? photoGroups().reduce((sum, group) => sum + group.photos.length, 0) : 0;
    return `<nav class="view-tabs" aria-label="Fressungen, Karte oder Fotos">
      <button type="button" class="view-tab${active === 'history' ? ' active' : ''}" data-view-link="history"${active === 'history' ? ' aria-current="page"' : ''}>Fressungen</button>
      <button type="button" class="view-tab${active === 'map' ? ' active' : ''}" data-view-link="map"${active === 'map' ? ' aria-current="page"' : ''}>${icon('pin')}Karte</button>
      <button type="button" class="view-tab${active === 'photos' ? ' active' : ''}" data-view-link="photos"${active === 'photos' ? ' aria-current="page"' : ''}>${icon('camera')}Fotos${count ? `<span class="view-tab-count">${count}</span>` : ''}</button>
    </nav>`;
  }

  function renderPhotoGallery() {
    $('#historyTabs').innerHTML = renderPhotoTabs('history');
    $('#photosTabs').innerHTML = renderPhotoTabs('photos');
    $('#mapTabs').innerHTML = renderPhotoTabs('map');
    const groups = photoGroups();
    const hidden = hiddenPhotoCount();
    const hiddenNote = hidden
      ? `<p class="small photo-hidden-note">${hidden} ${hidden === 1 ? 'weiteres Foto wird' : 'weitere Fotos werden'} sichtbar, sobald du selbst bewertet hast oder die Fressung abgeschlossen ist.</p>`
      : '';
    $('#photoGallery').innerHTML = groups.length
      ? groups.map(group => `<section class="photo-group">
          <div class="photo-group-head"><h2 class="card-title-wrap"><button type="button" class="card-title photo-group-title" data-action="details" data-id="${escapeHtml(group.meal.id)}">${escapeHtml(group.meal.restaurant_name)}${icon('chevron')}</button></h2><span class="small">${escapeHtml(formatDate(mealPhotoDate(group.meal)))} · ${group.photos.length} ${group.photos.length === 1 ? 'Foto' : 'Fotos'}</span></div>
          ${renderPhotoGrid(group.photos, 'all')}
        </section>`).join('') + hiddenNote
      : `<div class="empty-state">${photoFeatureAvailable ? 'Noch keine Fotos. Beim Bewerten kannst du ein Foto anhängen.' : 'Fotos sind noch nicht eingerichtet.'}</div>${hiddenNote}`;
    hydratePhotos($('#photoGallery'));
  }

  function photoSlide(item) {
    const path = item.review.photo_path;
    const thumb = photoThumbPath(path);
    return `<div class="photo-slide" role="group" aria-roledescription="Foto"><img class="photo-slide-image" data-full-path="${escapeHtml(path)}"${thumb ? ` data-thumb-path="${escapeHtml(thumb)}"` : ''} alt="${escapeHtml(photoLabel(item))}" decoding="async"></div>`;
  }

  // Lädt das aktuelle und die benachbarten Fotos in voller Größe; bis dahin steht das Vorschaubild da.
  async function loadViewerSlides(index) {
    const slides = [...$('#photoTrack').children];
    const wanted = [index, index + 1, index - 1].filter(position => slides[position]);
    const images = wanted.map(position => slides[position].querySelector('img')).filter(image => !image.dataset.loaded);
    if (!images.length) return;
    images.forEach(image => {
      const thumbUrl = signedPhotoUrl(image.dataset.thumbPath);
      if (thumbUrl && !image.getAttribute('src')) image.src = thumbUrl;
    });
    try { await signPhotoPaths(images.map(image => image.dataset.fullPath)); } catch { /* unten behandelt */ }
    images.forEach(image => {
      const url = signedPhotoUrl(image.dataset.fullPath);
      if (!url || !image.isConnected) return;
      image.dataset.loaded = 'true';
      if (image.getAttribute('src') === url) return;
      const loader = new Image();
      loader.decoding = 'async';
      loader.onload = () => { if (image.isConnected) image.src = url; };
      loader.onerror = () => image.closest('.photo-slide')?.classList.add('is-missing');
      loader.src = url;
    });
  }

  function updatePhotoViewer(index, {scroll = false} = {}) {
    if (!photoViewerItems.length) return;
    photoViewerIndex = Math.max(0, Math.min(photoViewerItems.length - 1, index));
    const item = photoViewerItems[photoViewerIndex];
    const track = $('#photoTrack');
    if (scroll) track.scrollTo({left: photoViewerIndex * track.clientWidth, behavior: 'instant'});
    $('#photoCounter').textContent = photoViewerItems.length > 1 ? `${photoViewerIndex + 1} / ${photoViewerItems.length}` : '';
    $('#photoTitle').textContent = item.member.display_name;
    $('#photoAvatar').innerHTML = memberAvatar(item.member);
    $('#photoMeta').textContent = `${item.meal.restaurant_name} · ${formatDate(item.review.rated_at || mealPhotoDate(item.meal))}`;
    $('#photoComment').textContent = item.review.comment ? `„${item.review.comment}“` : '';
    $('#photoComment').hidden = !item.review.comment;
    const onMeal = currentViewId === 'details' && selectedMealId === item.meal.id;
    $('#photoOpenMeal').hidden = onMeal;
    $('#photoOpenMeal').dataset.id = item.meal.id;
    $('#photoPrev').disabled = photoViewerIndex === 0;
    $('#photoNext').disabled = photoViewerIndex === photoViewerItems.length - 1;
    $('#photoPrev').hidden = $('#photoNext').hidden = photoViewerItems.length < 2;
    void loadViewerSlides(photoViewerIndex);
  }

  function openPhoto(button) {
    const items = photoList(button.dataset.photoList);
    const index = items.findIndex(item => item.review.photo_path === button.dataset.id);
    if (index < 0) return;
    photoViewerItems = items;
    $('#photoTrack').innerHTML = items.map(photoSlide).join('');
    // Vorschaubild sofort zeigen, wenn es schon geladen ist.
    const tileImage = button.querySelector('img[src]');
    const slideImage = $('#photoTrack').children[index].querySelector('img');
    if (tileImage) slideImage.src = tileImage.currentSrc || tileImage.src;
    openModal('photoModal', button);
    updatePhotoViewer(index, {scroll: true});
  }

  function stepPhoto(delta) {
    const track = $('#photoTrack');
    const next = Math.max(0, Math.min(photoViewerItems.length - 1, photoViewerIndex + delta));
    if (next === photoViewerIndex) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({left: next * track.clientWidth, behavior: reduce ? 'instant' : 'smooth'});
    updatePhotoViewer(next);
  }

  function bindPhotoViewer() {
    const track = $('#photoTrack');
    let frame = 0;
    track.addEventListener('scroll', () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const index = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
        if (index !== photoViewerIndex) updatePhotoViewer(index);
      });
    }, {passive: true});
    $('#photoPrev').addEventListener('click', () => stepPhoto(-1));
    $('#photoNext').addEventListener('click', () => stepPhoto(1));
    $('#photoModal').addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft') { event.preventDefault(); stepPhoto(-1); }
      if (event.key === 'ArrowRight') { event.preventDefault(); stepPhoto(1); }
    });
    window.addEventListener('resize', () => {
      if ($('#photoModal').open) track.scrollTo({left: photoViewerIndex * track.clientWidth, behavior: 'instant'});
    });
    $('#photoOpenMeal').addEventListener('click', event => {
      const meal = mealById(event.currentTarget.dataset.id);
      modalOpener = null;
      modalOpenerAction = null;
      closeModal('photoModal');
      if (meal) renderDetails(meal);
    });
    $('#photoModal').addEventListener('close', () => {
      $('#photoTrack').innerHTML = '';
      photoViewerItems = [];
    });
  }

  function openRating(meal, opener, rater = currentMember, guestToken = null) {
    selectedMealId = meal.id;
    ratingMember = rater;
    // Gäste sind keine aktiven Mitglieder: ihre Bewertung läuft über den Gastlink-Token (ohne Foto).
    ratingGuestToken = rater.is_guest ? guestToken : null;
    ratingValues = {};
    clearRatingPhoto();
    $('#ratingPhotoField').hidden = !photoFeatureAvailable || Boolean(rater.is_guest);
    $('#ratingTitle').textContent = rater.is_guest ? `${rater.display_name} bewertet ${meal.restaurant_name}` : `${meal.restaurant_name} bewerten`;
    $('#ratingGuestNote').hidden = !rater.is_guest;
    $('#ratingGuestNote').textContent = rater.is_guest ? `Gastbewertung: ${rater.display_name} bewertet auf deinem Handy. Die Bewertung zählt in den Restaurant-Score, aber nicht in Leaderboard und Mitgliederstatistik.` : '';
    $('#ratingModal .rating-list').innerHTML = CATEGORY_DEFS.map(renderRatingRow).join('');
    $$('#ratingModal .rating-stars').forEach(setupRatingStars);
    $('#ratingComment').value = '';
    $('#ratingCreatorNote').hidden = isNeutralMeal(meal) || meal.creator_member_id !== rater.id;
    openModal('ratingModal', opener);
  }

  function renderParticipantList(meal) {
    const selected = mealParticipants(meal.id);
    if (!selected.length) return '<p class="small">Noch keine Teilnehmenden eingetragen.</p>';
    const done = selected.filter(participant => memberRating(meal.id, participant.member_id)).length;
    const canAddGuest = guestFeatureAvailable && meal.status === 'running';
    return `<div class="card-head"><h2>Teilnehmende</h2><span class="count">${done} von ${selected.length} fertig</span></div><div class="member-list">${selected.map(participant => {
      const member = memberById(participant.member_id);
      const review = memberRating(meal.id, participant.member_id);
      const state = review
        ? `<span class="check">${icon('check')}Fertig</span>`
        : member.is_guest && meal.status === 'running'
          ? `<button type="button" class="secondary guest-rate-btn" data-action="guest-link" data-id="${escapeHtml(meal.id)}" data-member="${escapeHtml(member.id)}" aria-label="${escapeHtml(`Gastlink für ${member.display_name}`)}">${icon('arrow')}Gastlink</button>`
          : '<span class="pending-state">Offen</span>';
      return `<div class="member">${memberAvatar(member)}<span class="member-info"><b>${escapeHtml(member.display_name)}${member.id === currentMember.id ? ' <span class="small">(du)</span>' : ''}${guestBadge(member)}</b></span>${state}</div>`;
    }).join('')}</div>${canAddGuest ? `<button type="button" class="ghost add-guest-btn" data-action="add-guest" data-id="${escapeHtml(meal.id)}">${icon('plus')}Gast hinzufügen</button>` : ''}`;
  }

  function renderReviewPhoto(review, meal, member) {
    if (review.photo_path) {
      const label = `Foto von ${member.display_name}`;
      const thumb = photoThumbPath(review.photo_path);
      return `<button type="button" class="review-photo" data-action="open-photo" data-id="${escapeHtml(review.photo_path)}" data-photo-list="meal:${escapeHtml(meal.id)}" aria-label="${escapeHtml(label)} vergrößern"><img data-photo-path="${escapeHtml(review.photo_path)}"${thumb ? ` data-thumb-path="${escapeHtml(thumb)}"` : ''} alt="${escapeHtml(label)}" loading="lazy" decoding="async"></button>`;
    }
    if (photoFeatureAvailable && review.member_id === currentMember?.id) {
      return `<button type="button" class="secondary review-photo-add" data-action="add-photo" data-id="${escapeHtml(meal.id)}" data-member="${escapeHtml(review.member_id)}">${icon('camera')}Foto hinzufügen</button>`;
    }
    return '';
  }

  function renderReview(review, meal) {
    const member = memberById(review.member_id);
    const isCreator = review.member_id === meal.creator_member_id;
    const values = CATEGORY_DEFS.map(category => Number(review[category.key]));
    return `<article class="history-result-person">
      <div class="history-result-person-head">${memberAvatar(member)}<div class="history-result-person-title"><b>${escapeHtml(member.display_name)}</b>${member.is_guest ? '<span class="guest-badge">Gast</span>' : ''}${isCreator ? '<span class="creator-badge">Ersteller · nicht im Durchschnitt</span>' : ''}</div><span class="review-total">${icon('star')}${formatScore(weightedScore(values))}</span></div>
      <div class="history-result-categories">${CATEGORY_DEFS.map((category, index) => `
        <div class="history-result-category"><small>${renderCategoryLabel(category)}</small>
          <span class="history-result-stars" role="img" aria-label="${formatScore(values[index])} von 5 Sternen">${renderStars(values[index])}</span>
          <span class="history-result-score">${formatScore(values[index])}</span>
        </div>`).join('')}
      </div>
      ${review.comment ? `<p class="history-result-comment">„${escapeHtml(review.comment)}“</p>` : ''}
      ${renderReviewPhoto(review, meal, member)}
    </article>`;
  }

  function renderDetails(meal, {navigate = true} = {}) {
    selectedMealId = meal.id;
    const creator = memberById(meal.creator_member_id);
    const hasRated = Boolean(memberRating(meal.id, currentMember.id));
    const isParticipant = mealParticipants(meal.id).some(participant => participant.member_id === currentMember.id);
    const canSeeReviews = canSeeMealReviews(meal);
    const reviews = canSeeReviews
      ? mealRatings(meal.id).slice().sort((a, b) => new Date(a.rated_at) - new Date(b.rated_at))
      : [];
    const score = meal.status === 'completed' ? mealScore(meal) : null;
    const externalReviews = reviews.filter(review => isNeutralMeal(meal) || review.member_id !== meal.creator_member_id);
    const summaries = meal.status === 'completed' && externalReviews.length
      ? `${renderRatingSummary(externalReviews)}<p class="small">Restaurant-Ø (Essen x3 gewichtet): ${score === null ? '—' : `${formatScore(score)} ★`}. ${isNeutralMeal(meal) ? 'Alle Teilnehmendenbewertungen zählen in die Durchschnitte.' : 'Erstellerbewertungen bleiben sichtbar, zählen aber nicht in die Durchschnitte.'}${mealHasGuests(meal) ? ' Gastbewertungen zählen mit.' : ''}</p>`
      : meal.status === 'completed'
        ? '<p class="small">Kein Restaurant-Durchschnitt verfügbar: Es gibt keine Bewertung von einem anderen Teilnehmenden.</p>'
        : hasRated
          ? `<p class="small">Du hast bewertet und siehst alle bisher abgegebenen Bewertungen. Restaurant-Durchschnitte erscheinen nach Abschluss; ${isNeutralMeal(meal) ? 'alle Teilnehmendenbewertungen zählen in die Durchschnitte.' : 'Erstellerbewertungen zählen nicht in die Durchschnitte.'}</p>`
          : isParticipant
            ? `<p class="small">Bewertungen anderer Teilnehmender werden sichtbar, sobald du selbst bewertet hast. Restaurant-Durchschnitte erscheinen nach Abschluss; ${isNeutralMeal(meal) ? 'alle Teilnehmendenbewertungen zählen in die Durchschnitte.' : 'Erstellerbewertungen zählen nicht in die Durchschnitte.'}</p>`
            : '<p class="small">Als Nichtteilnehmer siehst du die Bewertungen erst nach Abschluss. Restaurant-Durchschnitte erscheinen ebenfalls nach Abschluss.</p>';
    const mapUrl = validMapsUrl(meal.maps_url);
    const location = `${escapeHtml(meal.place || 'Kein Ort hinterlegt')}${mapUrl ? ` · <a class="maps-link" href="${escapeHtml(mapUrl)}" target="_blank" rel="noopener noreferrer">Karte öffnen ↗</a>` : ''}`;
    const reviewContent = reviews.length
      ? `<div class="history-result-list">${reviews.map(review => renderReview(review, meal)).join('')}</div>`
      : `<div class="empty-state">${meal.status === 'running'
        ? isParticipant
          ? 'Bewertungen werden sichtbar, sobald du selbst bewertet hast.'
          : 'Du nimmst an dieser Fressung nicht teil.'
        : meal.status === 'waiting' ? 'Bewertet wird, sobald die Fressung gestartet ist.' : 'Noch keine Bewertungen eingetragen.'}</div>`;
    const waitingInfo = meal.status === 'waiting'
      ? `<p class="small">Die Teilnehmenden werden beim Start festgelegt. ${isNeutralMeal(meal) ? 'Jedes aktive Mitglied kann die neutrale Fressung starten.' : 'Nur der Ersteller kann die Fressung starten.'}</p>`
      : renderParticipantList(meal);
    const canStart = meal.status === 'waiting' && (isNeutralMeal(meal) || meal.creator_member_id === currentMember.id);
    const primaryAction = canStart
      ? `<button class="start-btn" data-action="detail-start" data-id="${escapeHtml(meal.id)}">${icon('arrow')}Fressung starten</button>`
      : meal.status === 'running' && isParticipant && !hasRated
        ? `<button class="rate-btn" data-action="detail-rate" data-id="${escapeHtml(meal.id)}">${icon('star')}Jetzt bewerten</button>`
        : '';
    const reviewTitle = meal.status === 'running' && isParticipant && !hasRated ? 'Deine Bewertung' : 'Bewertungen';
    const hero = meal.status === 'completed' && score !== null
      ? `<div class="detail-score"><span class="detail-score-value">${formatScore(score)}</span><span class="stars" aria-hidden="true">${renderStars(score)}</span><span class="small">Restaurant-Score</span></div>`
      : '';
    const photos = canSeeReviews ? mealPhotos(meal) : [];
    const photoCard = photos.length > 1
      ? `<div class="card detail-photos"><div class="card-head"><h2>Fotos</h2><span class="count">${photos.length}</span></div>${renderPhotoGrid(photos, `meal:${meal.id}`)}</div>`
      : '';
    $('#detailContent').innerHTML = `<header class="detail-head">
        <div class="detail-head-main"><div class="detail-status">${mealStatus(meal)}<span class="small">${escapeHtml(meal.status === 'completed' ? formatDate(meal.completed_at || meal.created_at) : `${isNeutralMeal(meal) ? 'Angelegt' : 'Vorgeschlagen'} ${relativeTime(meal.created_at)}`)}</span></div>
          <h1 class="headline" id="detailsTitle" tabindex="-1">${escapeHtml(meal.restaurant_name)}</h1>
          <p class="meta">${location} · ${isNeutralMeal(meal) ? 'neutrale Fressung' : rotationEntryForMeal(meal.id) ? `${rotationTurnLabel(rotationEntryForMeal(meal.id))} · ${escapeHtml(creator.display_name)} organisiert` : `vorgeschlagen von ${escapeHtml(creator.display_name)}`}</p>
          ${meal.note ? `<p class="detail-note">${escapeHtml(meal.note)}</p>` : ''}
          ${renderContactBlock(meal, {prominent: meal.status === 'waiting'})}
          ${primaryAction ? `<div class="detail-actions">${primaryAction}</div>` : ''}
        </div>${hero}
      </header>${photoCard}
      <div class="detail-layout${meal.status === 'completed' ? ' is-completed' : ''}"><div class="card detail-reviews"><h2>${reviewTitle}</h2>${summaries}${reviewContent}</div><div class="card detail-secondary">
        ${waitingInfo}
      </div></div>`;
    void hydratePhotos($('#detailContent'));
    ensureContact(meal);
    if (navigate) setView('details', {mealId: meal.id});
  }

  function renderStatistics() {
    const completedMeals = meals.filter(meal => meal.status === 'completed');
    const totals = new Map(members.map(member => [member.id, {
      recommendations: 0,
      scores: [],
      receivedRatings: 0
    }]));
    const categoryTotals = CATEGORY_DEFS.map(() => ({sum: 0, count: 0}));
    const restaurants = new Set();
    let totalRatings = 0;
    const mealScores = [];

    completedMeals.forEach(meal => {
      const creatorStats = isNeutralMeal(meal) ? null : totals.get(meal.creator_member_id);
      if (creatorStats) creatorStats.recommendations += 1;
      restaurants.add(meal.restaurant_name.trim().toLocaleLowerCase('de-DE'));
      const externalReviews = mealRatings(meal.id).filter(review => review.member_id !== meal.creator_member_id);
      totalRatings += mealRatings(meal.id).length;
      const validScores = [];
      externalReviews.forEach(review => {
        const values = CATEGORY_DEFS.map(category => Number(review[category.key]));
        if (!values.every(Number.isFinite)) return;
        validScores.push(weightedScore(values));
        values.forEach((value, index) => {
          categoryTotals[index].sum += value;
          categoryTotals[index].count += 1;
        });
        if (creatorStats) creatorStats.receivedRatings += 1;
      });
      if (validScores.length) {
        const average = validScores.reduce((sum, score) => sum + score, 0) / validScores.length;
        mealScores.push(average);
        if (creatorStats) creatorStats.scores.push(average);
      }
    });

    $('#statsMeals').textContent = String(completedMeals.length);
    $('#statsRatings').textContent = String(totalRatings);
    $('#statsRestaurants').textContent = String(restaurants.size);
    $('#statsGroupAverage').textContent = mealScores.length
      ? `${formatScore(mealScores.reduce((sum, score) => sum + score, 0) / mealScores.length)} ★`
      : '—';

    const ranking = members.map(member => {
      const stats = totals.get(member.id);
      const average = stats?.scores.length
        ? stats.scores.reduce((sum, score) => sum + score, 0) / stats.scores.length
        : null;
      return {member, ...stats, average};
    }).sort((left, right) => {
      if (left.average === null) return right.average === null
        ? left.member.display_name.localeCompare(right.member.display_name, 'de')
        : 1;
      if (right.average === null) return -1;
      return right.average - left.average || left.member.display_name.localeCompare(right.member.display_name, 'de');
    });
    let rank = 0;
    let priorRoundedScore = null;
    ranking.forEach((person, index) => {
      const roundedScore = person.average === null ? null : Number(person.average.toFixed(1));
      if (roundedScore !== null && roundedScore !== priorRoundedScore) rank = index + 1;
      person.rank = roundedScore === null ? null : rank;
      priorRoundedScore = roundedScore;
    });
    const unranked = ranking.filter(person => person.average === null);
    $('#leaderboardList').innerHTML = ranking.some(person => person.average !== null)
      ? ranking.filter(person => person.average !== null).map(person => {
        const label = person.average === null ? '—' : `${formatScore(person.average)} ★`;
        const barWidth = person.average === null ? 0 : Math.round(person.average / 5 * 100);
        return `<div class="rank"><div class="rank-num">${person.rank ?? '—'}</div>${memberAvatar(person.member)}<div class="rank-info"><strong>${escapeHtml(person.member.display_name)}${person.member.id === currentMember.id ? ' · du' : ''}</strong><span class="small">${person.recommendations} ${person.recommendations === 1 ? 'Empfehlung' : 'Empfehlungen'} · ${person.receivedRatings} Bewertungen</span><div class="progress"><i style="width:${barWidth}%"></i></div></div><strong class="rank-score">${label}</strong></div>`;
      }).join('') + (unranked.length ? `<p class="small unranked">Noch ohne bewertete Empfehlung: ${unranked.map(person => escapeHtml(person.member.display_name)).join(', ')}</p>` : '')
      : '<div class="empty-state">Noch keine bewerteten Empfehlungen für das Leaderboard.</div>';
    const myStats = ranking.find(person => person.member.id === currentMember.id);
    $('#statsPersonalRank').textContent = myStats?.rank ? `#${myStats.rank}` : '—';
    $('#statsPersonalAverage').textContent = myStats?.rank ? `dein Platz · Ø ${formatScore(myStats.average)} ★` : 'dein Platz · Ø —';

    const topMeals = completedMeals
      .map(meal => ({meal, score: mealScore(meal)}))
      .filter(entry => entry.score !== null)
      .sort((left, right) => right.score - left.score)
      .slice(0, 5);
    $('#topMeals').innerHTML = topMeals.length
      ? topMeals.map(entry => renderMealRow(entry.meal)).join('')
      : '<div class="empty-state">Noch keine bewerteten Fressungen.</div>';

    $('#categoryStats').innerHTML = completedMeals.length
      ? categoryTotals.map((category, index) => {
        const average = category.count ? category.sum / category.count : null;
        return average === null
          ? `<div class="stats-category"><span class="stats-category-label">${renderCategoryLabel(CATEGORY_DEFS[index])}</span><span class="small">Noch keine Bewertungen</span><span class="stats-category-value">—</span></div>`
          : `<div class="stats-category"><span class="stats-category-label">${renderCategoryLabel(CATEGORY_DEFS[index])}</span><div class="progress"><i style="width:${average / 5 * 100}%"></i></div><span class="stats-category-value">${formatScore(average)} ★</span></div>`;
      }).join('')
      : '<div class="empty-state">Noch keine abgeschlossenen Fressungen.</div>';
    $('#memberStats').innerHTML = completedMeals.length
      ? ranking.map(person => {
        const average = person.average === null ? '—' : `${formatScore(person.average)} ★`;
        return `<article class="member-stat-card"><div class="member-stat-head">${memberAvatar(person.member)}<div><strong>${escapeHtml(person.member.display_name)}${person.member.id === currentMember.id ? ' · du' : ''}</strong>${person.rank ? `<span class="small">Platz ${person.rank}</span>` : ''}</div></div>
          <div class="member-stat-metrics"><div class="member-stat-metric"><b>${person.recommendations}</b><span>Empfehlungen</span></div><div class="member-stat-metric"><b>${average}</b><span>Ø Restaurant-Score</span></div><div class="member-stat-metric"><b>${person.receivedRatings}</b><span>Bewertungen erhalten</span></div></div>
</article>`;
      }).join('')
      : '<div class="empty-state">Mitgliederstatistiken erscheinen nach der ersten abgeschlossenen Fressung.</div>';
  }

  function render() {
    const date = new Date().toLocaleDateString('de-DE', {weekday: 'long', day: '2-digit', month: 'long'});
    $('#dashboard > .topbar .eyebrow').textContent = date;
    $('#dashboard .headline').textContent = `Hallo, ${currentMember.display_name.split(/\s+/)[0]}.`;
    renderDashboard();
    renderRotation();
    scheduleRotationPoll();
    renderHistory();
    renderStatistics();
    renderPhotoGallery();
    renderMapView();
    renderSavedRestaurants();
    if (mealById(selectedMealId)) renderDetails(mealById(selectedMealId), {navigate: false});
    updateProfile();
    updateNavBadges();
    bindNavigation();
  }

  function bindNavigation() {
    $$('[data-view], [data-view-link]').forEach(button => {
      if (button.dataset.navBound) return;
      button.dataset.navBound = 'true';
      button.addEventListener('click', () => setView(button.dataset.view || button.dataset.viewLink));
    });
  }

  function openStart(meal, opener) {
    selectedMealId = meal.id;
    const selectedIds = new Set(mealParticipants(meal.id).map(participant => participant.member_id));
    selectedIds.add(meal.creator_member_id || currentMember.id);
    const fromRotation = Boolean(rotationEntryForMeal(meal.id));
    $('#startDescription').textContent = fromRotation
      ? `Wähle aus, wer dabei ist. Mindestens ${minAttendance()} müssen dabei sein, sonst verschiebt die Fressung.`
      : 'Wähle aus, wer tatsächlich dabei war.';
    $('#memberPicker').innerHTML = members.filter(member => member.is_active).map(member => `
      <label class="member-option"><input type="checkbox" value="${escapeHtml(member.id)}" ${selectedIds.has(member.id) ? 'checked' : ''}${fromRotation && member.id === meal.creator_member_id ? ' disabled' : ''}>
        ${memberAvatar(member)}<span><b>${escapeHtml(member.display_name)}</b><small class="small">${member.id === meal.creator_member_id && !isNeutralMeal(meal) ? (fromRotation ? 'Gezogen, muss dabei sein' : 'Ersteller') : member.id === currentMember.id && isNeutralMeal(meal) ? 'Startet Fressung' : ''}</small></span>
      </label>`).join('');
    startGuestNames = [];
    $('#startGuestName').value = '';
    $('#startGuestField').hidden = !guestFeatureAvailable;
    renderStartGuests();
    openModal('startModal', opener);
  }

  function renderStartGuests() {
    $('#startGuestList').innerHTML = startGuestNames.map((name, index) => `<span class="guest-chip">${escapeHtml(name)}<button type="button" class="guest-chip-remove" data-remove-guest="${index}" aria-label="${escapeHtml(`${name} entfernen`)}">${icon('close')}</button></span>`).join('');
    $('#startGuestList').hidden = !startGuestNames.length;
  }

  function addStartGuest() {
    const name = normalizeGuestName($('#startGuestName').value);
    const problem = guestNameProblem(name, startGuestNames);
    if (problem) {
      toast(problem, {error: true});
      $('#startGuestName').focus();
      return;
    }
    startGuestNames.push(name);
    setMessage($('#startModal .modal-message'), '');
    $('#startGuestName').value = '';
    renderStartGuests();
    $('#startGuestName').focus();
  }

  function normalizeGuestName(value) {
    return String(value || '').replace(/\s+/g, ' ').trim();
  }

  function guestNameProblem(name, taken = []) {
    const key = value => value.trim().toLocaleLowerCase('de-DE');
    if (!name) return 'Bitte gib den Namen des Gasts ein.';
    if (name.length > 60) return 'Der Name ist zu lang (maximal 60 Zeichen).';
    if (members.some(member => key(member.display_name) === key(name))) return `${name} ist schon Mitglied. Wähle die Person oben in der Liste aus.`;
    if (taken.some(entry => key(entry) === key(name))) return `${name} ist schon als Gast dabei.`;
    return '';
  }

  async function addMealGuest(meal, name) {
    const {data, error} = await supabase.rpc('add_meal_guest', {p_meal_id: meal.id, p_actor_member_id: currentMember.id, p_display_name: name});
    if (error) {
      const message = /member with this name/i.test(error.message || '') ? `${name} ist schon Mitglied.`
        : /already part/i.test(error.message || '') ? `${name} ist schon als Gast dabei.` : null;
      throw new Error(message || databaseErrorMessage('Gast konnte nicht hinzugefügt werden', error));
    }
    const row = Array.isArray(data) ? data[0] : data;
    return {guestId: row?.guest_id, token: row?.link_token};
  }

  function guestLinkUrl(token) {
    return `${window.location.origin}${window.location.pathname}#gast/${token}`;
  }

  async function openGuestLink(meal, guest, opener, token = null) {
    selectedMealId = meal.id;
    try {
      if (!token) {
        const {data, error} = await supabase.rpc('meal_guest_link', {p_meal_id: meal.id, p_guest_id: guest.id, p_actor_member_id: currentMember.id});
        if (error) throw new Error(databaseErrorMessage('Gastlink konnte nicht erstellt werden', error));
        token = data;
      }
    } catch (error) {
      toast(error.message, {error: true});
      return;
    }
    const url = guestLinkUrl(token);
    $('#guestLinkTitle').textContent = `Gastlink für ${guest.display_name}`;
    $('#guestLinkUrl').value = url;
    $('#guestLinkModal').dataset.member = guest.id;
    $('#guestLinkModal').dataset.token = token;
    $('#guestLinkModal').dataset.url = url;
    $('#guestLinkModal').dataset.name = guest.display_name;
    $('#shareGuestLink').hidden = typeof navigator.share !== 'function';
    setMessage($('#guestLinkModal .modal-message'), '');
    openModal('guestLinkModal', opener);
  }

  async function shareGuestLink() {
    const modal = $('#guestLinkModal');
    try {
      await navigator.share({title: 'Connoisseure', text: `${modal.dataset.name}, bewerte hier unsere Fressung:`, url: modal.dataset.url});
    } catch (error) {
      if (error?.name !== 'AbortError') void copyGuestLink();
    }
  }

  async function copyGuestLink() {
    const url = $('#guestLinkModal').dataset.url;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      $('#guestLinkUrl').select();
      document.execCommand?.('copy');
    }
    setMessage($('#guestLinkModal .modal-message'), 'Link kopiert. Schick ihn dem Gast, er bewertet dann auf seinem Handy.', {status: true});
  }

  function openGuestModal(meal, opener) {
    selectedMealId = meal.id;
    $('#guestName').value = '';
    setMessage($('#guestModal .modal-message'), '');
    openModal('guestModal', opener);
    requestAnimationFrame(() => $('#guestName').focus());
  }

  async function saveGuest() {
    const meal = mealById(selectedMealId);
    if (!meal || !currentMember) return;
    const name = normalizeGuestName($('#guestName').value);
    const taken = mealParticipants(meal.id).map(participant => memberById(participant.member_id)).filter(member => member.is_guest).map(member => member.display_name);
    const problem = guestNameProblem(name, taken);
    if (problem) {
      toast(problem, {error: true});
      $('#guestName').focus();
      return;
    }
    const button = $('#saveGuest');
    button.disabled = true;
    try {
      const {guestId, token} = await addMealGuest(meal, name);
      closeModal('guestModal');
      await refreshAndRender();
      const guest = memberById(guestId);
      const updated = mealById(meal.id);
      if (updated?.status === 'running' && guest.is_guest) {
        await openGuestLink(updated, guest, $(`[data-action="guest-link"][data-member="${CSS.escape(guestId)}"]`), token);
      } else {
        toast(`${name} ist als Gast dabei.`);
      }
    } catch (error) {
      toast(error.message, {error: true});
    } finally {
      button.disabled = false;
    }
  }

  // Welcher Bildschirm es ist, entscheidet der Button: Vorschlag für die Rotation, Sonder-Fressung oder Merkliste.
  let createModalMode = 'proposal';

  function openCreateModal(event, mode) {
    createModalMode = mode;
    updateCreateMode();
    const mine = myRotationEntry();
    if (mode === 'proposal' && mine && mine.state !== 'replace' && !$('#restaurant').value) {
      // Ändern: bisherigen Vorschlag vorausfüllen.
      $('#restaurant').value = mine.restaurant_name || '';
      $('#mealPlace').value = mine.place || '';
      $('#mapsUrl').value = mine.maps_url || '';
      $('#note').value = mine.note || '';
      updateNoteCount();
    }
    openModal('createModal', event?.currentTarget);
  }

  // Für alles, was die Gruppe sieht, ist die Notiz Pflicht; nur die private Merkliste nicht.
  function updateNoteCount() {
    $('#noteCount').textContent = `${$('#note').value.length}/${NOTE_MAX_LENGTH}`;
  }

  function createNoteRequired() {
    return createModalMode !== 'saved';
  }

  function updateCreateMode() {
    const mode = createModalMode;
    const mine = myRotationEntry();
    const replacing = mine?.state === 'replace';
    $('#createTitle').textContent = mode === 'saved' ? 'Restaurant merken' : mode === 'direct' ? 'Sonder-Fressung anlegen' : replacing ? 'Ersatz nennen' : 'Vorschlag für die Rotation';
    const noteRequired = createNoteRequired();
    $('#noteLabel').textContent = noteRequired ? 'Notiz für die Gruppe' : 'Notiz (optional)';
    $('#note').required = noteRequired;
    $('#saveCreate').textContent = mode === 'saved' ? 'Auf Merkliste speichern' : mode === 'direct' ? 'Sonder-Fressung anlegen' : replacing ? 'Ersatz eintragen' : mine ? 'Vorschlag ändern' : 'Vorschlag abgeben';
    $('#createDescription').textContent = mode === 'saved'
      ? 'Nur du siehst den Eintrag, bis du ihn vorschlägst.'
      : mode === 'direct'
        ? 'Läuft außerhalb der Rotation und zählt dort nicht. Du startest sie.'
        : replacing
          ? 'Dein Ersatz wird sofort die anstehende Fressung. Du bleibst dran.'
          : changeIsFree(mine)
            ? 'Ersetzt deinen bisherigen Vorschlag.'
            : mine
              ? 'Das löst dein goldenes Ticket ein: Danach bleibt dein Vorschlag fix, bis du dran bist.'
              : rotationState?.rotation?.status === 'running'
                ? 'Du kommst direkt in den laufenden Topf. Nur Restaurants, die ihr noch nicht kennt.'
                : 'Bleibt verdeckt, bis alle abgegeben haben. Nur Restaurants, die ihr noch nicht kennt.';
  }

  function clearCreateForm() {
    $('#restaurant').value = '';
    $('#mealPlace').value = '';
    $('#mapsUrl').value = '';
    $('#note').value = '';
    updateNoteCount();
    resetRestaurantSearch();
  }

  async function startMeal() {
    const meal = mealById(selectedMealId);
    if (!meal || !currentMember) return;
    const participantIds = $$('#memberPicker input:checked').map(input => input.value);
    if (!participantIds.length) {
      toast('Wähle mindestens eine teilnehmende Person aus.', {error: true});
      return;
    }
    if (rotationEntryForMeal(meal.id) && participantIds.length < minAttendance()) {
      toast(`Mindestens ${minAttendance()} müssen dabei sein. Sonst verschiebt die Fressung.`, {error: true});
      return;
    }
    const button = $('#confirmStart');
    setMessage($('#startModal .modal-message'), '');
    button.disabled = true;
    try {
      const {error} = await supabase.rpc(isNeutralMeal(meal) ? 'start_neutral_meal' : 'start_meal', {
        p_meal_id: meal.id,
        p_actor_member_id: currentMember.id,
        p_participant_ids: participantIds
      });
      if (error) throw new Error(databaseErrorMessage('Fressung konnte nicht gestartet werden', error));
      const failedGuests = [];
      const guestCount = startGuestNames.length;
      for (const name of startGuestNames) {
        try { await addMealGuest(meal, name); } catch { failedGuests.push(name); }
      }
      startGuestNames = [];
      closeModal('startModal');
      await refreshAndRender();
      // Mit Gästen direkt in die Details, dort liegen die Gastlinks zum Teilen.
      if (guestCount && mealById(meal.id)) renderDetails(mealById(meal.id));
      toast(failedGuests.length
        ? `Fressung gestartet. ${failedGuests.join(', ')} konnte nicht als Gast hinzugefügt werden; versuch es in den Details erneut.`
        : guestCount
          ? 'Fressung gestartet. Schick den Gästen jetzt ihren Gastlink.'
          : 'Fressung gestartet. Die ausgewählten Personen können jetzt bewerten.', {error: failedGuests.length > 0});
    } catch (error) {
      toast(error.message, {error: true});
    } finally {
      button.disabled = false;
    }
  }

  async function submitRating() {
    const meal = mealById(selectedMealId);
    if (!meal || !currentMember) return;
    const rater = ratingMember || currentMember;
    if (CATEGORY_DEFS.some(category => !Number.isFinite(ratingValues[category.key]))) {
      toast('Bitte bewerte alle vier Kategorien.', {error: true});
      return;
    }
    const comment = $('#ratingComment').value.trim();
    if (!comment) {
      toast('Bitte schreib noch einen Kommentar zu deiner Bewertung.', {error: true});
      $('#ratingComment').focus();
      return;
    }
    const button = $('#saveRating');
    setMessage($('#ratingModal .modal-message'), '');
    button.disabled = true;
    let photoPath = null;
    let photoWarning = '';
    try {
      if (ratingPhoto && !rater.is_guest) {
        setMessage($('#ratingModal .modal-message'), 'Foto wird hochgeladen …', {status: true});
        photoPath = await uploadRatingPhoto(meal, ratingPhoto, rater.id);
        setMessage($('#ratingModal .modal-message'), '');
      }
      const values = {
        p_food: ratingValues.food,
        p_service: ratingValues.service,
        p_ambience: ratingValues.ambience,
        p_value_for_money: ratingValues.value_for_money,
        p_comment: comment
      };
      const {error} = rater.is_guest
        ? await supabase.rpc('submit_guest_rating', {p_token: ratingGuestToken, ...values})
        : await supabase.rpc('submit_meal_rating', {p_meal_id: meal.id, p_member_id: rater.id, ...values});
      if (error) {
        if (photoPath) await removeUploadedPhoto(photoPath);
        throw new Error(databaseErrorMessage('Bewertung konnte nicht gespeichert werden', error));
      }
      if (photoPath) {
        try {
          await attachRatingPhoto(meal, photoPath, rater.id);
        } catch {
          photoWarning = ' Das Foto konnte nicht angehängt werden; du kannst es in den Details erneut hinzufügen.';
        }
      }
      clearRatingPhoto();
      closeModal('ratingModal');
      const waitingFor = mealParticipants(meal.id).filter(participant => participant.member_id !== rater.id && !memberRating(meal.id, participant.member_id)).length;
      await refreshAndRender();
      toast((rater.is_guest ? `${rater.display_name}s ` : '') + (waitingFor === 0
        ? 'Bewertung gespeichert. Die Fressung ist abgeschlossen!'
        : `Bewertung gespeichert. Noch ${waitingFor} ${waitingFor === 1 ? 'Bewertung steht' : 'Bewertungen stehen'} aus.`) + photoWarning);
    } catch (error) {
      toast(error.message, {error: true});
    } finally {
      button.disabled = false;
    }
  }

  async function createMeal() {
    const restaurant = $('#restaurant').value.trim();
    const place = $('#mealPlace').value.trim();
    const mapsUrl = $('#mapsUrl').value.trim();
    if (!restaurant || !place) {
      toast('Bitte gib Restaurant und Ort an.', {error: true});
      return;
    }
    if (mapsUrl && !validMapsUrl(mapsUrl)) {
      toast('Der Maps-Link muss eine gültige HTTP- oder HTTPS-Adresse sein.', {error: true});
      return;
    }
    if (createNoteRequired() && !$('#note').value.trim()) {
      toast('Bitte schreib eine Notiz für die Gruppe: Warum müssen wir genau dort hin?', {error: true});
      $('#note').focus();
      return;
    }
    const button = $('#saveCreate');
    setMessage($('#createModal .modal-message'), '');
    button.disabled = true;
    try {
      const mode = createModalMode;
      if (mode === 'proposal') {
        const message = await submitRotationEntry({restaurant, place, mapsUrl, note: $('#note').value.trim()});
        closeModal('createModal');
        clearCreateForm();
        toast(message);
        return;
      }
      if (mode === 'saved') {
        const {error} = await supabase.from('saved_restaurants').insert({
          member_id: currentMember.id,
          restaurant_name: restaurant,
          place,
          maps_url: mapsUrl || null,
          note: $('#note').value.trim() || null
        });
        if (error) throw new Error(databaseErrorMessage('Restaurant konnte nicht auf der Merkliste gespeichert werden', error));
        closeModal('createModal');
        clearCreateForm();
        await refreshAndRender();
        toast('Restaurant auf deiner Merkliste gespeichert. Nur du siehst es.');
        return;
      }
      const {error} = await supabase.from('meals').insert({
        restaurant_name: restaurant,
        place,
        maps_url: mapsUrl || null,
        note: $('#note').value.trim() || null,
        creator_member_id: currentMember.id,
        is_neutral: false,
        status: 'waiting'
      });
      if (error) throw new Error(databaseErrorMessage('Fressung konnte nicht angelegt werden', error));
      closeModal('createModal');
      clearCreateForm();
      await refreshAndRender();
      toast('Sonder-Fressung angelegt. Du kannst sie jetzt starten.');
    } catch (error) {
      toast(error.message, {error: true});
    } finally {
      button.disabled = false;
    }
  }

  async function refreshAndRender() {
    await fetchWorkspaceData();
    render();
  }

  async function createMember() {
    const name = $('#newMemberName').value.trim();
    if (!name) {
      setMessage($('#memberMessage'), 'Bitte gib deinen Vornamen ein.');
      return;
    }
    if (members.some(member => member.display_name.trim().toLocaleLowerCase('de-DE') === name.toLocaleLowerCase('de-DE'))) {
      setMessage($('#memberMessage'), 'Dieser Vorname wird bereits verwendet (Groß-/Kleinschreibung wird ignoriert). Wähle ihn oben aus oder trage einen anderen ein.');
      return;
    }
    $('#createMember').disabled = true;
    setMessage($('#memberMessage'), '');
    try {
      const {data, error} = await supabase.from('members')
        .insert({display_name: name, is_active: true})
        .select('id,display_name,is_active,created_at')
        .single();
      if (error) throw error;
      members = [...members, data].sort((left, right) => left.display_name.localeCompare(right.display_name, 'de'));
      $('#newMemberName').value = '';
      await enterApplication(data);
    } catch (error) {
      setMessage($('#memberMessage'), databaseErrorMessage('Vorname konnte nicht eingetragen werden', error));
    } finally {
      $('#createMember').disabled = false;
    }
  }

  async function signOut() {
    if (!supabase) return;
    // Wer sich abmeldet, soll auf diesem Gerät keine Nachrichten mehr bekommen.
    try { await disablePush(); } catch { /* Abmelden geht vor */ }
    const {error} = await supabase.auth.signOut();
    if (error) toast(authErrorMessage(error), {error: true});
  }

  async function deleteSavedRestaurant(id) {
    const item = savedRestaurants.find(entry => entry.id === id && entry.member_id === currentMember.id);
    if (!item) return;
    try {
      const {error} = await supabase.from('saved_restaurants').delete()
        .eq('id', item.id)
        .eq('member_id', currentMember.id);
      if (error) throw new Error(databaseErrorMessage('Restaurant konnte nicht aus der Merkliste gelöscht werden', error));
      await refreshAndRender();
      toast('Restaurant aus deiner Merkliste gelöscht.');
    } catch (error) {
      toast(error.message, {error: true});
    }
  }

  function handleAction(event) {
    // Ganze Karten sind antippbar: Ein Tipp auf eine freie Stelle wirkt wie ein Tipp auf den Titel.
    // (Ein gestrecktes ::after im Titel-Button wird von iOS Safari auf den Button beschnitten.)
    let target = event.target.closest('[data-action]');
    if (!target && !event.target.closest('a, input, textarea, select, label, details')) {
      const card = event.target.closest('[data-card-action]');
      target = card?.querySelector(`.card-title[data-action="${card.dataset.cardAction}"]`) || card;
    }
    if (!target) return;
    const action = target.dataset.action || target.dataset.cardAction;
    const meal = mealById(target.dataset.id);
    if ((action === 'start' || action === 'detail-start') && meal) openStart(meal, target);
    if (action === 'flip-hero') flipHeroCard(target.dataset.flipKey);
    if (action === 'start-not-organizer' && meal) toast(`Digga, bist du ${memberName(rotationEntryForMeal(meal.id)?.member_id)}??? Nein, also starte doch nicht die Fressung!`);
    if (action === 'cancel-meal' && meal) void cancelMeal(meal);
    if ((action === 'rate' || action === 'detail-rate') && meal) openRating(meal, target);
    if (action === 'guest-rate' && meal) {
      const guest = memberById(target.dataset.member);
      if (guest.is_guest) openRating(meal, target, guest);
    }
    if (action === 'add-guest' && meal) openGuestModal(meal, target);
    if (action === 'guest-link' && meal) {
      const guest = memberById(target.dataset.member);
      if (guest.is_guest) void openGuestLink(meal, guest, target);
    }
    if ((action === 'details' || action === 'open-meal') && meal) renderDetails(meal);
    if (action === 'open-photo') openPhoto(target);
    if (action === 'add-photo' && meal) {
      selectedMealId = meal.id;
      photoMemberId = target.dataset.member || currentMember.id;
      $('#reviewPhotoInput').value = '';
      $('#reviewPhotoInput').click();
    }
    if (action === 'delete-saved') void deleteSavedRestaurant(target.dataset.id);
    if (action === 'propose-saved') void proposeSavedRestaurant(target.dataset.id);
    if (action === 'open-saved') setView('saved');
    handleRotationAction(action, target);
  }

  function bindUi() {
    document.addEventListener('keydown', event => {
      if (['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', ' '].includes(event.key)) {
        document.body.classList.add('keyboard-navigation');
      }
    }, true);
    ['pointerdown', 'mousedown', 'touchstart'].forEach(type => {
      document.addEventListener(type, () => document.body.classList.remove('keyboard-navigation'), {capture: true, passive: true});
    });
    $('#loginForm').addEventListener('submit', async event => {
      event.preventDefault();
      if (!supabase) {
        setMessage($('#authMessage'), 'Die Supabase-Verbindung ist nicht bereit. Prüfe den CDN-Zugriff und lade die Seite erneut.');
        return;
      }
      const pin = $('#groupPin').value;
      if (!pin) {
        setMessage($('#authMessage'), 'Bitte gib den Gruppen-PIN ein.');
        return;
      }
      const button = $('#loginButton');
      const label = button.textContent;
      button.disabled = true;
      button.textContent = 'Anmeldung läuft …';
      setMessage($('#authMessage'), 'Anmeldung wird geprüft …', {status: true});
      try {
        const {data, error} = await supabase.auth.signInWithPassword({email: GROUP_EMAIL, password: pin});
        if (error) throw error;
        if (!data?.session) {
          setMessage($('#authMessage'), 'Supabase hat keine Sitzung zurückgegeben. Prüfe, ob das Gruppen-Konto aktiv ist.');
          return;
        }
        $('#groupPin').value = '';
        setMessage($('#authMessage'), 'Anmeldung erfolgreich. Gruppenmitglieder werden geladen …', {status: true});
        await activateSession(data.session);
      } catch (error) {
        setMessage($('#authMessage'), authErrorMessage(error));
      } finally {
        button.disabled = false;
        button.textContent = label;
      }
    });
    $('#chooseMember').addEventListener('click', () => {
      const member = members.find(candidate => candidate.id === $('#memberSelect').value && candidate.is_active);
      if (!member) {
        setMessage($('#memberMessage'), 'Wähle bitte einen aktiven Vornamen aus.');
        return;
      }
      void enterApplication(member);
    });
    $('#memberSelect').addEventListener('change', updateSelectedMemberName);
    $('#createMember').addEventListener('click', () => void createMember());
    $('#newMemberName').addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        void createMember();
      }
    });
    $('#cancelMemberChange').addEventListener('click', () => {
      if (!currentMember) return;
      $('#memberScreen').hidden = true;
      showApplication();
      $(accountReturnSelector).focus();
    });
    $('#memberLogout').addEventListener('click', () => void signOut());
    $('#failedLogout').addEventListener('click', () => void signOut());
    $('#confirmStart').addEventListener('click', () => void startMeal());
    $('#saveRating').addEventListener('click', () => void submitRating());
    $('#saveGuest').addEventListener('click', () => void saveGuest());
    $('#shareGuestLink').addEventListener('click', () => void shareGuestLink());
    $('#copyGuestLink').addEventListener('click', () => void copyGuestLink());
    $('#guestLinkUrl').addEventListener('focus', event => event.target.select());
    $('#rateGuestHere').addEventListener('click', () => {
      const meal = mealById(selectedMealId);
      const guest = memberById($('#guestLinkModal').dataset.member);
      closeModal('guestLinkModal');
      if (meal && guest.is_guest) openRating(meal, null, guest, $('#guestLinkModal').dataset.token);
    });
    $('#guestName').addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); void saveGuest(); }
    });
    $('#addStartGuest').addEventListener('click', addStartGuest);
    $('#startGuestName').addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); addStartGuest(); }
    });
    $('#startGuestList').addEventListener('click', event => {
      const button = event.target.closest('[data-remove-guest]');
      if (!button) return;
      startGuestNames.splice(Number(button.dataset.removeGuest), 1);
      renderStartGuests();
    });
    $('#pickRatingPhoto').addEventListener('click', () => $('#ratingPhoto').click());
    $('#ratingPhoto').addEventListener('change', event => void selectRatingPhoto(event.target.files?.[0]));
    $('#removeRatingPhoto').addEventListener('click', () => {
      clearRatingPhoto();
      $('#pickRatingPhoto').focus();
    });
    loadSignedPhotoUrls();
    bindPhotoViewer();
    $('#reviewPhotoInput').addEventListener('change', event => void addPhotoToOwnReview(mealById(selectedMealId), event.target.files?.[0]));
    $('#saveCreate').addEventListener('click', () => void createMeal());
    $('#restaurantSearchButton').addEventListener('click', () => void searchOsmRestaurants());
    $('#restaurantSearchQuery').addEventListener('input', schedulePhotonAutocomplete);
    $('#note').addEventListener('input', updateNoteCount);
    $('#restaurantSearchQuery').addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        const firstSuggestion = $('#restaurantSearchResults .photon-result');
        if (firstSuggestion) firstSuggestion.click();
        else void searchPhotonAutocomplete();
      }
    });
    $('#saveDrawDate').addEventListener('click', () => void saveDrawDate());
    $('#clearDrawDate').addEventListener('click', () => void saveDrawDate(true));
    $('#redeemTicket').addEventListener('click', () => void redeemTicket());
    $('#openSaveRestaurant').addEventListener('click', event => openCreateModal(event, 'saved'));
    $('#openSpecialMeal').addEventListener('click', event => openCreateModal(event, 'direct'));
    $$('[data-close]').forEach(button => button.addEventListener('click', () => closeModal(button.dataset.close)));
    $('#toast').addEventListener('click', hideToast);
    $('#detailBack').addEventListener('click', leaveDetails);
    $$('dialog').forEach(dialog => {
      dialog.addEventListener('focusin', keepModalInputVisible);
      dialog.addEventListener('close', () => {
        document.body.classList.remove('modal-open');
        const replacement = modalOpenerAction
          ? $$('[data-action]').find(button => button.dataset.action === modalOpenerAction.action && button.dataset.id === modalOpenerAction.id)
          : null;
        const target = modalOpener?.isConnected ? modalOpener : replacement || $(`#${currentViewId} h1`);
        if (target?.getClientRects().length) target.focus({preventScroll: true});
      });
      window.addEventListener('resize', keepModalInputVisible);
      window.visualViewport?.addEventListener('resize', keepModalInputVisible);
      dialog.addEventListener('keydown', event => {
        if (event.key !== 'Tab') return;
        const controls = [...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), textarea, select, a[href]')]
          .filter(control => control.tabIndex >= 0 && control.getClientRects().length);
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      });
    });
    document.addEventListener('keydown', event => {
      const menu = $('.account-menu');
      if (event.key === 'Escape' && menu.open) {
        menu.open = false;
        menu.querySelector('summary').focus();
      }
    });
    document.addEventListener('click', event => {
      const menu = $('.account-menu');
      if (!menu.contains(event.target)) menu.open = false;
      const accountAction = event.target.closest('[data-account-action]');
      const menuRotationAction = event.target.closest('.account-menu [data-action]');
      if (accountAction || menuRotationAction) menu.open = false;
      // Der Button wird nach der Aktion neu gezeichnet; der Fokus soll nicht ins Leere fallen.
      if (menuRotationAction) menu.querySelector('summary').focus();
      if (accountAction?.dataset.accountAction === 'change') {
        accountReturnSelector = accountAction.closest('.sidebar')
          ? '.sidebar [data-account-action="change"]'
          : '.account-menu summary';
        showMemberGate();
      }
      if (accountAction?.dataset.accountAction === 'notifications') {
        void openNotifyModal(accountAction.closest('.sidebar') ? accountAction : $('.account-menu summary'));
      }
      if (accountAction?.dataset.accountAction === 'logout') void signOut();
      handleAction(event);
    });
    bindNavigation();
  }

  function configureCreateForm() {
    $('#createModal .form-grid').innerHTML = `
      <section class="field full restaurant-search" aria-labelledby="restaurantSearchTitle">
        <div class="restaurant-search-header">
          <div><h3 id="restaurantSearchTitle">Wo soll es hingehen?</h3><p class="small">Such das Restaurant, Name, Ort und Kartenlink werden übernommen.</p></div>
        </div>
        <div class="restaurant-finder">
          <div class="restaurant-finder-results">
            <label for="restaurantSearchQuery">Restaurant oder Adresse suchen</label>
            <div class="osm-search-form"><input id="restaurantSearchQuery" type="search" maxlength="160" autocomplete="off" aria-describedby="restaurantSearchStatus" data-modal-initial-focus placeholder="z. B. Ramen Jun, Berlin"><button class="secondary" id="restaurantSearchButton" type="button">${icon('search')}Suchen</button></div>
            <div id="restaurantSearchStatus" class="small osm-status" role="status" aria-live="polite">${SEARCH_HINT}</div>
            <div id="restaurantSearchResults" class="osm-results" aria-label="Suchergebnisse"></div>
          </div>
          <div class="restaurant-map-card">
                        <iframe id="osmMapFrame" class="restaurant-map-frame" title="OpenStreetMap-Karte, zunächst Berlin" src="${OSM_INITIAL_MAP_URL}" loading="lazy" referrerpolicy="no-referrer"></iframe>
            <div class="map-attribution small">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap-Mitwirkende</a></div>
          </div>
        </div>
        <p id="osmSearchAttribution" class="osm-attribution small">Live-Vorschläge: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap-Mitwirkende</a> · <a href="https://photon.komoot.io/" target="_blank" rel="noopener noreferrer">Photon</a>. <a href="https://nominatim.openstreetmap.org/" target="_blank" rel="noopener noreferrer">Nominatim</a> erreichst du über <strong>Suchen</strong>.</p>
        <div class="field"><label for="restaurant">Restaurant</label><input id="restaurant" maxlength="160" placeholder="z. B. Ramen Jun" required></div>
        <div class="field"><label for="mealPlace">Ort</label><input id="mealPlace" maxlength="200" placeholder="z. B. Berlin-Kreuzberg" required></div>
        <div class="field"><label for="mapsUrl" id="mapsUrlLabel">OpenStreetMap-Link (optional)</label><input id="mapsUrl" type="url" placeholder="https://www.openstreetmap.org/..."></div>
        <div class="field"><label for="note" id="noteLabel">Notiz für die Gruppe</label><textarea id="note" required maxlength="${NOTE_MAX_LENGTH}" aria-describedby="noteCount" placeholder="Warum müssen wir genau dort hin?"></textarea><span class="small note-count" id="noteCount">0/${NOTE_MAX_LENGTH}</span></div>
      </section>`;
  }

  function normalizedSearchQuery(query) {
    return query.trim().normalize('NFC').replace(/\s+/g, ' ').toLocaleLowerCase('de-DE');
  }

  function loadNominatimCache() {
    if (nominatimCacheLoaded) return;
    nominatimCacheLoaded = true;
    try {
      const savedEntries = JSON.parse(localStorage.getItem(NOMINATIM_CACHE_STORAGE_KEY) || '[]');
      if (!Array.isArray(savedEntries)) return;
      savedEntries.forEach(([key, entry]) => {
        if (typeof key === 'string' && Array.isArray(entry?.results)
          && Number.isFinite(entry.expiresAt) && entry.expiresAt > Date.now()) {
          nominatimSearchCache.set(key, entry);
        }
      });
      while (nominatimSearchCache.size > NOMINATIM_CACHE_LIMIT) {
        nominatimSearchCache.delete(nominatimSearchCache.keys().next().value);
      }
    } catch {
      nominatimSearchCache.clear();
    }
  }

  function persistNominatimCache() {
    try {
      localStorage.setItem(NOMINATIM_CACHE_STORAGE_KEY, JSON.stringify([...nominatimSearchCache]));
    } catch {
      return;
    }
  }

  function getCachedNominatimResults(query) {
    loadNominatimCache();
    const key = normalizedSearchQuery(query);
    const entry = nominatimSearchCache.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      nominatimSearchCache.delete(key);
      return null;
    }
    nominatimSearchCache.delete(key);
    nominatimSearchCache.set(key, entry);
    return entry.results;
  }

  function cacheNominatimResults(query, results) {
    loadNominatimCache();
    const key = normalizedSearchQuery(query);
    nominatimSearchCache.delete(key);
    nominatimSearchCache.set(key, {results, expiresAt: Date.now() + NOMINATIM_CACHE_TTL});
    while (nominatimSearchCache.size > NOMINATIM_CACHE_LIMIT) {
      nominatimSearchCache.delete(nominatimSearchCache.keys().next().value);
    }
    persistNominatimCache();
  }

  function storedNominatimNextRequestAt() {
    try {
      return Number(localStorage.getItem(NOMINATIM_RATE_LIMIT_KEY)) || 0;
    } catch {
      return 0;
    }
  }

  function storeNominatimNextRequestAt(timestamp) {
    try {
      localStorage.setItem(NOMINATIM_RATE_LIMIT_KEY, String(timestamp));
    } catch {
      return;
    }
  }

  function nominatimCooldownEnd() {
    try {
      return Math.max(nominatimCooldownUntil, Number(localStorage.getItem(NOMINATIM_COOLDOWN_KEY)) || 0);
    } catch {
      return nominatimCooldownUntil;
    }
  }

  function storeNominatimCooldownEnd(timestamp) {
    nominatimCooldownUntil = timestamp;
    try {
      localStorage.setItem(NOMINATIM_COOLDOWN_KEY, String(timestamp));
    } catch {
      return;
    }
  }

  async function requestNominatim(url) {
    const sendRequest = async () => {
      const nextAllowedAt = Math.max(nominatimNextRequestAt, storedNominatimNextRequestAt());
      const delay = nextAllowedAt - Date.now();
      if (delay > 0) await new Promise(resolve => window.setTimeout(resolve, delay));
      nominatimNextRequestAt = Date.now() + NOMINATIM_REQUEST_INTERVAL;
      storeNominatimNextRequestAt(nominatimNextRequestAt);
      return fetch(url, {
        headers: {Accept: 'application/json'},
        referrerPolicy: 'unsafe-url'
      });
    };
    if (window.navigator?.locks?.request) {
      return window.navigator.locks.request('connoisseure-nominatim-search', sendRequest);
    }
    const request = nominatimRequestQueue.then(sendRequest, sendRequest);
    nominatimRequestQueue = request.then(() => undefined, () => undefined);
    return request;
  }

  function osmPlaceName(result) {
    const name = typeof result.name === 'string' ? result.name.trim() : '';
    return name || String(result.display_name || '').split(',')[0].trim();
  }

  function selectOsmPlace(result, selectedButton) {
    clearTimeout(photonAutocompleteTimer);
    photonAutocompleteRequestId += 1;
    const address = String(result.display_name || '').trim();
    const name = osmPlaceName(result);
    if (!address || !name) return;
    const latitude = Number(result.lat);
    const longitude = Number(result.lon);
    const hasCoordinates = Number.isFinite(latitude) && latitude >= -90 && latitude <= 90
      && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180;
    if (hasCoordinates) photonSuggestionCenter = {lat: latitude, lon: longitude};
    const mapsUrl = hasCoordinates
      ? `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=18/${latitude}/${longitude}`
      : `https://www.openstreetmap.org/search?query=${encodeURIComponent(address)}`;
    $('#restaurant').value = name;
    $('#mealPlace').value = address;
    $('#mapsUrl').value = mapsUrl;
    if (hasCoordinates) {
      const west = Math.max(-180, longitude - 0.008);
      const south = Math.max(-90, latitude - 0.005);
      const east = Math.min(180, longitude + 0.008);
      const north = Math.min(90, latitude + 0.005);
      const bbox = [west, south, east, north].map(value => value.toFixed(6)).join(',');
      const marker = `${latitude.toFixed(6)},${longitude.toFixed(6)}`;
      $('#osmMapFrame').src = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${encodeURIComponent(marker)}`;
      $('#osmMapFrame').title = `OpenStreetMap-Karte: ${name}`;
    }
    $$('#restaurantSearchResults .osm-result').forEach(button => {
      const selected = button === selectedButton;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    $('#restaurantSearchStatus').textContent = `Ausgewählt: ${name}`;
  }

  function renderNominatimResults(results) {
    const resultList = $('#restaurantSearchResults');
    const status = $('#restaurantSearchStatus');
    resultList.replaceChildren();
    const validResults = results.filter(result =>
      result && typeof result.display_name === 'string' && result.display_name.trim()
    );
    if (!validResults.length) {
      status.textContent = 'Keine passenden Orte gefunden. Prüfe die Schreibweise oder trage die Angaben manuell ein.';
      return;
    }
    validResults.forEach(result => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'osm-result';
      button.setAttribute('aria-pressed', 'false');
      const name = osmPlaceName(result);
      const title = document.createElement('strong');
      title.textContent = name || 'Unbenannter Ort';
      const address = document.createElement('span');
      address.textContent = result.display_name;
      button.append(title, address);
      button.addEventListener('click', () => selectOsmPlace(result, button));
      resultList.appendChild(button);
    });
    status.textContent = `${validResults.length} Treffer gefunden. Wähle einen Eintrag aus.`;
  }

  function photonFeatureToPlace(feature) {
    const properties = feature?.properties;
    const name = String(properties?.name || properties?.brand || '').trim();
    const coordinates = feature?.geometry?.coordinates;
    const longitude = Number(coordinates?.[0]);
    const latitude = Number(coordinates?.[1]);
    if (!name || !Number.isFinite(latitude) || latitude < -90 || latitude > 90
      || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
    const street = [properties.street, properties.housenumber].filter(Boolean).join(' ');
    const town = [properties.postcode, properties.city || properties.locality || properties.district]
      .filter(Boolean).join(' ');
    const address = [...new Set([street, town, properties.state, properties.country]
      .map(part => String(part || '').trim()).filter(Boolean))].join(', ');
    return {
      name,
      display_name: address || name,
      lat: String(latitude),
      lon: String(longitude)
    };
  }

  function renderPhotonResults(features) {
    const resultList = $('#restaurantSearchResults');
    const status = $('#restaurantSearchStatus');
    resultList.replaceChildren();
    const places = features.map(photonFeatureToPlace).filter(Boolean);
    if (!places.length) {
      status.textContent = 'Keine passenden OSM-Restaurants gefunden. Versuche einen anderen Suchbegriff oder Ort.';
      return;
    }
    places.forEach(place => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'osm-result photon-result';
      button.setAttribute('aria-pressed', 'false');
      const title = document.createElement('strong');
      title.textContent = place.name;
      const address = document.createElement('span');
      address.textContent = place.display_name;
      button.append(title, address);
      button.addEventListener('click', () => selectOsmPlace(place, button));
      resultList.appendChild(button);
    });
    status.textContent = `${places.length} OSM-Vorschläge von Photon. Wähle einen Eintrag aus.`;
  }

  function schedulePhotonAutocomplete() {
    clearTimeout(photonAutocompleteTimer);
    const query = $('#restaurantSearchQuery').value.trim();
    const requestId = ++photonAutocompleteRequestId;
    const resultList = $('#restaurantSearchResults');
    const status = $('#restaurantSearchStatus');
    if (query.length < 3) {
      resultList.replaceChildren();
      status.textContent = 'Gib mindestens drei Buchstaben ein.';
      return;
    }
    resultList.replaceChildren();
    status.textContent = 'Suche passende OSM-Restaurants …';
    photonAutocompleteTimer = window.setTimeout(() => {
      void fetchPhotonAutocomplete(query, requestId);
    }, 350);
  }

  async function searchPhotonAutocomplete() {
    clearTimeout(photonAutocompleteTimer);
    const query = $('#restaurantSearchQuery').value.trim();
    const requestId = ++photonAutocompleteRequestId;
    if (query.length < 3) {
      $('#restaurantSearchResults').replaceChildren();
      $('#restaurantSearchStatus').textContent = 'Gib mindestens drei Zeichen ein, um OSM-Restaurants vorzuschlagen.';
      return;
    }
    await fetchPhotonAutocomplete(query, requestId);
  }

  async function fetchPhotonAutocomplete(query, requestId) {
    const status = $('#restaurantSearchStatus');
    try {
      const searchUrl = new URL('https://photon.komoot.io/api/');
      searchUrl.searchParams.set('q', query);
      searchUrl.searchParams.set('limit', '8');
      searchUrl.searchParams.set('lang', 'de');
      searchUrl.searchParams.set('lat', String(photonSuggestionCenter.lat));
      searchUrl.searchParams.set('lon', String(photonSuggestionCenter.lon));
      ['amenity:restaurant', 'amenity:cafe', 'amenity:bar', 'amenity:pub', 'amenity:fast_food', 'shop:bakery']
        .forEach(tag => searchUrl.searchParams.append('osm_tag', tag));
      const response = await fetch(searchUrl, {headers: {Accept: 'application/geo+json, application/json'}});
      if (requestId !== photonAutocompleteRequestId) return;
      if (!response.ok) throw new Error(`Photon antwortete mit HTTP ${response.status}.`);
      const result = await response.json();
      if (!Array.isArray(result?.features)) throw new Error('Photon lieferte ein unerwartetes Suchergebnis.');
      if (requestId === photonAutocompleteRequestId) renderPhotonResults(result.features);
    } catch (error) {
      if (requestId === photonAutocompleteRequestId) {
        status.textContent = `OSM-Vorschläge konnten nicht geladen werden: ${error.message || 'Photon ist momentan nicht erreichbar.'}`;
      }
    }
  }

  async function searchOsmRestaurants() {
    clearTimeout(photonAutocompleteTimer);
    photonAutocompleteRequestId += 1;
    const query = $('#restaurantSearchQuery').value.trim();
    const status = $('#restaurantSearchStatus');
    const resultsList = $('#restaurantSearchResults');
    const button = $('#restaurantSearchButton');
    if (button.disabled) return;
    if (query.length < 3) {
      resultsList.replaceChildren();
      status.textContent = 'Bitte gib mindestens drei Zeichen ein.';
      return;
    }
    if (Date.now() < nominatimCooldownEnd()) {
      status.textContent = 'Die OpenStreetMap-Suche ist kurzzeitig begrenzt. Bitte warte eine Minute und versuche es dann erneut.';
      return;
    }
    button.disabled = true;
    resultsList.replaceChildren();
    status.textContent = 'Suche bei OpenStreetMap …';
    try {
      let results = getCachedNominatimResults(query);
      if (!results) {
        const searchUrl = new URL(NOMINATIM_URL);
        searchUrl.searchParams.set('q', query);
        searchUrl.searchParams.set('format', 'jsonv2');
        searchUrl.searchParams.set('addressdetails', '1');
        searchUrl.searchParams.set('limit', '5');
        searchUrl.searchParams.set('accept-language', 'de');
        const response = await requestNominatim(searchUrl);
        if (response.status === 429 || response.status === 503) {
          storeNominatimCooldownEnd(Date.now() + 60_000);
          throw new Error('Die öffentliche Suche ist ausgelastet oder hat ihr Nutzungslimit erreicht. Bitte warte mindestens eine Minute, bevor du erneut suchst.');
        }
        if (!response.ok) {
          throw new Error(`OpenStreetMap antwortete mit HTTP ${response.status}.`);
        }
        results = await response.json();
        if (!Array.isArray(results)) {
          throw new Error('OpenStreetMap lieferte ein unerwartetes Suchergebnis.');
        }
        cacheNominatimResults(query, results);
      }
      renderNominatimResults(results);
    } catch (error) {
      status.textContent = `Suche fehlgeschlagen: ${error.message || 'OpenStreetMap ist momentan nicht erreichbar.'} Du kannst die Angaben manuell eintragen.`;
    } finally {
      button.disabled = false;
    }
  }

  function resetRestaurantSearch() {
    clearTimeout(photonAutocompleteTimer);
    photonAutocompleteRequestId += 1;
    $('#restaurantSearchQuery').value = '';
    $('#restaurantSearchResults').replaceChildren();
    $('#restaurantSearchStatus').textContent = SEARCH_HINT;
  }

  // --- Push-Benachrichtigungen -------------------------------------------------
  // Der Service Worker (sw.js) kümmert sich nur um Push und hat keinen Cache,
  // damit Pull-to-refresh und die Versionsprüfung unverändert bleiben.
  const isAppleMobile = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function pushSupport() {
    if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return 'ok';
    if (isAppleMobile() && !isStandalone()) return 'ios-browser';
    return 'unsupported';
  }

  function initializeServiceWorker() {
    if (pushSupport() !== 'ok') return;
    serviceWorkerRegistration = navigator.serviceWorker.register('./sw.js', {updateViaCache: 'none'}).catch(error => {
      console.warn('Service Worker konnte nicht registriert werden', error);
      return null;
    });
    navigator.serviceWorker.addEventListener('message', event => {
      if (event.data?.type === 'open-url') void openFromNotification(event.data.url);
    });
  }

  async function openFromNotification(url) {
    if (!currentMember || !document.body.classList.contains('is-authenticated')) return;
    const {viewId, mealId} = parseRoute(new URL(url, window.location.href).hash);
    try { await refreshAndRender(); } catch { /* mit vorhandenen Daten weiter */ }
    if ($('dialog[open]')) return;
    const meal = mealById(mealId);
    if (viewId === 'details' && meal) {
      renderDetails(meal, {navigate: false});
      setView('details', {mealId: meal.id});
    } else if (viewId && viewId !== 'details') {
      setView(viewId);
    }
  }

  async function currentPushSubscription() {
    const registration = await serviceWorkerRegistration;
    return registration ? registration.pushManager.getSubscription() : null;
  }

  function base64UrlToBytes(value) {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
    return Uint8Array.from(atob(base64), character => character.charCodeAt(0));
  }

  async function fetchPushPublicKey() {
    try {
      const cached = localStorage.getItem(PUSH_KEY_STORAGE_KEY);
      if (cached) return cached;
    } catch { /* ohne Cache weiter */ }
    let publicKey = null;
    try {
      const response = await fetch(PUSH_FUNCTION_URL, {headers: {apikey: SUPABASE_PUBLISHABLE_KEY}});
      if (response.ok) publicKey = (await response.json()).publicKey;
    } catch { /* unten behandelt */ }
    if (!publicKey) throw new Error('Der Benachrichtigungs-Dienst ist noch nicht eingerichtet.');
    try { localStorage.setItem(PUSH_KEY_STORAGE_KEY, publicKey); } catch { /* egal */ }
    return publicKey;
  }

  function pushErrorMessage(action, error) {
    const message = String(error?.message || '');
    if (error?.code === 'PGRST202' || /could not find the function/i.test(message)) {
      return 'Die Datenbank ist noch nicht für Benachrichtigungen vorbereitet.';
    }
    if (/not configured/i.test(message)) return 'Der Benachrichtigungs-Dienst ist noch nicht eingerichtet.';
    if (/not registered/i.test(message)) return 'Dieses Gerät ist nicht angemeldet. Schalte die Benachrichtigungen noch einmal ein.';
    return databaseErrorMessage(action, error);
  }

  async function savePushSubscription(subscription, events) {
    const {keys} = subscription.toJSON();
    const {data, error} = await supabase.rpc('save_push_subscription', {
      p_member_id: currentMember.id,
      p_endpoint: subscription.endpoint,
      p_p256dh: keys.p256dh,
      p_auth: keys.auth,
      p_events: events,
      p_user_agent: navigator.userAgent
    });
    if (error) throw new Error(pushErrorMessage('Benachrichtigungen konnten nicht gespeichert werden', error));
    pushEvents = data || events || [];
    return pushEvents;
  }

  // Beim Start still abgleichen: hält Schlüssel und Mitglied (nach Namenswechsel) aktuell.
  async function syncPushSubscription() {
    pushEvents = null;
    if (pushSupport() !== 'ok' || Notification.permission !== 'granted') return;
    try {
      const subscription = await currentPushSubscription();
      if (subscription && currentMember) await savePushSubscription(subscription, null);
    } catch (error) {
      console.warn('Push-Abgleich fehlgeschlagen', error);
    }
  }

  async function enablePush(events) {
    // iOS erlaubt die Abfrage nur direkt nach dem Tippen, daher zuerst.
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      throw new Error(permission === 'denied'
        ? 'Benachrichtigungen sind blockiert. Erlaube sie in den Einstellungen deines Geräts.'
        : 'Ohne deine Erlaubnis können keine Benachrichtigungen kommen.');
    }
    const registration = await serviceWorkerRegistration;
    if (!registration) throw new Error('Der Browser konnte die Benachrichtigungen nicht einrichten.');
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const publicKey = await fetchPushPublicKey();
      try {
        subscription = await registration.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey)});
      } catch (error) {
        // Falls der Schlüssel inzwischen gewechselt wurde: nächstes Mal frisch laden.
        try { localStorage.removeItem(PUSH_KEY_STORAGE_KEY); } catch { /* egal */ }
        throw error;
      }
    }
    return savePushSubscription(subscription, events);
  }

  async function disablePush() {
    if (pushSupport() !== 'ok') return;
    const subscription = await currentPushSubscription();
    if (!subscription) return;
    const {error} = await supabase.rpc('delete_push_subscription', {p_endpoint: subscription.endpoint});
    await subscription.unsubscribe();
    pushEvents = null;
    if (error) throw new Error(pushErrorMessage('Benachrichtigungen konnten nicht ausgeschaltet werden', error));
  }

  async function renderNotifyModal() {
    const support = pushSupport();
    const subscription = support === 'ok' && Notification.permission === 'granted' ? await currentPushSubscription() : null;
    const active = Boolean(subscription && pushEvents);
    const blocked = support === 'ok' && Notification.permission === 'denied';
    const usable = support === 'ok' && !blocked;
    const selected = new Set(active ? pushEvents : PUSH_EVENTS.map(event => event.key));
    $('#notifyStatus').textContent = support === 'ios-browser'
      ? 'Auf dem iPhone klappt das nur in der App vom Home-Bildschirm: in Safari auf Teilen, dann „Zum Home-Bildschirm“, und die App von dort öffnen.'
      : support !== 'ok' ? 'Dieser Browser kann keine Benachrichtigungen empfangen.'
      : blocked ? 'Benachrichtigungen sind für die App blockiert. Erlaube sie in den Einstellungen (iPhone: Einstellungen → Mitteilungen → Connoisseure).'
      : active ? `An auf diesem Gerät, für ${currentMember.display_name}.`
      : 'Aus auf diesem Gerät.';
    $('#notifyEvents').hidden = !usable;
    $('#notifyEvents').innerHTML = `<legend>Worüber möchtest du informiert werden?</legend>${PUSH_EVENTS.map(event => `
      <label class="member-option"><input type="checkbox" name="pushEvent" value="${event.key}"${selected.has(event.key) ? ' checked' : ''}><span><b>${event.label}</b><small class="small">${event.hint}</small></span></label>`).join('')}`;
    $('#notifyDeviceActions').hidden = !active;
    $('#notifySave').hidden = !usable;
    $('#notifySave').textContent = active ? 'Speichern' : 'Benachrichtigungen aktivieren';
  }

  async function openNotifyModal(opener) {
    await renderNotifyModal();
    openModal('notifyModal', opener);
  }

  async function runNotifyAction(button, action, successMessage) {
    const message = $('#notifyModal .modal-message');
    setMessage(message, '');
    button.disabled = true;
    try {
      await action();
      if (successMessage) {
        closeModal('notifyModal');
        toast(successMessage, {brief: true});
      }
    } catch (error) {
      setMessage(message, error.message || String(error));
    } finally {
      button.disabled = false;
    }
  }

  function bindNotifyModal() {
    $('#notifySave').addEventListener('click', event => {
      const events = $$('#notifyEvents input:checked').map(input => input.value);
      if (!events.length) {
        void runNotifyAction(event.currentTarget, disablePush, 'Benachrichtigungen sind aus.');
        return;
      }
      void runNotifyAction(event.currentTarget, () => enablePush(events), 'Benachrichtigungen sind an.');
    });
    $('#notifyDisable').addEventListener('click', event => {
      void runNotifyAction(event.currentTarget, disablePush, 'Benachrichtigungen sind aus.');
    });
    $('#notifyTest').addEventListener('click', event => {
      void runNotifyAction(event.currentTarget, async () => {
        const subscription = await currentPushSubscription();
        if (!subscription) throw new Error('Dieses Gerät ist nicht angemeldet.');
        const {error} = await supabase.rpc('send_push_test', {p_member_id: currentMember.id, p_endpoint: subscription.endpoint});
        if (error) throw new Error(pushErrorMessage('Testnachricht fehlgeschlagen', error));
      }, 'Testnachricht ist unterwegs.');
    });
  }

  // --- Pull-to-refresh & Versionsprüfung -----------------------------------
  // Als Home-Bildschirm-App (iOS "Zum Home-Bildschirm") fehlt der Neu-laden-Knopf.
  // Nur dort wird Runterziehen zum Aktualisieren aktiviert; im normalen Browser
  // bleibt das native Verhalten unangetastet.
  const isStandalone = () => window.navigator.standalone === true
    || window.matchMedia?.('(display-mode: standalone)').matches
    || window.matchMedia?.('(display-mode: fullscreen)').matches;

  async function fetchDeployedVersion() {
    // cache: 'reload' umgeht den HTTP-Cache und legt die frische index.html
    // direkt wieder hinein, damit ein folgendes location.reload() sie nutzt.
    const response = await fetch(window.location.pathname, {cache: 'reload', credentials: 'same-origin'});
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const html = await response.text();
    return html.match(/app\.js\?v=([\w.-]+)/)?.[1] || null;
  }

  async function isNewVersionAvailable() {
    const deployed = await fetchDeployedVersion();
    return Boolean(deployed && deployed !== APP_VERSION);
  }

  function hardReload() {
    window.location.reload();
  }

  let pullRefreshRunning = false;
  async function runPullRefresh() {
    if (pullRefreshRunning) return;
    pullRefreshRunning = true;
    try {
      let newVersion = false;
      try { newVersion = await isNewVersionAvailable(); } catch { /* offline o. Ä.: trotzdem Daten laden */ }
      const signedIn = document.body.classList.contains('is-authenticated') && currentMember;
      if (newVersion || !signedIn) {
        hardReload();
        return;
      }
      await refreshAndRender();
      toast('Aktualisiert.', {brief: true});
    } catch (error) {
      toast(`Aktualisieren fehlgeschlagen: ${error.message || error}`, {error: true});
    } finally {
      pullRefreshRunning = false;
    }
  }

  function hasScrolledAncestor(element) {
    for (let node = element; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
      if (node.scrollTop > 0) return true;
    }
    return false;
  }

  function initializePullToRefresh() {
    if (!isStandalone()) return;
    document.documentElement.classList.add('standalone');
    const indicator = document.createElement('div');
    indicator.className = 'pull-refresh';
    indicator.setAttribute('aria-hidden', 'true');
    indicator.innerHTML = '<div class="pull-refresh-bubble"><svg class="pull-refresh-icon" viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5"/></svg></div>';
    document.body.append(indicator);

    let startY = null;
    let distance = 0;

    const setPull = value => {
      distance = value;
      const progress = Math.min(value / PULL_REFRESH_THRESHOLD, 1);
      indicator.style.setProperty('--pull', `${value}px`);
      indicator.style.setProperty('--pull-progress', String(progress));
      indicator.classList.toggle('visible', value > 0);
      indicator.classList.toggle('armed', value >= PULL_REFRESH_THRESHOLD);
    };

    const reset = () => {
      startY = null;
      indicator.classList.add('settling');
      setPull(0);
      window.setTimeout(() => indicator.classList.remove('settling'), 220);
    };

    document.addEventListener('touchstart', event => {
      if (pullRefreshRunning || event.touches.length !== 1) return;
      if (window.scrollY > 0 || document.body.classList.contains('modal-open') || $('dialog[open]')) return;
      if (hasScrolledAncestor(event.target) || event.target.closest?.('.leaflet-container')) return;
      startY = event.touches[0].clientY;
    }, {passive: true});

    document.addEventListener('touchmove', event => {
      if (startY === null) return;
      const delta = event.touches[0].clientY - startY;
      if (delta <= 0 || window.scrollY > 0) {
        if (distance) setPull(0);
        if (delta < 0) startY = null;
        return;
      }
      // Widerstand: je weiter man zieht, desto weniger bewegt sich der Indikator.
      setPull(Math.min(PULL_REFRESH_MAX, delta * 0.5));
    }, {passive: true});

    const finish = async () => {
      if (startY === null) return;
      const armed = distance >= PULL_REFRESH_THRESHOLD;
      if (!armed) {
        reset();
        return;
      }
      startY = null;
      indicator.classList.add('settling', 'loading');
      setPull(PULL_REFRESH_THRESHOLD);
      await runPullRefresh();
      indicator.classList.remove('loading');
      reset();
    };
    document.addEventListener('touchend', () => void finish(), {passive: true});
    document.addEventListener('touchcancel', reset, {passive: true});
  }

  // Beim Zurückkehren in die App (z. B. nach Tagen im Hintergrund) still prüfen,
  // ob inzwischen eine neue Version veröffentlicht wurde.
  let lastVersionCheck = Date.now();
  function initializeVersionCheck() {
    if (!APP_VERSION) return;
    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastVersionCheck < 60 * 1000) return;
      lastVersionCheck = Date.now();
      try {
        if (!await isNewVersionAvailable()) return;
        if ($('dialog[open]')) {
          toast(isStandalone() ? 'Neue Version verfügbar – zum Aktualisieren nach unten ziehen.' : 'Neue Version verfügbar – bitte Seite neu laden.');
        } else {
          hardReload();
        }
      } catch { /* offline: nächstes Mal */ }
    });
  }

  // Gastlink (#gast/<token>): Bewerten ohne Gruppen-PIN, nur für diese eine Fressung.
  function guestTokenFromHash() {
    const match = window.location.hash.match(/^#gast\/([0-9a-f-]{36})$/i);
    return match ? match[1] : null;
  }

  function showGuestState(title, text) {
    $('#guestForm').hidden = true;
    $('#guestPageTitle').textContent = title;
    $('#guestIntro').textContent = text;
  }

  async function initializeGuest(token) {
    $('#authScreen').hidden = true;
    $('#memberScreen').hidden = true;
    $('#guestScreen').hidden = false;
    document.title = 'Gastkritik · Connoisseure';
    if (!window.supabase?.createClient) {
      showGuestState('Keine Verbindung', 'Die Seite konnte nicht geladen werden. Prüfe die Internetverbindung und lade neu.');
      return;
    }
    supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {auth: {persistSession: false, autoRefreshToken: false}});
    const {data, error} = await supabase.rpc('guest_meal', {p_token: token});
    if (error || !data) {
      showGuestState('Link ungültig', 'Dieser Gastlink funktioniert nicht (mehr). Frag nach einem neuen Link.');
      return;
    }
    const info = Array.isArray(data) ? data[0] : data;
    $('#guestEyebrow').textContent = `${info.restaurant_name}${info.place ? ` · ${info.place}` : ''}`;
    if (info.has_rated) {
      showGuestState(`Danke, ${info.guest_name}!`, 'Deine Bewertung ist schon gespeichert.');
      return;
    }
    if (info.status !== 'running') {
      showGuestState('Bewertung beendet', 'Diese Fressung ist schon abgeschlossen.');
      return;
    }
    $('#guestPageTitle').textContent = `Hallo ${info.guest_name}!`;
    $('#guestIntro').textContent = `Du warst als Gast bei ${info.restaurant_name} dabei. Wie war's? Tipp links auf einen Stern für einen halben Punkt.`;
    ratingValues = {};
    $('#guestRatingList').innerHTML = CATEGORY_DEFS.map(renderRatingRow).join('');
    $$('#guestRatingList .rating-stars').forEach(setupRatingStars);
    $('#guestForm').hidden = false;
    $('#submitGuestRating').addEventListener('click', () => void submitGuestRating(token, info));
  }

  async function submitGuestRating(token, info) {
    const message = $('#guestMessage');
    if (CATEGORY_DEFS.some(category => !Number.isFinite(ratingValues[category.key]))) {
      setMessage(message, 'Bitte bewerte alle vier Kategorien.');
      return;
    }
    const comment = $('#guestComment').value.trim();
    if (!comment) {
      setMessage(message, 'Bitte schreib noch einen Kommentar zu deiner Bewertung.');
      $('#guestComment').focus();
      return;
    }
    const button = $('#submitGuestRating');
    button.disabled = true;
    setMessage(message, '');
    try {
      const {error} = await supabase.rpc('submit_guest_rating', {
        p_token: token,
        p_food: ratingValues.food,
        p_service: ratingValues.service,
        p_ambience: ratingValues.ambience,
        p_value_for_money: ratingValues.value_for_money,
        p_comment: comment
      });
      if (error) {
        const text = /Already rated/i.test(error.message || '') ? 'Du hast schon bewertet.'
          : /not running/i.test(error.message || '') ? 'Die Fressung ist schon abgeschlossen.'
            : databaseErrorMessage('Bewertung konnte nicht gespeichert werden', error);
        throw new Error(text);
      }
      showGuestState(`Danke, ${info.guest_name}!`, 'Deine Bewertung ist gespeichert. Die Gruppe sieht sie in der App.');
    } catch (error) {
      setMessage(message, error.message);
    } finally {
      button.disabled = false;
    }
  }

  async function initialize() {
    const guestToken = guestTokenFromHash();
    if (guestToken) {
      await initializeGuest(guestToken);
      return;
    }
    configureCreateForm();
    initializeNavigation();
    bindUi();
    initializePullToRefresh();
    initializeVersionCheck();
    initializeServiceWorker();
    bindNotifyModal();
    try {
      if (!window.supabase?.createClient) {
        showAuth('Die Supabase-Bibliothek konnte nicht geladen werden. Prüfe die Internetverbindung oder den CDN-Zugriff.');
        return;
      }
      supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
      const {data, error} = await supabase.auth.getSession();
      if (error) throw error;
      const {data: listenerData} = supabase.auth.onAuthStateChange((event, nextSession) => {
        if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED') {
          window.setTimeout(() => void activateSession(nextSession), 0);
        }
      });
      authSubscription = listenerData.subscription;
      await activateSession(data.session);
    } catch (error) {
      showAuth(`Supabase konnte nicht initialisiert werden: ${authErrorMessage(error)}`);
    }
  }

  window.addEventListener('beforeunload', () => authSubscription?.unsubscribe());
  void initialize();
})();
