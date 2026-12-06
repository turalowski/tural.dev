---
# Required
title: "Study Notes (Draft)"
excerpt: "1–2 sentence summary shown on the home page and used as the meta description. Aim for 140–160 characters; front-load the main keyword."
order: -1 # Higher = newer; posts are listed highest first
date: "2026-12-01"
tags:
  - "Primary Topic" # 3–6 tags
  - "Secondary Topic"
  - "Audience Keyword"

# SEO / social (all supported by generateMetadata + JSON-LD)
author: "Tural Hajiyev"
locale: "en" # "en" → en_US, "az" → az_AZ
category: "Engineering"
---

## Single thread vs Multi thread

Single thread: there is one worker, so only one piece of code runs at a time.
Multi thread: there are several workers, so code can truly run in parallel.

JavaScript is single-threaded. If one task blocks the thread, everything else waits, including the UI.

```javascript
console.log("Start");
for (let i = 0; i < 3e9; i++) {} // heavy loop blocks the thread
console.log("End"); // waits; page freezes meanwhile
```

> the JS runtime itself is not fully single-threaded. The JS Engine is single threaded.
> By default, JavaScript engine runs JS code line by line, on one thread.
> The runtime, browser or node.js makes JS multi thread.

Browser:

```js
const worker = new Worker("heavy.js"); // runs on a separate thread
worker.onmessage = (e) => console.log(e.data);
```

Node.js:

```javascript
fs.readFile("big.txt", cb); // Node
fetch("/api"); // Browser
```

## Sync vs async

Sync: each line waits for the previous line to finish.
Async: you start a slow task (a timer, a network call, a file read) and move on. You handle the result when it's ready.

```javascript
// Sync
console.log("A");
console.log("B");
console.log("C");
// A B C
```

```javascript
// Async
console.log("A");
setTimeout(() => console.log("B"), 1000);
console.log("C");
// A C B
```

We have the same concept as single threaded vs multi threaded.

The engine runs code synchronously, one line at a time, on one thread. It has no ability to wait for time, network, or disk. Things like setTimeout, fetch, and fs.readFile aren't part of the engine at all.

The runtime provides those async capabilities: timers, network, file I/O, background threads, and the event loop that feeds results back to the engine.

## Event loop

The event loop is the runtime's scheduler. It decides what runs next on the single JS thread.

The parts

- Call stack: the code that's running right now.
- Microtask queue: Promise callbacks (.then, await continuations, queueMicrotask).
- Macrotask queue: setTimeout, setInterval, I/O callbacks, UI events.

```bash
1. Run all synchronous code until the call stack is empty
2. Run ALL microtasks (including new ones added along the way)
3. (Browser may render here)
4. Run ONE macrotask
5. Go back to step 2
```

## == VS ===

=== (strict equality): compares value and type. There's no conversion.
== (loose equality): if the types differ, it converts them first, then compares.

```javascript
5 === "5"; // false  (number vs string)
5 == "5"; // true   ("5" → 5)

0 == false; // true   (false → 0)
"" == 0; // true   ("" → 0)
"0" == false; // true
```

Surprising results:

```javascript
"" == "0"    // false
0 == ""      // true
0 == "0"     // true   ← not transitive!
[] == false  // true
```

The == operator follows a few conversion rules:

- Same type: compare directly, with no conversion.
- Number vs string: convert the string to a number.
- Boolean vs anything: convert the boolean to a number (true becomes 1, false becomes 0).
- Object vs primitive: convert the object to a primitive (via valueOf and then toString).

## How do closures work? Give a real case where one caused a bug or a memory leak.

A closure is a function that remembers the variables from where it was created, even after that outer function has finished.

```javascript
function makeCounter() {
  let count = 0; // lives in makeCounter's scope
  return () => ++count; // inner function keeps a reference to it
}

const counter = makeCounter(); // makeCounter has finished...
counter(); // 1
counter(); // 2                 // ...but count is still alive
```

How it works: every function keeps a hidden link to the scope (Lexical Environment) it was created in. As long as the inner function exists, that scope (and count) can't be garbage-collected.
Key point: a closure holds a reference to the variable, not a copy of its value. Both of the problems below come from that.

Lexical Environment: created whenever a function runs (or a block with let/const runs). It has two parts:

- Environment Record: the variables in that scope (count, etc.).
- Outer reference: a pointer to the parent Lexical Environment.

[[Environment]]: when a function is created, it saves a reference to the Lexical Environment it was created in. You can't access it from code; it's internal.

## this

The key difference is when this is decided:

- Regular function: decided by how it's called (at call time).
- Arrow function: has no this of its own. It uses the this of the place where it was written, which is lexical, just like closures.

4 rules

