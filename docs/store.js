(() => {
  'use strict';

  const server = window.BIOGRAF_API === true;
  const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
  const error = (status, message) => Object.assign(new Error(message), { status });

  function validSeats(seats) {
    return Array.isArray(seats) && seats.length >= 1 && seats.length <= 6 &&
      new Set(seats).size === seats.length &&
      [...seats].every(seat => typeof seat === 'string' && /^[A-F](?:[1-9]|10)$/.test(seat));
  }

  // The server identifies each visitor using an HttpOnly cookie.
  async function request(path, method = 'GET', body) {
    const options = { method, credentials: 'same-origin', cache: 'no-store' };
    if (body) {
      options.headers = { 'Content-Type': 'application/json' };
      options.body = JSON.stringify(body);
    }

    let response;
    try {
      response = await fetch('/api/' + path, options);
    } catch {
      throw error(503, 'Could not reach the cinema server.');
    }
    if (!response.ok) throw error(response.status, 'The server rejected the request.');
    if (response.status === 204) return;
    try {
      return await response.json();
    } catch {
      throw error(502, 'Invalid response from the cinema server.');
    }
  }

  // Each demo booking has its own key so tabs cannot overwrite the entire list.
  // If the browser blocks storage, keep bookings in memory until the next reload.
  const prefix = 'biograf:booking:v1:';
  const memory = new Map();

  function openStorage() {
    try {
      const storage = window.localStorage;
      const probe = prefix + 'test';
      storage.setItem(probe, '1');
      storage.removeItem(probe);
      return storage;
    } catch {
      return null;
    }
  }

  const storage = server ? null : openStorage();

  function records() {
    if (!storage) return memory.entries();
    const entries = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key?.startsWith(prefix)) entries.push([key.slice(prefix.length), storage.getItem(key)]);
    }
    return entries;
  }

  async function localAction(action, write = false) {
    try {
      // Re-read and check availability inside the lock on every write.
      if (write && storage && window.navigator?.locks) {
        return await window.navigator.locks.request(prefix, action);
      }
      return action();
    } catch (reason) {
      if (reason?.status) throw reason;
      throw error(503, 'Could not read or save the bookings.');
    }
  }

  const films = [
    ['askepot', 1, ['13:00', '16:30', '20:00']],
    ['rapunzel', 2, ['12:30', '15:30', '19:30']],
    ['havfrue', 3, ['14:00', '17:15', '20:30']]
  ];

  const seatOrder = (a, b) => a[0].localeCompare(b[0]) || Number(a.slice(1)) - Number(b.slice(1));
  const showOrder = (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.hall - b.hall;

  // Generate the same initial groups of occupied seats as the server.
  function houseSeats(id) {
    let seed = 2166136261;
    for (const c of id) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0;
    const groups = ['B2', 'B5', 'B8', 'C2', 'C5', 'C8', 'D2', 'D5', 'D8', 'E2', 'E5', 'E8', 'A7', 'F7'];
    const seats = [];
    let left = 10 + seed % 10;
    while (left > 0) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const [start] = groups.splice(seed % groups.length, 1);
      const size = left <= 3 ? left : left === 4 ? 2 : 2 + ((seed >>> 8) % 2);
      for (let i = 0; i < size; i++) seats.push(start[0] + (Number(start[1]) + i));
      left -= size;
    }
    return seats;
  }

  function dayProgram(date) {
    return films.flatMap(([filmId, hall, times]) => times.map(time => {
      const id = date + '-' + filmId + '-' + time.replace(':', '');
      const price = time < '16:00' ? 85 : time < '19:00' ? 105 : 125;
      return { id, filmId, date, time, hall, price, occupied: houseSeats(id) };
    }));
  }

  function demoData() {
    const day = new Date();
    const showings = [];
    const pad = n => String(n).padStart(2, '0');
    for (let i = 0; i < 7; i++) {
      const date = [day.getFullYear(), pad(day.getMonth() + 1), pad(day.getDate())].join('-');
      showings.push(...dayProgram(date));
      day.setDate(day.getDate() + 1);
    }

    // Rebuild price, hall and time from the programme. Skip malformed records.
    const byId = new Map(showings.map(show => [show.id, show]));
    const bookings = [];
    for (const [id, raw] of records()) {
      if (!uuid.test(id)) continue;
      let saved;
      try { saved = JSON.parse(raw); } catch { continue; }
      if (typeof saved?.showingId !== 'string' || !validSeats(saved.seats)) continue;
      const { showingId, seats } = saved;
      const date = showingId.slice(0, 10);

      // Past bookings stay visible after their showings leave the programme.
      if (!byId.has(showingId) && date < showings[0].date) {
        const past = new Date(date + 'T00:00:00Z');
        if (Number.isNaN(past.getTime()) || past.toISOString().slice(0, 10) !== date) continue;
        const oldShow = dayProgram(date).find(show => show.id === showingId);
        if (oldShow) byId.set(oldShow.id, oldShow);
      }
      const show = byId.get(showingId);
      if (!show || seats.some(seat => show.occupied.includes(seat))) continue;
      const { occupied, ...details } = show;
      occupied.push(...seats);
      bookings.push({ ...details, id, showingId, seats: seats.sort(seatOrder) });
    }
    for (const show of showings) show.occupied.sort(seatOrder);
    return { showings: showings.sort(showOrder), bookings: bookings.sort(showOrder) };
  }

  window.biografStore = {
    mode: server ? 'server' : storage ? 'demo' : 'memory',

    async showings() {
      return server ? request('showings') : localAction(() => demoData().showings);
    },

    async bookings() {
      return server ? request('bookings') : localAction(() => demoData().bookings);
    },

    async reserve(showingId, seats) {
      if (typeof showingId !== 'string' || !showingId.trim() || !validSeats(seats)) {
        throw error(400, 'Choose a showing and 1–6 distinct seats.');
      }
      seats = [...seats].sort(seatOrder);
      if (server) return request('bookings', 'POST', { showingId, seats });
      return localAction(() => {
        const show = demoData().showings.find(item => item.id === showingId);
        if (!show) throw error(404, 'Showing not found.');
        const { occupied, ...details } = show;
        if (seats.some(seat => occupied.includes(seat))) throw error(409, 'Seat already taken.');
        const id = crypto.randomUUID();
        const raw = JSON.stringify({ showingId, seats });
        if (storage) storage.setItem(prefix + id, raw);
        else memory.set(id, raw);
        return { ...details, id, showingId, seats };
      }, true);
    },

    async cancel(id) {
      if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id)) throw error(404, 'Booking not found.');
      if (server) return request('bookings/' + id, 'DELETE');
      return localAction(() => {
        if (!demoData().bookings.some(item => item.id === id)) {
          throw error(404, 'Booking not found.');
        }
        if (storage) storage.removeItem(prefix + id);
        else memory.delete(id);
      }, true);
    }
  };
})();
