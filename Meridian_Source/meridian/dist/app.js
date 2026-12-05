import { parse, validate, materialize, occurs, conflicts, isoDate, shift } from './model.js';
const $ = (id) => document.getElementById(id);
const el = (tag, text = '', cls = '') => { const n = document.createElement(tag); n.textContent = text; if (cls)
    n.className = cls; return n; };
const button = (text, fn, cls = '') => { const b = el('button', text, cls); b.type = 'button'; b.onclick = fn; return b; };
const KEY = 'meridian.events.v1', DRAFT = 'meridian.draft.v1';
let events = [];
let storageError = '';
let previous = null;
let editing = '';
let highlight = '';
let focused = '2026-12-05';
let view = 'Month';
let draft = parse('');
const seed = () => [['Biology examination', '2026-12-07', '', ''], ['Applied Mathematics examination', '2026-12-09', '', ''], ['Full MMI practice', '2026-12-12', '08:00', '11:00'], ['Full MMI practice', '2026-12-13', '08:00', '11:00'], ["St George’s Medicine interview", '2026-12-15', '', '']].map(([title, date, time, endTime], i) => materialize({ ...parse(title ?? ''), title: title ?? '', date: date ?? '', time: time ?? '', endTime: endTime ?? '', allDay: !time, category: 'Fixed', notes: time ? 'Confirmed time supplied by user.' : 'Date confirmed; exact time unconfirmed. All-day placeholder, not an all-day commitment.', sourceText: `${title} ${date} ${time} ${endTime}` }, `seed-${i}`));
try {
    const saved = localStorage.getItem(KEY);
    if (saved) {
        const loaded = JSON.parse(saved);
        if (!Array.isArray(loaded) || loaded.some(e => !e || typeof e.id !== 'string' || typeof e.date !== 'string' || typeof e.title !== 'string'))
            throw Error('Invalid saved calendar');
        events = loaded;
    }
    else {
        events = seed();
        localStorage.setItem(KEY, JSON.stringify(events));
    }
}
catch (e) {
    storageError = 'Storage unavailable or invalid. Export your calendar before closing.';
    events = seed();
}
function status(s) { $('status').textContent = s; $('undo').disabled = !previous; }
function commit(next, message) { try {
    localStorage.setItem(KEY, JSON.stringify(next));
    previous = events;
    events = next;
    status(message);
    render();
    return true;
}
catch {
    status('Could not save. Your current calendar and draft were preserved.');
    return false;
} }
function showDate(date) { focused = date; render(); }
const labelDate = (date) => new Date(date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const daily = (date) => events.filter(e => occurs(e, date)).sort((a, b) => a.time.localeCompare(b.time));
function chip(e, date) { const b = button(`${e.allDay ? (e.notes.includes('unconfirmed') ? 'Time TBC' : 'All day') : `${e.time}–${e.endTime}`} · ${e.title}`, () => openEvent(e, date), `chip ${e.category === 'Fixed' ? 'fixed' : ''} ${e.id === highlight ? 'highlight' : ''}`); b.setAttribute('aria-label', `${e.title}, ${labelDate(date)}, ${e.allDay ? 'all day or time unconfirmed' : e.time + ' to ' + e.endTime}`); return b; }
function render() { const d = new Date(focused + 'T12:00:00'); $('period').textContent = view === 'Month' ? d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : view === 'Week' ? 'Week of ' + labelDate(shift(focused, -((d.getDay() + 6) % 7))) : view === 'Agenda' ? 'Next 30 days' : labelDate(focused); $('jump').value = focused; const nav = $('views'); nav.replaceChildren(); for (const v of ['Month', 'Week', 'Day', 'Agenda']) {
    const b = button(v, () => { view = v; render(); });
    b.setAttribute('aria-pressed', String(view === v));
    nav.append(b);
} const calendar = $('calendar'); calendar.replaceChildren(); const agenda = $('agenda'); agenda.replaceChildren(); if (view === 'Month' || view === 'Week') {
    const grid = el('div', '', 'grid');
    for (const name of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
        grid.append(el('div', name, 'weekday'));
    const first = view === 'Month' ? isoDate(new Date(d.getFullYear(), d.getMonth(), 1, 12)) : focused;
    const base = shift(first, -((new Date(first + 'T12:00:00').getDay() + 6) % 7));
    const count = view === 'Week' ? 7 : Math.ceil(((new Date(first + 'T12:00:00').getDay() + 6) % 7 + new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()) / 7) * 7;
    for (let i = 0; i < count; i++) {
        const date = shift(base, i);
        const cell = el('div', '', `cell ${date === focused ? 'selected' : ''}`);
        const b = button(String(Number(date.slice(-2))), () => showDate(date), `date ${date === isoDate(new Date()) ? 'today' : ''}`);
        b.setAttribute('aria-label', labelDate(date));
        b.setAttribute('aria-pressed', String(date === focused));
        cell.append(b);
        const list = daily(date);
        if (list.length)
            cell.append(el('span', String(list.length), 'count'));
        for (const e of list)
            cell.append(chip(e, date));
        grid.append(cell);
    }
    calendar.append(grid);
} const section = el('div', '', 'agenda'); const dates = view === 'Agenda' ? Array.from({ length: 30 }, (_, i) => shift(focused, i)) : [focused]; for (const date of dates) {
    const list = daily(date);
    if (view === 'Agenda' && !list.length)
        continue;
    section.append(el('h2', labelDate(date)));
    for (const e of list)
        section.append(chip(e, date));
    if (!list.length)
        section.append(el('p', 'No events. Try writing “dentist Friday 3pm” in Capture.', 'muted'));
    if (view !== 'Agenda')
        section.append(button('Add event on this date', () => { editing = ''; draft = { ...parse(''), date }; $('source').value = ''; renderEditor(); $('source').focus(); }));
} if (!section.childNodes.length)
    section.append(el('p', 'No upcoming events. Capture a commitment to get started.')); agenda.append(section); }
function field(parent, label, key, type = 'text') { const id = `field-${key}`; const l = el('label', label); l.htmlFor = id; const input = el('input'); input.id = id; input.type = type; input.value = String(draft[key]); input.oninput = () => { draft = { ...draft, [key]: input.value }; updateValidation(); }; parent.append(l, input); return input; }
function updateValidation() { const error = validate(draft); $('validation').textContent = error; const clashes = error ? [] : conflicts(draft, events, editing); $('conflicts').textContent = clashes.length ? 'Overlaps with ' + clashes.map(e => e.title).join(', ') + '. Saving will keep both events.' : ''; $('save').disabled = !!error; }
function renderEditor() { const root = $('editor'); root.replaceChildren(); $('parse-status').textContent = draft.issue; root.append(el('h2', editing ? 'Event details' : 'Confirm interpretation')); field(root, 'Title', 'title'); field(root, 'Date', 'date', 'date'); const l = el('label', ''); l.className = 'check'; const check = el('input'); check.type = 'checkbox'; check.checked = draft.allDay; check.onchange = () => { draft.allDay = check.checked; renderEditor(); }; l.append(check, document.createTextNode('All day / time not scheduled')); root.append(l); if (!draft.allDay) {
    field(root, 'Start time', 'time', 'time');
    field(root, 'End time', 'endTime', 'time');
} field(root, 'Location', 'location'); field(root, 'Attendees (comma separated)', 'attendees'); const recurrence = el('select'); recurrence.id = 'recurrence'; for (const [v, t] of [['', 'Does not repeat'], ['FREQ=DAILY', 'Daily'], ['FREQ=WEEKLY', 'Weekly'], ['FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', 'Weekdays']]) {
    const option = el('option', t);
    option.value = v ?? '';
    recurrence.append(option);
} recurrence.value = draft.recurrence; recurrence.onchange = () => { draft.recurrence = recurrence.value; }; const rl = el('label', 'Recurrence'); rl.htmlFor = recurrence.id; root.append(rl, recurrence); field(root, 'Category', 'category'); const nl = el('label', 'Notes'); nl.htmlFor = 'notes'; const notes = el('textarea'); notes.id = 'notes'; notes.rows = 2; notes.value = draft.notes; notes.oninput = () => { draft.notes = notes.value; }; root.append(nl, notes); if (draft.sourceText)
    root.append(el('p', 'Original: ' + draft.sourceText, 'source-note')); const warning = el('p', '', 'warning'); warning.id = 'conflicts'; const validation = el('p', '', 'error'); validation.id = 'validation'; validation.setAttribute('role', 'status'); root.append(warning, validation); const actions = el('div', '', 'form-actions'); const save = button(editing ? 'Save changes' : 'Confirm event', saveEvent, 'primary'); save.id = 'save'; actions.append(save); if (editing)
    actions.append(button('Delete', () => { if (confirm('Delete this event and its recurrence?')) {
        if (commit(events.filter(e => e.id !== editing), 'Event deleted.'))
            resetCapture();
    } })); actions.append(button('Clear', resetCapture)); root.append(actions); updateValidation(); }
function resetCapture() { editing = ''; draft = parse(''); $('source').value = ''; try {
    localStorage.removeItem(DRAFT);
}
catch { } renderEditor(); }
function saveEvent() { if (validate(draft))
    return; const event = editing ? materialize(draft, editing) : materialize(draft); const next = editing ? events.map(e => e.id === editing ? event : e) : [...events, event]; if (commit(next, `${event.title} saved. Undo available.`)) {
    highlight = event.id;
    focused = event.date;
    resetCapture();
    render();
    requestAnimationFrame(() => { document.querySelector('.chip.highlight')?.scrollIntoView({ block: 'nearest' }); document.querySelector('.chip.highlight')?.focus({ preventScroll: true }); });
} }
function openEvent(e, date) { editing = e.id; draft = { title: e.title, date: e.date, time: e.time, endTime: e.endTime, allDay: e.allDay, location: e.location, attendees: e.attendees.join(', '), recurrence: e.recurrence, notes: e.notes, sourceText: e.sourceText, category: e.category, issue: e.recurrence && date !== e.date ? 'Editing the recurring series, not an individual occurrence.' : '' }; $('source').value = e.sourceText; renderEditor(); $('editor').scrollIntoView({ block: 'nearest' }); $('field-title').focus({ preventScroll: true }); }
$('source').oninput = () => { editing = ''; const text = $('source').value; draft = parse(text); try {
    localStorage.setItem(DRAFT, text);
}
catch {
    status('Draft could not be persisted.');
} renderEditor(); };
function navigate(n) { if (view === 'Month') {
    const d = new Date(focused + 'T12:00:00');
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    showDate(isoDate(d));
}
else
    showDate(shift(focused, n * (view === 'Week' ? 7 : view === 'Agenda' ? 30 : 1))); }
$('prev').onclick = () => navigate(-1);
$('next').onclick = () => navigate(1);
$('today').onclick = () => showDate(isoDate(new Date()));
$('period').onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    navigate(e.key === 'ArrowLeft' ? -1 : 1);
} };
$('jump').onchange = () => { const date = $('jump').value; if (date)
    showDate(date); };
