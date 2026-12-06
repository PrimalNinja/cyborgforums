# Forum - a hosted CyborgShell product

A forum built on CyborgShell: people sign up, read and start threads on boards, write posts in rich text (the desktop's
text editor control; posts are kept as CyborgWiki markup), attach files up to the server's limit, message each other, keep forum contacts, report
what should not be there; the keepers of the site lock and pin threads, set the boards and read the reports. The
windowing desktop is the centre of it - a desktop experience: the boards are a window, a board's threads another, a
thread another, writing a post another, every one of them the desktop's standard form pattern (listers with the blue
toolbar, Add first, row actions dimmed until a row is picked; record forms with Close / Save at the top, laid out by
formRenderer). YouTube and the ZOSCII Web Radio player stay as applications beside it, and more applications are added
as application spaces laid on the same copy.

The shell is unchanged in kind: the forum is an application space (`forum/`) like any application's, and the
narrowing of a site to "members only, no stores, no table" is **configuration** - the shell's new lockdown
(`system/lockdown.json`, `inc-lockdown.php` in the shell) - not a fork. The same shell with no lockdown.json is the
shell as it always was.

## Where the switches are (December 2026)

The on / off switches are in `inc-env.php`, with the server's other settings:

| `inc-env.php` | Values | What it does |
|---|---|---|
| `JSCONNECT` | `TRUE` / `FALSE` | the sealed connection for commands and data |
| `JSCONNECTREQUIRED` | `TRUE` / `FALSE` | `TRUE` refuses any command that is not sealed (shell.exe and API callers too) |
| `KEYLOGIN` | `TRUE` / `FALSE` | members log in with two pictures |
| `ASSETDELIVERY` | `SEALED` / `PLAIN` / `STATIC` | how the page's files reach the browser |
| `BUNDLED` | `TRUE` / `FALSE` | `TRUE` serves the bundles (`system/assets-bundled.json`) in place of the files one by one (`system/assets.json`) |
| `MINIFIED`, `RELEASEDIRSUFFIX` | as before | minified files; the per-release folder suffix (what `STATIC` relies on for caching) |

The JSON files in `system/` keep only details and lists: `jsconnect.json` (material folder, exchanges, session life),
`keylogin.json` (signature size, whether password login stays), `assets.json` / `assets-bundled.json` (the lists),
`lockdown.json`, `zwt.json`. Where anything below says a JSON file's `enabled`, `required` or `delivery`, or "absent =
off", read the switch above.

## The windows

