import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, BookOpen, Undo2 } from "lucide-react";
import { Button } from "../components/ui/button";
import { BookCover, Empty, PageHeading } from "../components/books";
import {
  MOMENTS,
  availableBooks,
  booksForMoment,
  cluesFor,
  drawBooks,
  parcelSize,
} from "../lib/blind-date";
import { api } from "../lib/api";

function Twine() {
  return (
    <svg className="parcel-bow" viewBox="0 0 60 40" aria-hidden="true">
      <path d="M30 20C20 2 4 4 8 16s16 8 22 4C40 2 56 4 52 16s-16 8-22 4" />
      <path d="M30 20 20 37M30 20l11 16" />
    </svg>
  );
}
function Parcel({ book, children }) {
  return (
    <span className="parcel" data-size={parcelSize(book)} aria-hidden="true">
      {children || (
        <>
          <span className="parcel-paper" />
          <span className="parcel-string" />
          <Twine />
        </>
      )}
    </span>
  );
}

export function BlindDatePage({ data, openBook, mutate, navigate, busy }) {
  // Le tirage garde les livres eux-mêmes : commencer une lecture ne doit pas le changer.
  const [draw, setDraw] = useState(null),
    [opened, setOpened] = useState(null),
    [returned, setReturned] = useState(null),
    [error, setError] = useState("");
  const headingRef = useRef(null);
  const pile = availableBooks(data);
  const step = opened ? `open-${opened.id}` : draw ? "choose" : "moment";
  const firstStep = useRef(step);
  useEffect(() => {
    if (firstStep.current === step) return;
    firstStep.current = null;
    headingRef.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [step]);

  function restart() {
    setDraw(null);
    setOpened(null);
    setReturned(null);
    setError("");
  }
  function rewrap() {
    setReturned(opened.id);
    setOpened(null);
    setError("");
  }
  async function startReading() {
    setError("");
    try {
      await mutate(
        () => api.reading("start", opened.id),
        "Bonne lecture ! Ton livre t’attend dans tes lectures.",
      );
      navigate("reading");
    } catch (e) {
      setError(e.message);
    }
  }
  const choices = draw?.filter((b) => b.id !== returned);

  return (
    <>
      <PageHeading
        eyebrow="RENDEZ-VOUS À L’AVEUGLE"
        title="Que lire ensuite ?"
        description="Des livres de ta pile à lire, emballés. Fie-toi aux indices."
      />
      {opened ? (
        <section className="date-reveal">
          <div className="date-book" data-size={parcelSize(opened)}>
            <BookCover book={opened} large />
            <span className="torn torn-left" aria-hidden="true" />
            <span className="torn torn-right" aria-hidden="true" />
          </div>
          <div className="date-copy">
            <p className="eyebrow">TON RENDEZ-VOUS</p>
            <h2 ref={headingRef} tabIndex={-1}>
              {opened.title}
            </h2>
            <p>{opened.author}</p>
            <p className="date-details">
              {[
                opened.genres?.join(", "),
                opened.page_count && `${opened.page_count} pages`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {error && (
              <p role="alert" className="form-error">
                {error}
              </p>
            )}
            <div className="date-actions">
              <Button disabled={busy} onClick={startReading}>
                <BookOpen size={17} /> Commencer la lecture
              </Button>
              <Button variant="outline" onClick={() => openBook(opened.id)}>
                Voir la fiche <ArrowUpRight size={16} />
              </Button>
              {returned === null && choices.length > 1 ? (
                <Button variant="ghost" disabled={busy} onClick={rewrap}>
                  <Undo2 size={16} /> Le remballer
                </Button>
              ) : (
                <Button variant="ghost" disabled={busy} onClick={restart}>
                  Nouveau rendez-vous
                </Button>
              )}
            </div>
            {returned === null && choices.length > 1 && (
              <p className="small-label">
                Tu peux remballer un livre une seule fois.
              </p>
            )}
          </div>
        </section>
      ) : draw ? (
        <section>
          <div className="section-title">
            <h2 ref={headingRef} tabIndex={-1}>
              {returned !== null
                ? "Dernière chance : lequel déballes-tu ?"
                : choices.length > 1
                  ? "Lequel déballes-tu ?"
                  : "Un seul livre t’attend."}
            </h2>
            <Button variant="ghost" onClick={restart}>
              Changer de moment
            </Button>
          </div>
          <div className="parcels">
            {choices.map((b, i) => (
              <button
                key={b.id}
                type="button"
                className="parcel-choice"
                aria-label={`Déballer le paquet ${i + 1}`}
                aria-describedby={`parcel-clues-${b.id}`}
                onClick={() => setOpened(b)}
              >
                <Parcel book={b} />
                <span className="parcel-tag" id={`parcel-clues-${b.id}`}>
                  <strong>{b.genres?.[0] || "Genre mystère"}</strong>
                  {cluesFor(b, data, new Date().getFullYear()).map((clue) => (
                    <span key={clue}>{clue}</span>
                  ))}
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : !pile.length ? (
        <Empty
          title="Ta pile à lire est vide."
          action={() => navigate("library")}
          label="Voir ma bibliothèque"
        >
          Ajoute un livre non lu pour obtenir un rendez-vous.
        </Empty>
      ) : (
        <section>
          <div className="section-title">
            <h2 ref={headingRef} tabIndex={-1}>
              Tu as envie de quoi ?
            </h2>
          </div>
          <div className="moments">
            {MOMENTS.map((m) => {
              const books = booksForMoment(pile, m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={!books.length}
                  onClick={() => setDraw(drawBooks(books))}
                >
                  <strong>{m.label}</strong>
                  <span>{m.hint}</span>
                  <small>
                    {books.length
                      ? `${books.length} ${books.length > 1 ? "livres" : "livre"}`
                      : "Aucun livre"}
                  </small>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
