// Rendez-vous à l’aveugle : choisir trois livres de la pile à lire sans en dévoiler le titre.
export const MOMENTS = [
  { id: "parenthese", label: "Une parenthèse", hint: "Jusqu’à 200 pages", max: 200 },
  {
    id: "escapade",
    label: "Une escapade",
    hint: "De 201 à 400 pages",
    min: 201,
    max: 400,
  },
  {
    id: "aventure",
    label: "Une longue aventure",
    hint: "Plus de 400 pages",
    min: 401,
  },
  { id: "surprise", label: "Surprends-moi", hint: "Toutes les longueurs" },
];
const DEFAULT_PACE = 30;

/** La pile à lire, sans les envies, les livres en cours ni les livres prêtés. */
export function availableBooks({ books, current = [], loans = [] }) {
  const away = new Set([
    ...current.map((c) => c.book_id),
    ...loans.filter((l) => !l.returned_date).map((l) => l.book_id),
  ]);
  return books.filter((b) => !b.is_wishlist && !b.is_read && !away.has(b.id));
}

/** Un livre sans nombre de pages n’apparaît que dans « Surprends-moi ». */
export function booksForMoment(books, momentId) {
  const { min, max } = MOMENTS.find((m) => m.id === momentId);
  if (!min && !max) return books;
  return books.filter(
    (b) =>
      b.page_count > 0 &&
      b.page_count >= (min || 0) &&
      b.page_count <= (max || Infinity),
  );
}

/** Tire jusqu’à trois livres, de genres différents tant que la pile le permet. */
export function drawBooks(books, count = 3, random = Math.random) {
  const shuffled = [...books];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const genres = new Set(),
    varied = [],
    others = [];
  for (const b of shuffled) {
    const genre = b.genres?.[0];
    if (genres.has(genre)) others.push(b);
    else {
      genres.add(genre);
      varied.push(b);
    }
  }
  return [...varied, ...others].slice(0, count);
}

/** Pages lues par jour de lecture, sur les trente derniers jours actifs. */
export function readingPace(log = []) {
  const days = log
    .filter((d) => d.pages > 0)
    .sort((a, b) => a.log_date.localeCompare(b.log_date))
    .slice(-30);
  if (!days.length) return DEFAULT_PACE;
  return Math.max(
    1,
    Math.round(days.reduce((sum, d) => sum + d.pages, 0) / days.length),
  );
}

function lengthClue(book, log) {
  if (!book.page_count) return "Longueur mystère";
  const evenings = Math.ceil(book.page_count / readingPace(log));
  return evenings === 1
    ? "Une soirée à ton rythme"
    : `Environ ${evenings} soirées à ton rythme`;
}

/** Trois indices au plus, sans jamais citer le titre ni l’auteur. */
export function cluesFor(book, { books, log, challenge }, year) {
  const clues = [];
  const loved = books.some(
    (b) => b.id !== book.id && b.author === book.author && b.rating >= 4,
  );
  if (loved) clues.push("Tu as adoré un autre livre de cette plume");
  if (book.is_gift) clues.push("On te l’a offert");
  if (book.year && book.year < year)
    clues.push(`Il t’attend depuis ${book.year}`);
  if (challenge?.books.some((b) => b.id === book.id))
    clues.push("Il fait partie de ton challenge");
  if (book.audio_duration_minutes != null)
    clues.push("Il s’écoute aussi en audio");
  if (!clues.length)
    clues.push(`Son titre commence par « ${[...book.title.trim()][0]} »`);
  return [lengthClue(book, log), ...clues.slice(0, 2)];
}

/** Taille du paquet : celle du livre, sinon une estimation d’après ses pages. */
export function parcelSize(book) {
  if ([1, 2, 3].includes(book.size)) return book.size;
  if (!book.page_count) return 2;
  return book.page_count <= 200 ? 1 : book.page_count <= 400 ? 2 : 3;
}
