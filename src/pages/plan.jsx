import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarRange,
  Check,
  ChevronLeft,
  ChevronRight,
  Flag,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Progress } from "../components/ui/progress";
import { PageHeading, BookRow, Empty } from "../components/books";
import { percent, todayISO } from "../lib/library";
import { api } from "../lib/api";
import {
  daysBetween,
  keyForDate,
  MAX_EXTRA_ROWS,
  periodFor,
  periodKey,
  searchBooks,
  shiftKey,
  suggestionsFor,
  summarizePeriod,
} from "../lib/plan";

const fmt = new Intl.NumberFormat("fr-BE");
const pages = (n) => `${fmt.format(Math.round(n))} p.`;
const shortDate = (iso) =>
  new Intl.DateTimeFormat("fr-BE", { day: "numeric", month: "short" }).format(
    new Date(`${iso}T12:00:00`),
  );
const longDate = (iso) =>
  new Intl.DateTimeFormat("fr-BE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${iso}T12:00:00`));

const SHORT_MONTHS = ["Janv", "Févr", "Mars", "Avr", "Mai", "Juin", "Juil", "Août", "Sept", "Oct", "Nov", "Déc"];
function Genres({ book }) {
  const genres = (book.genres || []).slice(0, 3);
  if (!genres.length) return null;
  return (
    <span className="plan-genres">
      {genres.map((g) => (
        <span key={g}>{g}</span>
      ))}
    </span>
  );
}
const PAGE_SIZE = 8;
const SUGGESTION_GROUPS = [
  ["fit", "Dans la cible"],
  ["shorter", "Plus courts"],
  ["longer", "Plus longs"],
];
function impactLabel(impact, band) {
  if (impact.kind === "next")
    return `puis ~${pages(impact.perBook)} par livre`;
  if (impact.kind === "covered")
    return `cible atteinte, ${impact.slots > 1 ? `${impact.slots} livres courts ensuite` : "un livre court ensuite"}`;
  if (Math.abs(impact.diff) <= band / 2) return "pile la cible";
  return impact.diff > 0
    ? `${pages(impact.diff)} au-dessus de la cible`
    : `${pages(-impact.diff)} sous la cible`;
}
const weekStatus = {
  done: ["Palier atteint", "is-done"],
  missed: ["Palier manqué", "is-missed"],
  current: ["Cette semaine", "is-current"],
  upcoming: ["À venir", ""],
};
const bookStatus = {
  finished: ["Terminé", "is-done"],
  late: ["Terminé après coup", "is-bonus"],
  suspended: ["En suspens", "is-missed"],
  open: ["", ""],
};

export function PlanPage({ data, openBook, run, busy }) {
  const plan = data.plan;
  const today = todayISO();
  const [key, setKey] = useState(() =>
    plan ? keyForDate(today, plan.start_date) : null,
  );
  const [query, setQuery] = useState("");
  const searchRef = useRef(null);
  const [rate, setRate] = useState(null);
  const [group, setGroup] = useState(null);
  const [shown, setShown] = useState(PAGE_SIZE);
  if (!plan)
    return (
      <>
        <PageHeading eyebrow="UN LIVRE PAR SEMAINE" title="Objectif mensuel." />
        <Empty title="L’objectif n’a pas pu être chargé.">
          Recharge la page dans un instant.
        </Empty>
      </>
    );

  const start = plan.start_date,
    firstKey = start.slice(0, 7);
  const period = periodFor(key, start);
  const summary = summarizePeriod({ period, plan, books: data.books, today });
  const plannedIds = plan.books.map((e) => e.book_id);
  const suggestions = summary.locked
    ? null
    : suggestionsFor(summary, data.books, plannedIds);
  const activeGroup =
    group ||
    SUGGESTION_GROUPS.map(([id]) => id).find((id) => suggestions?.groups[id].length) ||
    "fit";
  const found = summary.locked ? [] : searchBooks(data.books, plannedIds, query);
  const year = +key.slice(0, 4);
  const overview = Array.from({ length: 12 }, (_, i) => {
    const p = periodFor(periodKey(year, i + 1), start);
    return p.end < start ? null : summarizePeriod({ period: p, plan, books: data.books, today });
  });
  const suspended = [];
  for (let k = firstKey; k < key; k = shiftKey(k, 1)) {
    const s = summarizePeriod({ period: periodFor(k, start), plan, books: data.books, today });
    s.entries
      .filter((e) => e.status === "suspended")
      .forEach((e) => suspended.push({ ...e, label: s.period.label }));
  }
  const currentWeek = summary.weeks.find((w) => w.status === "current") ||
    summary.weeks.find((w) => today >= w.start && today <= w.end);
  const pct = percent(summary.read, summary.goal);
  const add = (book) =>
    run(
      () => api.planBook("add", book.id, { period_key: key }),
      `« ${book.title} » ajouté à ${period.label.toLowerCase()}.`,
    );

  let headline;
  if (today < start)
    headline = `Ton objectif démarre le ${longDate(start)}, dans ${daysBetween(today, start)} jours. Rien ne compte avant : profites-en pour préparer ${period.label.toLowerCase()}.`;
  else if (summary.status === "upcoming")
    headline = `Ce mois commence le ${longDate(period.start)}.`;
  else if (summary.status === "success")
    headline = "Mois bouclé. Bravo pour ces belles lectures !";
  else if (summary.status === "missed")
    headline = `Mois terminé à ${pct} %. Les livres non finis restent en suspens ; le mois suivant repart de zéro.`;
  else if (currentWeek?.sprint)
    headline =
      summary.read >= summary.goal
        ? "Objectif du mois atteint ✓"
        : `Ligne droite : encore ${pages(summary.goal - summary.read)} pour clôturer le mois.`;
  else if (currentWeek)
    headline =
      summary.read >= currentWeek.due
        ? `Palier de la semaine atteint ✓ (${pages(currentWeek.due)} d’ici dimanche).`
        : `Encore ${pages(currentWeek.due - summary.read)} pour le palier de dimanche.`;

  let selectionHint;
  if (summary.locked) selectionHint = "Ce mois est terminé : la sélection est figée.";
  else if (summary.remaining > 0 && summary.openSlots > 0)
    selectionHint = `Il reste ${pages(summary.remaining)} à prévoir sur ${summary.openSlots} livre${summary.openSlots > 1 ? "s" : ""}, soit environ ${pages(suggestions?.ideal || summary.remaining / summary.openSlots)} par livre.`;
  else if (summary.remaining > 0)
    selectionHint = `Chaque semaine a son livre, mais il manque ${pages(summary.remaining)} par rapport à la cible : remplace un livre par un plus long ou ajoute un petit bonus.`;
  else if (summary.openSlots > 0)
    selectionHint = `La cible est déjà couverte : pour ${summary.openSlots > 1 ? "les lignes restantes, choisis plutôt des livres courts" : "la ligne restante, choisis plutôt un livre court"}.`;
  else
    selectionHint = `Sélection complète${summary.remaining < 0 ? ` (${pages(-summary.remaining)} au-dessus de la cible)` : ""}.`;

  const extraRows = summary.rows - period.weeks.length;
  const setExtraRows = (count, message) =>
    run(() => api.planRows(key, count), message);
  const chooseBook = () => {
    searchRef.current?.scrollIntoView({ block: "center" });
    searchRef.current?.focus({ preventScroll: true });
  };

  return (
    <>
      <PageHeading
        eyebrow="UN LIVRE PAR SEMAINE"
        title={`Objectif ${year}.`}
        description="Choisis tes livres mois par mois : l’objectif se compte en pages, la dernière semaine sert à clôturer."
      />

      <nav className="plan-months" aria-label="Mois de l’objectif">
        {overview.map((s, i) =>
          s ? (
            <button
              key={s.period.key}
              aria-pressed={s.period.key === key}
              className={`plan-month is-${s.status}`}
              onClick={() => setKey(s.period.key)}
            >
              <strong>{SHORT_MONTHS[s.period.month - 1]}</strong>
              <small>
                {s.entries.length}/{s.rows}
              </small>
              <span
                className="plan-month-bar"
                style={{
                  "--fill": `${s.status === "upcoming" ? percent(s.selectedPages, s.target) : percent(s.read, s.goal)}%`,
                }}
              />
            </button>
          ) : (
            <span key={i} className="plan-month is-off" />
          ),
        )}
      </nav>

      <div className="plan-period">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Mois précédent"
          disabled={key <= firstKey}
          onClick={() => setKey(shiftKey(key, -1))}
        >
          <ChevronLeft size={18} />
        </Button>
        <div>
          <h2>{period.label}</h2>
          <p>
            <CalendarRange size={14} /> {shortDate(period.start)} →{" "}
            {shortDate(period.end)} · {period.weeks.length} semaines ·{" "}
            {period.days} jours
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Mois suivant"
          onClick={() => setKey(shiftKey(key, 1))}
        >
          <ChevronRight size={18} />
        </Button>
      </div>

      <div className="challenge-banner plan-banner">
        <div>
          <span className="eyebrow">PAGES DU MOIS</span>
          <h2>
            {fmt.format(summary.read)}
            <span> / {pages(summary.goal)}</span>
          </h2>
          <p>{headline}</p>
        </div>
        <div>
          <Progress value={pct} aria-label="Progression du mois" />
          <span>{pct} %</span>
        </div>
      </div>

      <section className="plan-weeks" aria-label="Paliers de la semaine">
        {summary.weeks.map((w) => {
          const [label, tone] = w.sprint && w.status !== "done" && w.status !== "missed"
            ? ["Ligne droite", w.status === "current" ? "is-current" : ""]
            : weekStatus[w.status];
          return (
            <article key={w.index} className={`plan-week ${tone}`}>
              <span className="eyebrow">
                SEMAINE {w.index + 1}
                {w.sprint && <Flag size={12} />}
              </span>
              <strong>{pages(w.due)}</strong>
              <small>
                {shortDate(w.start)} → {shortDate(w.end)}
              </small>
              <em>
                {w.status === "done" && <Check size={13} />}
                {label}
                {w.read != null && w.status !== "done" && ` · ${fmt.format(w.read)} lues`}
              </em>
            </article>
          );
        })}
      </section>

      <div className="section-title">
        <h2>Les livres du mois</h2>
        <span className="small-label">
          {pages(summary.selectedPages)} choisies · cible {pages(summary.target)}
        </span>
      </div>
      <div className="plan-meter" aria-hidden="true">
        <span style={{ width: `${percent(summary.selectedPages, summary.target)}%` }} />
      </div>
      <p className="plan-hint">{selectionHint}</p>

      <div className="paper-card plan-list">
        {Array.from({ length: summary.rows }, (_, i) => {
          const entry = summary.entries[i];
          const slotLabel = i < period.weeks.length ? `Semaine ${i + 1}` : "Bonus";
          if (!entry)
            return (
              <div key={`empty-${i}`} className="plan-slot is-empty">
                <span className="plan-slot-label">{slotLabel}</span>
                {summary.locked ? (
                  <span className="plan-slot-empty">Livre à choisir</span>
                ) : (
                  <button type="button" className="plan-slot-empty" onClick={chooseBook}>
                    Livre à choisir
                  </button>
                )}
                {!summary.locked && i >= period.weeks.length && (
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={busy}
                    aria-label={`Supprimer la ligne ${i + 1}`}
                    onClick={() => setExtraRows(extraRows - 1, "Ligne supprimée.")}
                  >
                    <Trash2 size={15} />
                  </Button>
                )}
              </div>
            );
          const total = Number(entry.book.page_count) || 0;
          const [label, tone] = bookStatus[entry.status];
          return (
            <div key={entry.book_id} className="plan-slot">
              <span className="plan-slot-label">{slotLabel}</span>
              <BookRow book={entry.book} onOpen={openBook}>
                <span className="plan-slot-meta">
                  <strong>{total ? pages(total) : "— p."}</strong>
                  {label ? (
                    <em className={`plan-tag ${tone}`}>{label}</em>
                  ) : entry.pagesRead > 0 ? (
                    <small>
                      {fmt.format(entry.pagesRead)} / {fmt.format(total)} lues
                    </small>
                  ) : null}
                </span>
                {!summary.locked && (
                  <span className="plan-slot-actions">
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={busy || i === 0}
                      aria-label={`Avancer ${entry.book.title}`}
                      onClick={() =>
                        run(() => api.planBook("move", entry.book_id, { direction: "up" }), "Ordre mis à jour.")
                      }
                    >
                      <ArrowUp size={15} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={busy || i === summary.entries.length - 1}
                      aria-label={`Reculer ${entry.book.title}`}
                      onClick={() =>
                        run(() => api.planBook("move", entry.book_id, { direction: "down" }), "Ordre mis à jour.")
                      }
                    >
                      <ArrowDown size={15} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={busy}
                      aria-label={`Retirer ${entry.book.title} du mois`}
                      onClick={() =>
                        run(() => api.planBook("remove", entry.book_id), "Livre retiré du mois.")
                      }
                    >
                      <Trash2 size={15} />
                    </Button>
                  </span>
                )}
              </BookRow>
            </div>
          );
        })}
        {!summary.locked && (
          <div className="plan-more">
            <Button
              variant="ghost"
              disabled={busy || extraRows >= MAX_EXTRA_ROWS}
              onClick={() => setExtraRows(extraRows + 1, "Ligne ajoutée.")}
            >
              <Plus size={15} /> Ajouter une ligne
            </Button>
          </div>
        )}
      </div>

      {suspended.length > 0 && (
        <>
          <div className="section-title">
            <h2>En suspens</h2>
            <span className="small-label">Sans effet sur ce mois-ci</span>
          </div>
          <div className="paper-card">
            {suspended.map((e) => (
              <BookRow key={e.book_id} book={e.book} onOpen={openBook}>
                <span className="small-label">{e.label}</span>
              </BookRow>
            ))}
          </div>
        </>
      )}

      {!summary.locked && (
        <>
          {suggestions?.pairs.length > 0 && (
            <>
              <div className="section-title">
                <h2>Un gros + un petit</h2>
                <span className="small-label">
                  Pour combler {pages(summary.remaining)} en 2 livres
                </span>
              </div>
              <div className="plan-pairs">
                {suggestions.pairs.map((pair) => (
                  <article key={pair.books.map((b) => b.id).join("-")} className="paper-card plan-pair">
                    {pair.books.map((b) => (
                      <BookRow key={b.id} book={b} onOpen={openBook} detail={<Genres book={b} />}>
                        <span className="small-label">{pages(b.page_count)}</span>
                      </BookRow>
                    ))}
                    <footer>
                      <span>
                        Total {pages(pair.pages)}
                      </span>
                      <Button
                        variant="outline"
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            for (const b of pair.books)
                              await api.planBook("add", b.id, { period_key: key });
                          }, "Duo ajouté au mois.")
                        }
                      >
                        <Plus size={15} /> Ajouter le duo
                      </Button>
                    </footer>
                  </article>
                ))}
              </div>
            </>
          )}

          {suggestions?.ideal && (
            <>
              <div className="section-title">
                <h2>Suggestions</h2>
                <span className="small-label">
                  Taille idéale : {pages(suggestions.ideal)} (± {suggestions.band})
                </span>
              </div>
              <div className="filter-pills plan-groups" role="group" aria-label="Taille des livres suggérés">
                {SUGGESTION_GROUPS.map(([id, label]) => (
                  <button
                    key={id}
                    aria-pressed={activeGroup === id}
                    onClick={() => {
                      setGroup(id);
                      setShown(PAGE_SIZE);
                    }}
                  >
                    {label} ({suggestions.groups[id].length})
                  </button>
                ))}
              </div>
              {suggestions.groups[activeGroup].length ? (
                <div className="paper-card">
                  {suggestions.groups[activeGroup].slice(0, shown).map(({ book: b, impact }) => (
                    <BookRow key={b.id} book={b} onOpen={openBook} detail={<Genres book={b} />}>
                      <span className="plan-slot-meta">
                        <strong>{pages(b.page_count)}</strong>
                        <small>{impactLabel(impact, suggestions.band)}</small>
                      </span>
                      <Button
                        variant="ghost"
                        disabled={busy}
                        aria-label={`Ajouter ${b.title} à ${period.label}`}
                        onClick={() => add(b)}
                      >
                        <Plus size={15} /> Ajouter
                      </Button>
                    </BookRow>
                  ))}
                  {suggestions.groups[activeGroup].length > shown && (
                    <div className="plan-more">
                      <Button variant="ghost" onClick={() => setShown(shown + PAGE_SIZE)}>
                        Voir plus ({suggestions.groups[activeGroup].length - shown} restants)
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <p className="plan-hint">Aucun livre de ta pile à lire dans cette taille.</p>
              )}
            </>
          )}

          <div className="section-title">
            <h2>Choisir un autre livre</h2>
          </div>
          <label className="plan-search">
            <Search size={16} />
            <Input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Titre ou auteur dans ta pile à lire"
              aria-label="Chercher un livre à ajouter"
            />
          </label>
          {found.length > 0 && (
            <div className="paper-card">
              {found.map((b) => (
                <BookRow key={b.id} book={b} onOpen={openBook} detail={<Genres book={b} />}>
                  <span className="small-label">
                    {b.page_count ? pages(b.page_count) : "pages ?"}
                  </span>
                  <Button
                    variant="ghost"
                    disabled={busy}
                    aria-label={`Ajouter ${b.title} à ${period.label}`}
                    onClick={() => add(b)}
                  >
                    <Plus size={15} /> Ajouter
                  </Button>
                </BookRow>
              ))}
            </div>
          )}
          {query.trim() && !found.length && (
            <p className="plan-hint">
              Aucun livre non lu ne correspond (les livres déjà prévus dans un autre mois sont exclus).
            </p>
          )}
        </>
      )}

      <section className="plan-rate">
        <div>
          <span className="eyebrow">MON RYTHME</span>
          <p>
            {plan.pages_per_day} pages par jour, soit{" "}
            <strong>{pages(plan.pages_per_day * 7)} par semaine</strong> :{" "}
            {pages(plan.pages_per_day * 28)} pour un mois de 4 semaines,{" "}
            {pages(plan.pages_per_day * 35)} pour un mois de 5.
          </p>
        </div>
        {rate === null ? (
          <Button variant="outline" onClick={() => setRate(String(plan.pages_per_day))}>
            Modifier
          </Button>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(() => api.planSettings(Number(rate)), "Rythme enregistré.").then(() =>
                setRate(null),
              );
            }}
          >
            <Input
              type="number"
              min="5"
              max="500"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              aria-label="Pages par jour"
            />
            <Button type="submit" disabled={busy}>
              Enregistrer
            </Button>
          </form>
        )}
      </section>
    </>
  );
}