```JS
function show() { console.log(this); }

const obj = { name: "obj", show };

obj.show();              // 1. Method call   → this = obj
show.call({ a: 1 });     // 2. Explicit      → this = { a: 1 }  (call/apply/bind)
new show();              // 3. Constructor   → this = the new object
show();                  // 4. Plain call    → undefined (strict mode) or window/global
```

```bash
Is it an arrow function?
 ├─ YES → go to the function it's written inside, and ask again
 │        (if there is none → global this)
 └─ NO (regular) → look left of the dot at the call
                   (no dot → undefined / window)
```

## What's the difference between interface and type in TypeScript, and when do you pick each?

1. Only type can name any type, not just objects:

```js
type ID = string | number;                    // union
type Status = "loading" | "success" | "error"; // literal union
type Point = [number, number];                // tuple
type Callback = (data: string) => void;       // function (shorter syntax)
type ReadonlyUser = Readonly<User>;           // utility types
type Keys = keyof User;                       // "name" | "age"
type Nullable<T> = T | null;                  // generic alias
```

2. Only interface can do declaration merging

```js
interface User { name: string; }
interface User { age: number; }
// User = { name: string; age: number }

type User = { name: string };
type User = { age: number };   // ✗ Error: duplicate identifier
```

This is how you extend library types:

```js
// add a custom property to Express's Request
declare global {
  namespace Express {
    interface Request { userId?: string; }
  }
}
```

## Explain generics and write a typed groupBy<T, K> function.

A generic is a type parameter. It works like a function parameter, but for types: the caller decides the type, and TypeScript keeps track of it.

```js
function first<T>(arr: T[]): T | undefined {
  return arr[0];
}

const n = first([1, 2, 3]);       // n: number | undefined
const s = first(["a", "b"]);      // s: string | undefined
```

```js
function groupBy<T, K>(items: T[], getkey: (item: T) => K): Partial<Record<K, T[]>> {
    const result: Partial<Record<K, T[]>> = {};

    for (cosnt item of items) {
    const key = getKey(item);
        (result[key] ??=[]).push(item)
    }

    return result
}
```

## What are discriminated unions? How would you use them to model API responses (loading, success, error)?

Discriminated union is a union of object types that all share one field with a literal value, called "tag".

A common first attempt uses boolean `isLoading`, but it can cause impossible states:

```ts
{ isLoading: true, data: user, error: "Failed" }   // loading AND success AND error?
{ isLoading: false }                               // not loading, but no data or error?
```

Every time you use data, you also have to check for undefined, even after you know the request succeeded.

Correct way:

```js
type ApiState<T> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "error"; error: string };
```

## What's the difference between unknown, any and never, and when is each appropriate?

All three are special types, and you can think of them in terms of how many values they allow:

- `unknown`: could be anything, and you must check it before using it.
- `any`: could be anything, and TypeScript stops checking it entirely.
- `never`: a value that can't exist.

any:

```js
let x: any = "hello";

x.foo.bar();        // no error, crashes at runtime
x = 5;
const n: number = x; // no error
```

unknown:

```js
let x: unknown = "hello";

x.toUpperCase();          // ✗ Error: x is unknown
const s: string = x;      // ✗ Error

if (typeof x === "string") {
  x.toUpperCase();        // ✓ narrowed to string
}
```

never:

```js
function fail(msg: string): never {
  throw new Error(msg);
}

function forever(): never {
  while (true) {}
}
```

## Migration Patterns

- Big Bang Migration : Rewrite or convert everything at once, then switch over in one release.
- Incremental (gradual migration): Migrate in small steps while the system keeps woirking and shipping.
- Stangler Fig: Build the new system around the old one, and route features to it one by one until the old system is no longer used and can be removed.
- Branch by Abstraction: Put an interface in frontend of the code you are replacing. All callers use that interface, and you swap the implementation behind it.

## React Reconcilation

1. Different type means replace the whole subtree:

```js
// before          // after
<div>              <section>
  <Counter />        <Counter />
</div>             </section>
```

div became section, so React destroys the old subtree and builds a new one. Counter is unmounted and remounted, and its state is lost.

2. Same component, different key: reset:

```js
<Counter key="a" />   →   <Counter key="b" />
```

3. Different tree around it, same type in the same position: state is kept

```js
function App() {
  const [isAdmin, setIsAdmin] = useState(false);

  return isAdmin ? <Counter label="Admin" /> : <Counter label="User" />;
}
```

But if parent changes, state is lost:

```js
isAdmin ? (
  <div>
    <Counter />
  </div>
) : (
  <section>
    <Counter />
  </section>
);
// div ≠ section → the whole subtree is replaced → Counter resets
```

## When do you reach for useMemo, useCallback and React.memo, and when do they hurt performance?

