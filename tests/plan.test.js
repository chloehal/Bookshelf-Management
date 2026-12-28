import test from "node:test";
import assert from "node:assert/strict";
import {
  periodFor,
  keyForDate,
  summarizePeriod,
  suggestionsFor,
  shiftKey,
} from "../src/lib/plan.js";

const START = "2027-01-01";

test("chaque mois 2027 compte des semaines entières et l’année fait 52 semaines", () => {
  const periods = Array.from({ length: 12 }, (_, i) =>
    periodFor(`2027-${String(i + 1).padStart(2, "0")}`, START),
  );
  assert.deepEqual(
    periods.map((p) => p.weeks.length),
    [4, 4, 4, 5, 4, 4, 5, 4, 5, 4, 4, 5],
  );
  for (let i = 1; i < 12; i++)
    assert.equal(
      periods[i].start,
      new Date(Date.parse(periods[i - 1].end) + 86400000)
        .toISOString()
        .slice(0, 10),
    );
  assert.ok(periods.every((p) => new Date(p.end).getUTCDay() === 0));
});

test("janvier commence le 1er : les jours de démarrage rejoignent la semaine 1", () => {
  const jan = periodFor("2027-01", START);
  assert.equal(jan.start, "2027-01-01");
  assert.equal(jan.end, "2027-01-31");
  assert.equal(jan.days, 31);
  assert.equal(jan.weeks[0].start, "2027-01-01");
  assert.equal(jan.weeks[0].end, "2027-01-10");
  const april = periodFor("2027-04", START);
  assert.equal(april.start, "2027-03-29");
  assert.equal(april.end, "2027-05-02");
});

test("une date est rangée dans le bon mois, et avant le départ dans janvier", () => {
  assert.equal(keyForDate("2026-12-14", START), "2027-01");
  assert.equal(keyForDate("2027-03-30", START), "2027-04");
  assert.equal(keyForDate("2027-05-02", START), "2027-04");
  assert.equal(keyForDate("2027-12-31", START), "2027-12");
  assert.equal(shiftKey("2027-12", 1), "2028-01");
  assert.equal(shiftKey("2027-01", -1), "2026-12");
});

const books = [
  { id: 1, title: "A", genres: ["Polar"], page_count: 400, is_read: false },
  { id: 2, title: "B", genres: ["Essai"], page_count: 200, is_read: false },
  { id: 3, title: "C", genres: ["Fantasy"], page_count: 600, is_read: false },
  { id: 4, title: "D", genres: ["Polar"], page_count: 330, is_read: false },
  { id: 5, title: "E", genres: ["SF"], page_count: 340, is_read: false },
  { id: 6, title: "F", genres: ["Fiction"], page_count: 150, is_read: true },
];

test("les paliers hebdomadaires sont cumulés et ignorent les pages d’avant le départ", () => {
  const plan = {
    start_date: START,
    pages_per_day: 45,
    books: [
      { book_id: 1, period_key: "2027-02", position: 1 },
      { book_id: 2, period_key: "2027-02", position: 2 },
    ],
    logs: [
      { book_id: 1, log_date: "2026-12-30", pages: 100 },
      { book_id: 1, log_date: "2027-02-03", pages: 160 },
      { book_id: 1, log_date: "2027-02-10", pages: 50 },
    ],
  };
  const feb = periodFor("2027-02", START);
  const s = summarizePeriod({ period: feb, plan, books, today: "2027-02-15" });
  assert.equal(s.target, 28 * 45);
  assert.equal(s.goal, 1260); // sélection incomplète : la cible conseillée
  assert.equal(s.read, 210);
  assert.deepEqual(
    s.weeks.map((w) => [w.due, w.status]),
    [
      [315, "missed"],
      [630, "missed"],
      [945, "current"],
      [1260, "upcoming"],
    ],
  );
  assert.ok(s.weeks[3].sprint);
  assert.equal(s.openSlots, 2);
  // Sélection complète : finir les livres choisis suffit à boucler le mois.
  const full = summarizePeriod({
    period: feb,
    plan: {
      ...plan,
      books: [1, 2, 4, 5].map((id, i) => ({ book_id: id, period_key: "2027-02", position: i })),
    },
    books,
    today: "2027-02-15",
  });
  assert.equal(full.goal, 400 + 200 + 330 + 340);
});

