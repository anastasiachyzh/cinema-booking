'use strict';

const $ = id => document.getElementById(id);
const db = window.biografStore;
const copy = {
  da: {
    films: 'I biografen', mine: 'Mine billetter', seats: 'Vælg pladser', free: 'Ledig',
    taken: 'Optaget', chosen: 'Valgt', times: 'Spilletider', order: 'Din reservation',
    reserve: 'Reservér pladser', screen: 'Lærred', hall: 'Sal', today: 'I dag', available: 'ledige',
    demo: 'Demobilletter · Ingen betaling', source: 'Se kildekoden', date: 'Vælg dato',
    pick: 'Vælg 1–6 pladser i salen', ticket: 'billet', tickets: 'billetter', clear: 'Ryd',
    unavailable: 'Kunne ikke hente programmet.', retry: 'Prøv igen', close: 'Luk',
    limit: 'Du kan vælge op til seks pladser ad gangen.', booked: 'Pladserne er reserveret',
    summary: 'Din demobillet er gemt under Mine billetter.', empty: 'Du har ingen reservationer endnu.',
    back: 'Tilbage til programmet', cancel: 'Afbestil', confirm: 'Afbestil reservationen?',
    release: 'Alle pladser på denne billet bliver ledige igen.', keep: 'Behold billetter',
    yes: 'Ja, afbestil', cancelled: 'Reservationen er afbestilt.', seat: 'Pladser',
    conflict: 'En plads blev optaget. Tjek de markerede pladser igen.',
    gone: 'Reservationen eller forestillingen findes ikke længere.',
    failed: 'Kunne ikke bekræfte ændringen. Tjek Mine billetter, før du prøver igen.',
    storage: {
      server: 'Lokal demo · Reservationer gemmes i SQLite.',
      demo: 'Demo · Reservationer gemmes kun i denne browser.',
      memory: 'Demo · Reservationerne forsvinder, når du genindlæser siden.'
    }
  },
  en: {
    films: 'Now showing', mine: 'My tickets', seats: 'Choose seats', free: 'Available',
    taken: 'Taken', chosen: 'Selected', times: 'Showtimes', order: 'Your booking',
    reserve: 'Reserve seats', screen: 'Screen', hall: 'Screen', today: 'Today', available: 'available',
    demo: 'Demo tickets · No payment', source: 'View source', date: 'Select date',
    pick: 'Choose 1–6 seats on the map', ticket: 'ticket', tickets: 'tickets', clear: 'Clear',
    unavailable: 'Could not load the programme.', retry: 'Try again', close: 'Close',
    limit: 'You can choose up to six seats per booking.', booked: 'Seats reserved',
    summary: 'Your demo booking is saved under My tickets.', empty: 'You have no bookings yet.',
    back: 'Back to films', cancel: 'Cancel', confirm: 'Cancel this booking?',
    release: 'All seats on this ticket will become available again.', keep: 'Keep tickets',
    yes: 'Yes, cancel booking', cancelled: 'Booking cancelled.', seat: 'Seats',
    conflict: 'A seat was just taken. Check the updated selection.',
    gone: 'This booking or screening is no longer available.',
    failed: 'Could not confirm the change. Check My tickets before trying again.',
    storage: {
      server: 'Local demo · Bookings are saved in SQLite.',
      demo: 'Demo · Bookings are saved only in this browser.',
      memory: 'Demo · Bookings disappear when you reload this page.'
    }
  }
};
const films = {
  askepot: { minutes: 98, da: ['Askepot', 'Eventyr'], en: ['Cinderella', 'Fairy tale'] },
  rapunzel: { minutes: 105, da: ['Rapunzel', 'Familie'], en: ['Rapunzel', 'Family'] },
  havfrue: { minutes: 110, da: ['Den lille havfrue', 'Fantasi'], en: ['The Little Mermaid', 'Fantasy'] }
};
let lang = navigator.language.startsWith('da') ? 'da' : 'en';
try { if (['da','en'].includes(localStorage.getItem('biograf:lang'))) lang = localStorage.getItem('biograf:lang'); } catch {}
let shows = [], bookings = [], current, busy = false, timer, refreshId = 0;
const selected = new Set();
const t = key => copy[lang][key];
const money = n => lang === 'da' ? n + ' kr.' : 'DKK ' + n;
const icon = name => '<svg class="icon" aria-hidden="true"><use href="#'+name+'"/></svg>';
const title = id => films[id][lang][0];
const dateText = (date, options) => new Date(date+'T12:00:00').toLocaleDateString(lang === 'da' ? 'da-DK' : 'en-GB', options);
const shortDate = date => dateText(date, { day:'numeric', month:'short' });
const label = show => shortDate(show.date)+' · '+show.time+' · '+t('hall')+' '+show.hall;
const seatSort = (a,b) => a.localeCompare(b, 'en', { numeric:true });

