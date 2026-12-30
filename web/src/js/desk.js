// The front desk: what Niva has passed to the Sunrise team. Leads, visits, hand-overs and the
// webhook events sent to the team's own systems, read from the server with the staff token.
import { h, $, $$, icon, mark, reduced } from './dom.js';
import { PROJECTS, fmt } from './data.js';

const TABS = [['visits', 'Visits', 'calendar'], ['leads', 'Leads', 'person'], ['handovers', 'Handovers', 'sound'], ['events', 'Webhooks', 'spark']];
const KEY = 'staff';
const pname = (name) => { const p = PROJECTS[String(name || '').toLowerCase()]; return name ? (p ? `${p.name.en}, ${p.area.en}` : name) : 'Any project'; };
const soft = (text) => h('span', { class: 'd-soft', text });
const person = (r) => h('div', { class: 'd-who' }, h('span', { class: 'd-av', text: (r.name || '?').trim().slice(0, 1) }), h('div', null, h('b', { text: r.name || 'Not given' }), h('span', { class: 'u-num', text: r.phone || '' })));
const pill = (text, kind) => h('span', { class: 'u-pill', data: { kind: String(kind || text).toLowerCase().replace(/\s+/g, '-') }, text });
const cap = (s) => String(s || '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const ist = (seconds) => { try { return new Date(seconds * 1000).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } };

export function mountDesk(root, opts) {
  let tab = 'visits', data = null, locked = false, adding = false, loading = false, info = {};
  let token = ''; try { token = sessionStorage.getItem(KEY) || ''; } catch (e) { /* asked for again */ }
  const panel = h('div', { class: 'd-panel', role: 'tabpanel', id: 'desk-panel' });
  const stats = h('div', { class: 'd-stats' });
  const alert = h('p', { class: 'd-alert', role: 'alert' });
  const tabsEl = h('div', { class: 'u-seg d-tabs', role: 'tablist', 'aria-label': 'Front desk' }, TABS.map(([id, label, ic]) =>
    h('button', { type: 'button', role: 'tab', id: 'desk-tab-' + id, 'aria-controls': 'desk-panel', data: { tab: id }, onclick: () => { tab = id; draw(true); } }, icon(ic), label, h('span', { class: 'd-n u-num' }))));
  const refreshBtn = h('button', { type: 'button', class: 'u-btn u-btn-ghost', onclick: () => load(true) }, icon('refresh'), 'Refresh');
  const addBtn = h('button', { type: 'button', class: 'u-btn u-btn-line', onclick: () => { adding = !adding; draw(false); } }, icon('plus'), 'Ad lead');
  const tools = h('div', { class: 'd-tools' }, refreshBtn, addBtn);
  const gate = h('div', { class: 'd-gate' }), adBox = h('div', { class: 'd-adbox' });

  const head = (cols) => h('div', { class: 'd-rec d-rec-head', 'aria-hidden': 'true' }, cols.map((c) => h('span', { text: c })));
  const cell = (label, ...kids) => h('div', { class: 'd-cell', data: { label } }, kids);
  const none = (text) => h('p', { class: 'd-note', text });

  // a delivered webhook can be checked against what the receiver stored
  function receipt(event) {
    const out = h('span', { class: 'd-soft', role: 'status' });
    return [h('button', { type: 'button', class: 'u-link', onclick: async () => {
      out.textContent = 'Checking delivery…';
      try {
        const id = JSON.parse(event.body).data.id;
        const r = await fetch('/crm/receipts/' + encodeURIComponent(id), { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
        if (!r.ok) throw Error();
        const got = await r.json();
        if (!got.verified || got.signature !== event.signature || got.body !== event.body) throw Error();
        out.textContent = 'Received ' + new Date(got.received).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST · Body and X-Signature match';
      } catch (e) { out.textContent = 'Receipt unavailable or different. Refresh and check again.'; }
    } }, 'Verify receiver receipt'), out];
  }

  const TABLE = {
    visits() {
      const rows = data.visits.slice().sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1));
      if (!rows.length) return [none('No visits yet.')];
      return [head(['When · IST', 'Visitor', 'Project', 'Booked', 'Status']), ...rows.map((r) => { const d = fmt.dayShort('en', r.date);
        return h('div', { class: 'd-rec' },
          cell('When', h('div', { class: 'd-when' }, h('span', { class: 'd-date' }, h('small', { text: d.wd }), h('b', { text: d.d }), h('small', { text: d.mon })), h('span', { class: 'u-num', text: fmt.time(r.time) }))),
          cell('Visitor', person(r)), cell('Project', pname(r.project)), cell('Booked', h('span', { class: 'u-num d-soft', text: ist(r.created) })), cell('Status', pill('Booked'))); })];
    },
    leads() {
      if (!data.leads.length) return [none('No leads yet.')];
      return [head(['Person', 'Interest', 'Project', 'Budget', 'Notes']), ...data.leads.map((r) => h('div', { class: 'd-rec' },
        cell('Person', person(r)), cell('Interest', pill(cap(r.score || 'cold'), r.score)), cell('Project', pname(r.project), r.location && h('small', { class: 'd-soft', text: r.location })),
        cell('Budget', r.budget ? `₹${r.budget} lakh` : soft('Not given')),
        cell('Notes', h('div', { class: 'd-notes' }, r.source && h('span', { text: 'Source: ' + r.source }), r.timeline && h('span', { text: 'Timeline: ' + r.timeline }), r.follow_up && h('q', { text: r.follow_up })))))];
    },
    handovers() {
      if (!data.handovers.length) return [none('No handovers yet.')];
      return [head(['Person', 'Why', 'What they said', 'Project']), ...data.handovers.map((r) => h('div', { class: 'd-rec' },
        cell('Person', person(r)), cell('Why', pill(cap(r.reason), /complain|upset|angry/i.test(r.reason || '') ? 'upset' : 'asked')), cell('What they said', r.message ? h('q', { text: r.message }) : soft('Asked for a call back')), cell('Project', pname(r.project))))];
    },
    events() {
      const where = info.remote ? 'Events are signed and sent to the team’s CRM webhook.' : 'Local capture: no CRM webhook is set, so events are kept here.';
      if (!data.events.length) return [none(where + ' No webhooks yet.')];
      return [none(where), head(['Event', 'Payload and X-Signature', 'Status']), ...data.events.map((r) => h('div', { class: 'd-rec' },
        cell('Event', h('code', { text: r.kind }), h('small', { class: 'd-soft u-num', text: ist(r.created) })),
        cell('Payload', h('div', { class: 'd-notes' }, h('code', { class: 'd-body', text: r.body }), r.signature && h('small', { class: 'd-soft d-sig', text: 'X-Signature ' + r.signature }))),
        cell('Status', pill(cap(r.status), r.status === 'delivered' || r.status === 'captured' ? 'delivered' : r.status === 'pending' ? 'waiting' : 'retrying'), h('small', { class: 'd-soft', text: `${r.attempts} ${r.attempts === 1 ? 'attempt' : 'attempts'}` }), ...(info.receipts && r.status === 'delivered' ? receipt(r) : []))))];
    },
  };

  const stat = (label, value, noteText, ic) => h('div', { class: 'd-stat u-spot' }, h('span', { class: 'd-stat-l' }, icon(ic), label), h('b', { class: 'u-num', text: String(value) }), h('small', { text: noteText }));
  function next(visits) {
    const now = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ');
    const v = visits.filter((x) => `${x.date} ${x.time}` >= now).sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1))[0];
    return v ? `Next: ${fmt.dayShort('en', v.date).wd} ${fmt.dayShort('en', v.date).d}, ${fmt.time(v.time)}` : 'None coming up';
  }
  function drawGate() {
    if (!locked) { gate.replaceChildren(); return; }
    const field = h('input', { id: 'desk-token', name: 'desk-token', type: 'password', autocomplete: 'off', placeholder: 'Staff access token', 'aria-label': 'Staff access token', value: token });
    gate.replaceChildren(h('form', { class: 'u-prompt d-lock', onsubmit: (e) => { e.preventDefault(); token = field.value.trim(); load(true); } }, icon('lock'), field, h('button', { type: 'submit', class: 'u-btn u-btn-pri' }, 'Unlock')),
      h('p', { class: 'd-note', text: 'The front desk is for the Sunrise team. Enter the staff access token to see what Niva has passed on.' }));
  }
  function drawAd() {
    if (!adding || locked) { adBox.replaceChildren(); return; }
    const f = (name, ph) => h('input', { name, required: true, placeholder: ph, 'aria-label': ph, maxlength: name === 'phone' ? 18 : 70, autocomplete: 'off' });
    adBox.replaceChildren(h('form', { class: 'd-ad', onsubmit: async (e) => { e.preventDefault();
      try {
        const r = await fetch('/leads/inbound', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))) });
        if (!r.ok) { alert.textContent = 'Use a fictional 10-digit Indian mobile number and a listed project.'; return; }
        adding = false; tab = 'leads'; await load(true);
      } catch (x) { alert.textContent = 'Couldn’t save the lead. Try again.'; } } },
      f('name', 'Fictional name'), f('phone', 'Demo phone'), h('select', { name: 'project', 'aria-label': 'Project' }, (info.projects || Object.values(PROJECTS).map((p) => p.name.en)).map((p) => h('option', { text: p }))), f('source', 'Ad source'),
      h('button', { type: 'submit', class: 'u-btn u-btn-pri' }, 'Save lead')));
  }
  function draw(animate) {
    drawGate(); drawAd();
    const show = !locked && !!data;
    stats.hidden = tabsEl.hidden = panel.hidden = !show && locked; tools.hidden = locked;
    refreshBtn.disabled = loading; addBtn.setAttribute('aria-expanded', String(adding));
    if (locked) return;
    if (!data) { stats.replaceChildren(); panel.replaceChildren(none(loading ? 'Loading…' : 'Nothing loaded yet.')); return; }
    const hot = data.leads.filter((x) => x.score === 'hot').length, sent = data.events.filter((x) => x.status === 'delivered').length;
    stats.replaceChildren(
      stat('Visits booked', data.visits.length, next(data.visits), 'calendar'),
      stat('Hot leads', hot, `${data.leads.length} ${data.leads.length === 1 ? 'lead' : 'leads'} in all`, 'person'),
      stat('Handed to a person', data.handovers.length, 'Passed on by Niva', 'sound'),
      stat('Webhooks delivered', sent, `${data.events.length} ${data.events.length === 1 ? 'event' : 'events'} in all`, 'spark'));
    $$('[role=tab]', tabsEl).forEach((b) => { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; $('.d-n', b).textContent = data[b.dataset.tab].length; });
    panel.setAttribute('aria-labelledby', 'desk-tab-' + tab); panel.dataset.tab = tab; panel.replaceChildren(...TABLE[tab]());
    if (animate && !reduced()) $$('.d-rec', panel).forEach((r, i) => r.animate && r.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: Math.min(i, 8) * 35, easing: 'cubic-bezier(.2,.7,.1,1)', fill: 'backwards' }));
  }
  async function load(animate) {
    loading = true; alert.textContent = ''; draw(false);
    try {
      const r = await fetch('/api/admin', { headers: token ? { Authorization: 'Bearer ' + token } : {}, cache: 'no-store' });
      if (r.status === 401) { locked = true; data = null; if (token) alert.textContent = 'Check the staff token.'; }
      else if (!r.ok) throw Error();
      else { data = await r.json(); locked = false; try { sessionStorage.setItem(KEY, token); } catch (e) { /* kept for this page only */ } }
    } catch (e) { alert.textContent = 'Couldn’t load records. Try again.'; }
    loading = false; draw(animate);
  }

  root.replaceChildren(
    h('header', { class: 'u-bar' },
      h('a', { class: 'u-brand', href: '#', data: { go: 'home' }, 'aria-label': 'Sunrise Homes, home' }, mark('sunrise'), h('span', { text: 'Sunrise Homes' })),
      h('nav', { class: 'u-bar-nav', 'aria-label': 'Pages' }, h('a', { href: '#desk', data: { go: 'desk' }, 'aria-current': 'page', text: 'Front desk' }), h('a', { href: '#brand', data: { go: 'brand' }, text: 'Brand' }), h('a', { href: '/brochure.pdf', target: '_blank', rel: 'noopener', text: 'Brochure' })),
      h('a', { class: 'u-btn u-btn-pri u-talk', href: '#niva', data: { go: 'niva', wipe: '' } }, h('i', { class: 'u-orb' }), h('span', null, h('span', { class: 'u-long', text: 'Talk to ' }), 'Niva'))),
    h('main', { class: 'd-main' },
      h('div', { class: 'd-head' }, h('p', { class: 'u-eyebrow' }, h('i'), 'Front desk · for the Sunrise team'), h('h1', { text: 'Everything Niva has passed to your team.' }),
        h('p', { class: 'd-lede', text: 'Leads, booked site visits, hand-overs to a person and the webhook events sent to your systems. Visit times are in IST.' }), tools),
      alert, gate, adBox, stats, tabsEl, panel,
      h('div', { class: 'd-foot' }, h('p', { text: 'Fictional demo. Please use made-up contact details.' }))));
  $$('[role=tab]', tabsEl).forEach((b, i, all) => b.addEventListener('keydown', (e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); const nx = all[(i + d + all.length) % all.length]; nx.focus(); nx.click(); }));
  Promise.resolve(opts.info).then((i) => { info = i || {}; draw(false); }, () => {});
  draw(false);
  return { open() { load(true); } };
}