test("un livre non fini à la fin du mois passe en suspens, fini plus tard il devient un bonus", () => {
  const plan = {
    start_date: START,
    pages_per_day: 45,
    books: [
      { book_id: 1, period_key: "2027-02", position: 1 },
      { book_id: 2, period_key: "2027-02", position: 2 },
    ],
    logs: [
      { book_id: 1, log_date: "2027-02-03", pages: 400 },
      { book_id: 2, log_date: "2027-02-20", pages: 50 },
    ],
  };
  const feb = periodFor("2027-02", START);
  let s = summarizePeriod({ period: feb, plan, books, today: "2027-03-05" });
  assert.deepEqual(
    s.entries.map((e) => e.status),
    ["finished", "suspended"],
  );
  assert.equal(s.status, "missed");
  // Le mois suivant n’est pas impacté : il repart de zéro.
  const march = summarizePeriod({
    period: periodFor("2027-03", START),
    plan,
    books,
    today: "2027-03-05",
  });
  assert.equal(march.read, 0);
  const later = books.map((b) => (b.id === 2 ? { ...b, is_read: true } : b));
  s = summarizePeriod({ period: feb, plan, books: later, today: "2027-03-20" });
  assert.equal(s.entries[1].status, "late");
});

test("les suggestions visent la taille idéale et proposent des duos gros + petit", () => {
  const plan = {
    start_date: START,
    pages_per_day: 45,
    books: [
      { book_id: 1, period_key: "2027-02", position: 1 },
      { book_id: 2, period_key: "2027-02", position: 2 },
    ],
    logs: [],
  };
  const s = summarizePeriod({
    period: periodFor("2027-02", START),
    plan,
    books,
    today: "2026-12-14",
  });
  const result = suggestionsFor(s, books, [1, 2]);
  assert.equal(s.remaining, 1260 - 600);
  assert.equal(result.ideal, 330);
  const ids = (group) => result.groups[group].map((i) => i.book.id);
  // Toute la pile non lue est proposée, rangée par taille autour de 330 p.
  assert.deepEqual(ids("fit"), [5, 4]); // à taille égale, le genre absent du mois passe devant
  assert.deepEqual(ids("longer"), [3]);
  assert.deepEqual(ids("shorter"), []);
  assert.ok(![...ids("fit"), ...ids("longer")].includes(6)); // déjà lu
  assert.deepEqual(result.groups.longer[0].impact, { kind: "next", perBook: 60, slots: 1 });
  assert.deepEqual(result.pairs[0].books.map((b) => b.id), [3, 4]);
  assert.ok(result.pairs.every((p) => p.books.length === 2));
});

test("l’impact d’un livre indique ce qu’il reste pour les semaines suivantes", async () => {
  const { impactOf } = await import("../src/lib/plan.js");
  const summary = { remaining: 900, openSlots: 3 };
  assert.deepEqual(impactOf(summary, 300), { kind: "next", perBook: 300, slots: 2 });
  assert.deepEqual(impactOf(summary, 950), { kind: "covered", slots: 2 });
  assert.deepEqual(impactOf({ remaining: 300, openSlots: 1 }, 340), { kind: "last", diff: 40 });
  assert.deepEqual(impactOf({ remaining: 300, openSlots: 1 }, 250), { kind: "last", diff: -50 });
});

test("les lignes ajoutées s’additionnent aux semaines sans changer l’objectif", () => {
  const plan = {
    start_date: START,
    pages_per_day: 45,
    books: [{ book_id: 1, period_key: "2027-02", position: 1 }],
    rows: [{ period_key: "2027-02", extra_rows: 2 }],
    logs: [],
  };
  const summary = (key, p = plan) =>
    summarizePeriod({ period: periodFor(key, START), plan: p, books, today: "2026-12-14" });
  const feb = summary("2027-02");
  assert.equal(feb.rows, 6);
  assert.equal(feb.openSlots, 5);
  assert.equal(feb.goal, 1260);
  assert.equal(suggestionsFor(feb, books, [1]).ideal, 172); // 860 p. réparties sur 5 lignes
  assert.equal(summary("2027-03").rows, 4); // les autres mois ne bougent pas
  assert.equal(summary("2027-02", { ...plan, rows: undefined }).rows, 4);
});
