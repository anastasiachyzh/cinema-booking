const vm = require('node:vm');
const assert = require('node:assert/strict');
const script = new vm.Script(require('node:fs').readFileSync(__dirname+'/../docs/store.js', 'utf8'));
class Storage {
  map = new Map()
  get length(){return this.map.size}
  key(index){return Array.from(this.map.keys())[index] ?? null}
  getItem(key){return this.map.get(key) ?? null}
  setItem(key, value){this.map.set(String(key), String(value))}
  removeItem(key){this.map.delete(key)}
}
let now = new Date('2027-03-26T23:59:59+01:00');
class Clock extends Date {
  constructor(...args){ super(...(args.length ? args : [now])) }
}
const locks = {
  queued: Promise.resolve(), count:0,
  request(key, operation) {
    this.count++;
    const work = this.queued.then(()=>operation({name:key}));
    this.queued=work.catch(()=>{});
    return work;
  }
};
let unexpectedNetwork = 0;
const open = (props={}) => {
  const w = Object.assign({Date: Clock, crypto, navigator:{locks}, fetch(){ unexpectedNetwork++; throw Error('offline') }},props);
  if(props.block) Object.defineProperty(w, 'localStorage', { get(){if (props.server) throw Error('server storage access'); throw Error('blocked')}});
  w.window=w;
  script.runInNewContext(w);
  return w.biografStore;
}
const plain = value => JSON.parse(JSON.stringify(value));
const rejects = (promise, status)=>assert.rejects(promise, error=>error.name==='Error' && error.status===status);
(async()=>{
  process.env.TZ = 'Europe/Copenhagen';
  const storage=new Storage();
  const a=open({localStorage:storage});
  const b=open({localStorage:storage});
  assert.equal(a.mode,'demo');
  const originals = await a.showings();
  assert.equal(originals.length,63);
  assert.equal(originals[0].date, '2027-03-26');
  assert.equal(originals.at(-1).date,'2027-04-01');
  assert.equal(new Set(originals.map(s=>s.id)).size,63);
  for (const show of originals) {
    assert.equal(show.id, show.date+'-'+show.filmId+'-'+show.time.replace(':',''));
    assert.equal(show.hall,{askepot:1,rapunzel:2,havfrue:3}[show.filmId]);
    assert.equal(show.price,show.time<'16:00'?85:show.time<'19:00'?105:125);
    assert.ok(show.occupied.length>=10 && show.occupied.length<=19);
    assert.equal(show.occupied.length,new Set(show.occupied).size);
    assert.ok(show.occupied.every(x=>/^[A-F](?:[1-9]|10)$/.test(x) && !/^[AF][1-6]$/.test(x)));
  }
  assert.deepEqual(plain(originals),plain(await b.showings()));
  const show=originals[0], sid=show.id;
  for (const seats of [null, {},'A1', [], ['1'], ['A0'], ['G1'], ['F11'], ['__proto__'], ['A1','A1'], [['A1']], [1], ['a1'], new Array(1), ['A1','A2','A3','A4','A5','A6','F1']]) await rejects(a.reserve(sid,seats),400);
  for (const id of [null, {}, 1, ' ', '']) await rejects(a.reserve(id,['A1']),400);
  for (const id of ['__proto__','constructor','toString','unknown']) {
    await rejects(a.reserve(id,['A1']),404);await rejects(a.cancel(id),404);
  }
  await rejects(a.reserve(sid,['A1',show.occupied[0]]),409);
  assert.equal((await a.bookings()).length,0);
  const seats=['A3','A1','A2'];
  const req=a.reserve(sid,seats);
  seats.push('F1');
  const overlap=b.reserve(sid,['A3','A4']);
  const other=b.reserve(sid,['F1','F2']);
  const won=await req;
  assert.deepEqual(plain(won.seats),['A1','A2','A3']);
  await rejects(overlap,409);
  const second=await other;
  const c=open({localStorage:storage});
  assert.equal((await c.bookings()).length,2);
  assert.ok(!(await c.showings())[0].occupied.includes('A4'));
  for(const seat of ['A1','A2','A3','F1','F2'])assert.ok((await c.showings())[0].occupied.includes(seat));
  const prefix=Array.from(storage.map.keys())[0].slice(0,-36);
  for(const raw of ['{','null','"id"','{}','{"__proto__":{"seats":["A1"]}}',JSON.stringify({showingId:'__proto__',seats:['A1']}),JSON.stringify({showingId:sid,seats:['B12']}),JSON.stringify({showingId:sid,seats:won.seats})]) {
    const key=prefix+crypto.randomUUID();
    storage.setItem(key,raw);
    assert.equal((await c.bookings()).length,2);
    storage.removeItem(key);
  }
  storage.setItem(prefix+'__proto__',JSON.stringify({showingId:sid,seats:['A4']}));
  storage.setItem('misc','untouched');
  assert.equal((await c.bookings()).length,2);
  assert.equal(await b.cancel(second.id),undefined);await rejects(a.cancel(second.id),404);
  assert.ok(!(await a.showings())[0].occupied.includes('F1'));
  now = new Date('2027-04-01T22:00:00Z');
  assert.equal((await a.showings())[0].date, '2027-04-02');
  assert.equal((await a.bookings())[0].id,won.id);
  await rejects(a.reserve(sid,['A4']),404);
  await a.cancel(won.id);
  assert.equal((await b.bookings()).length,0);
  assert.equal(storage.getItem('misc'),'untouched');
  assert.equal({}.seats,undefined);
  now = new Date('2027-03-26T23:59:59+01:00');
  assert.deepEqual(plain(originals),plain(await a.showings()));
  assert.ok(locks.count>0);
  for (const w of [{block:true},{localStorage:{setItem(){throw Error('quota')}}},{localStorage:undefined}]) {
    const d=open(w);
    assert.equal(d.mode,'memory');
    const booking=await d.reserve(sid,['A1']);
    booking.seats[0]='C1';
    assert.deepEqual(plain((await d.bookings())[0].seats),['A1']);
    await rejects(d.reserve(sid,['A1']),409);
    await d.cancel(booking.id);
    assert.equal((await d.bookings()).length,0);
  }
  const nolocks = open({localStorage:storage,navigator:{}});
  const booking = await nolocks.reserve(sid,['A1']);
  await nolocks.cancel(booking.id);
  storage.setItem = ()=>{throw Error('quota')};
  await rejects(a.reserve(sid,['A1']),503);
  assert.equal(unexpectedNetwork,0);
  const calls=[];
  let response = new Response(JSON.stringify(plain(originals)),{status:200});
  const live=open({block:true,server:true,BIOGRAF_API:true,fetch:async(url, options)=>{calls.push({url,...options});return response}});
  assert.equal(live.mode,'server');
  assert.deepEqual(await live.showings(),plain(originals));
  assert.equal(calls.at(-1).url,'/api/showings');
  response=new Response('[]',{status:200});
  assert.deepEqual(await live.bookings(),[]);
  assert.equal(calls.at(-1).url,'/api/bookings');
  response=new Response(JSON.stringify(won),{status:201});
  assert.deepEqual(await live.reserve(sid,won.seats),plain(won));
  assert.equal(calls.at(-1).method,'POST');
  assert.deepEqual(JSON.parse(calls.at(-1).body),{showingId:sid,seats:plain(won.seats)});
  response=new Response(null,{status:204});
  assert.equal(await live.cancel(won.id),undefined);
  assert.equal(calls.at(-1).url,'/api/bookings/'+won.id);
  assert.equal(calls.at(-1).method,'DELETE');
  for(const status of [400,404,409,500,503]){
    response=new Response('error',{status});
    await rejects(live.reserve(sid,won.seats),status);
  }
  response=new Response('html',{status:200});
  await rejects(live.bookings(),502);
  const unreachable=open({BIOGRAF_API:true,localStorage:storage,fetch:async()=>{throw Error('offline')}});
  await rejects(unreachable.showings(),503);
  await rejects(unreachable.bookings(),503);
  await rejects(unreachable.reserve(sid,won.seats),503);
  await rejects(unreachable.cancel(won.id),503);
  assert.equal(unreachable.mode,'server');
  console.log('Passed: 63 shows across DST, seed groups, validation, serialization, persistence, conflicts, recovery, cancellation, memory, server API and failures');
})().catch(err=>{console.error(err);process.exit(1)});
