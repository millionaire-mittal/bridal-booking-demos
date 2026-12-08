/* =====================================================================
   Codzo Bridal Booking System (demo): replaces the enquiry form with the
   full flow a bride would use, and adds the artist's own view.
   Date check -> party & services -> instant quote + wedding-morning
   timetable -> T&Cs + deposit (test mode) -> confirmation & reminders.
   Reads window.SITE.planner (built by build.py). Nothing is sent or charged.
   ===================================================================== */
(function(){
'use strict';
var S = window.SITE, PL = S && S.planner;
if (!PL) return;
var $ = function(s, c){ return (c||document).querySelector(s); };
var $$ = function(s, c){ return Array.prototype.slice.call((c||document).querySelectorAll(s)); };
var esc = function(t){ return String(t == null ? '' : t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); };
var RM = document.documentElement.classList.contains('rm');
var first = S.person.first, CUR = PL.currency || '£';
var money = function(n){ return CUR + (Math.round(n*100)/100).toLocaleString('en-GB', {minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2}); };
var pad = function(n){ return (n<10?'0':'')+n; };
var hm = function(min){ min = ((min % 1440) + 1440) % 1440; return pad(Math.floor(min/60))+':'+pad(min%60); };
var toMin = function(t){ var p = String(t).split(':'); return (+p[0])*60 + (+p[1]||0); };
var fmtDate = function(d, opt){ return d.toLocaleDateString('en-GB', opt || {weekday:'short', day:'numeric', month:'long', year:'numeric'}); };
var addDays = function(d, n){ var x = new Date(d.getTime()); x.setDate(x.getDate()+n); return x; };
var iso = function(d){ return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); };

/* ---------- sample calendar: some dates already taken (seeded per artist, so it stays the same on every visit) ---------- */
var seed = 0; (S.planner.slug || first).split('').forEach(function(c){ seed = (seed*31 + c.charCodeAt(0)) % 2147483647; });
var rnd = function(){ seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
var today = new Date(); today.setHours(0,0,0,0);
var minDay = addDays(today, PL.lead_days || 21);
var booked = {};
for (var i = 0; i < 540; i++){
  var d = addDays(today, i), wd = d.getDay(), r = rnd(), near = i < 150 ? 1.6 : 1;   // the next few months are busier, like a real diary
  if ((wd === 6 && r < .42*near) || (wd === 5 && r < .2*near) || (wd === 0 && r < .12*near)) booked[iso(d)] = true;
}

/* ---------- state ---------- */
var st = {step: 0, date: null, ready: PL.ready_default || '12:00', zone: 0, venue: '', counts: {}, trial: !!PL.trial, name: '', email: '', phone: '', paid: false};
PL.services.forEach(function(s){ st.counts[s.id] = s.kind === 'bride' ? 1 : 0; });
var view = new Date(minDay.getFullYear(), minDay.getMonth(), 1);

function quote(){
  var lines = [], total = 0;
  PL.services.forEach(function(s){ var n = st.counts[s.id]||0; if (n){ var t = n*s.price; total += t; lines.push({label: (n>1 ? n+' × ' : '')+s.title, amount: t}); } });
  if (PL.trial && st.trial){ total += PL.trial.price; lines.push({label: PL.trial.label, amount: PL.trial.price}); }
  var z = PL.zones[st.zone] || {fee: 0};
  if (z.fee){ total += z.fee; lines.push({label: 'Travel · '+z.label, amount: z.fee}); }
  var tt = timetable();
  if (PL.early && tt.arrive < toMin(PL.early.before)){ total += PL.early.fee; lines.push({label: 'Early start (before '+PL.early.before+')', amount: PL.early.fee}); }
  var dep = PL.deposit.amount != null ? Math.min(PL.deposit.amount, total) : Math.round(total * PL.deposit.percent / 100);
  return {lines: lines, total: total, deposit: dep, balance: total - dep, quoteOnly: z.fee == null};
}

/* Work backwards from the ready-by time: the bride is finished last, everyone else before her. */
function timetable(){
  var ready = toMin(st.ready), done = ready - (PL.buffer || 0);
  var people = [];
  PL.services.forEach(function(s){ for (var k = 0; k < (st.counts[s.id]||0); k++) people.push({who: s.kind === 'bride' ? 'The bride' : s.person, many: st.counts[s.id] > 1, min: s.minutes, bride: s.kind === 'bride', order: s.order}); });
  people.sort(function(a,b){ return (b.bride - a.bride) || (b.order - a.order); });   // scheduled backwards: bride last in time, lowest 'order' (mums) earliest
  var artists = []; for (var a = 0; a < Math.max(1, PL.artists || 1); a++) artists.push(done);
  var slots = people.map(function(p){
    var ai = 0; artists.forEach(function(t, j){ if (t > artists[ai]) ai = j; });
    var end = artists[ai], start = end - p.min; artists[ai] = start;
    return {who: p.who, many: p.many, start: start, end: end, artist: ai, bride: p.bride};
  });
  slots.sort(function(a,b){ return a.start - b.start || a.artist - b.artist; });
  var seen = {}; slots.forEach(function(s){ if (s.many){ seen[s.who] = (seen[s.who]||0) + 1; s.who += ' '+seen[s.who]; } });
  var startAll = slots.length ? Math.min.apply(null, slots.map(function(s){ return s.start; })) : done;
  return {slots: slots, arrive: startAll - (PL.setup || 20), startAll: startAll, done: done, ready: ready};
}

/* ---------- markup ---------- */
var STEPS = ['Your date', 'Your party', 'Your quote', 'Secure it'];
var times = []; for (var t = toMin(PL.ready_from || '09:00'); t <= toMin(PL.ready_to || '16:00'); t += 30) times.push(hm(t));
var sampleNote = PL.sample ? '<p class="pl-sample">Sample prices for this demo. At setup they become '+esc(first)+'’s own.</p>' : '';

var html = '<div class="planner" id="planner" data-step="0">'+
 '<ol class="pl-prog" aria-label="Booking steps">'+STEPS.map(function(s,i){ return '<li data-i="'+i+'"><span>'+(i+1)+'</span>'+esc(s)+'</li>'; }).join('')+'</ol>'+
 /* step 1: date */
 '<section class="pl-step" data-s="0"><h3 class="pl-h">Is your date free?</h3>'+
 '<div class="cal"><div class="cal-head"><button type="button" class="cal-nav" id="calPrev" aria-label="Previous month">‹</button><b id="calMonth"></b><button type="button" class="cal-nav" id="calNext" aria-label="Next month">›</button></div>'+
 '<div class="cal-dow">'+['Mo','Tu','We','Th','Fr','Sa','Su'].map(function(x){ return '<span>'+x+'</span>'; }).join('')+'</div><div class="cal-grid" id="calGrid" role="grid"></div>'+
 '<p class="cal-key"><span><i class="k-free"></i>Free</span><span><i class="k-booked"></i>Booked</span></p></div>'+
 '<p class="pl-status" id="dateStatus" aria-live="polite">Pick your wedding date to check '+esc(first)+'’s diary.</p>'+
 '<div class="fields pl-more" id="dateMore"><div class="field"><label for="p-ready">Bride ready by</label><select id="p-ready">'+times.map(function(x){ return '<option'+(x===st.ready?' selected':'')+'>'+x+'</option>'; }).join('')+'</select></div>'+
 '<div class="field"><label for="p-zone">Getting ready at</label><select id="p-zone">'+PL.zones.map(function(z,i){ return '<option value="'+i+'">'+esc(z.label)+'</option>'; }).join('')+'</select></div>'+
 '<div class="field full"><label for="p-venue">Venue or address</label><input id="p-venue" placeholder="Hotel, venue or home address"></div></div>'+
 '<div class="pl-foot"><span></span><button type="button" class="btn" data-go="1" disabled><i class="dot"></i><span>Next: your party</span></button></div></section>'+
 /* step 2: party */
 '<section class="pl-step" data-s="1"><h3 class="pl-h">Who’s getting ready with you?</h3>'+
 '<div class="party">'+PL.services.map(function(s){ return '<div class="p-row"><div><b>'+esc(s.title)+'</b><small>'+money(s.price)+(s.kind==='bride'?'':' each')+' · about '+s.minutes+' min'+(s.text ? ' · '+esc(s.text) : '')+'</small></div>'+
   (s.kind === 'bride' ? '<span class="p-fixed">Included</span>' : '<div class="stepper"><button type="button" data-dec="'+esc(s.id)+'" aria-label="One fewer: '+esc(s.title)+'">−</button><output id="n-'+esc(s.id)+'">0</output><button type="button" data-inc="'+esc(s.id)+'" aria-label="One more: '+esc(s.title)+'">+</button></div>')+'</div>'; }).join('')+
 (PL.trial ? '<label class="p-row p-trial"><div><b>'+esc(PL.trial.label)+'</b><small>'+money(PL.trial.price)+' · '+esc(PL.trial.text||'')+'</small></div><input type="checkbox" id="p-trial"'+(st.trial?' checked':'')+'><span class="tick" aria-hidden="true"></span></label>' : '')+
 '</div><p class="pl-live">Running total <b id="liveTotal"></b></p>'+sampleNote+
 '<div class="pl-foot"><button type="button" class="link" data-go="0">Back</button><button type="button" class="btn" data-go="2"><i class="dot"></i><span>See my quote</span></button></div></section>'+
 /* step 3: quote + timetable */
 '<section class="pl-step" data-s="2"><h3 class="pl-h">Your quote and your morning</h3><div class="q-grid">'+
 '<div class="q-card"><p class="label">Your quote</p><ul class="q-lines" id="qLines"></ul><p class="q-total"><span>Total</span><b id="qTotal"></b></p>'+
 '<p class="q-dep"><span>Deposit today</span><b id="qDep"></b></p><p class="q-bal" id="qBal"></p></div>'+
 '<div class="q-card"><p class="label">Your wedding morning</p><ol class="tt" id="tt"></ol></div></div>'+sampleNote+
 '<div class="pl-foot"><button type="button" class="link" data-go="1">Back</button><button type="button" class="btn" data-go="3"><i class="dot"></i><span>Secure my date</span></button></div></section>'+
 /* step 4: details, terms, deposit */
 '<section class="pl-step" data-s="3"><h3 class="pl-h">Secure your date</h3><p class="pl-status" id="secSum"></p><div class="fields">'+
 '<div class="field"><label for="p-name">Your name</label><input id="p-name" autocomplete="name"></div>'+
 '<div class="field"><label for="p-email">Email</label><input id="p-email" type="email" autocomplete="email"></div>'+
 '<div class="field full"><label for="p-phone">Mobile (for your reminders)</label><input id="p-phone" type="tel" autocomplete="tel"></div></div>'+
 '<details class="terms"><summary>Read the booking terms</summary><ul>'+PL.terms.map(function(x){ return '<li>'+esc(x)+'</li>'; }).join('')+'</ul>'+(PL.terms_sample ? '<p class="pl-sample">Sample terms. '+esc(first)+'’s own terms go here.</p>' : '')+'</details>'+
 '<label class="agree"><input type="checkbox" id="p-agree"><span class="tick" aria-hidden="true"></span>I’ve read and agree to the booking terms</label>'+
 '<p class="pl-err" id="secErr" role="alert"></p>'+
 '<div class="pl-foot"><button type="button" class="link" data-go="2">Back</button><button type="button" class="btn" id="payBtn"><i class="dot"></i><span>Pay deposit</span></button></div></section>'+
 /* done */
 '<section class="pl-step pl-done" data-s="4" role="status" aria-live="polite"><h3 class="pl-h" id="doneH"></h3><p id="doneP"></p><ul class="done-list" id="doneList"></ul>'+
 '<div class="pl-foot"><button type="button" class="link" id="again">Try another date</button><a class="btn" href="#studio"><i class="dot"></i><span>See what '+esc(first)+' sees</span></a></div></section>'+
 '</div>';

/* payment sheet (test mode) */
var pay = '<div class="paysheet" id="paysheet" role="dialog" aria-modal="true" aria-labelledby="payH" hidden><div class="ps-card"><p class="ps-test">Test mode · no money is taken in this demo</p>'+
 '<h3 id="payH">'+esc(S.brand.name)+'</h3><p class="ps-amt" id="psAmt"></p>'+
 '<div class="ps-field"><label>Card number</label><input value="4242 4242 4242 4242" readonly></div><div class="ps-row"><div class="ps-field"><label>Expiry</label><input value="12 / 29" readonly></div><div class="ps-field"><label>CVC</label><input value="123" readonly></div></div>'+
 '<button type="button" class="btn ps-pay" id="psPay"><i class="dot"></i><span id="psPayL">Pay</span></button><button type="button" class="link ps-cancel" id="psCancel">Cancel</button>'+
 '<p class="ps-by">Secure payments by Stripe · paid straight to '+esc(first)+'</p></div></div>';

/* the artist's side */
var studio = '<section class="studio" id="studio"><div class="wrap"><div class="sec-head z"><div><p class="chap"><span class="num">✦</span><span class="ln"></span><span>For '+esc(first)+'</span></p>'+
 '<h2>What <em>'+esc(first)+'</em> sees.</h2></div><p>Every booking lands here with the deposit paid, the timetable built and the reminders already scheduled. No more back-and-forth in the DMs.</p></div>'+
 '<div class="st-grid z"><div class="st-phone"><div class="st-notch"></div><p class="st-time">'+hm(9*60+41)+'</p>'+
 '<div class="st-note" id="stNote"><b>New booking · deposit paid</b><span id="stNoteTxt">Your next booking will appear here the moment the deposit lands.</span></div>'+
 '<div class="st-note dim"><b>Reminder sent</b><span>Final-details form sent to a bride 6 weeks before her wedding.</span></div>'+
 '<div class="st-note dim"><b>Balance received</b><span>A bride paid her balance. Nothing to chase.</span></div></div>'+
 '<div class="st-dash"><div class="st-top"><b>'+esc(S.brand.name)+'</b><span class="pl-badge">Sample data</span></div>'+
 '<div class="st-stats"><div><span>Weddings booked</span><b id="sWed"></b></div><div><span>Deposits received</span><b id="sDep"></b></div><div><span>Balances due</span><b id="sBal"></b></div></div>'+
 '<table class="st-table"><thead><tr><th>Date</th><th>Bride</th><th>Party</th><th>Status</th></tr></thead><tbody id="sRows"></tbody></table></div></div></div></section>';

var made = '<a class="madefor" id="madefor" href="#book"><i>✦</i><span>Made for '+esc(first)+' by Codzo · <u>try booking a wedding</u></span><button type="button" aria-label="Hide">×</button></a>';

/* ---------- mount ---------- */
var form = $('#bookForm'), thanks = $('#bookMain .thanks'), main = $('#bookMain');
if (thanks) thanks.remove();
if (form){ form.insertAdjacentHTML('afterend', html); form.remove(); }
else main.insertAdjacentHTML('beforeend', html);
var bc = $('#bookMain .book-cta'); if (bc) bc.remove();
var bk = $('#book'); bk.insertAdjacentHTML('afterend', studio);
document.body.insertAdjacentHTML('beforeend', pay + (PL.made_for === false ? '' : made));
var aside = $('.b-aside'); if (aside) aside.insertAdjacentHTML('beforeend', '<div class="as-quote" id="asQ" hidden><p class="label">Your quote so far</p><p class="as-total" id="asTotal"></p><p class="as-meta" id="asMeta"></p></div>');
var nv = $('#nav nav'); if (nv) nv.insertAdjacentHTML('beforeend', '<a href="#studio">For '+esc(first)+'</a>');
if (PL.heading) { var h2 = $('#book h2'); if (h2) h2.innerHTML = esc(PL.heading).replace(/\*(.+?)\*/g,'<em>$1</em>'); }
var intro = $('#book .intro'); if (intro) intro.textContent = PL.intro || ('Check your date, build your party and see your price and your morning timetable in under a minute. Pay the deposit and your date is yours.');

var P = $('#planner');

/* ---------- calendar ---------- */
function drawCal(){
  var y = view.getFullYear(), m = view.getMonth();
  $('#calMonth').textContent = view.toLocaleDateString('en-GB', {month:'long', year:'numeric'});
  var lead = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m+1, 0).getDate(), out = '';
  for (var i = 0; i < lead; i++) out += '<span></span>';
  for (var dd = 1; dd <= days; dd++){
    var d = new Date(y, m, dd), k = iso(d), past = d < minDay, b = booked[k];
    var cls = past ? 'past' : b ? 'booked' : 'free';
    if (st.date && iso(st.date) === k) cls += ' sel';
    out += '<button type="button" class="'+cls+'" data-d="'+k+'"'+(past?' disabled':'')+' aria-label="'+fmtDate(d)+(b?', booked':past?'':', free')+'">'+dd+'</button>';
  }
  $('#calGrid').innerHTML = out;
  $('#calPrev').disabled = y === minDay.getFullYear() && m === minDay.getMonth();
}
$('#calPrev').addEventListener('click', function(){ view.setMonth(view.getMonth()-1); drawCal(); });
$('#calNext').addEventListener('click', function(){ view.setMonth(view.getMonth()+1); drawCal(); });
$('#calGrid').addEventListener('click', function(e){
  var b = e.target.closest('button[data-d]'); if (!b || b.disabled) return;
  var p = b.dataset.d.split('-'), d = new Date(+p[0], +p[1]-1, +p[2]), stt = $('#dateStatus'), nx = $('[data-s="0"] [data-go="1"]');
  if (booked[b.dataset.d]){
    st.date = null; stt.className = 'pl-status no';
    stt.innerHTML = '<b>'+fmtDate(d)+'</b> is already booked. Pick another date, or ask '+esc(first)+' to add you to the waiting list.';
    $('#dateMore').classList.remove('on'); nx.disabled = true;
  } else {
    st.date = d; stt.className = 'pl-status yes';
    stt.innerHTML = '<b>'+fmtDate(d)+'</b> is free. Tell me a little more and see your price.';
    $('#dateMore').classList.add('on'); nx.disabled = false;
  }
  drawCal(); update();
});
$('#p-ready').addEventListener('change', function(e){ st.ready = e.target.value; update(); });
$('#p-zone').addEventListener('change', function(e){ st.zone = +e.target.value; update(); });
$('#p-venue').addEventListener('input', function(e){ st.venue = e.target.value; });

/* ---------- party ---------- */
P.addEventListener('click', function(e){
  var inc = e.target.closest('[data-inc]'), dec = e.target.closest('[data-dec]'), go = e.target.closest('[data-go]');
  if (inc){ var id = inc.dataset.inc; st.counts[id] = Math.min((st.counts[id]||0)+1, PL.max_each || 12); update(); }
  if (dec){ var id2 = dec.dataset.dec; st.counts[id2] = Math.max((st.counts[id2]||0)-1, 0); update(); }
  if (go && !go.disabled) show(+go.dataset.go);
});
var tr = $('#p-trial'); if (tr) tr.addEventListener('change', function(){ st.trial = tr.checked; update(); });

function update(){
  PL.services.forEach(function(s){ var o = $('#n-'+s.id); if (o) o.textContent = st.counts[s.id]||0; });
  var q = quote(), tt = timetable();
  $('#liveTotal').textContent = money(q.total);
  $('#qLines').innerHTML = q.lines.map(function(l){ return '<li><span>'+esc(l.label)+'</span><b>'+money(l.amount)+'</b></li>'; }).join('');
  $('#qTotal').textContent = money(q.total) + (q.quoteOnly ? ' + travel' : '');
  $('#qDep').textContent = money(q.deposit);
  $('#qBal').textContent = 'The balance of '+money(q.balance)+' is due '+(PL.balance_weeks||4)+' weeks before your wedding. You’ll get a reminder.';
  var arr = {start: tt.arrive, label: (PL.artists > 1 ? 'The team arrives' : first+' arrives')+' and sets up'};
  $('#tt').innerHTML = '<li class="tt-arr"><time>'+hm(arr.start)+'</time><span>'+esc(arr.label)+'</span></li>'+
    tt.slots.map(function(s){ return '<li'+(s.bride?' class="tt-bride"':'')+'><time>'+hm(s.start)+'</time><span>'+esc(s.who)+(PL.artists > 1 ? ' <small>chair '+(s.artist+1)+'</small>' : '')+'</span></li>'; }).join('')+
    (PL.buffer ? '<li class="tt-gap"><time>'+hm(tt.done)+'</time><span>Final touches, then into the dress</span></li>' : '')+
    '<li class="tt-ready"><time>'+hm(tt.ready)+'</time><span>Ready. Time for photos.</span></li>';
  var asq = $('#asQ');
  if (asq){ asq.hidden = !st.date; $('#asTotal').textContent = money(q.total); $('#asMeta').textContent = st.date ? fmtDate(st.date, {day:'numeric', month:'short', year:'numeric'})+' · ready by '+st.ready+' · '+tt.slots.length+(tt.slots.length===1?' person':' people') : ''; }
  if (st.date) $('#secSum').innerHTML = '<b>'+fmtDate(st.date)+'</b> · ready by '+esc(st.ready)+' · '+tt.slots.length+(tt.slots.length===1?' person':' people')+' · deposit '+money(q.deposit);
  $('#payBtn span').textContent = 'Pay '+money(q.deposit)+' deposit';
}

function show(n, quiet){
  st.step = n; P.dataset.step = n;
  $$('.pl-step', P).forEach(function(s){ s.classList.toggle('on', +s.dataset.s === n); });
  $$('.pl-prog li', P).forEach(function(li){ var i = +li.dataset.i; li.classList.toggle('on', i === n); li.classList.toggle('done', i < n); });
  if (quiet) return;
  var top = P.getBoundingClientRect().top;
  if (top < 60 || top > innerHeight * .6) window.scrollTo({top: window.scrollY + top - 110, behavior: RM ? 'auto' : 'smooth'});
  var h = $('.pl-step.on .pl-h', P); if (h && n){ h.setAttribute('tabindex','-1'); h.focus({preventScroll:true}); }
}

/* ---------- secure + pay (test mode) ---------- */
var sheet = $('#paysheet');
$('#payBtn').addEventListener('click', function(){
  st.name = $('#p-name').value.trim(); st.email = $('#p-email').value.trim(); st.phone = $('#p-phone').value.trim();
  var err = !st.name ? 'Add your name.' : !/^\S+@\S+\.\S+$/.test(st.email) ? 'Add an email for your confirmation.' : !$('#p-agree').checked ? 'Please agree to the booking terms.' : '';
  $('#secErr').textContent = err; if (err) return;
  $('#psAmt').textContent = 'Deposit · '+money(quote().deposit);
  $('#psPayL').textContent = 'Pay '+money(quote().deposit);
  sheet.hidden = false; requestAnimationFrame(function(){ sheet.classList.add('on'); }); $('#psPay').focus();
});
function closeSheet(){ sheet.classList.remove('on'); setTimeout(function(){ sheet.hidden = true; }, RM ? 0 : 300); }
$('#psCancel').addEventListener('click', closeSheet);
sheet.addEventListener('click', function(e){ if (e.target === sheet) closeSheet(); });
document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });
$('#psPay').addEventListener('click', function(){
  var b = $('#psPay'); b.disabled = true; $('#psPayL').textContent = 'Processing…';
  setTimeout(function(){ b.disabled = false; closeSheet(); confirmBooking(); }, RM ? 200 : 1300);
});

