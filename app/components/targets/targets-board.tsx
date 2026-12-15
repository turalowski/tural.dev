"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  EMPTY_TARGETS,
  YEAR,
  isEmptyTargets,
  normalizeTargets as normalize,
  type Book,
  type InvestEntry,
  type Movie,
  type SavingsEntry,
  type TargetsState as State,
} from "@/app/lib/targets";

// Targets for the year, styled as a paper ledger:
//  - Savings: enter the current balance; the bar follows.
//  - Investments: add contributions; one square per 1K invested.
//  - Mortgage: a punch card with a row per month. Click a month when its
//    overpayment is made.
//  - Reading: a list of books with the page you're on.
//  - Movies: log each film watched; one ticket per film out of 50.
// Progress is saved to data/targets.json through /api/targets when the site
// runs locally, and always mirrored to localStorage, which is the only store
// on the deployed site. Export/import is a JSON file for backups.

const STORAGE_KEY = `targets-${YEAR}`;

const MORTGAGE_MONTHLY = 6_000;
const SAVINGS_TARGET = 60_000;
const INVEST_TARGET = 20_000;
const BULB_VALUE = 1_000;
const MOVIES_TARGET = 50;

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

type Store = "loading" | "file" | "browser";
type SaveStatus = "idle" | "saving" | "saved" | "error";

function readLocal(): State | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? normalize(JSON.parse(saved)) : null;
  } catch {
    return null;
  }
}

function useTargets() {
  const [state, setState] = useState<State>(EMPTY_TARGETS);
  const [store, setStore] = useState<Store>("loading");
  const [status, setStatus] = useState<SaveStatus>("idle");
  const skipNextSave = useRef(true);

  // Prefer the server file; fall back to this browser's copy. If the file
  // doesn't exist yet (or is empty), seed it from the browser copy.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const local = readLocal();
      try {
        const res = await fetch("/api/targets", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const { state: fromFile } = (await res.json()) as { state: State | null };
        if (cancelled) return;
        const useFile = fromFile && !(isEmptyTargets(fromFile) && local && !isEmptyTargets(local));
        skipNextSave.current = !!useFile;
        setState(useFile ? fromFile : local ?? EMPTY_TARGETS);
        setStore("file");
      } catch {
        if (cancelled) return;
        skipNextSave.current = true;
        setState(local ?? EMPTY_TARGETS);
        setStore("browser");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (store === "loading") return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage blocked; the file (if any) still has it.
    }
    if (store !== "file") return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    // Typing a page number fires many changes; save once it settles.
    setStatus("saving");
    const t = setTimeout(async () => {
      try {
        const res = await fetch("/api/targets", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(state),
        });
        setStatus(res.ok ? "saved" : "error");
      } catch {
        setStatus("error");
      }
    }, 400);
    return () => clearTimeout(t);
  }, [state, store]);

  return { state, setState, loaded: store !== "loading", store, status };
}

// 6000 -> "6K", 42500 -> "42.5K", 950 -> "950"
function k(n: number) {
  if (Math.abs(n) < 1000) return String(Math.round(n));
  const v = n / 1000;
  return `${Number.isInteger(v) ? v : v.toFixed(1).replace(/\.0$/, "")}K`;
}

function full(n: number) {
  return Math.round(n).toLocaleString("en-US");
}

