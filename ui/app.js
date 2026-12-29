(() => {
  'use strict';

  const TILE_SIZE = 256;
  const MAX_LATITUDE = 85.05112878;
  const DEFAULT_VIEW = { latitude: 51.5074, longitude: -0.1278, zoom: 5 };
  const elements = Object.fromEntries([
    'deviceStatus', 'deviceLabel', 'deviceDetail', 'mapViewport', 'tileLayer', 'routeLayer', 'routeLine',
    'mapMarker', 'mapLoading', 'mapError', 'mapInstructions', 'readoutText', 'latitudeInput',
    'longitudeInput', 'setLocationButton', 'clearLocationButton', 'pointMode', 'routeMode',
    'pointControls', 'routeControls', 'routeProfile', 'routingControls', 'previewRoute', 'routeCount', 'routeHint', 'undoStopButton', 'speedInput',
    'speedValue', 'routeDistance', 'routeDuration', 'startRouteButton', 'routeButtonText',
    'clearRouteButton', 'clearRouteSimulationButton', 'zoomIn', 'zoomOut', 'recenterButton', 'toast',
    'toastMessage', 'toastCopyDetails', 'toastDismiss',
    'mapSubheading', 'historyList', 'historyCount', 'clearHistoryButton',
    'placeSearch', 'placeQuery', 'searchFeedback', 'searchResults', 'currentLocationButton',
    'devicePosition', 'locationDialog', 'importPosition', 'deviceCoordinates', 'coordinateError', 'dismissLocation',
    'simulationStatus', 'activeClearButton', 'exitButton', 'exitDialog', 'clearAndExitButton',
    'keepAndExitButton', 'cancelExitButton', 'favouriteName', 'saveFavouriteButton',
    'favouriteSelection', 'favouritesPanel', 'favouritesCount', 'favouritesList',
    'recentsPanel', 'recentsCount', 'recentsList', 'clearRecentsButton',
    'logFilePath', 'copyLogPathButton'
  ].map((id) => [id, document.getElementById(id)]));

  const HISTORY_KEY = 'location-lab-simulation-history-v1';
  const HISTORY_LIMIT = 100;
  const FAVOURITES_KEY = 'location-lab-favourites-v1';
  const RECENTS_KEY = 'location-lab-recents-v1';
  const RECENTS_LIMIT = 10;

  const state = {
    center: { ...DEFAULT_VIEW },
    zoom: DEFAULT_VIEW.zoom,
    mode: 'point',
    point: null,
    pointLabel: '',
    route: [],
    geometry: [],
    routing: null,
    advance: null,
    stopping: false,
    routePosition: null,
    viewedPosition: null,
    speed: 5,
    device: { connected: false, simulation_active: false },
    dragging: null,
    routeRunning: false,
    routeCancelled: false,
    routeSettled: null,
    exitConfirmed: false,
    tileGeneration: 0,
    toastTimer: null,
    toastDetails: '',
    toastError: false,
    lastDeviceIssue: null,
    history: readHistory(),
    favourites: readFavourites(),
    recents: readRecents()
  };

  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

  function toWorld(latitude, longitude, zoom) {
    const scale = TILE_SIZE * (2 ** zoom);
    const lat = clamp(latitude, -MAX_LATITUDE, MAX_LATITUDE) * Math.PI / 180;
    return {
      x: ((longitude + 180) / 360) * scale,
      y: (1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2 * scale
    };
  }

  function fromWorld(x, y, zoom) {
    const scale = TILE_SIZE * (2 ** zoom);
    const wrappedX = ((x % scale) + scale) % scale;
    const latitude = Math.atan(Math.sinh(Math.PI * (1 - 2 * y / scale))) * 180 / Math.PI;
    return { latitude, longitude: wrappedX / scale * 360 - 180 };
  }

  function mapPosition(point) {
    if (!point) return null;
    const bounds = elements.mapViewport.getBoundingClientRect();
    const centerWorld = toWorld(state.center.latitude, state.center.longitude, state.zoom);
    const world = TILE_SIZE * (2 ** state.zoom);
    const pointWorld = toWorld(point.latitude, point.longitude, state.zoom);
    let x = pointWorld.x;
    if (x - centerWorld.x > world / 2) x -= world;
    if (centerWorld.x - x > world / 2) x += world;
    return {
      x: x - centerWorld.x + bounds.width / 2,
      y: pointWorld.y - centerWorld.y + bounds.height / 2
    };
  }

  function renderMap() {
    const bounds = elements.mapViewport.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const generation = ++state.tileGeneration;
    const centerWorld = toWorld(state.center.latitude, state.center.longitude, state.zoom);
    const left = centerWorld.x - bounds.width / 2;
    const top = centerWorld.y - bounds.height / 2;
    const firstX = Math.floor(left / TILE_SIZE);
    const lastX = Math.floor((left + bounds.width) / TILE_SIZE);
    const firstY = Math.floor(top / TILE_SIZE);
    const lastY = Math.floor((top + bounds.height) / TILE_SIZE);
    const tileCount = 2 ** state.zoom;
    let pending = 0;
    let loaded = 0;
    elements.tileLayer.replaceChildren();
    elements.mapError.hidden = true;
    elements.mapLoading.hidden = false;

    for (let tileY = firstY; tileY <= lastY; tileY += 1) {
      if (tileY < 0 || tileY >= tileCount) continue;
      for (let tileX = firstX; tileX <= lastX; tileX += 1) {
        const wrappedX = ((tileX % tileCount) + tileCount) % tileCount;
        const image = document.createElement('img');
        image.alt = '';
        image.draggable = false;
        image.width = TILE_SIZE;
        image.height = TILE_SIZE;
        image.style.left = `${tileX * TILE_SIZE - left}px`;
        image.style.top = `${tileY * TILE_SIZE - top}px`;
        pending += 1;
        const finishTile = (isFailure) => {
          if (generation !== state.tileGeneration) return;
          if (!isFailure) loaded += 1;
          pending -= 1;
          if (pending === 0) {
            elements.mapLoading.hidden = true;
            elements.mapError.hidden = loaded > 0;
          }
        };
        image.onload = () => finishTile(false);
        image.onerror = () => finishTile(true);
        image.src = `https://tile.openstreetmap.org/${state.zoom}/${wrappedX}/${tileY}.png`;
        elements.tileLayer.append(image);
      }
    }
    if (!pending) elements.mapLoading.hidden = true;
    drawOverlays();
  }

  function drawOverlays() {
    const devicePosition = mapPosition(state.viewedPosition?.point);
    elements.devicePosition.hidden = !devicePosition;
    if (devicePosition) {
      elements.devicePosition.style.left = devicePosition.x + 'px';
      elements.devicePosition.style.top = devicePosition.y + 'px';
      elements.devicePosition.setAttribute('aria-label', state.viewedPosition.label);
    }
    const bounds = elements.mapViewport.getBoundingClientRect();
    elements.routeLayer.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
    const routePoints = pathPoints().map(mapPosition).filter(Boolean);
    elements.routeLine.setAttribute('points', routePoints.map((point) => `${point.x},${point.y}`).join(' '));
    const markerPoint = state.mode === 'route'
      ? (state.routePosition || state.route[state.route.length - 1] || null)
      : state.point;
    const position = mapPosition(markerPoint);
    if (position) {
      elements.mapMarker.hidden = false;
      elements.mapMarker.style.left = `${position.x}px`;
      elements.mapMarker.style.top = `${position.y}px`;
    } else {
      elements.mapMarker.hidden = true;
    }
  }

  function setPoint(point, updateFields = true, label = null) {
    state.point = point;
    state.pointLabel = point ? (label || formatCoordinate(point)) : '';
    if (updateFields) {
      elements.latitudeInput.value = point ? point.latitude.toFixed(6) : '';
      elements.longitudeInput.value = point ? point.longitude.toFixed(6) : '';
    }
    elements.favouriteName.value = state.pointLabel;
    elements.favouriteSelection.textContent = point
      ? `Selected: ${state.pointLabel}` : 'Select a place on the map first.';
    elements.saveFavouriteButton.disabled = !point;
    renderSummary();
    updateControls();
    drawOverlays();
  }

  function formatCoordinate(point) {
    if (!point) return 'No location selected';
    return `${point.latitude.toFixed(5)}°, ${point.longitude.toFixed(5)}°`;
  }

  let activeSearch = null;

  function resetSearch() {
    if (activeSearch) activeSearch.abort();
    activeSearch = null;
    elements.searchFeedback.textContent = '';
    elements.searchResults.replaceChildren();
  }

  function addSearchResult(feature) {
    const coords = feature?.geometry?.coordinates;
    if (feature?.geometry?.type !== 'Point' || !Array.isArray(coords)) return;
    const [longitude, latitude] = coords;
    if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
        !Number.isFinite(longitude) || Math.abs(longitude) > 180) return;
    const place = feature.properties || {};
    const street = [place.housenumber, place.street].filter(Boolean).join(' ');
    const label = [...new Set([place.name, street, place.city, place.district, place.state,
      place.postcode, place.country].filter(Boolean))].join(', ');
    if (!label) return;
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => {
      resetSearch();
      elements.placeQuery.value = label;
      const point = { latitude, longitude };
      state.center = point;
      const zoomByType = { country: 5, state: 8, county: 10, city: 12, district: 14 };
      state.zoom = zoomByType[place.type] || 16;
      if (state.mode === 'point') setPoint(point, true, label);
      renderMap();
      elements.searchFeedback.textContent = state.mode === 'point' ? 'Destination selected.' : 'Map centered on the result.';
      elements.placeQuery.focus();
    });
    item.append(button);
    elements.searchResults.append(item);
  }

  elements.placeQuery.addEventListener('input', resetSearch);
  elements.placeSearch.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      resetSearch();
      elements.placeQuery.focus();
    }
  });
  elements.placeSearch.addEventListener('submit', async (event) => {
    event.preventDefault();
    const query = elements.placeQuery.value.trim();
    resetSearch();
    if (!query) return;
    const request = new AbortController();
    activeSearch = request;
    const timeout = setTimeout(() => request.abort(), 8000);
    elements.searchFeedback.textContent = 'Searching…';
    try {
      const url = new URL('https://photon.komoot.io/api/');
      url.search = new URLSearchParams({ q: query, limit: '5' }).toString();
      const response = await fetch(url, { signal: request.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!response.ok) throw new Error('Search unavailable');
      const data = await response.json();
      if (activeSearch !== request) return;
      data.features.forEach(addSearchResult);
      elements.searchFeedback.textContent = elements.searchResults.childElementCount
        ? 'Choose a result to show it on the map.' : 'No matches. Try adding a town or postcode.';
    } catch {
      if (activeSearch === request) elements.searchFeedback.textContent = 'Search is unavailable. Try again in a moment.';
    } finally {
      clearTimeout(timeout);
      if (activeSearch === request) activeSearch = null;
    }
  });

  function renderSummary() {
    const readout = state.mode === 'route'
      ? (state.routePosition || state.route[state.route.length - 1] || null)
      : state.point;
    elements.readoutText.textContent = formatCoordinate(readout);
    elements.readoutText.parentElement.classList.toggle('has-value', Boolean(readout));
    elements.mapInstructions.hidden = state.mode === 'route' ? state.route.length > 0 : Boolean(state.point);
    elements.mapSubheading.textContent = state.mode === 'route'
      ? `${state.route.length} route ${state.route.length === 1 ? 'stop' : 'stops'} added`
      : 'Choose a point or build a route';
  }

  function updateDevice(device) {
    const wasConnected = Boolean(state.device.connected);
    const wasSimulating = Boolean(state.device.simulation_active);
    state.device = device || { connected: false, simulation_active: false };
    if (state.device.simulation_active && !wasSimulating) state.exitConfirmed = false;
    if (state.viewedPosition?.simulated) {
      const point = state.device.simulated_point;
      state.viewedPosition = point ? { ...state.viewedPosition, point } : null;
      drawOverlays();
    }
    elements.deviceStatus.dataset.state = state.device.state || 'disconnected';
    elements.deviceLabel.textContent = state.device.label || 'Waiting for iPhone or iPad';
    elements.deviceDetail.textContent = state.device.detail || 'Connect a trusted device over USB.';
    elements.simulationStatus.dataset.active = String(Boolean(state.device.simulation_active));
    elements.simulationStatus.lastChild.textContent = state.device.simulation_active
      ? 'Simulated location active' : 'No simulated location';
    elements.activeClearButton.hidden = !state.device.simulation_active;
    elements.activeClearButton.disabled = !state.device.connected || state.routeRunning;
    updateControls();

    if (wasConnected && !state.device.connected) {
      state.lastDeviceIssue = null;
      showToast(
        'Device disconnected. Reconnect and unlock it. If the simulated location remains set, clear it after reconnecting or restart the iPhone.',
        true,
        state.device.diagnostic || state.device.detail || 'The USB device connection was lost.'
      );
    } else if (!wasConnected && state.device.connected) {
      state.lastDeviceIssue = null;
      showToast('Device connected and ready.');
    } else if (['needs-setup', 'usbmux-unavailable', 'setup'].includes(state.device.state)) {
      const issueKey = `${state.device.state}|${state.device.detail}|${state.device.diagnostic || ''}`;
      if (issueKey !== state.lastDeviceIssue) {
        state.lastDeviceIssue = issueKey;
        showToast(
          `${state.device.label || 'Device problem'}. ${state.device.detail || 'Reconnect the device and try again.'}`,
          true,
          state.device.diagnostic || state.device.detail || state.device.label
        );
      }
    } else if (state.device.connected || ['connecting', 'searching'].includes(state.device.state)) {
      state.lastDeviceIssue = null;
    }
  }

  function updateControls() {
    const hasDevice = Boolean(state.device.connected);
    const hasSimulation = Boolean(state.device.simulation_active);
    elements.setLocationButton.disabled = !hasDevice || !state.point || state.routeRunning;
    elements.clearLocationButton.disabled = !hasDevice || !hasSimulation || state.routeRunning;
    elements.clearRouteSimulationButton.disabled = !hasDevice || !hasSimulation || state.routeRunning;
    elements.routeProfile.disabled = state.routeRunning;
    elements.routingControls.hidden = !elements.routeProfile.value;
    elements.previewRoute.disabled = state.routeRunning || state.route.length < 2;
    elements.previewRoute.textContent = state.routing ? 'Cancel preview' : 'Preview route';
    elements.startRouteButton.disabled = state.stopping || (!state.routeRunning && (!hasDevice || pathPoints().length < 2));
    elements.undoStopButton.disabled = state.route.length === 0 || state.routeRunning;
    elements.clearRouteButton.disabled = state.route.length === 0 || state.routeRunning;
  }

  async function refreshDevice() {
    try {
      const response = await fetch('/api/status', { cache: 'no-store' });
      const data = await response.json();
      updateDevice(data.device);
    } catch (error) {
      updateDevice({
        state: 'offline',
        label: 'Local companion not running',
        detail: 'Restart Location Lab from the PC.',
        connected: false,
        simulation_active: Boolean(state.device.simulation_active),
        simulated_point: state.device.simulated_point,
        diagnostic: error.message
      });
    }
  }

  async function refreshAppInfo() {
    try {
      const response = await fetch('/api/info', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || 'The log file location is unavailable.');
      elements.logFilePath.textContent = data.log_file;
      elements.copyLogPathButton.disabled = false;
    } catch (error) {
      elements.logFilePath.textContent = 'Unavailable';
      showErrorToast(error, 'The log file location could not be loaded.');
    }
  }

  function showErrorToast(error, fallback = 'Location Lab encountered a problem.') {
    const message = error?.message || fallback;
    const details = error?.details || error?.stack || message;
    showToast(message, true, details);
  }

  async function sendLocation(point, source = 'Single point', forceHistory = true) {
    const response = await fetch('/api/location', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(point)
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      const error = new Error(data.error || 'The location could not be sent.');
      error.details = data.details || error.message;
      throw error;
    }
    recordHistory(point, source, forceHistory);
    await refreshDevice();
  }

  function readHistory() {
    try {
      const entries = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
      if (!Array.isArray(entries)) return [];
      return entries.filter((entry) => Number.isFinite(entry.latitude)
        && Number.isFinite(entry.longitude) && Number.isFinite(entry.timestamp)
        && typeof entry.source === 'string').slice(0, HISTORY_LIMIT);
    } catch {
      return [];
    }
  }

  function recordHistory(point, source, force = false) {
    const last = state.history[0];
    const timestamp = Date.now();
    if (!force && last && last.source === source
      && timestamp - last.timestamp < 15000
      && distanceBetween(last, point) < 50) return;

    state.history.unshift({
      latitude: point.latitude,
      longitude: point.longitude,
      timestamp,
      source
    });
    state.history = state.history.slice(0, HISTORY_LIMIT);
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history)); } catch { /* Keep the current session history visible. */ }
    renderHistory();
  }

  function renderHistory() {
    elements.historyCount.textContent = `${state.history.length} saved`;
    elements.clearHistoryButton.disabled = state.history.length === 0;
    elements.historyList.replaceChildren();
    if (!state.history.length) {
      const empty = document.createElement('p');
      empty.className = 'history-empty';
      empty.textContent = 'Locations you simulate will appear here.';
      elements.historyList.append(empty);
      return;
    }

    state.history.forEach((entry) => {
      const row = document.createElement('div');
      row.className = 'history-item';
      const copy = document.createElement('div');
      copy.className = 'history-item-copy';
      const heading = document.createElement('strong');
      heading.textContent = entry.source;
      const coordinates = document.createElement('small');
      coordinates.textContent = `${entry.latitude.toFixed(5)}°, ${entry.longitude.toFixed(5)}°`;
      const time = document.createElement('time');
      time.dateTime = new Date(entry.timestamp).toISOString();
      time.textContent = new Date(entry.timestamp).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
      copy.append(heading, coordinates);
      row.append(copy, time);
      elements.historyList.append(row);
    });
  }

  function clearHistory() {
    state.history = [];
    try { localStorage.removeItem(HISTORY_KEY); } catch { /* The in-memory history is still cleared. */ }
    renderHistory();
  }

  function readFavourites() {
    try {
      const entries = JSON.parse(localStorage.getItem(FAVOURITES_KEY) || '[]');
      if (!Array.isArray(entries)) return [];
      return entries.filter((entry) => entry && typeof entry.name === 'string' && entry.name.trim()
        && Number.isFinite(entry.latitude) && Math.abs(entry.latitude) <= 90
        && Number.isFinite(entry.longitude) && Math.abs(entry.longitude) <= 180)
        .map((entry) => ({
          name: entry.name.trim().slice(0, 60),
          latitude: entry.latitude,
          longitude: entry.longitude
        }));
    } catch {
      return [];
    }
  }

  function readRecents() {
    try {
      const entries = JSON.parse(localStorage.getItem(RECENTS_KEY) || '[]');
      if (!Array.isArray(entries)) return [];
      const validEntries = entries.filter((entry) => entry && typeof entry.label === 'string' && entry.label.trim()
        && Number.isFinite(entry.latitude) && Math.abs(entry.latitude) <= 90
        && Number.isFinite(entry.longitude) && Math.abs(entry.longitude) <= 180)
        .map((entry) => ({
          label: entry.label.trim().slice(0, 120),
          latitude: entry.latitude,
          longitude: entry.longitude
        }));
      return validEntries.filter((entry, index) => validEntries.findIndex((other) => samePoint(other, entry)) === index)
        .slice(0, RECENTS_LIMIT);
    } catch {
      return [];
    }
  }

  function samePoint(a, b) {
    return Math.round(a.latitude * 1_000_000) === Math.round(b.latitude * 1_000_000)
      && Math.round(a.longitude * 1_000_000) === Math.round(b.longitude * 1_000_000);
  }

  function saveFavourites() {
    try { localStorage.setItem(FAVOURITES_KEY, JSON.stringify(state.favourites)); } catch { /* Keep this session's favourites visible. */ }
  }

  function renderFavourites() {
    elements.favouritesCount.textContent = `${state.favourites.length} saved`;
    elements.favouritesList.replaceChildren();
    if (!state.favourites.length) {
      const empty = document.createElement('p');
      empty.className = 'history-empty';
      empty.textContent = 'Save a selected place to find it here.';
      elements.favouritesList.append(empty);
      return;
    }

    state.favourites.forEach((entry, index) => {
      const row = document.createElement('div');
      row.className = 'history-item saved-place-row';
      const button = createPlaceButton(entry, entry.name, () => setSavedPlace(entry, entry.name));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'saved-place-delete';
      remove.textContent = '×';
      remove.setAttribute('aria-label', `Delete favourite ${entry.name}`);
      remove.addEventListener('click', () => {
        state.favourites.splice(index, 1);
        saveFavourites();
        renderFavourites();
      });
      row.append(button, remove);
      elements.favouritesList.append(row);
    });
  }

  function createPlaceButton(entry, label, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'saved-place-button';
    const copy = document.createElement('span');
    copy.className = 'history-item-copy';
    const heading = document.createElement('strong');
    heading.textContent = label;
    const coordinates = document.createElement('small');
    coordinates.textContent = `${entry.latitude.toFixed(5)}°, ${entry.longitude.toFixed(5)}°`;
    copy.append(heading, coordinates);
    button.append(copy);
    button.addEventListener('click', onClick);
    return button;
  }

  function recordRecent(point, label) {
    state.recents = [{
      label,
      latitude: point.latitude,
      longitude: point.longitude
    }, ...state.recents.filter((entry) => !samePoint(entry, point))].slice(0, RECENTS_LIMIT);
    try { localStorage.setItem(RECENTS_KEY, JSON.stringify(state.recents)); } catch { /* Keep this session's recents visible. */ }
    renderRecents();
  }

  function renderRecents() {
    elements.recentsCount.textContent = `${state.recents.length} ${state.recents.length === 1 ? 'place' : 'places'}`;
    elements.clearRecentsButton.disabled = state.recents.length === 0;
    elements.recentsList.replaceChildren();
    if (!state.recents.length) {
      const empty = document.createElement('p');
      empty.className = 'history-empty';
      empty.textContent = 'Places you set will appear here.';
      elements.recentsList.append(empty);
      return;
    }

    state.recents.forEach((entry) => {
      elements.recentsList.append(createPlaceButton(entry, entry.label, () => setSavedPlace(entry, entry.label)));
    });
  }

  async function setSavedPlace(entry, label) {
    const point = { latitude: entry.latitude, longitude: entry.longitude };
    setPoint(point, true, label);
    state.exitConfirmed = false;
    try {
      await sendLocation(point, label, true);
      recordRecent(point, label);
      showToast('Device location updated. Clear the simulation to restore GPS.');
    } catch (error) {
      showErrorToast(error);
      await refreshDevice();
    }
  }

  function saveFavourite() {
    const name = elements.favouriteName.value.trim();
    if (!state.point || !name) {
      showToast('Select a place and enter a name for the favourite.', true);
      return;
    }
    const existing = state.favourites.findIndex((entry) => samePoint(entry, state.point));
    const favourite = { name: name.slice(0, 60), ...state.point };
    if (existing >= 0) state.favourites[existing] = favourite;
    else state.favourites.unshift(favourite);
    saveFavourites();
    renderFavourites();
    elements.favouritesPanel.open = true;
    showToast('Favourite saved in this browser.');
  }

  function clearRecents() {
    state.recents = [];
    try { localStorage.removeItem(RECENTS_KEY); } catch { /* The in-memory recents are still cleared. */ }
    renderRecents();
  }

  async function clearSimulation() {
    const response = await fetch('/api/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}'
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      const error = new Error(data.error || 'The simulation could not be stopped.');
      error.details = data.details || error.message;
      throw error;
    }
    await refreshDevice();
  }

  function showToast(message, isError = false, details = '') {
    if (state.toastError && !isError) return;
    elements.toastMessage.textContent = message;
    elements.toast.classList.toggle('error', isError);
    elements.toast.setAttribute('role', isError ? 'alert' : 'status');
    elements.toast.setAttribute('aria-live', isError ? 'assertive' : 'polite');
    elements.toast.setAttribute('aria-hidden', 'false');
    elements.toastCopyDetails.hidden = !isError;
    elements.toastDismiss.hidden = !isError;
    elements.toast.classList.add('visible');
    state.toastError = isError;
    state.toastDetails = isError ? (details || message) : '';
    clearTimeout(state.toastTimer);
    state.toastTimer = isError
      ? null
      : setTimeout(() => {
        elements.toast.classList.remove('visible');
        elements.toast.setAttribute('aria-hidden', 'true');
      }, 4500);
  }

  async function copyText(text, button, defaultLabel) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (error) {
      const temporary = document.createElement('textarea');
      temporary.value = text;
      temporary.setAttribute('readonly', '');
      temporary.style.position = 'fixed';
      temporary.style.opacity = '0';
      document.body.append(temporary);
      temporary.select();
      const copied = document.execCommand('copy');
      temporary.remove();
      if (!copied) throw error;
    }
    button.textContent = 'Copied';
    setTimeout(() => { button.textContent = defaultLabel; }, 1600);
  }

  async function setSelectedLocation() {
    if (!state.point) return;
    elements.setLocationButton.disabled = true;
    state.exitConfirmed = false;
    try {
      await sendLocation(state.point, 'Single point', true);
      recordRecent(state.point, state.pointLabel);
      showToast('Device location updated. Clear the simulation to restore GPS.');
    } catch (error) {
      showErrorToast(error);
      await refreshDevice();
    }
  }

  async function stopAndRestore() {
    try {
      await clearSimulation();
      showToast('Simulation stopped. The device has returned to real GPS.');
    } catch (error) {
      showErrorToast(error);
      await refreshDevice();
    }
  }

  function closeAfterExit(message) {
    state.exitConfirmed = true;
    showToast(message);
    setTimeout(async () => {
      try {
        if (window.pywebview?.api) await window.pywebview.api.confirm_exit();
        window.close();
      } catch (error) {
        showErrorToast(error, 'Location Lab could not close safely.');
      }
    }, 1200);
  }

  async function requestExit(forceActive = false) {
    if (!forceActive) await refreshDevice();
    if (!forceActive && !state.device.simulation_active) {
      closeAfterExit('No simulated location is active. You can close this tab.');
      return;
    }
    if (!elements.exitDialog.open) elements.exitDialog.showModal();
  }

  window.locationLab = {
    requestExitFromHost: () => requestExit(true)
  };

  async function clearAndExit() {
    elements.clearAndExitButton.disabled = true;
    elements.keepAndExitButton.disabled = true;
    try {
      if (state.routeRunning && state.routeSettled) {
        state.routeCancelled = true;
        await state.routeSettled;
      }
      await clearSimulation();
      elements.exitDialog.close();
      closeAfterExit('Location cleared — safe to close');
    } catch (error) {
      showErrorToast(error);
      await refreshDevice();
    } finally {
      elements.clearAndExitButton.disabled = false;
      elements.keepAndExitButton.disabled = false;
    }
  }

  function keepAndExit() {
    state.routeCancelled = true;
    elements.exitDialog.close();
    closeAfterExit('Location kept — restart your iPhone or toggle Location Services to reset');
  }

  window.addEventListener('beforeunload', (event) => {
    if (!state.device.simulation_active || state.exitConfirmed) return;
    event.preventDefault();
    event.returnValue = '';
  });

  function setMode(mode) {
    if (state.routeRunning) return;
    state.mode = mode;
    const isPoint = mode === 'point';
    elements.pointMode.classList.toggle('active', isPoint);
    elements.pointMode.setAttribute('aria-selected', String(isPoint));
    elements.routeMode.classList.toggle('active', !isPoint);
    elements.routeMode.setAttribute('aria-selected', String(!isPoint));
    elements.pointControls.hidden = !isPoint;
    elements.routeControls.hidden = isPoint;
    elements.mapViewport.style.cursor = 'crosshair';
    renderSummary();
    drawOverlays();
  }

  function addRoutePoint(point) {
    if (state.routeRunning) return;
    invalidateRoute();
    state.route.push(point);
    state.routePosition = point;
    renderRouteDetails();
    renderSummary();
    updateControls();
    drawOverlays();
  }

  function pathPoints() {
    return elements.routeProfile.value ? state.geometry : state.route;
  }

  function invalidateRoute() {
    state.routing?.abort();
    state.routing = null;
    state.geometry = [];
    state.routePosition = null;
  }

  elements.routeProfile.addEventListener('change', () => {
    invalidateRoute();
    renderRouteDetails();
    renderSummary();
  });

  elements.previewRoute.addEventListener('click', async () => {
    const cancel = Boolean(state.routing);
    invalidateRoute();
    const request = new AbortController();
    if (!cancel) state.routing = request;
    renderRouteDetails();
    renderSummary();
    if (cancel) return;
    const timer = setTimeout(() => request.abort(), 10000);
    try {
      const response = await fetch('/api/route', {
        method: 'POST',
        signal: request.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile: elements.routeProfile.value, stops: state.route })
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || 'No route found.');
      if (state.routing !== request) return;
      state.geometry = data.points;
      state.routePosition = data.points[0];
    } catch (error) {
      if (state.routing === request) {
        showErrorToast(request.signal.aborted ? new Error('Route preview timed out.') : error);
      }
    } finally {
      clearTimeout(timer);
      if (state.routing === request) {
        state.routing = null;
        renderRouteDetails();
        renderSummary();
      }
    }
  });

  function renderRouteDetails() {
    elements.routeCount.textContent = String(state.route.length);
    elements.routeHint.textContent = state.route.length === 0
      ? 'Click the map to add route points'
      : state.route.length === 1 ? 'Add one more stop to play this route' : 'Click the map to add another stop';
    const points = pathPoints();
    if (elements.routeProfile.value && state.route.length >= 2) {
      elements.routeHint.textContent = state.routing ? 'Finding a path…'
        : points.length ? 'Preview ready · stops snapped to path' : 'Preview a path before playing';
    }
    const meters = routeDistance(points);
    elements.routeDistance.textContent = points.length < 2 ? '—' : formatDistance(meters);
    elements.routeDuration.textContent = points.length < 2 ? '—' : formatDuration(meters / (state.speed * 1000 / 3600));
    updateControls();
    drawOverlays();
  }

  function routeDistance(points) {
    let total = 0;
    for (let index = 1; index < points.length; index += 1) total += distanceBetween(points[index - 1], points[index]);
    return total;
  }

  function distanceBetween(a, b) {
    const rad = Math.PI / 180;
    const lat1 = a.latitude * rad;
    const lat2 = b.latitude * rad;
    const dLat = (b.latitude - a.latitude) * rad;
    const dLon = (((b.longitude - a.longitude + 540) % 360) - 180) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }

  function formatDistance(meters) {
    if (meters < 1000) return `${Math.round(meters)} m`;
    const kilometers = meters / 1000;
    return `${kilometers < 10 ? kilometers.toFixed(1) : Math.round(kilometers)} km`;
  }

  function formatDuration(seconds) {
    const totalMinutes = Math.max(1, Math.ceil(seconds / 60));
    if (totalMinutes < 60) return `${totalMinutes} min`;
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return minutes ? `${hours} hr ${minutes} min` : `${hours} hr`;
  }

  function interpolate(a, b, fraction) {
    const deltaLongitude = ((b.longitude - a.longitude + 540) % 360) - 180;
    const longitude = ((a.longitude + deltaLongitude * fraction + 540) % 360) - 180;
    return {
      latitude: a.latitude + (b.latitude - a.latitude) * fraction,
      longitude
    };
  }

  function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

  async function playRoute() {
    if (state.routeRunning) {
      state.routeCancelled = true;
      state.stopping = true;
      elements.routeButtonText.textContent = 'Stopping…';
      elements.startRouteButton.disabled = true;
      try {
        if (state.routeSettled) await state.routeSettled;
        await clearSimulation();
        showToast('Route stopped. The device has returned to real GPS.');
      } catch (error) {
        showErrorToast(error);
      } finally {
        state.routeRunning = false;
        state.stopping = false;
        state.routePosition = pathPoints()[0] || null;
        drawOverlays();
        setRouteButton(false);
        updateControls();
        renderSummary();
      }
      return;
    }
    if (pathPoints().length < 2 || state.stopping) return;
    state.routeRunning = true;
    state.routeCancelled = false;
    state.exitConfirmed = false;
    let finishRoute;
    state.routeSettled = new Promise((resolve) => { finishRoute = resolve; });
    setRouteButton(true);
    updateControls();
    const points = pathPoints().slice();
    try {
      state.routePosition = points[0];
      await sendLocation(points[0], 'Route', true);
      showToast('Route started. The simulated location is moving along your route.');
      // Carry overshoot across short edges and account for time spent sending.
      let previous = performance.now();
      let remaining = 0;
      state.advance = () => {
        const now = performance.now();
        remaining += (now - previous) * state.speed / 3600;
        previous = now;
      };
      let index = 1;
      while (!state.routeCancelled && index < points.length) {
        await sleep(250);
        if (state.routeCancelled) break;
        state.advance();
        while (index < points.length) {
          const from = points[index - 1];
          const to = points[index];
          const length = distanceBetween(from, to);
          if (remaining < length) {
            state.routePosition = interpolate(from, to, remaining / length);
            break;
          }
          remaining -= length;
          state.routePosition = to;
          index += 1;
        }
        await sendLocation(state.routePosition, 'Route', false);
        renderSummary();
        drawOverlays();
      }
      if (!state.routeCancelled) {
        state.routePosition = points[points.length - 1];
        recordHistory(state.routePosition, 'Route', true);
        recordRecent(state.routePosition, formatCoordinate(state.routePosition));
        showToast('Route complete. The simulated location remains at the final stop.');
      }
    } catch (error) {
      showErrorToast(error);
      await refreshDevice();
    } finally {
      state.advance = null;
      state.routeRunning = state.stopping;
      const finish = state.routeSettled;
      state.routeSettled = null;
      if (!state.stopping) setRouteButton(false);
      updateControls();
      renderSummary();
      drawOverlays();
      finish?.();
    }
  }

  function setRouteButton(running) {
    elements.routeButtonText.textContent = running ? 'Stop route' : 'Play route';
    elements.startRouteButton.querySelector('.button-icon').textContent = running ? '■' : '▶';
    elements.startRouteButton.classList.toggle('route-stop', running);
    elements.routeButtonText.parentElement.setAttribute('aria-label', running ? 'Stop route' : 'Play route');
  }

  function updateSpeed() {
    state.advance?.();
    state.speed = Number(elements.speedInput.value);
    elements.speedValue.textContent = String(state.speed);
    const percent = ((state.speed - 1) / 119) * 100;
    elements.speedInput.style.background = `linear-gradient(to right, var(--green) 0%, var(--green) ${percent}%, #e2e9e8 ${percent}%, #e2e9e8 100%)`;
    document.querySelectorAll('.preset').forEach((button) => {
      button.classList.toggle('active', Number(button.dataset.speed) === state.speed);
    });
    renderRouteDetails();
  }

  function handleMapClick(event) {
    const bounds = elements.mapViewport.getBoundingClientRect();
    const centerWorld = toWorld(state.center.latitude, state.center.longitude, state.zoom);
    const point = fromWorld(
      centerWorld.x + event.clientX - bounds.left - bounds.width / 2,
      centerWorld.y + event.clientY - bounds.top - bounds.height / 2,
      state.zoom
    );
    if (state.mode === 'route') addRoutePoint(point);
    else setPoint(point);
  }

  elements.mapViewport.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    state.dragging = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false, lastX: event.clientX, lastY: event.clientY };
    elements.mapViewport.setPointerCapture(event.pointerId);
  });

  elements.mapViewport.addEventListener('pointermove', (event) => {
    if (!state.dragging || state.dragging.pointerId !== event.pointerId) return;
    const dx = event.clientX - state.dragging.lastX;
    const dy = event.clientY - state.dragging.lastY;
    if (Math.hypot(event.clientX - state.dragging.x, event.clientY - state.dragging.y) > 4) state.dragging.moved = true;
    state.dragging.lastX = event.clientX;
    state.dragging.lastY = event.clientY;
    if (state.dragging.moved) {
      elements.mapViewport.classList.add('dragging');
      const center = toWorld(state.center.latitude, state.center.longitude, state.zoom);
      const next = fromWorld(center.x - dx, center.y - dy, state.zoom);
      state.center = next;
      renderMap();
    }
  });

  elements.mapViewport.addEventListener('pointerup', (event) => {
    if (!state.dragging || state.dragging.pointerId !== event.pointerId) return;
    const wasClick = !state.dragging.moved;
    state.dragging = null;
    elements.mapViewport.classList.remove('dragging');
    if (wasClick) handleMapClick(event);
  });

  elements.mapViewport.addEventListener('pointercancel', () => {
    state.dragging = null;
    elements.mapViewport.classList.remove('dragging');
  });

  elements.mapViewport.addEventListener('wheel', (event) => {
    event.preventDefault();
    if (!event.deltaY) return;
    const nextZoom = clamp(state.zoom + (event.deltaY < 0 ? 1 : -1), 2, 18);
    if (nextZoom === state.zoom) return;
    const bounds = elements.mapViewport.getBoundingClientRect();
    const dx = event.clientX - bounds.left - bounds.width / 2;
    const dy = event.clientY - bounds.top - bounds.height / 2;
    const center = toWorld(state.center.latitude, state.center.longitude, state.zoom);
    const scale = 2 ** (nextZoom - state.zoom);
    const worldHeight = TILE_SIZE * 2 ** nextZoom;
    state.center = fromWorld((center.x + dx) * scale - dx,
      clamp((center.y + dy) * scale - dy, 0, worldHeight), nextZoom);
    state.zoom = nextZoom;
    renderMap();
  }, { passive: false });

  function showDevicePosition(point, simulated) {
    const label = simulated ? 'Current simulated device position' : 'Position copied from your device';
    state.viewedPosition = { point, simulated, label };
    state.center = point;
    state.zoom = 16;
    renderMap();
    showToast(label);
  }

  elements.currentLocationButton.addEventListener('click', async () => {
    await refreshDevice();
    const point = state.device.simulated_point;
    if (point) {
      showDevicePosition(point, true);
      return;
    }
    elements.coordinateError.textContent = '';
    elements.deviceCoordinates.value = '';
    if (!elements.locationDialog.open) elements.locationDialog.showModal();
  });
  elements.dismissLocation.addEventListener('click', () => elements.locationDialog.close());
  elements.importPosition.addEventListener('submit', (event) => {
    event.preventDefault();
    let coordinates = elements.deviceCoordinates.value.trim();
    if (/^https?:\/\//i.test(coordinates)) {
      try {
        const url = new URL(coordinates);
        const params = url.searchParams;
        coordinates = url.hostname === 'maps.apple.com'
          ? params.get('coordinate') || params.get('ll') || '' : '';
      } catch { coordinates = ''; }
    }
    const pair = coordinates.match(/^\(?\s*([+-]?\d+(?:\.\d+)?)\s*°?\s*([NS]?)\s*[,;]\s*([+-]?\d+(?:\.\d+)?)\s*°?\s*([EW]?)\s*\)?$/i);
    if (!pair || Math.abs(Number(pair[1])) > 90 || Math.abs(Number(pair[3])) > 180) {
      elements.coordinateError.textContent = 'Paste latitude, longitude from the pin. A shortened link has no coordinates.';
      return;
    }
    elements.locationDialog.close();
    const latitude = pair[2] ? Math.abs(Number(pair[1])) * (/S/i.test(pair[2]) ? -1 : 1) : Number(pair[1]);
    const longitude = pair[4] ? Math.abs(Number(pair[3])) * (/W/i.test(pair[4]) ? -1 : 1) : Number(pair[3]);
    showDevicePosition({ latitude, longitude }, false);
  });

  elements.zoomIn.addEventListener('click', () => { state.zoom = clamp(state.zoom + 1, 2, 18); renderMap(); });
  elements.zoomOut.addEventListener('click', () => { state.zoom = clamp(state.zoom - 1, 2, 18); renderMap(); });
  elements.recenterButton.addEventListener('click', () => { state.center = { ...DEFAULT_VIEW }; state.zoom = DEFAULT_VIEW.zoom; renderMap(); });
  elements.pointMode.addEventListener('click', () => setMode('point'));
  elements.routeMode.addEventListener('click', () => setMode('route'));
  elements.setLocationButton.addEventListener('click', setSelectedLocation);
  elements.clearLocationButton.addEventListener('click', stopAndRestore);
  elements.activeClearButton.addEventListener('click', stopAndRestore);
  elements.clearRouteSimulationButton.addEventListener('click', stopAndRestore);
  elements.exitButton.addEventListener('click', () => requestExit());
  elements.clearAndExitButton.addEventListener('click', clearAndExit);
  elements.keepAndExitButton.addEventListener('click', keepAndExit);
  elements.cancelExitButton.addEventListener('click', () => elements.exitDialog.close());
  elements.toastDismiss.addEventListener('click', () => {
    clearTimeout(state.toastTimer);
    state.toastError = false;
    state.toastDetails = '';
    elements.toast.classList.remove('visible');
    elements.toast.setAttribute('aria-hidden', 'true');
  });
  elements.toastCopyDetails.addEventListener('click', async () => {
    try {
      await copyText(state.toastDetails, elements.toastCopyDetails, 'Copy details');
    } catch (error) {
      showErrorToast(error, 'Technical details could not be copied.');
    }
  });
  elements.copyLogPathButton.addEventListener('click', async () => {
    try {
      await copyText(elements.logFilePath.textContent, elements.copyLogPathButton, 'Copy path');
    } catch (error) {
      showErrorToast(error, 'The log file path could not be copied.');
    }
  });
  elements.startRouteButton.addEventListener('click', playRoute);
  elements.clearHistoryButton.addEventListener('click', clearHistory);
  elements.saveFavouriteButton.addEventListener('click', saveFavourite);
  elements.clearRecentsButton.addEventListener('click', clearRecents);

  elements.latitudeInput.addEventListener('input', updateManualPoint);
  elements.longitudeInput.addEventListener('input', updateManualPoint);
  function updateManualPoint() {
    const latitude = Number(elements.latitudeInput.value);
    const longitude = Number(elements.longitudeInput.value);
    const valid = elements.latitudeInput.value !== '' && elements.longitudeInput.value !== ''
      && Number.isFinite(latitude) && Number.isFinite(longitude)
      && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
    setPoint(valid ? { latitude, longitude } : null, false);
  }

  elements.undoStopButton.addEventListener('click', () => {
    invalidateRoute();
    state.route.pop();
    state.routePosition = state.route[state.route.length - 1] || null;
    renderRouteDetails();
    renderSummary();
  });

  elements.clearRouteButton.addEventListener('click', () => {
    invalidateRoute();
    state.route = [];
    state.routePosition = null;
    renderRouteDetails();
    renderSummary();
  });

  elements.speedInput.addEventListener('input', updateSpeed);
  document.querySelectorAll('.preset').forEach((button) => {
    button.addEventListener('click', () => {
      elements.speedInput.value = button.dataset.speed;
      updateSpeed();
    });
  });

  const resizeObserver = new ResizeObserver(() => renderMap());
  resizeObserver.observe(elements.mapViewport);
  updateSpeed();
  renderHistory();
  renderFavourites();
  renderRecents();
  renderSummary();
  renderMap();
  refreshAppInfo();
  refreshDevice();
  setInterval(refreshDevice, 2500);
})();