function confirmBooking(){
  st.paid = true;
  var q = quote(), d = st.date, nm = st.name.split(' ')[0], party = timetable().slots.length;
  $('#doneH').textContent = 'It’s yours, '+nm+'.';
  $('#doneP').innerHTML = '<b>'+fmtDate(d)+'</b> is now held for you. Deposit of '+money(q.deposit)+' received.';
  var items = [['Now', 'Confirmation and your booking terms emailed to '+st.email]];
  items.push(['Now', first+' gets your booking on her phone, deposit paid']);
  items.push(['Now', 'Your wedding morning added to both calendars']);
  var when = function(weeks){ var x = addDays(d, -7*weeks); return x <= today ? 'This week' : fmtDate(x, {day:'numeric', month:'short', year:'numeric'}); };
  if (PL.trial && st.trial) items.push([when(PL.trial_weeks||10), 'Reminder to book your trial']);
  items.push([when(PL.details_weeks||6), 'Final-details form: names, looks, accessories']);
  items.push([when(PL.balance_weeks||4), 'Balance of '+money(q.balance)+' due, with a one-tap payment link']);
  items.push([when(1), 'Your morning timetable sent to you and your party']);
  $('#doneList').innerHTML = items.map(function(x){ return '<li><time>'+esc(x[0])+'</time><span>'+esc(x[1])+'</span></li>'; }).join('');
  $('#stNoteTxt').textContent = nm+' · '+fmtDate(d, {day:'numeric', month:'short', year:'numeric'})+' · '+party+(party===1?' person':' people')+' · '+money(q.deposit)+' deposit paid';
  $('#stNote').classList.add('ping');
  booked[iso(d)] = true;
  dash({date: d, bride: st.name, party: party, total: q.total, deposit: q.deposit, status: 'Deposit paid', isNew: true});
  show(4);
}
$('#again').addEventListener('click', function(){ st.date = null; $('#dateMore').classList.remove('on'); $('#dateStatus').className = 'pl-status'; $('#dateStatus').textContent = 'Pick your wedding date to check '+first+'’s diary.'; $('[data-s="0"] [data-go="1"]').disabled = true; drawCal(); update(); show(0); });

