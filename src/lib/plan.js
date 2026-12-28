// Objectif mensuel : un livre par semaine, compté en pages.
// Une semaine (lundi → dimanche) appartient au mois qui contient son jeudi :
// chaque mois compte donc 4 ou 5 semaines entières et se termine un dimanche.

export const MONTHS = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

const DAY = 86400000;
const toTime = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const toISO = (time) => new Date(time).toISOString().slice(0, 10);
export const addDays = (iso, days) => toISO(toTime(iso) + days * DAY);
export const daysBetween = (from, to) => Math.round((toTime(to) - toTime(from)) / DAY);

function weekMondays(year, month) {
  // Premier lundi dont le jeudi tombe dans le mois.
  let monday = toTime(`${year}-${String(month).padStart(2, "0")}-01`);
  const weekday = (new Date(monday).getUTCDay() + 6) % 7; // 0 = lundi
  monday -= weekday * DAY;
  if (new Date(monday + 3 * DAY).getUTCMonth() !== month - 1) monday += 7 * DAY;
  const mondays = [];
  while (new Date(monday + 3 * DAY).getUTCMonth() === month - 1) {
    mondays.push(toISO(monday));
    monday += 7 * DAY;
  }
  return mondays;
}

export function periodFor(key, planStart) {
  const year = +key.slice(0, 4),
    month = +key.slice(5, 7);
  const weeks = weekMondays(year, month).map((start, index) => ({
    index,
    start,
    end: addDays(start, 6),
  }));
  const last = weeks[weeks.length - 1];
  // Les jours de démarrage (ex. 1er → 3 janvier) rejoignent la première semaine ;
  // rien ne compte avant le début de l’objectif.
  if (planStart && planStart > weeks[0].start && planStart <= last.end) {
    while (weeks.length > 1 && planStart > weeks[0].end) weeks.shift();
    weeks[0] = { ...weeks[0], start: planStart };
  } else if (planStart && planStart.slice(0, 7) === key && planStart < weeks[0].start) {
    weeks[0] = { ...weeks[0], start: planStart };
  }
  weeks.forEach((w, i) => (w.index = i));
  const start = weeks[0].start,
    end = weeks[weeks.length - 1].end;
  return {
    key,
    year,
    month,
    label: MONTHS[month - 1],
    start,
    end,
    days: daysBetween(start, end) + 1,
    weeks,
  };
}

export const periodKey = (year, month) => `${year}-${String(month).padStart(2, "0")}`;

export function shiftKey(key, delta) {
  const index = +key.slice(0, 4) * 12 + (+key.slice(5, 7) - 1) + delta;
  return periodKey(Math.floor(index / 12), (index % 12) + 1);
}

// Mois de l’objectif qui contient la date (avant le départ : le premier mois).
export function keyForDate(date, planStart) {
  if (date < planStart) return planStart.slice(0, 7);
  let key = date.slice(0, 7);
  for (const delta of [0, 1, -1]) {
    const p = periodFor(shiftKey(key, delta), planStart);
    if (date >= p.start && date <= p.end) return p.key;
  }
  return key;
}

export const suggestedTarget = (period, pagesPerDay) => period.days * pagesPerDay;

export const MAX_EXTRA_ROWS = 20;

const bookPages = (book) => Number(book?.page_count) || 0;

export function summarizePeriod({ period, plan, books, today }) {
  const byId = new Map(books.map((b) => [b.id, b]));
  const entries = plan.books
    .filter((e) => e.period_key === period.key)
    .sort((a, b) => a.position - b.position);
  // Une ligne par semaine, plus celles ajoutées à la main.
  const extraRows =
    (plan.rows || []).find((r) => r.period_key === period.key)?.extra_rows || 0;
  const rows = Math.max(period.weeks.length + extraRows, entries.length);
  const target = suggestedTarget(period, plan.pages_per_day);
  const selected = entries.map((e) => byId.get(e.book_id)).filter(Boolean);
  const selectedPages = selected.reduce((s, b) => s + bookPages(b), 0);
  // Sélection complète (un livre par semaine) : l’objectif = les pages de ces livres,
  // pour que finir les livres boucle le mois. Sinon, la cible conseillée au minimum.
  const goal =
    entries.length >= period.weeks.length
      ? selectedPages
      : Math.max(selectedPages, target);
  const started = today >= period.start,
    ended = today > period.end;
  const counted = (bookId, until) => {
    const book = byId.get(bookId);
    const pages = plan.logs
      .filter(
        (l) =>
          l.book_id === bookId &&
          l.log_date >= plan.start_date &&
          l.log_date <= until,
      )
      .reduce((s, l) => s + Number(l.pages), 0);
    return bookPages(book) ? Math.min(pages, bookPages(book)) : pages;
  };
  const readBy = (until) =>
    entries.reduce((s, e) => s + counted(e.book_id, until), 0);
  const read = readBy(period.end < today ? period.end : today);
  const weeks = period.weeks.map((w, i) => {
    const due = Math.round(
      (goal * (daysBetween(period.start, w.end) + 1)) / period.days,
    );
    const done = readBy(w.end < today ? w.end : today);
    const status =
      today > w.end
        ? done >= due
          ? "done"
          : "missed"
        : today >= w.start
          ? done >= due
            ? "done"
            : "current"
          : "upcoming";
    return {
      ...w,
      due,
      read: today >= w.start ? done : null,
      status,
      sprint: i === period.weeks.length - 1,
    };
  });
  const items = entries.map((e, i) => {
    const book = byId.get(e.book_id) || { id: e.book_id, title: "Livre supprimé", author: "" };
    const inTime = bookPages(book)
      ? counted(e.book_id, period.end) >= bookPages(book)
      : Boolean(book.is_read);
    // Terminé dans le mois, terminé après coup (bonus), en suspens ou en cours.
    const status = inTime
      ? "finished"
      : ended
        ? book.is_read
          ? "late"
          : "suspended"
        : book.is_read
          ? "finished"
          : "open";
    return {
      ...e,
      book,
      week: i < period.weeks.length ? i + 1 : null,
      pagesRead: counted(e.book_id, period.end < today ? period.end : today),
      status,
    };
  });
  const status = !started
    ? "upcoming"
    : !ended
      ? "active"
      : entries.length && read >= goal
        ? "success"
        : "missed";
  return {
    period,
    entries: items,
    target,
    goal,
    selectedPages,
    remaining: target - selectedPages,
    rows,
    openSlots: rows - entries.length,
    read,
    weeks,
    status,
    locked: ended,
  };
}