// Accepts "12500", "12,500", "12.5k".
function parseAmount(input: string): number | null {
  const s = input.trim().toLowerCase().replace(/[,\s]/g, "");
  const m = s.match(/^(\d+(?:\.\d+)?)(k)?$/);
  if (!m) return null;
  const n = parseFloat(m[1]) * (m[2] ? 1000 : 1);
  return Number.isFinite(n) ? Math.round(n) : null;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function shortDate(iso: string) {
  const [, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

function pct(value: number, target: number) {
  return Math.max(0, Math.min(1, value / target));
}

/* ───────────────────────────── Page ───────────────────────────── */

export default function TargetsBoard() {
  const { state, setState, loaded, store, status } = useTargets();

  const ticked = state.mortgage.filter(Boolean).length;
  const savings = state.savings.at(-1)?.value ?? 0;
  const invested = state.investments.reduce((sum, e) => sum + e.amount, 0);

  const reading = readingProgress(state.books);

  const parts = [
    pct(ticked, 12),
    pct(savings, SAVINGS_TARGET),
    pct(invested, INVEST_TARGET),
    ...(state.books.length ? [reading] : []),
    pct(state.movies.length, MOVIES_TARGET),
  ];
  const overall = parts.reduce((a, b) => a + b, 0) / parts.length;

  return (
    <div className="px-4 py-6 md:px-12">
      <Header overall={overall} loaded={loaded} state={state} onImport={setState} />

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2">
        <div className="space-y-5">
          <SavingsCard
            entries={state.savings}
            onSubmit={(value) =>
              setState((s) => ({ ...s, savings: [...s.savings, { date: today(), value }] }))
            }
            onUndo={() => setState((s) => ({ ...s, savings: s.savings.slice(0, -1) }))}
          />
          <InvestCard
            entries={state.investments}
            total={invested}
            onAdd={(amount, note) =>
              setState((s) => ({
                ...s,
                investments: [
                  ...s.investments,
                  { id: crypto.randomUUID(), date: today(), amount, note },
                ],
              }))
            }
            onRemove={(id) =>
              setState((s) => ({
                ...s,
                investments: s.investments.filter((e) => e.id !== id),
              }))
            }
          />
        </div>
        <MortgageCard
          months={state.mortgage}
          onToggle={(i) =>
            setState((s) => {
              const mortgage = [...s.mortgage];
              mortgage[i] = mortgage[i] ? null : today();
              return { ...s, mortgage };
            })
          }
        />
        <ReadingCard
          books={state.books}
          progress={reading}
          onPage={(id, page) =>
            setState((s) => ({
              ...s,
              books: s.books.map((b) =>
                b.id === id ? { ...b, page: Math.max(0, Math.min(b.pages, page)) } : b,
              ),
            }))
          }
          onAdd={(title, pages) =>
            setState((s) => ({
              ...s,
              books: [...s.books, { id: crypto.randomUUID(), title, pages, page: 0 }],
            }))
          }
          onRemove={(id) =>
            setState((s) => ({ ...s, books: s.books.filter((b) => b.id !== id) }))
          }
        />
        <MoviesCard
          movies={state.movies}
          onAdd={(title) =>
            setState((s) => ({
              ...s,
              movies: [...s.movies, { id: crypto.randomUUID(), date: today(), title }],
            }))
          }
          onRemove={(id) =>
            setState((s) => ({ ...s, movies: s.movies.filter((m) => m.id !== id) }))
          }
        />
      </div>

      <p className="mt-5 text-xs p-muted">
        {store === "file"
          ? {
              idle: "Saved to data/targets.json on this machine.",
              saving: "Saving…",
              saved: "Saved to data/targets.json on this machine.",
              error: "Couldn't write data/targets.json. Kept in this browser for now.",
            }[status]
          : "Saved in this browser only. Export a copy to back it up."}
      </p>
    </div>
  );
}

/* ─────────────────────────── Header ─────────────────────────── */

function daysLine(now: Date) {
  const start = new Date(YEAR, 0, 1);
  const end = new Date(YEAR + 1, 0, 1);
  const day = 86_400_000;
  if (now < start) {
    const d = Math.ceil((start.getTime() - now.getTime()) / day);
    return `Starts in ${d} ${d === 1 ? "day" : "days"}`;
  }
  if (now >= end) return "Year finished";
  const d = Math.ceil((end.getTime() - now.getTime()) / day);
  return `${d} ${d === 1 ? "day" : "days"} left`;
}

function Header({
  overall,
  loaded,
  state,
  onImport,
}: {
  overall: number;
  loaded: boolean;
  state: State;
  onImport: (s: State) => void;
}) {
  const [line, setLine] = useState("");
  useEffect(() => setLine(daysLine(new Date())), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");

  const exportFile = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `targets-${YEAR}-${today()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importFile = async (file: File) => {
    try {
      onImport(normalize(JSON.parse(await file.text())));
      setMsg("Imported");
    } catch {
      setMsg("Couldn't read that file");
    }
  };

  return (
    <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
      <div>
        <nav className="flex gap-4 text-xs uppercase tracking-[0.15em]">
          <Link href="/" className="p-link">Back</Link>
          <button type="button" className="p-link uppercase" onClick={exportFile}>Export</button>
          <button type="button" className="p-link uppercase" onClick={() => fileRef.current?.click()}>
            Import
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importFile(f);
              e.target.value = "";
            }}
          />
          {msg && <span className="p-blue normal-case tracking-normal">{msg}</span>}
        </nav>
        <h1 className="mt-2 flex items-baseline gap-3">
          <span className="p-year">{YEAR}</span>
          <span className="text-sm uppercase tracking-[0.3em] p-muted">targets</span>
        </h1>
      </div>

      <div className="w-full max-w-[22rem]">
        <div className="flex justify-between text-xs uppercase tracking-[0.15em] p-muted">
          <span>Overall</span>
          <span>{line}</span>
        </div>
        <div className="mt-1.5 flex items-center gap-3">
          <Cells p={overall} count={30} />
          <span className="text-lg font-medium tabular-nums">
            {loaded ? Math.round(overall * 100) : 0}%
          </span>
        </div>
      </div>
    </header>
  );
}

/* ──────────────────────────── Shared ─────────────────────────── */

function Card({
  no,
  title,
  percent,
  done,
  className = "",
  children,
}: {
  no: string;
  title: string;
  percent: number;
  done: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`p-card ${className}`}>
      <header className="flex items-baseline justify-between gap-4 border-b border-dashed border-[var(--p-rule)] pb-2">
        <h2 className="text-sm font-medium uppercase tracking-[0.2em]">
          <span className="p-muted">{no}</span>
          <span className="ml-3">{title}</span>
        </h2>
        <span className="text-2xl font-medium tabular-nums">{Math.round(percent * 100)}%</span>
      </header>
      {done && <span className="p-stamp" aria-label="Done">Done</span>}
      <div className="pt-3">{children}</div>
    </section>
  );
}

// Segmented progress bar.
function Cells({ p, count = 24 }: { p: number; count?: number }) {
  const on = Math.round(p * count);
  return (
    <span className="p-cells" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} className={i < on ? "on" : ""} />
      ))}
    </span>
  );
}

// "Label ........ value"
function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="p-line">
      <span className="p-muted">{label}</span>
      <span className="p-dots" />
      <span className={`tabular-nums ${strong ? "text-lg font-medium" : ""}`}>{value}</span>
    </div>
  );
}

/* ───────────────────────── Savings ───────────────────────── */

function SavingsCard({
  entries,
  onSubmit,
  onUndo,
}: {
  entries: SavingsEntry[];
  onSubmit: (value: number) => void;
  onUndo: () => void;
}) {
  const current = entries.at(-1)?.value ?? 0;
  const [input, setInput] = useState("");
  const [error, setError] = useState(false);
  const p = pct(current, SAVINGS_TARGET);
  const recent = entries.slice(-3).reverse();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseAmount(input);
    if (n === null) return setError(true);
    onSubmit(n);
    setInput("");
    setError(false);
  };

  return (
    <Card no="01" title="Savings" percent={p} done={current >= SAVINGS_TARGET}>
      <Cells p={p} />
      <div className="mt-3 space-y-0.5">
        <Line label="Saved" value={full(current)} strong />
        <Line label="Target" value={full(SAVINGS_TARGET)} />
        <Line label="To go" value={full(Math.max(0, SAVINGS_TARGET - current))} />
      </div>

      <form onSubmit={submit} className="mt-4 flex items-center gap-2">
        <input
          inputMode="decimal"
          placeholder="New balance"
          aria-label="New balance"
          value={input}
          onChange={(e) => { setInput(e.target.value); setError(false); }}
          className="p-input"
          aria-invalid={error}
        />
        <button type="submit" className="p-button">Save</button>
      </form>
      {error && <p className="mt-1 text-xs p-red">Enter a number, e.g. 12500 or 12.5k.</p>}

      {recent.length > 0 && (
        <ul className="mt-3 text-xs">
          {recent.map((e, i) => {
            const prev = entries[entries.length - 1 - i - 1]?.value;
            const delta = prev === undefined ? null : e.value - prev;
            return (
              <li key={entries.length - i} className="flex gap-4 py-0.5 tabular-nums">
                <span className="w-14 p-muted">{shortDate(e.date)}</span>
                <span className="w-16 text-right p-blue">{full(e.value)}</span>
                {delta !== null && delta !== 0 && (
                  <span className={delta > 0 ? "p-blue" : "p-red"}>
                    {delta > 0 ? "+" : "−"}{k(Math.abs(delta))}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {entries.length > 0 && (
        <button type="button" onClick={onUndo} className="p-link mt-1 text-xs">
          Undo last
        </button>
      )}
    </Card>
  );
}

/* ──────────────────────── Investments ──────────────────────── */

function InvestCard({
  entries,
  total,
  onAdd,
  onRemove,
}: {
  entries: InvestEntry[];
  total: number;
  onAdd: (amount: number, note: string) => void;
  onRemove: (id: string) => void;
}) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState(false);
  const count = INVEST_TARGET / BULB_VALUE;
  const filled = Math.min(count, Math.floor(total / BULB_VALUE));
  const p = pct(total, INVEST_TARGET);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseAmount(amount);
    if (!n) return setError(true);
    onAdd(n, note.trim());
    setAmount("");
    setNote("");
    setError(false);
  };

  return (
    <Card no="02" title="Investments" percent={p} done={total >= INVEST_TARGET}>
      <div className="p-coins" title={`One square per ${k(BULB_VALUE)}`}>
        {Array.from({ length: count }, (_, i) => (
          <span key={i} className={i < filled ? "on" : ""}>{i + 1}K</span>
        ))}
      </div>
      <div className="mt-3 space-y-0.5">
        <Line label="Invested" value={full(total)} strong />
        <Line label="Target" value={full(INVEST_TARGET)} />
      </div>

      <form onSubmit={submit} className="mt-4 flex items-center gap-2">
        <input
          inputMode="decimal"
          placeholder="Amount"
          aria-label="Amount"
          value={amount}
          onChange={(e) => { setAmount(e.target.value); setError(false); }}
          className="p-input"
          style={{ flex: "0 0 6.5rem" }}
          aria-invalid={error}
        />
        <input
          aria-label="Note"
          placeholder="Note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="p-input"
          maxLength={40}
        />
        <button type="submit" className="p-button">Add</button>
      </form>
      {error && <p className="mt-1 text-xs p-red">Enter a positive amount, e.g. 1500 or 1.5k.</p>}

      {entries.length > 0 && (
        <ul className="mt-3 max-h-[5.5rem] overflow-y-auto text-xs">
          {[...entries].reverse().map((e) => (
            <li key={e.id} className="flex items-center gap-4 py-0.5 tabular-nums">
              <span className="w-14 shrink-0 p-muted">{shortDate(e.date)}</span>
              <span className="w-16 shrink-0 text-right p-blue">+{full(e.amount)}</span>
              <span className="min-w-0 flex-1 truncate">{e.note}</span>
              <button
                type="button"
                onClick={() => onRemove(e.id)}
                className="p-link hover:!text-[var(--p-red)]"
                aria-label={`Remove ${full(e.amount)} from ${shortDate(e.date)}`}
              >
                remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ───────────────────────── Mortgage ───────────────────────── */

// A punch card: one row per month, one column per month. Paying a month
// punches its hole, so a full year is a staircase from top-left to bottom-right.
function MortgageCard({
  months,
  onToggle,
}: {
  months: (string | null)[];
  onToggle: (i: number) => void;
}) {
  const ticked = months.filter(Boolean).length;
  const done = ticked === 12;
  const [current, setCurrent] = useState(-1);
  useEffect(() => {
    const now = new Date();
    setCurrent(now.getFullYear() === YEAR ? now.getMonth() : -1);
  }, []);

  return (
    <Card
      no="03"
      title="Mortgage overpayment"
      percent={pct(ticked, 12)}
      done={done}
      className="p-punchcard flex flex-col"
    >
      <div className="space-y-0.5">
        <Line label="Paid" value={`${ticked} of 12 months`} strong />
        <Line label="Overpaid" value={`${full(ticked * MORTGAGE_MONTHLY)} / ${full(MORTGAGE_MONTHLY * 12)}`} />
        <Line label="Each month" value={full(MORTGAGE_MONTHLY)} />
      </div>

      <ol className="mt-4 flex-1">
        {months.map((date, i) => (
          <li key={i}>
            <button
              type="button"
              className={`p-row ${date ? "paid" : ""} ${i === current ? "now" : ""}`}
              aria-pressed={!!date}
              aria-label={`${MONTHS[i]} ${YEAR}: ${date ? `paid on ${shortDate(date)}` : "not paid"}`}
              onClick={() => onToggle(i)}
            >
              <span className="p-row-month">{MONTHS[i]}</span>
              <span className="p-holes" aria-hidden="true">
                {MONTHS.map((_, col) => (
                  <i key={col} className={col === i ? "slot" : ""}>
                    {col === i ? "" : i + 1}
                  </i>
                ))}
              </span>
              <span className="p-row-status">
                {date ? (
                  <span className="p-paid">Paid {shortDate(date)}</span>
                ) : (
                  <span className="p-muted">—</span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs p-muted">Click a month to mark it paid. Click again to undo.</p>
    </Card>
  );
}

/* ───────────────────────── Reading ───────────────────────── */

// Share of all pages read across the list.
function readingProgress(books: Book[]) {
  const pages = books.reduce((sum, b) => sum + b.pages, 0);
  return pages ? books.reduce((sum, b) => sum + b.page, 0) / pages : 0;
}

function BookRow({
  book,
  onPage,
  onRemove,
}: {
  book: Book;
  onPage: (page: number) => void;
  onRemove: () => void;
}) {
  const p = pct(book.page, book.pages);
  const finished = book.page >= book.pages;
  // Local text so the field can be empty while typing.
  const [text, setText] = useState(String(book.page));
  useEffect(() => setText(String(book.page)), [book.page]);

  return (
    <li className="p-book">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-medium" title={book.title}>
          {book.title}
        </span>
        <span className={`shrink-0 tabular-nums ${finished ? "p-red" : ""}`}>
          {finished ? "Finished" : `${Math.round(p * 100)}%`}
        </span>
      </div>
      <div className="mt-2">
        <Cells p={p} count={30} />
      </div>
      <div className="mt-2 flex items-center gap-2 text-xs">
        <span className="p-muted">Page</span>
        <input
          inputMode="numeric"
          aria-label={`Current page of ${book.title}`}
          value={text}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "");
            setText(v);
            if (v !== "") onPage(Number(v));
          }}
          onBlur={() => setText(String(book.page))}
          className="p-input p-page"
        />
        <span className="p-muted">of {book.pages}</span>
        <span className="flex-1" />
        <button
          type="button"
          onClick={onRemove}
          className="p-link p-muted hover:!text-[var(--p-red)]"
          aria-label={`Remove ${book.title}`}
        >
          remove
        </button>
      </div>
    </li>
  );
}

function ReadingCard({
  books,
  progress,
  className,
  onPage,
  onAdd,
  onRemove,
}: {
  books: Book[];
  progress: number;
  className?: string;
  onPage: (id: string, page: number) => void;
  onAdd: (title: string, pages: number) => void;
  onRemove: (id: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [pages, setPages] = useState("");
  const [error, setError] = useState(false);
  const done = books.length > 0 && books.every((b) => b.page >= b.pages);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(pages);
    if (!title.trim() || !Number.isInteger(n) || n <= 0) return setError(true);
    onAdd(title.trim(), n);
    setTitle("");
    setPages("");
    setError(false);
  };

  return (
    <Card no="04" title="Reading" percent={progress} done={done} className={className}>
      {books.length === 0 ? (
        <p className="text-xs p-muted">No books on the list.</p>
      ) : (
        <ul className="space-y-4">
          {books.map((b) => (
            <BookRow
              key={b.id}
              book={b}
              onPage={(page) => onPage(b.id, page)}
              onRemove={() => onRemove(b.id)}
            />
          ))}
        </ul>
      )}

      <form onSubmit={submit} className="mt-5 flex items-center gap-2">
        <input
          placeholder="Add a book"
          aria-label="Book title"
          value={title}
          onChange={(e) => { setTitle(e.target.value); setError(false); }}
          className="p-input"
          maxLength={80}
        />
        <input
          inputMode="numeric"
          placeholder="Pages"
          aria-label="Number of pages"
          value={pages}
          onChange={(e) => { setPages(e.target.value.replace(/\D/g, "")); setError(false); }}
          className="p-input"
          style={{ flex: "0 0 5rem" }}
          aria-invalid={error}
        />
        <button type="submit" className="p-button">Add</button>
      </form>
      {error && <p className="mt-1 text-xs p-red">Enter a title and the number of pages.</p>}
    </Card>
  );
}

/* ───────────────────────── Movies ───────────────────────── */

function MoviesCard({
  movies,
  onAdd,
  onRemove,
}: {
  movies: Movie[];
  onAdd: (title: string) => void;
  onRemove: (id: string) => void;
}) {
  const [title, setTitle] = useState("");
  const count = movies.length;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAdd(title.trim());
    setTitle("");
  };

  return (
    <Card
      no="05"
      title="Movies"
      percent={pct(count, MOVIES_TARGET)}
      done={count >= MOVIES_TARGET}
    >
      <div className="p-tickets">
        {Array.from({ length: MOVIES_TARGET }, (_, i) => {
          const m = movies[i];
          return (
            <span key={i} className={m ? "on" : ""} title={m ? `${m.title} · ${shortDate(m.date)}` : undefined}>
              {i + 1}
            </span>
          );
        })}
      </div>
      <div className="mt-3 space-y-0.5">
        <Line label="Watched" value={`${count} of ${MOVIES_TARGET}`} strong />
        <Line label="To go" value={String(Math.max(0, MOVIES_TARGET - count))} />
      </div>

      <form onSubmit={submit} className="mt-4 flex items-center gap-2">
        <input
          placeholder="Movie you watched"
          aria-label="Movie title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="p-input"
          maxLength={80}
        />
        <button type="submit" className="p-button">Add</button>
      </form>

      {count > 0 && (
        <ol className="mt-3 max-h-[7rem] overflow-y-auto text-xs">
          {movies
            .map((m, i) => ({ m, n: i + 1 }))
            .reverse()
            .map(({ m, n }) => (
              <li key={m.id} className="flex items-center gap-4 py-0.5 tabular-nums">
                <span className="w-6 shrink-0 text-right p-muted">{n}</span>
                <span className="w-14 shrink-0 p-muted">{shortDate(m.date)}</span>
                <span className="min-w-0 flex-1 truncate p-blue">{m.title}</span>
                <button
                  type="button"
                  onClick={() => onRemove(m.id)}
                  className="p-link p-muted hover:!text-[var(--p-red)]"
                  aria-label={`Remove ${m.title}`}
                >
                  remove
                </button>
              </li>
            ))}
        </ol>
      )}
    </Card>
  );
}
