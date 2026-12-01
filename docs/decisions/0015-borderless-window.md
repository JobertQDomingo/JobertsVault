# 0015. A borderless window with the app's own minimize and close

| | |
|---|---|
| **Status** | Accepted |
| **Date** | 2026-12-01 |
| **Related** | [ADR 0008](0008-fixed-window-size.md) (this record amends its title bar), PRD WIN-1 and WIN-2, UI_FLOWS §1, DESIGN_SYSTEM §5 and §9.2, ARCHITECTURE §10 and §11 |

## Context

The window has had the standard Windows title bar since Phase 0: the icon, "Jobert's Vault", minimize and close, above the 1440 × 900 glass layout. The owner wants the app borderless, so the aurora and the floating panels are the whole window. ADR 0008 sized the window around that title bar: its fallback check counts the title bar's height.

## Decision

- **No Windows title bar:** `"decorations": false` in `tauri.conf.json`. Tauri keeps Windows 11's shadow and rounded corners for an undecorated window (`shadow` is on by default), so it still reads as a window.
- **The app's own Minimize and Close** sit at the right end of the top bar, after + Add, on every screen with a top bar, the check-in included. There's no extra strip across the window. A dialog's overlay covers them like the rest of the app.
- **Moving the window:** the top bar's empty space and title, the sidebar's logo and name, and the aurora around those two panels are drag areas (`data-tauri-drag-region`). The aurora between cards inside a screen isn't: it belongs to the scrolling area, whose scrollbar would drag the window too. Nothing clickable starts a drag. Double-clicking does nothing, because the window isn't resizable (Tauri's double-click only maximizes a resizable window).
- **Screens without a top bar** (the setup form, the "couldn't start" screen and the "Updating…" screen) get no window buttons. They're closed with Alt+F4 and minimized with Win+↓, and the two that don't scroll are moved by the aurora around their panel.
- **The size is unchanged:** the content stays 1440 × 900, so the window loses the title bar's height on screen: 30 px at 100%, measured on 2026-12-01 (ARCHITECTURE §11). The width doesn't change, since Windows 11 keeps its shadow borders. This record first estimated about 39 × 16 px. The fallback check still compares the window's measured outer size with the monitor's usable area, so it now falls back later.
- **The frontend gets three more window permissions:** `core:window:allow-minimize`, `core:window:allow-close` and `core:window:allow-start-dragging`, and nothing else.

## Alternatives considered

| Option | Why not |
|---|---|
| **A slim title strip across the top** (logo, name, buttons) | Costs about 30 px of height on every screen, the room the title bar took. |
| **Buttons floating on the aurora in the corner** | Breaks the rule that controls always sit on a panel (DESIGN_SYSTEM §2.3). |
| **Fully frameless: no shadow, square corners** | The window loses its edge against a busy desktop. The shadow costs nothing. |
| **Buttons on the setup and startup screens too** | They're rare screens, and the owner chose keyboard and aurora drag there over another component. |
| **Grow the content to 1440 × 932** | Every screen, the previews and the fallback would change for 32 px. |
| **Window buttons above a dialog's overlay** | Fights the dialog's focus and click trap, and a stray click could close a half-typed form. |

## Consequences

- **Good:** the glass layout is the whole window, and the window fits more monitors before the 1280 × 800 fallback.
- **Cost:** every screen with a top bar must keep the buttons, which `TopBar` does for all of them. A new full-window screen without a top bar has none, as WIN-2 accepts.
- **Cost:** the theme switch (SET-5) no longer has a title bar to color. Rust still sets the window's theme, since WebView2 reports it as `prefers-color-scheme`.
- **Keep doing:** drag areas only on empty space and plain text, never on a control, and the capability test allows only the three new window permissions.