const firstGenre = (book) => String(book.genres?.[0] || "").toLocaleLowerCase("fr");

// Livres de la pile à lire, classés selon la taille idéale pour remplir le mois.
// Ce qu’un livre implique pour le reste du mois s’il est ajouté.
export function impactOf(summary, pages) {
  const remaining = summary.remaining - pages,
    slots = summary.openSlots - 1;
  if (slots > 0)
    return remaining > 0
      ? { kind: "next", perBook: Math.round(remaining / slots), slots }
      : { kind: "covered", slots };
  return { kind: "last", diff: -remaining };
}

// Toute la pile à lire, rangée par taille autour de la taille idéale pour remplir le mois.
export function suggestionsFor(summary, books, plannedIds) {
  const used = new Set(plannedIds);
  const genres = new Set(summary.entries.map((e) => firstGenre(e.book)));
  const pool = books.filter(
    (b) => !b.is_read && !b.is_wishlist && bookPages(b) > 0 && !used.has(b.id),
  );
  const slots = summary.openSlots;
  const empty = { ideal: null, band: 0, groups: { fit: [], shorter: [], longer: [] }, pairs: [] };
  if (!pool.length) return empty;
  // Cible déjà couverte mais semaines encore libres : on vise des livres courts.
  const ideal = Math.max(80, Math.round(summary.remaining / Math.max(1, slots)));
  const band = Math.max(50, Math.round(ideal * 0.15));
  // À taille égale, un genre absent du mois passe devant (sans jamais être exclu).
  const score = (b) =>
    Math.abs(bookPages(b) - ideal) + (genres.has(firstGenre(b)) ? 25 : 0);
  const groups = { fit: [], shorter: [], longer: [] };
  for (const book of [...pool].sort((a, b) => score(a) - score(b))) {
    const gap = bookPages(book) - ideal;
    const item = { book, impact: impactOf(summary, bookPages(book)) };
    if (Math.abs(gap) <= band) groups.fit.push(item);
    else if (gap < 0) groups.shorter.push(item);
    else groups.longer.push(item);
  }
  let pairs = [];
  if (slots === 2 && summary.remaining > 0) {
    // Un gros + un petit : les duos qui tombent le plus près du reste à combler.
    const candidates = [...pool].sort((a, b) => bookPages(a) - bookPages(b));
    for (let i = 0; i < candidates.length; i++)
      for (let j = i + 1; j < candidates.length; j++) {
        const a = candidates[i],
          b = candidates[j];
        if (firstGenre(a) === firstGenre(b)) continue;
        pairs.push({
          books: [b, a],
          pages: bookPages(a) + bookPages(b),
          gap: Math.abs(bookPages(a) + bookPages(b) - summary.remaining),
          spread: bookPages(b) - bookPages(a),
        });
      }
    pairs = pairs
      .filter((p) => p.spread >= 120)
      .sort((x, y) => x.gap - y.gap)
      .slice(0, 3);
  }
  return { ideal, band, groups, pairs };
}

export function searchBooks(books, plannedIds, query, limit = 8) {
  const used = new Set(plannedIds);
  const normalize = (v) =>
    String(v || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLocaleLowerCase("fr");
  const q = normalize(query.trim());
  if (!q) return [];
  return books
    .filter((b) => !b.is_wishlist && !b.is_read && !used.has(b.id))
    .filter((b) => normalize(`${b.title} ${b.author}`).includes(q))
    .slice(0, limit);
}