| Window | Kind | What |
|---|---|---|
| **Forum** (`ForumForm`, the tile the lockdown opens) | lister | the boards: Open (a double tap too), Search; a keeper also Add / Edit / Remove boards (`ForumBoardForm`, a record form) |
| **Threads** (`ForumThreadsForm`) | lister | a board's threads, pinned first then by latest activity (or a search's hits): Add (a new thread), Open, Remove (own / keeper), Lock / Unlock and Pin / Unpin (keeper) |
| **Thread** (`ForumThreadForm`) | formRenderer, read only | a page of posts, one folding section each (#n, who, when) with the post as a wiki field and its buttons under it - Quote, Edit, Remove, Report, dimmed when not this member's to use; the toolbar: Close, Reply, Newer, Older, Lock, Pin, Remove thread |
| **Post** (`ForumPostForm`) | record form | a new thread, a reply, a post edited, or a message: title / recipient and subject, the text (the text editor control in rich mode, with its own buttons: B, Heading, Subheading, Normal, List, Numbered, Link, Code, Rule), the attachments (a multilist: untick one to leave it out); Close, Post (dimmed until written), Attach |
| **Messages** (`ForumMessagesForm`) | lister | Inbox / Sent: Add, Open, Remove, Report, Sent / Inbox; unread marked |
| **Message** (`ForumMessageForm`) | formRenderer, read only | from, to, when, the text with its attachments; Close, Reply, Remove, Report |
| **Members** (`ForumMembersForm`) | lister | contacts or everyone: Profile, Message, Add contact, Remove contact, Find, Everyone / Contacts. A keeper's list has two more columns, **Connected by** and **Last connected**: how each member's latest login came in - `DH` (the sealed connection, its keys exchanged) or `No DH`, then how it was proved: `keys` (the two pictures' signature), `password`, or `token` (a login passed on by a related site). The shell keeps it on the account at login (`connected` in the user's file, and on each device key) |
| **My Profile** (`ForumProfileForm`, under System) | record form | display name (`alias`), about (`about`), a new password (`password`); another member's: read only with Message and Add / Remove contact |

## What a member gets

- **Sign up / log in** at the gate (a panel in place of the terminal): login name, display name, password, the terms
  and conditions shown and accepted (the server refuses a sign-up without the current terms' version).
- **Posts** are written in rich text (the text editor control: what is typed looks as the post will) and kept as
  wiki markup: `'''bold'''`, `=headings=`, `* lists`, `# numbered`, `[http://...|links]`, `<code>...</code>`,
  `- - - -` rules, tables - markup typed by hand still works. What is pasted goes in as plain text. HTML is never rendered:
  angle brackets are stored and shown as text (server and page both), the wiki's own `<code>` aside.
- **Attachments** up to the server's size and kinds (`system/forum/settings.json`, defaults 2 MB and
  jpg/jpeg/png/gif/webp/txt/md/pdf/zip/mp3/json/csv): a picture is placed inline (`[[Image:guid|name]]`), anything
  else is a link under the post. Files are served to members only (`app forum file`), by the forum, never from a
  folder a browser can list.
- **Edit and remove** your own posts and threads; **Quote** a post into a reply; **Report** a post or a message to the
  keepers with a reason. Errors and confirmations are the desktop's dialogs.
- **Messages**: a copy lives on each side; remove takes yours only.
- **Contacts**: a list kept inside the forum - nothing reaches an address book or anything outside the site.
- **Search** over titles and posts (Search on the boards window; the hits open in a Threads window).
- Windows tell each other: a post made in one redraws the thread and the threads list open beside it, a message sent
  refreshes the Messages window (`forumNotify` / `forumWatch` in forumcommon.js).

A **keeper** (the shell's `READONLY_MAINTAINERS`, e.g. julian, sysadmin) also: locks / unlocks and pins / unpins
threads, removes any post or thread, edits the boards (code, title, about), reads the reports (`app forum reports`),
and is never bound by the lockdown's command list, so the site is looked after from its own terminal.

## Terms and conditions

`forum/terms.txt`: the shell's own three texts (help terms, help etiquette, help privacy) in one, changed only where the
forum makes them wrong: the etiquette no longer says members cannot contact each other, the security paragraph speaks of
the two pictures, and "help etiquette" became "Etiquette below". The rule itself is two lines, on purpose: Be lawful. Be nice.
The lockdown's `terms` names the file (`forum/terms.txt`); its md5 is the version a sign-up quotes back and
the account records (`terms` in the user file); `terms` at the terminal shows it.

## The System board

Always there, listed last, the forum's own: members read it, only a keeper starts a thread on it, and the keepers'
board list cannot edit or remove it. Two threads in it are written from files, pinned and locked, and written again
the next time the boards are read after a file changes:

- **About, Privacy, Terms, Etiquette** - one post per language the shell's help has (31), English first: that
  language's `help/<language>/about.txt`, `privacy.txt`, `terms.txt`, `etiquette.txt` joined in that order. A file of the
  same name in `forum/pages/<language>/` is used in place of the shell's; English has two (`terms.txt`,
  `etiquette.txt`) because the shell's wording is wrong for a forum. The other 30 languages show the shell's text as it
  is - the etiquette there still says people cannot contact each other - until a corrected file is put in their folder.
- **What this forum is, and how to use it** - English only: `forum/pages/technical-*.txt`, one post each in name order
  (how it is built; use it as it lets you, as long as it is lawful).

`forum/terms.txt` (sign-up) carries the same English terms, etiquette and privacy text: a second copy, kept by hand.

## The lockdown (in the shell: `inc-lockdown.php`, `docs/lockdown.json.example`)

`system/lockdown.json` - absent = nothing locked:

```
{
  "autorun": "run d:desktop.js",      every login runs this (the browser's own autorun setting is not consulted)
  "gate": true,                       the login / sign-up panel in place of the terminal until logged in
  "terms": "forum/terms.txt",         shown at sign-up; register refused without metadata terms = its version
  "commands": [...],                  the only commands anyone but a maintainer may run (ERR_COMMANDLOCKED otherwise)
  "desktop": {
    "tiles": ["YouTube", "Settings", "Exit"],   the desktop's own tiles that stay (installed applications always do)
    "table": false,                   no Table Setup (the multi-seat table): one person, one screen
    "terminal": false,                no Terminal tile
    "open": ["forum-home"],           installed applications' tiles (manifest ids) opened as the desktop comes up
    "settings": { "backgroundImage": "forum/background.jpg", "backgroundFit": "cover" }   desktop settings defaults (Settings still wins)
  }
}
```

`system/lockdown.json` is the forum's: members may `load`, `dir`, `help`, `terms`, `app`, the account commands and
nothing that writes a store (`save`, `del`, `copy`, `spaces`, `cd`, `grant`...). The page config
(`g_objCyborgShellConfig.lockdown`) carries autorun / gate / terms / desktop to the page and the desktop.

An application's **server side**: `app <key> <operation> [p3] [r]` runs `<key>Command($op, $p3, $r, $content)` from
`<key>/app.php` in the application space (new in the shell: `cmdApp`); the reply is the shell's shape, so the page
handles it as every reply. The page reaches it with `api.serverCommand(commandLine, content, cb)` (new in the shell's
api and the desktop's). The forum's is `forum/app.php`; its operations: settings, boards, boardsave, threads,
thread, newthread, reply, edit, deletepost, deletethread, lock, pin, attach, file, search, members, profile,
contacts, contactadd, contactremove, messages, message, send, deletemessage, report, reports. Words to search travel
in the content (`{ words }`), the command line being split on spaces.

Data: `system/forum/` - boards.json, threads/<board>/<guid>.json, posts/<thread>/<nnnnnn>.json,
attachments/<guid> (+ .json), messages/<userkey>/<guid>.json, contacts/<userkey>.json, reports/<guid>.json,
settings.json (limits). Not a volume: nothing reads it but the forum.

## This repo

CyborgShell's engine and desktop, unchanged, plus the forum laid on it - without what is not a forum's: the optional
applications the desktop looks for and does without (Robot Battle and Game Setup, the Cubes and Amiga demos, Tasker,
PlainText, the Application Builder with its packages), the OCR engine (3p tesseract, pdf.js, traineddata), the demo
account's programs, the keeper's own files, and the shell's research, marketing, book and key material under
_resources (only _resources\tools stays: the lint and minify lists). Those live in CyborgShell's own repo. Against a
CyborgShell checkout the rest of the diff is only:

```
forum\                     the application space: app.json (Forum, Messages, Members; My Profile under System; hides
                           Text Editor, Wiki, Instructions, Videos), app.php (the server side), forumcommon.js, the
                           windows above (forum*form.js), forum.css (three lines over the desktop's form classes),
                           terms.txt, background.jpg, version.txt (the forum's version)
zwr\                       the ZOSCII Web Radio's application space (from cyborgnts\zwr\app\zwr), the radio tile
system\lockdown.json       the shell narrowed to a forum site (below)
system\keylogin.json       the key login on: 2048-byte signatures, password log in left for the keepers
system\jsconnect.json      the sealed connection on and required (the shell's docs/JSCONNECT.md): the page
                           handshakes before the gate and nothing after it crosses the wire in the clear;
                           system\jsconnect\material\ takes any files (MP3s...) that skew the session ROMs
system\forum\settings.json  the attachment limit and kinds, the page size
tests\forum\               run-tests.sh: test-forum-app.php (the server side over HTTP under the lockdown, 61),
                           test-forum-page.js (the gate, the forced autorun, the launcher under the lockdown, the forum
                           helpers; jsdom, 22), forum-smoke.js (end to end in chromium: the key gate - dimming, registering with two pictures and the terms, the
                           saved signature, coming back with the pictures, a new browser with the signature -
                           the desktop and the boards window, a board's threads, a thread through the post form, the
                           thread window's toolbar and buttons, a reply, the launcher, a message; 18), chrome-stubs.json
                           (canned server replies: the shell's chrome-audit opens every forum tile in its harness -
                           `node tests\chrome-audit.js .` audits this repo's own spaces)
_resources\tools\jsl.default.conf   the forum's ten JS files added to the lint list
README-FORUM.md            this
```

A CyborgShell update is a copy over the top (its tests\chrome-audit.js now also audits a checkout's own spaces -
that one file is ahead of the checkout until it is taken back there). Keepers are the login names in
`READONLY_MAINTAINERS` (inc-env.php).

## The wire (jsconnect)

The forum ships with the shell's jsconnect on and required (`system\jsconnect.json`): the first thing the page does is
a Diffie-Hellman handshake in trits (4 exchanges, 2048-bit group), the server hands it a 128 KB session ROM under
microBRICS2, and every request and reply after that is rolling hash + microBRICS2 + BRICS2 under that ROM - the login, the posts, the messages, the
attachments going up. Https is not needed for privacy of the traffic (it still says who the server is - see the
threats in `docs/JSCONNECT.md`; the order of events from an empty tab to a logged-in member, and which encoding is in
use at each point, in `docs/JSCONNECT-HOW-IT-CONNECTS.md`). A member sees "Securing the connection..." for about four seconds on every page
load: the session is held in the page's memory only, never in the browser's storage, so a reload, a new tab or a
browser that restores its tabs each exchange again. The server needs php-gmp or php-bcmath for a quick handshake (without them the
same arithmetic runs in plain PHP, about 25 s). Served attachments (`<img>` and download links) are a GET and go
plain; `ENABLEGET` governs them as before.

## The page's assets

The forum's page comes the shell's way (CyborgShell's own README.md, "Assets through the entry point"): a one-line stub, then every script,
style sheet and the body fetched from `index.php` by name - sealed, since this site requires it. `system/assets.json` is
the shell's list plus `forum/background.jpg`. The smoke test checks that every request the page makes goes to `index.php`.

## Logging in (the key login)

The forum ships with the shell's key login on (`system\keylogin.json`, the shell's `docs/KEYLOGIN.md`). The gate takes
two pictures of the member's own, a login name, and has Log in, Register, Save signature and Password. Registering
makes a signature from the pictures, keeps it with the name in the browser under those pictures, offers it to save,
and sends only the signature to the server; logging in sends the signature alone. The saved signature file is the
login on another browser. Keys are kept and checked through the shell's key store stub (`inc-keystore.php`,
`system\keystore\`) until the key validation server exists. `passwordlogin` is on so the keepers' password accounts
still get in through the Password button; nobody can sign up with a password.

## Secured messages (optional, between two members)

A private message can be secured by the two people writing to each other, with nothing asked of the forum. In the
message window: Picture 1 and Picture 2 (or two JPEGs dropped on it) - two pictures the two of them share and nobody
else has, ideally passed to each other some way other than this forum. The subject and the text are then encoded on
the page under those pictures, with the same scheme the login uses (rolling hash + microBRICS2 + BRICS2) but pictures of
its own, and what is sent and kept is an address list: `"secured": true`, the subject "Secured message", no words to
check, no attachments. The other person opens it with the same two pictures, either order; the answer goes back
secured under them. Without the pictures a message is exactly as before (Plain takes them out again).

- The pictures and what they decode never leave the page. They are held in the page's memory per member while the
  page lives, so a conversation does not ask for them at every message; a reload forgets them.
- The pair that opens a login kept on that browser is refused for a chat, with the reason.
- A stolen login or a read of the server's files shows who wrote to whom and when, not what was said. A keeper asked
  to look at a reported secured message sees the address list too.
- The limit of it is the page itself: the server serves the code that does the encoding.

## Deploying

Upload the repo to the web root (PHP 5.4+, curl for ZWT) without what no site serves: `tests`, `tools`, `docs`,
`_resources`, `node`, `.git`, and the checkout's test accounts (`users\<hex>-<hex>.json` and their
`home\<hex>-<hex>` folders) - the shipped accounts stay (demo, desktop, julian, public, sysadmin). Boards:
the keeper's Add / Edit / Remove on the Forum window (a fresh site has General). Several related forum sites share one
login through ZWT (`system\zwt\zwt.json`, the shell's README).

Web only: the forum's server side is app.php, run by the shell's PHP. shell.exe (the desktop host) has no PHP and no
`app` command, so there is no desktop bundle of the forum; if one is ever wanted, the host would forward `app forum ...`
to a hosted site.

Unlocking later: the accounts are ordinary CyborgShell accounts with a home space each; taking `commands` out of
lockdown.json gives every member their writeable space at once. `table: false` keeps the multi-seat desktop off.

Not done yet: notifications of replies and messages from the server while nothing is done (windows refresh each other
on this page only); avatars; moderation beyond remove / lock / pin / reports (no account closing from
the window - the keeper does that at the terminal); search over messages; the shell's page-side texts in other
languages (the server's messages are in all 31).

(c) 2026 Cyborg Unicorn Pty Ltd.