$('undo').onclick = () => { if (previous) {
    const target = previous;
    try {
        localStorage.setItem(KEY, JSON.stringify(target));
        events = target;
        previous = null;
        highlight = '';
        render();
        status('Last calendar change reversed.');
    }
    catch {
        status('Undo failed; calendar was preserved.');
    }
} };
$('theme').onclick = () => { const dark = document.documentElement.dataset.theme !== 'dark'; document.documentElement.dataset.theme = dark ? 'dark' : 'light'; $('theme').textContent = dark ? 'Light mode' : 'Dark mode'; };
$('density').onclick = () => { const compact = document.documentElement.dataset.density !== 'compact'; document.documentElement.dataset.density = compact ? 'compact' : 'comfortable'; $('density').textContent = compact ? 'Comfortable' : 'Compact'; };
const dialog = $('palette');
function search() { const q = $('search').value.toLowerCase(); const root = $('results'); root.replaceChildren(); for (const e of events.filter(e => [e.title, e.sourceText, e.notes].some(s => s.toLowerCase().includes(q))))
    root.append(button(`${e.date} · ${e.title}`, () => { dialog.close(); showDate(e.date); openEvent(e, e.date); }, 'chip')); if (!root.childNodes.length)
    root.append(el('p', 'No matching events.')); }