function notice(key) {
  clearTimeout(timer);
  $('message').textContent = t(key);
  $('message').hidden = false;
  timer = setTimeout(() => $('message').hidden = true, 4300);
}

function language(code) {
  lang = code;
  document.documentElement.lang = lang;
  try { localStorage.setItem('biograf:lang', lang); } catch {}
  for (const id of ['da','en']) $(id).setAttribute('aria-pressed', id === lang);
  document.querySelectorAll('[data-i]').forEach(item => item.textContent = t(item.dataset.i));
  for (const id of ['seats','films','times','close','days']) {
    $(id).setAttribute('aria-label', t(id === 'days' ? 'date' : id));
  }
  $('mode').textContent = t('storage')[db.mode];
  $('message').hidden = true;
  if (current) render();
}

function render() {
  const dates = [...new Set(shows.map(s => s.date))];
  $('days').innerHTML = dates.map((date,i) => {
    const day = i === 0 ? t('today') : dateText(date, { weekday:'short' });
    return '<button class="date" data-day="'+date+'" aria-pressed="'+(date===current.date)+'">'+
      day+'<strong>'+shortDate(date)+'</strong></button>';
  }).join('');
  $('films').innerHTML = Object.entries(films).map(([id,f]) =>
    '<button class="poster" data-film="'+id+'" aria-pressed="'+(current.filmId===id)+'">'+
    '<span class="art '+id+'"></span><span class="chosenFilm">'+icon('check')+'</span>'+
    '<span class="filmTitle">'+title(id)+'</span><span class="runtime">'+
    icon('time')+f.minutes+' min<span class="genre"> · '+f[lang][1]+'</span></span></button>'
  ).join('');
  $('date').textContent = shortDate(current.date);
  $('times').innerHTML = shows.filter(s => s.date===current.date && s.filmId===current.filmId)
    .map(s => '<button class="time" data-show="'+s.id+'" aria-pressed="'+(s.id===current.id)+'">'+
      s.time+'<span>'+money(s.price)+'</span></button>').join('');
  $('film').textContent = title(current.filmId);
  $('details').textContent = label(current);
  $('availability').textContent = t('hall')+' '+current.hall+' · '+(60-current.occupied.length)+' '+t('available');
  $('count').hidden = !bookings.length;
  $('count').textContent = bookings.length;
  $('seats').innerHTML = [...'ABCDEF'].map(row => {
    const cells = Array.from({length:10}, (_,i) => {
      const seat = row+(i+1), taken = current.occupied.includes(seat);
      return '<button class="seat" data-seat="'+seat+'" aria-label="'+seat+(taken?' '+t('taken'):'')+
        '" '+(taken?'disabled':'')+'>'+(taken?'':i+1)+'</button>';
    }).join('');
    return '<div class="seatRow"><span>'+row+'</span>'+cells+'<span>'+row+'</span></div>';
  }).join('');
  selection();
}

function selection() {
  document.querySelectorAll('.seat:enabled').forEach(b => b.setAttribute('aria-pressed',selected.has(b.dataset.seat)));
  const n = selected.size;
  $('selection').innerHTML = n ? [...selected].sort(seatSort).map(s=>'<b>'+s+'</b>').join('')+
    '<button id="clear">'+t('clear')+'</button>' : t('pick');
  $('quantity').textContent = n+' '+t(n===1?'ticket':'tickets')+' × '+money(current.price);
  $('total').textContent = money(current.price*n);
  $('reserve').disabled = busy || !n;
}

function change(show, trigger) {
  if (!show || busy || show.id===current.id) return;
  selected.clear();
  current = show;
  render();
  document.querySelector(trigger)?.focus({preventScroll:true});
}

$('days').onclick = e => {
  const day = e.target.closest('[data-day]')?.dataset.day;
  if (day) change(shows.find(s => s.date===day && s.filmId===current.filmId && s.time===current.time), '.date[aria-pressed=true]');
};
$('films').onclick = e => {
  const film = e.target.closest('[data-film]')?.dataset.film;
  if (!film) return;
  const slots = id => shows.filter(s=>s.date===current.date && s.filmId===id);
  change(slots(film)[slots(current.filmId).indexOf(current)], '.poster[aria-pressed=true]');
};
$('times').onclick = e => {
  const id = e.target.closest('[data-show]')?.dataset.show;
  if (id) change(shows.find(s=>s.id===id), '.time[aria-pressed=true]');
};
$('seats').onclick = e => {
  const seat = e.target.closest('button:enabled')?.dataset.seat;
  if (!seat || busy) return;
  if (selected.has(seat)) selected.delete(seat);
  else if (selected.size===6) return notice('limit');
  else selected.add(seat);
  selection();
};
$('selection').onclick = e => {
  if (e.target.id==='clear' && !busy) { selected.clear(); selection(); }
};

