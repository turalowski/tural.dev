---
# Required
title: "Accessibility in Frontend"
excerpt: "Web accessibility as a design problem: semantic HTML, keyboard-first interaction, focus as state, screen reader announcements and automated a11y testing."
order: 17
date: "2026-12-06"
tags:
  - "Accessibility"
  - "Semantic HTML"
  - "Keyboard Navigation"
  - "Testing"
  - "Frontend"
  - "Web Development"

author: "Tural Hajiyev"
locale: "en"
category: "Engineering"
---

Accessibility is not a list of `aria-*` attributes you add at the end. It is a design question. Start with semantic HTML, because the browser does most of the hard work for you. Keep what the user wants to do separate from how they do it. Plan keyboard navigation and focus early, as part of your state logic. Test it automatically, so it doesn't break without anyone noticing. Use Lighthouse last, and only as a quick check.

## Introduction

So your app works. It looks good and the demo went well. Then someone opens a ticket: "I can't close the modal with the keyboard." You add an `onKeyDown`. Next week: "The screen reader doesn't read the error message." You add an `aria-live` somewhere. A month later there are 14 small fixes like this in the code, and nobody remembers why half of them are there.

I've been there. It was a time when I was working on a custom dropdown element.

Here is what I learned. **Most accessibility problems don't come from missing attributes. They come from how the system is designed.** Keyboard support gets added later, as an extra. Screen reader messages get added one by one, wherever someone complained. The code becomes harder to understand and harder to change.

The good news: accessibility almost never makes a system worse. Usually it just shows you design problems that were already there. In this article I cover how I approach it: the base, the interaction model, focus, announcements and testing.

I'm not an accessibility expert. I'm a frontend engineer who got tired of fixing the same problems again and again. Keep that in mind.

## Semantic HTML is the base

Use the HTML element that already does the job. A `<button>` can get focus. It works with Enter and Space. It tells screen readers "this is a button". And you write zero code for any of that.

A `<div onClick>` does none of this. To make it work, you need `role="button"`, `tabIndex={0}`, a key handler for two keys, and focus styles. That's about 5 things you can forget, for every button.

Now do the math for a real app. Say you have 200 clickable elements. With `<div>`s, that's 1,000 chances to make a mistake. With `<button>`s, it's 0.

And this is not only for screen readers. Elements like `<nav>`, `<main>`, `<header>`, `<h1>`–`<h3>`, `<label>`, `<fieldset>` and `<table>` give your page a clear structure. A new teammate can open a component and understand what it is. Your tests can find elements by role (`getByRole('button', { name: 'Save' })`) instead of by CSS classes that change all the time. **Semantic HTML gives your page a clear structure. That makes the code easier to maintain, not only easier to use with a screen reader.**

There is a downside. Some native elements are hard to style, like `<select>` and `<input type="date">`. Sometimes you really need a custom component, for example a combobox (a text input with a dropdown list). That's fine. Just make it a conscious choice. Don't use a `<div>` only because it was faster to style.

## Separate what the user wants from how they do it

This is called progressive enhancement. In simple words: give the user more than one way to do the same thing.

Take "delete this item". That's the goal. The ways to do it might be:

- a delete button on the row,
- the `Delete` key when the row has focus,
- an option in the right-click menu,
- a command in a command palette (`Cmd+K` → "Delete item").

If each one has its own copy of the logic, you get 4 slightly different delete actions. One asks for confirmation, one doesn't, one forgets to update the counter. If all 4 call the same `deleteItem(id)` function, they all behave the same. The UI is just different doors into the same room.

**When you separate the user's goal from the UI that triggers it, accessibility becomes much easier.** The system also becomes more flexible. You can add new ways to interact later (voice, shortcuts, mobile gestures) without rewriting the core logic.

Is this too much for a 3-page marketing site? Probably. But for an app with real workflows, I think it's worth it very quickly.

## Design for the keyboard first

Unplug your mouse and try to use your app for 10 minutes. I'm serious. Most apps fail in the first 2 minutes.

When you plan keyboard interaction early, you have to write down your navigation rules. Where does Tab go next? What does Escape do? Do arrow keys move inside a list, or does Tab go through all 50 items one by one? When you answer these questions on purpose, the app behaves in a cleaner and more predictable way. Mouse users benefit too, because predictable is good for everyone.

Some rules I use:

