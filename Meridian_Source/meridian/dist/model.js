export const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function shift(date, n) { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDate(d); }
const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
export function parse(sourceText, now = new Date()) {
    const text = sourceText.trim();
    let title = text, date = '', time = '', endTime = '', issue = '';
    let recurrence = '';
    const lower = text.toLowerCase();
    const explicit = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    const named = text.match(/\b(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+(\d{4}))?\b/i);
    const rel = text.match(/\b(today|tomorrow)\b/i);
    const week = text.match(/\b(next\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i);
    const dateMatches = [explicit, named, rel, week].filter(Boolean);
    if (dateMatches.length > 1)
        issue = 'Multiple date expressions — verify the intended date.';
    if (explicit) {
        date = explicit[1] ?? '';
        title = title.replace(explicit[0], '');
    }
    else if (named) {
        const m = months.findIndex(x => x.startsWith((named[2] ?? '').toLowerCase()));
        const day = Number(named[1]);
        const y = Number(named[3] ?? now.getFullYear());
        const d = new Date(y, m, day, 12);
        if (d.getMonth() === m && d.getDate() === day) {
            date = isoDate(d);
            if (!named[3] && date < isoDate(now))
                date = isoDate(new Date(y + 1, m, day, 12));
        }
        title = title.replace(named[0], '');
    }
    else if (rel) {
        date = shift(isoDate(now), rel[0].toLowerCase() === 'tomorrow' ? 1 : 0);
        title = title.replace(rel[0], '');
    }
    else if (week) {
        let delta = (weekdays.indexOf((week[2] ?? '').toLowerCase()) - now.getDay() + 7) % 7;
        if (delta === 0)
            delta = 7;
        if (week[1] && delta < 7)
            delta += 7;
        date = shift(isoDate(now), delta);
        title = title.replace(week[0], '');
    }
    const clock = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|\b([01]?\d|2[0-3]):([0-5]\d)\b/gi;
    const times = [...text.matchAll(clock)];
    function convert(m) { let h = Number(m[1] ?? m[4]); const min = Number(m[2] ?? m[5] ?? 0); if (m[3]) {
        if (h < 1 || h > 12)
            return '';
        h = h % 12 + (m[3].toLowerCase() === 'pm' ? 12 : 0);
    } if (h > 23 || min > 59)
        return ''; return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`; }
    if (times[0]) {
        time = convert(times[0]);
        title = title.replace(times[0][0], '');
    }
    if (times[1]) {
        endTime = convert(times[1]);
        title = title.replace(times[1][0], '');
    }
    if (times.length > 2)
        issue = 'More than two times detected — verify start and end.';
    if (/\bevery weekday\b/i.test(text)) {
        recurrence = 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR';
        title = title.replace(/\bevery weekday\b/i, '');
    }
    else if (/\bevery day\b|\bdaily\b/i.test(text)) {
        recurrence = 'FREQ=DAILY';
        title = title.replace(/\bevery day\b|\bdaily\b/i, '');
    }
    else if (/\bweekly\b/i.test(text)) {
        recurrence = 'FREQ=WEEKLY';
        title = title.replace(/\bweekly\b/i, '');
    }
    const allDay = /\ball.day\b/i.test(text);
    title = title.replace(/\ball.day\b/i, '').replace(/\b(at|on|from|to)\s*$/i, '').replace(/\s+/g, ' ').trim();
    if (!date)
        issue = issue || 'Choose a date; no definite date was found.';
    if (!time && !allDay)
        issue = issue || 'Choose a time or explicitly select all day.';
    if (time && !endTime && !allDay)
        issue = issue || 'Choose an end time.';
    if (/\b(before|by)\b/i.test(lower))
        issue = 'Deadline wording detected — confirm the intended date and time.';
    return { title: title || text, date, time, endTime, allDay, location: '', attendees: '', recurrence, notes: '', sourceText, category: 'Personal', issue };
}
export function validate(d) { if (!d.title.trim())
    return 'Enter a title.'; if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || !Number.isFinite(Date.parse(d.date + 'T12:00:00')) || isoDate(new Date(d.date + 'T12:00:00')) !== d.date)
    return 'Choose a valid date.'; if (!d.allDay && (!/^\d{2}:\d{2}$/.test(d.time) || !/^\d{2}:\d{2}$/.test(d.endTime) || d.endTime <= d.time))
    return 'Choose a valid start and later end time.'; if (!d.allDay) {
    for (const t of [d.time, d.endTime]) {
        const local = new Date(`${d.date}T${t}`);
        if (!Number.isFinite(+local) || isoDate(local) !== d.date || local.toTimeString().slice(0, 5) !== t)
            return 'This local time does not exist or is invalid.';
    }
} return ''; }
export function materialize(d, id = crypto.randomUUID()) { const error = validate(d); if (error)
    throw Error(error); return { id, title: d.title.trim(), start: new Date(`${d.date}T${d.allDay ? '00:00' : d.time}`).toISOString(), end: new Date(`${d.allDay ? shift(d.date, 1) : d.date}T${d.allDay ? '00:00' : d.endTime}`).toISOString(), allDay: d.allDay, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, location: d.location, attendees: d.attendees.split(',').map(x => x.trim()).filter(Boolean), recurrence: d.recurrence, notes: d.notes, sourceText: d.sourceText, date: d.date, time: d.time, endTime: d.endTime, category: d.category }; }
export function occurs(e, date) { if (date < e.date)
    return false; if (date === e.date)
    return true; if (e.recurrence === 'FREQ=DAILY')
    return true; const day = new Date(date + 'T12:00:00').getDay(); if (e.recurrence === 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR')
    return day >= 1 && day <= 5; if (e.recurrence === 'FREQ=WEEKLY')
    return day === new Date(e.date + 'T12:00:00').getDay(); return false; }
export function conflicts(d, events, exclude = '') { return events.filter(e => e.id !== exclude && occurs(e, d.date) && !e.allDay && !d.allDay && e.time < d.endTime && e.endTime > d.time); }
