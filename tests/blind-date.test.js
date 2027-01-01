import test from "node:test";
import assert from "node:assert/strict";
import {
  availableBooks,
  booksForMoment,
  cluesFor,
  drawBooks,
  parcelSize,
  readingPace,
} from "../src/lib/blind-date.js";

const book = (id, extra = {}) => ({
  id,
  title: `Titre ${id}`,
  author: `Auteur ${id}`,
  genres: ["Roman"],
  is_read: false,
  is_wishlist: false,
  is_gift: false,
  page_count: 300,
  ...extra,
});

test("la pile exclut livres lus, envies, lectures en cours et prêts actifs", () => {
  const books = [
    book(1),
    book(2, { is_read: true }),
    book(3, { is_wishlist: true }),
    book(4),
    book(5),
    book(6),
  ];
  const result = availableBooks({
    books,
    current: [{ book_id: 4 }],
    loans: [
      { book_id: 5, returned_date: null },
      { book_id: 6, returned_date: "2026-12-01" },
    ],
  });
  assert.deepEqual(
    result.map((b) => b.id),
    [1, 6],
  );
});
test("chaque moment filtre les pages sans trou ni doublon", () => {
  const books = [200, 201, 400, 401, null].map((page_count, i) =>
    book(i, { page_count }),
  );
  const ids = (moment) => booksForMoment(books, moment).map((b) => b.id);
  assert.deepEqual(ids("parenthese"), [0]);
  assert.deepEqual(ids("escapade"), [1, 2]);
  assert.deepEqual(ids("aventure"), [3]);
  assert.deepEqual(ids("surprise"), [0, 1, 2, 3, 4]);
});
test("le tirage varie les genres puis complète sans doublon", () => {
  const books = [book(1), book(2), book(3), book(4, { genres: ["Essai"] })];
  for (let i = 0; i < 50; i++) {
    const drawn = drawBooks(books);
    assert.equal(new Set(drawn.map((b) => b.id)).size, 3);
    assert.ok(drawn.some((b) => b.genres[0] === "Essai"));
  }
  assert.equal(drawBooks([book(1)]).length, 1);
});
test("le rythme vient des jours de lecture, avec une valeur par défaut", () => {
  assert.equal(readingPace([]), 30);
  assert.equal(
    readingPace([
      { log_date: "2026-01-01", pages: 40 },
      { log_date: "2026-01-02", pages: 0 },
      { log_date: "2026-01-03", pages: 60 },
    ]),
    50,
  );
});
test("les indices restent à trois et ne dévoilent ni titre ni auteur", () => {
  const secret = book(1, {
    is_gift: true,
    year: 2024,
    audio_duration_minutes: 0,
  });
  const data = {
    books: [secret, book(2, { author: "Auteur 1", rating: 5 })],
    log: [{ log_date: "2026-01-01", pages: 50 }],
    challenge: null,
  };
  const clues = cluesFor(secret, data, 2027);
  assert.deepEqual(clues, [
    "Environ 6 soirées à ton rythme",
    "Tu as adoré un autre livre de cette plume",
    "On te l’a offert",
  ]);
  assert.doesNotMatch(clues.join(), /Titre 1|Auteur 1/);
  assert.deepEqual(
    cluesFor(book(3, { page_count: null }), { ...data, books: [] }, 2027),
    ["Longueur mystère", "Son titre commence par « T »"],
  );
});
test("la taille du paquet suit le livre ou ses pages", () => {
  assert.equal(parcelSize(book(1, { size: 1, page_count: 900 })), 1);
  assert.equal(parcelSize(book(1, { page_count: 900 })), 3);
  assert.equal(parcelSize(book(1, { page_count: null })), 2);
});
