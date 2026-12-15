// Shared by the /targets page and its /api/targets route.

export const YEAR = 2027;

export type SavingsEntry = { date: string; value: number };
export type InvestEntry = { id: string; date: string; amount: number; note: string };
export type Book = { id: string; title: string; pages: number; page: number };
export type Movie = { id: string; date: string; title: string };

export type TargetsState = {
  mortgage: (string | null)[]; // date the month was ticked, or null
  savings: SavingsEntry[]; // balance updates, oldest first
  investments: InvestEntry[];
  books: Book[];
  movies: Movie[]; // watched, oldest first
};

// Starting reading list. Page counts are editable on the page.
export const DEFAULT_BOOKS: Book[] = [
  { id: "system-design-interview", title: "System Design Interview", pages: 322, page: 0 },
  { id: "ddia", title: "Designing Data-Intensive Applications", pages: 616, page: 0 },
];

export const EMPTY_TARGETS: TargetsState = {
  mortgage: Array(12).fill(null),
  savings: [],
  investments: [],
  books: DEFAULT_BOOKS,
  movies: [],
};

const isDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

// Coerces anything (a stored copy, an imported file, a request body) into a
// valid state, dropping entries that don't fit.
export function normalizeTargets(raw: unknown): TargetsState {
  const s = (raw ?? {}) as Record<string, unknown>;
  const mortgageIn = Array.isArray(s.mortgage) ? s.mortgage : [];
  const mortgage = Array.from({ length: 12 }, (_, i) =>
    isDate(mortgageIn[i]) ? (mortgageIn[i] as string) : null,
  );

  const savings = (Array.isArray(s.savings) ? s.savings : [])
    .filter((e) => isDate(e?.date) && Number.isFinite(e?.value))
    .map((e) => ({ date: e.date as string, value: Number(e.value) }));

  const investments = (Array.isArray(s.investments) ? s.investments : [])
    .filter((e) => isDate(e?.date) && Number.isFinite(e?.amount))
    .map((e, i) => ({
      id: typeof e.id === "string" ? e.id.slice(0, 64) : `entry-${i}`,
      date: e.date as string,
      amount: Number(e.amount),
      note: typeof e.note === "string" ? e.note.slice(0, 40) : "",
    }));

  // A copy saved before books existed gets the starting list.
  const books = !Array.isArray(s.books)
    ? DEFAULT_BOOKS
    : s.books
        .filter((b) => typeof b?.title === "string" && b.title.trim() && Number(b?.pages) > 0)
        .map((b, i) => {
          const pages = Math.round(Number(b.pages));
          const page = Math.round(Number(b.page));
          return {
            id: typeof b.id === "string" ? b.id.slice(0, 64) : `book-${i}`,
            title: (b.title as string).trim().slice(0, 80),
            pages,
            page: Number.isFinite(page) ? Math.max(0, Math.min(pages, page)) : 0,
          };
        });

  const movies = (Array.isArray(s.movies) ? s.movies : [])
    .filter((m) => isDate(m?.date) && typeof m?.title === "string" && m.title.trim())
    .map((m, i) => ({
      id: typeof m.id === "string" ? m.id.slice(0, 64) : `movie-${i}`,
      date: m.date as string,
      title: (m.title as string).trim().slice(0, 80),
    }));

  return { mortgage, savings, investments, books, movies };
}

export function isEmptyTargets(s: TargetsState) {
  return (
    !s.mortgage.some(Boolean) &&
    s.savings.length === 0 &&
    s.investments.length === 0 &&
    s.books.every((b) => b.page === 0) &&
    s.movies.length === 0
  );
}