1. Tab moves between groups (toolbar, list, form). Arrow keys move inside a group. This pattern is called "roving tabindex".
2. Escape closes only the last thing that was opened.
3. Everything you can do with a mouse, you can do with a keyboard. No exceptions, not even for advanced features.
4. Focus is always visible. Never use `outline: none` without another focus style. Use `:focus-visible` if your designer doesn't like the focus ring.

You don't need to invent these rules yourself. The WAI-ARIA Authoring Practices Guide has keyboard patterns for almost every component (tabs, menus, trees, grids). Just copy them.

## Focus is state, not a visual detail

This is where most apps break without anyone noticing. A modal opens, but focus stays on the page behind it. A row is deleted, and focus is lost. The page changes, and a screen reader user has no idea that anything happened.

**Without good focus management, keyboard and screen reader users get stuck, with no way to continue.** That's why I treat focus as part of the system's state logic, not as a visual detail. When the state changes, you decide where focus goes. Just like you decide what data to load.

Some common cases:

| Event                    | Where focus should go                                        |
| ------------------------ | ------------------------------------------------------------ |
| Modal opens              | The first focusable element inside it (or the dialog itself) |
| Modal closes             | Back to the button that opened it                            |
| Item deleted from a list | The next item, or the previous one if it was the last        |
| Page (route) changes     | The `<h1>` of the new page (with `tabIndex={-1}`)            |
| Form submit fails        | The first field with an error, or an error summary           |

The native `<dialog>` element with `showModal()` does a lot of this for you today. It keeps focus inside the modal and closes on Escape. One more point for semantic HTML.

## If it matters visually, say it out loud

Toasts, form errors, loading spinners, "3 results found", a counter that goes up. Sighted users see these changes. Screen reader users get nothing, unless you tell them.

My rule: **if a change matters visually, screen reader users should hear about it too.**

You do this with a live region:

```html
<div role="status" aria-live="polite"><!-- "Saved" goes here --></div>
<div role="alert"><!-- urgent errors go here --></div>
```

Two tips that will save you a lot of time. First, add the live region to the page _before_ you change its text. If you add the element and fill it at the same moment, screen readers often don't read it. Second, create one shared `announce(message)` function. Don't add `aria-live` to 30 different components. This one function solves the "screen reader messages added one by one" problem from the intro.

But don't announce too much. If you announce every key press or every background request, it's just noise. Announce results, not activity.

## Test it, or it will break

Every team wants to care about accessibility. Then a deadline comes. **When accessibility is tested, it stops being optional, because the build fails without it.**

I think about testing in layers, from fastest to slowest.

**Layer 1: fast, visual feedback in the editor.** `eslint-plugin-jsx-a11y` marks problems directly in your code: an `<img>` without `alt`, a click handler on a `<div>`, a label not connected to its input. You see it in seconds, before you even save the file.

**Layer 2: automated checks in your tests.** This is where `jest-axe` helps. It runs the axe-core engine on your rendered components.

```bash
npm install --save-dev jest-axe
```

```js
// jest.setup.js
import { toHaveNoViolations } from "jest-axe";
expect.extend(toHaveNoViolations);
```

```js
// SignupForm.test.jsx
import { render } from "@testing-library/react";
import { axe } from "jest-axe";
import SignupForm from "./SignupForm";

test("signup form has no detectable a11y violations", async () => {
  const { container } = render(<SignupForm />);
  expect(await axe(container)).toHaveNoViolations();
});
```

That's about 10 lines. Now a missing label fails CI (your automated build). Add one test like this to each shared component (Button, Modal, FormField, Menu), and you cover a big part of the app. One limit: jsdom (the fake browser Jest uses) doesn't render real layouts, so it can't check color contrast. `jest-axe` turns that rule off. You need a real browser for it.

Also write a few keyboard tests with Testing Library, for example `user.keyboard('{Escape}')`, and check where focus goes. These tests find the focus bugs from the previous section. Axe can't find them.

**Layer 3: Lighthouse.** I use Lighthouse as a quick check, not as the final answer. If Lighthouse complains, it's usually worth fixing. If Lighthouse is quiet, it doesn't mean your app is accessible. It only means you fixed the most obvious problems. Automated tools find only part of the real issues. Estimates are between about 30% and 57%, depending on who measured `[check]`. You can get a score of 100 and still have an app that some people can't use.

**Layer 4: a real person with a keyboard and a screen reader.** VoiceOver is built into macOS (`Cmd+F5`). NVDA is free on Windows. Spend 15 minutes on each important flow before a release. It will feel strange the first time. That's normal. You'll find problems that no tool can find.