- **React.memo(Component):** skips re-rendering a component if its props are shallowly equal to the last render.
- **useMemo(fn, deps):** caches a computed value until the dependencies change.
- **useCallback(fn, deps):** caches a function reference until the dependencies change. It's the same as useMemo(() => fn, deps).

React.memo compares props with ===. A new object or function created during render is a new reference every time, so memo never skips:

```JS
function Parent() {
  const [count, setCount] = useState(0);

  const options = { color: "red" };       // new object every render
  const onSelect = (id) => {...};         // new function every render

  return <Chart options={options} onSelect={onSelect} />;  // memo is useless
}
```

## How would you design state management for a large app like Asana

| Kind                      | Asana examples                                                              | Tool                                                                |
| ------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Server state              | Tasks, projects, comments, users, assignees                                 | Server-cache library (TanStack Query, or Apollo/Relay with GraphQL) |
| URL state                 | Open project, open task, view (list/board/calendar), filters, sort          | Router / search params                                              |
| Global UI state           | Sidebar collapsed, selected tasks, drag in progress, undo stack, open modal | Small store (Zustand / Redux Toolkit)                               |
| App-wide, rarely changing | Current user, workspace, theme, feature flags                               | Context                                                             |
| Local state               | Input text, hover, dropdown open, inline-editing a title use                | State / useReducer                                                  |
| Form state                | Create-task form, project settings                                          | Form library (React Hook Form)                                      |

> The biggest mistake is copying server data into Redux or Context. You end up rewriting caching, refetching, and syncing by hand, and the copies drift out of date.

## Best methods for real time data and why prefer websocket over short pooling and long pooling

## How do you render a task list with 10,000+ rows smoothly (virtualization, windowing)?

The idea: virtualization (windowing)
The idea: pagination (pages)

## Implement optimistic updates for marking a task complete. How do you roll back if the request fails?

1. User clicks ✓
2. Update the UI immediately (assume success)
3. Send the request in the background
4. Success → keep it (and sync with the server)
5. Failure → restore the previous state + show an error

## How do you make a drag-and-drop list accessible (keyboard, screen readers, ARIA)?

1. Semantic structure
2. Keyboard interaction
3. Screen Reader announcements
4. A non-drag alternative

## What causes layout thrashing, and how do you diagnose jank with browser DevTools?

Some properties need up-to-date layout to return a correct value:

```
offsetWidth/Height/Top, clientWidth/Height, scrollTop/Height,
getBoundingClientRect(), getComputedStyle(), innerText, focus() …
```

If you change layout (write) and then read one of these, the browser must recalculate layout immediately, in the middle of your JavaScript. That's called a forced synchronous layout (or forced reflow).

Fix 1: batch all reads, then all writes
Fix 2: separate reads and writes across frames

## What are the tradeoffs between server-side rendering, client-side rendering and streaming?

Client-side rendering (CSR): The server sends an empty HTML shell plus a JavaScript bundle. The browser downloads and runs the JavaScript, fetches data, and then builds the page.

Pros: simple hosting, fast navigation after first load, clear separation between frontend and backend
Cons: Slow first paint, Bad SEO, Large JS Bundles, Request waterfalls

Server-side rendering (SSR): The server fetches the data and renders the complete HTML for each request. The browser shows it immediately, then downloads the JavaScript and hydrates it (attaches event handlers to make it interactive).

Pros: Good LCP, Good SEO, Data fetching happens on server
Cons: Slower TTFB, Server cost, Hydration Gap, complex (code runs in 2 environments)

Streaming SSR: Like SSR, but the server sends HTML in pieces as they become ready, instead of waiting for everything. In React, <Suspense> boundaries define those pieces.