function openPalette() { if (!dialog.open)
    dialog.showModal(); search(); $('search').focus(); }
$('command').onclick = openPalette;
$('search').oninput = search;
$('close-command').onclick = () => dialog.close();
$('capture-command').onclick = () => { dialog.close(); resetCapture(); $('source').focus(); };
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openPalette();
} });
const esc = (s) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
const utc = (s) => s.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
$('export').onclick = () => { const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Meridian//Calendar//EN']; for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.id}@meridian`, `DTSTAMP:${utc(new Date().toISOString())}`, e.allDay ? `DTSTART;VALUE=DATE:${e.date.replace(/-/g, '')}` : `DTSTART:${utc(e.start)}`, e.allDay ? `DTEND;VALUE=DATE:${shift(e.date, 1).replace(/-/g, '')}` : `DTEND:${utc(e.end)}`, `SUMMARY:${esc(e.title)}`, `DESCRIPTION:${esc(e.notes + '\nOriginal: ' + e.sourceText)}`, `LOCATION:${esc(e.location)}`);
    if (e.recurrence)
        lines.push('RRULE:' + e.recurrence);
    lines.push('END:VEVENT');
} lines.push('END:VCALENDAR'); const url = URL.createObjectURL(new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar' })); const a = el('a'); a.href = url; a.download = 'meridian.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
try {
    const stored = localStorage.getItem(DRAFT);
    if (stored) {
        draft = parse(stored);
        $('source').value = stored;
    }
}
catch { }
renderEditor();
render();
status(storageError || 'Calendar ready. Events are stored on this device.');