/* ---------- artist dashboard (sample bookings from the sample calendar) ---------- */
var NAMES = ['Emma R.', 'Priya S.', 'Sophie L.', 'Hannah W.', 'Aisha K.', 'Olivia M.', 'Grace T.', 'Chloe B.'];
var STAT = ['Details received', 'Balance due soon', 'Deposit paid', 'Deposit paid', 'Trial booked', 'Deposit paid'];
var rows = Object.keys(booked).sort().filter(function(k){ return new Date(k) >= minDay; }).slice(0, 6).map(function(k, i){
  var p = k.split('-'), party = 2 + Math.floor(rnd()*6), total = (PL.services[0].price + (party-1) * ((PL.services[1]||PL.services[0]).price));
  return {date: new Date(+p[0], +p[1]-1, +p[2]), bride: NAMES[i % NAMES.length], party: party, total: total, deposit: Math.round(total * (PL.deposit.percent||30) / 100), status: STAT[i % STAT.length]};
});
function dash(add){
  if (add) rows.unshift(add);
  rows.sort(function(a,b){ return a.date - b.date; });
  var dep = rows.reduce(function(s,r){ return s + r.deposit; }, 0), bal = rows.reduce(function(s,r){ return s + r.total - r.deposit; }, 0);
  $('#sWed').textContent = rows.length; $('#sDep').textContent = money(dep); $('#sBal').textContent = money(bal);
  $('#sRows').innerHTML = rows.map(function(r){ return '<tr'+(r.isNew?' class="new"':'')+'><td>'+fmtDate(r.date, {weekday:'short', day:'numeric', month:'short'})+'</td><td>'+esc(r.bride)+(r.isNew?' <i class="pl-badge">New</i>':'')+'</td><td>'+r.party+'</td><td>'+esc(r.status)+'</td></tr>'; }).join('');
}

/* ---------- made-for pill ---------- */
var mf = $('#madefor');
if (mf){
  mf.querySelector('button').addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); mf.classList.add('gone'); });
  setTimeout(function(){ mf.classList.add('in'); }, RM ? 0 : 2200);
  var hideIn = [$('#book'), $('#studio')];
  window.addEventListener('scroll', function(){ mf.classList.toggle('away', hideIn.some(function(el){ var r = el.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; })); }, {passive: true});
}

drawCal(); update(); dash(); show(0, true);
window.PLANNER = {state: st, quote: quote, timetable: timetable};
})();