Pros: Fast TTFB, Selective hydration
Cons: Requires runtime and hosting supports streaming, response status and headers are sent early. (if request fails can't change it)

## How would you build a debounced, cancellable typeahead search, such as one for picking a Jira issue?

A good typeahead needs to solve four problems:

1. Don't send a request on every keystroke (debounce).
2. Ignore or cancel outdated requests, so an older response can't overwrite a newer one.
3. Keep the UI stable while loading, with no flickering results.
4. Be accessible (the ARIA combobox pattern with keyboard navigation).

## SQL basics

SQL stands for Structured Query Language. It's a standard, and all other models - MySQL, PosteSQL are called dialects.

You use X to ask database something, and X is called "query". Example query:

```sql
SELECT video_id FROM videos WHERE duration > 90;
```

Declarative -> What you **want** NOT **how** (exact steps)

A plain SQL is declarative: you describe the result you want ("give me all orders over $100") and the database decides how to get it. It has no variables, loops, if/else branching, or error handling. A procedural language adds those, so you can write step-by-step logic that runs inside the database.

For example, JavaScript and Python are **imperative**, becase in both languages you normally write step-by-step instructions that change state.

React.js is declarative, because you **describe** what the UI should look like for a given state and React decides **how** to update the actual DOM to match.

So in total, there are 3 ways to work with SQL.

1. Basic SQL queries.
2. A procedural language (pl/sql, t-sql, pl/pgsql etc.)
3. Via a programming language and connectors/ORMs (javascript, python, etc.)

It's good to prefer `video_name` over `videoName` because SQL is case sensitive. Under the hood, `videoName` will be translated into `videoname`. If we want to keep camel case, need to use quotes, but then we need to use it in all places and it will be really messy.

Query -> Used to retrieve data from database
Statement -> Query and things we use to update data in a database

```
Select * from videos (query or statement)
Insert .... (statement)
```

DDL (Data Definition Language) defines and changes database objects: tables, columns, indexes, views and schemas.

| Command  | What is does                                        |
| -------- | --------------------------------------------------- |
| CREATE   | Makes a new table, index, view, etc.                |
| ALTER    | Changes an existing object, such as adding a column |
| DROP     | Deletes an object entirely, structure and data      |
| TRUNCATE | Removes all rows quickly but keeps the table        |
| RENAME   | Renames an object (in some databases)               |

DML (Data Manipulation Language) reads and changes the rows stored in those tables.

| Command | What it does                                      |
| ------- | ------------------------------------------------- |
| SELECT  | Reads data                                        |
| INSERT  | Adds rows                                         |
| UPDATE  | Changes existing rows                             |
| DELETE  | Removes specific rows                             |
| MERGE   | Inserts or updates in one statement (an "upsert") |

**Key differences**

- Transactions: DML can usually be rolled back inside a transaction. DDL often can't: in Oracle and MySQL, a DDL statement auto-commits, which also commits any pending changes. PostgreSQL and SQL Server are exceptions and do support transactional DDL.
- Who runs it: DDL is mostly run by migrations or DBAs. DML is what your application runs all day.
- DELETE vs TRUNCATE: both empty rows, but DELETE is DML. It removes rows one by one, can use WHERE, and fires triggers. TRUNCATE is DDL. It wipes the whole table at once, is much faster, and usually doesn't fire row triggers.

**The other categories:**

- DCL (Data Control Language): permissions, using GRANT and REVOKE
- TCL (Transaction Control Language): COMMIT, ROLLBACK and SAVEPOINT
- DQL (Data Query Language): some sources put SELECT in its own category instead of DML

```sql
CREATE TABLE videos (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    duration integer NOT NULL,
    title text NOT NULL
)
```

```sql
ALTER TABLE videos ADD COLUMN description TEXT
```

```sql
DROP TABLE videos
```

```sql
INSERT INTO videos (file, duration) VALUES ('SQL Basics',  720 ), ('SQL Advanced', 750)
```

```sql
UPDATE videos SET title='SQL' WHERE video_id=1
```

```sql
DELETE FROM videos WHERE video_id=2
```

Transaction:

```sql
BEGIN;

DELETE FROM videos;

COMMIT;
```

Data Types:

- integer (counts, quantities, ages, small IDs) bigint (primary keys, big counters, ms timestamps)
- float (scientific measurements, coordinates, sensor readings) numeric (money, prices, balances, tax rates)
- text (blog posts, comments, descriptions) varchar (up to n characters, names, emails, usernames, titles) char (always exactly n characters, country, currency or language codes)
- boolean
- date time timestamp
- uuid
- jsonb

> You can keep files in SQL DB in binary format, but it's not recommended. It's hard to store, backup and migration will be nightmare and it's costly. Instead, object store like S3 is recommended.

### Constraints

Constraints are rules you attach to tables or columns, and the database enforces them automatically.

| Constraint  | What it enforces                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------ |
| NOT NULL    | The column must have a value                                                                           |
| UNIQUE      | No two rows can have the same value                                                                    |
| PRIMARY KEY | Uniquely identifies each row (UNIQUE + NOT NULL, one per table)                                        |
| FOREIGN KEY | The value must exist in another table                                                                  |
| CHECK       | The value must satisfy a condition                                                                     |
| DEFAULT     | Fills in a value if none is given. It isn't strictly a constraint, but it's usually grouped with them. |
| EXCLUDE     | PostgreSQL only: no two rows can "overlap", such as overlapping bookings                               |

```sql
CREATE TABLE videos (
    id integer PRIMARY KEY,
    title text NOT NULL,
    slug text NOT NULL UNIQUE,
    channel_id integer NOT NULL
)
```

```sql
SELECT title, duration
FROM videos
WHERE title LIKE '%Basics'
    AND duration IS NOT NULL
ORDER BY duration DESC
LIMIT 2 OFFSET 0;
```