async function load() {
  const id = ++refreshId;
  try {
    const [programme, mine] = await Promise.all([db.showings(),db.bookings()]);
    if (id!==refreshId) return;
    if (!programme.length) throw Error('Empty programme');
    shows = programme; bookings = mine;
    const match = shows.find(s => s.id===current?.id);
    if (!match) selected.clear();
    current = match || shows.find(s=>s.filmId==='askepot' && s.time==='16:30') || shows[0];
    const before = selected.size;
    for (const seat of current.occupied) selected.delete(seat);
    if (selected.size!==before) notice('conflict');
    const focused = document.activeElement?.dataset.seat;
    render();
    $('error').hidden = true; $('app').hidden = false;
    if (focused) document.querySelector('[data-seat="'+focused+'"]')?.focus({preventScroll:true});
    return true;
  } catch {
    if (id===refreshId) { $('error').hidden = false; $('app').hidden = true; }
    return false;
  } finally { $('loading').hidden = true; }
}

const dialog = $('modal');
function openDialog(heading, html) {
  $('modalHeading').textContent = t(heading);
  $('content').innerHTML = html;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  $('close').focus({preventScroll:true});
}

function pass(b, canCancel) {
  const link = canCancel ? '<button data-cancel="'+b.id+'" class="cancel">'+t('cancel')+'</button>' : '';
  return '<div class="pass"><div class="stub"><span>Biograf · '+b.id.slice(0,8).toUpperCase()+'</span>'+icon('ticket')+'</div>'+
    '<h2>'+title(b.filmId)+'</h2><p>'+label(b)+'</p><p>'+t('seat')+' · '+b.seats.join(', ')+'</p>'+
    '<div class="sum"><strong>'+money(b.price*b.seats.length)+'</strong>'+link+'</div></div>';
}

function myTickets() {
  openDialog('mine', (bookings.length ? bookings.map(b=>pass(b,true)).join('') : '<p>'+t('empty')+'</p>')+
    '<button data-action="back" class="primary">'+t('back')+'</button>');
}
function lock(active) {
  busy = active;
  $('app').inert = active; $('tickets').disabled = active; $('content').inert = active;
  if (current) selection();
}
function problem(error) {
  dialog.close();
  notice(error.status===409?'conflict':error.status===404?'gone':'failed');
}

$('reserve').onclick = async () => {
  if (busy || !selected.size) return;
  lock(true);
  try {
    const ticket = await db.reserve(current.id,[...selected]);
    selected.clear();
    await load();
    openDialog('booked',pass(ticket,false)+'<p>'+t('summary')+'</p><button class="primary" data-action="mine">'+
      t('mine')+'</button><button class="linkbtn" data-action="back">'+t('back')+'</button>');
  } catch (error) { await load(); problem(error); }
  finally { lock(false); }
};

$('tickets').onclick = async () => {
  if (!busy && await load()) myTickets();
};
$('content').onclick = async e => {
  if (busy) return;
  const {cancel, action, confirm} = e.target.dataset;
  if (action==='back') dialog.close();
  if (action==='mine' && await load()) myTickets();
  if (cancel) {
    const b = bookings.find(b=>b.id===cancel);
    if (b) openDialog('confirm',pass(b,false)+'<p>'+t('release')+'</p><button data-confirm="'+b.id+
      '" class="primary">'+t('yes')+'</button><button class="linkbtn" data-action="mine">'+t('keep')+'</button>');
  }
  if (confirm) {
    lock(true);
    try {
      await db.cancel(confirm);
      dialog.close(); await load(); notice('cancelled');
    } catch (error) { await load(); problem(error); }
    finally { lock(false); }
  }
};
$('brand').onclick = () => window.scrollTo({top:0,behavior:'smooth'});
$('close').onclick = () => dialog.close();
$('retry').onclick = load;
$('da').onclick = () => language('da');
$('en').onclick = () => language('en');
function refresh() {
  if (!busy && !dialog.open && !document.hidden) load();
}
window.addEventListener('storage',e=>{ if (e.key?.startsWith('biograf:booking:')) refresh(); });
document.addEventListener('visibilitychange',refresh);
if (!db || typeof window.BIOGRAF_API!=='boolean') {
  $('loading').hidden=true; $('error').hidden=false;
  $('error').querySelector('span').textContent='Reload the page to load the booking system.';
  $('retry').textContent='Reload'; $('retry').onclick=()=>window.location.reload();
} else {
  language(lang); load();
}
