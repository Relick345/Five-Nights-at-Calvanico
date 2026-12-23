# Calvanico: design

**Direction: night shift.** A school at night, lit by one gold lamp. Screens are almost black, text is calm and readable, gold marks the one thing to press, red means danger and nothing else. The 3D scene is the picture; the interface stays flat and quiet around it.

Who it is for: friends who play together on a PC or on a phone, often in the dark. So: strong contrast, big targets, short words.

Based on the colours and fonts the game already had. No outside sites were compared (the UXKIN library could not be reached).

Values live in `public/css/tokens.css`. The four themes (Cinema, Spicetify, Arcade, Minimal) live in `public/css/style.css` and only change `--ui-*`. New CSS uses names, never raw values.

## Colour

| Token | Cinema value | Role |
|---|---|---|
| `--ui-surface-rgb` | 10, 12, 19 | page and panel background |
| `--ui-surface-elev-rgb` | 16, 20, 32 | cards on top of a panel |
| `--ui-border` | white at 9.5% | lines between things |
| `--ui-text` | `#f8fafc` | main text |
| `--c-text-2` | `#cbd5e1` | second level text |
| `--ui-text-muted` | `#94a3b8` | captions, hints |
| `--ui-accent` / `--ui-accent-ink` | `#f5c518` / `#0a0b0e` | main button, selected item, focus ring |
| `--c-gold`, `--c-gold-hi` | `#f5c518`, `#fde047` | prizes, first place, legendary (same in every theme) |
| `--c-danger` | `#c42a2a` | danger fills, "leave", low health |
| `--c-danger-hi` | `#ef4444` | danger text and icons |
| `--c-ok` | `#4ade80` | ready, online, done |
| `--c-info` | `#38bdf8` | shield, information |
| `--c-warn` | `#f59e0b` | warning, low ammo |
| `--c-spotify` | `#1db954` | Spotify only |

On a card every text colour above is at least 4.5:1, except `--c-danger`, which is a fill: put white text on it (5.7:1). There is no light mode; the game is played in the dark.

Weapon rarities keep their own five colours. They are game data, not interface colours.

## Typography

| Token | Font | Use |
|---|---|---|
| `--font-title` | Barlow Condensed 900 | the game title and results only |
| `--font-display` | Chakra Petch 600/700 | headings, buttons, HUD labels |
| `--font-body` | Plus Jakarta Sans 400–800 | everything people read |
| `--font-mono` | JetBrains Mono 500/700 | numbers that change: timers, ammo, speed, ping |

| Token | Size | Line height | Use |
|---|---|---|---|
| `--fs-2xs` | 0.68rem | 1.2 | tags, HUD labels; nothing smaller |
| `--fs-xs` | 0.74rem | 1.3 | captions |
| `--fs-sm` | 0.8rem | 1.4 | buttons, second level text |
| `--fs-md` | 0.88rem | 1.5 | panel text |
| `--fs-base` | 1rem | 1.5 | long text, inputs |
| `--fs-lg` | 1.25rem | 1.25 | panel titles |
| `--fs-xl` | 1.75rem | 1.15 | screen titles |
| `--fs-2xl` | 2.5rem | 1.05 | results, countdown |

## Spacing

Steps of 4: `--sp-1` 4, `--sp-2` 8, `--sp-3` 12, `--sp-4` 16, `--sp-5` 24, `--sp-6` 32, `--sp-7` 48. Inside a panel 12, between panels 12, around a screen 24 (12 on a phone).

## Shape and depth

- Corners: `--r-xs` tags, `--r-sm` buttons and inputs, `--r-md` cards, `--r-lg` panels, `--r-full` pills. They all follow the corner choice in the options.
- Two shadows: `--sh-1` for cards, `--sh-2` for panels above the 3D scene.
- Blur behind a panel only on the top bar and the side drawer, never on a phone.

## Components

- **Main button**: accent fill, accent-ink text. One per screen. Hover: slightly brighter. Focus: 2 px accent ring, 2 px away. Disabled: 45% opacity.
- **Second button**: elevated surface, border, main text.
- **Quiet button**: no fill, muted text, main text on hover.
- **Danger button**: danger fill, white text. Only for leaving or deleting.
- **Tabs**: a row with its own space; the selected one has the accent fill. Tabs never sit on top of a title.
- **Panel**: surface, border, `--r-lg`. Title, then content. If it does not fit it scrolls; it never overlaps the next one.
- **Stat bar**: label left, number right in mono, bar below.
- **Touch button**: at least 44 px, inside the safe area, never under another layer.

## Pictures and icons

- Items, weapons, characters: pictures rendered from their own 3D models, on a plain dark ground.
- Interface: the inline line icons already in the page. No emoji for new buttons.
- No decorative gradients. Light comes from the 3D scene.
