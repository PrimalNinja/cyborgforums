# Cyborg Forums Release Notes

Cyborg Forums is a forum built on CyborgShell: people sign up, read and start threads on boards, write posts in rich
text, attach files, message each other, keep contacts and report what should not be there. What it is made of, how it
is set up and how it is deployed: `README-FORUM.md`.

## 6th December 2026

### Connection
- New write-up: docs/JSCONNECT-HOW-IT-CONNECTS.md - the order of events from an empty tab to a logged-in member, and which encoding is in use at each point
- microBRICS2 carries a 16-bit block offset
- Decoders never refuse: whether a decode is right is the integrity step's job, not the decoder's
- The sealed connection's exchanges are settable: how many (exchanges, 1 to 256) and in a group of what size (groupbytes: 32 to 512 bytes) in system/jsconnect.json
- As shipped: 4 exchanges in the 2048-bit group, as before

### Fixes
- The status line at the bottom of the page sits under its rule again
- The scripts pass JavaScript Lint again

## 5th December 2026

### Members
- Keepers see two more columns: Connected by and Last connected
- Connected by says how each member's latest login came in: DH or No DH, then keys, password or token

### Lists
- Every list pages on the server: threads, a thread's posts, search, messages and members
- A list's search box and column order are the server's
- Columns have widths, so the long column gets the room

### System Board
- About Cyborg Forums opens every post of the About, Privacy, Terms, Etiquette thread
- The System board's posts ship with the site: a fresh copy no longer writes them at the first login

### This Repo
- Only a forum's files: the shell's optional applications, the Application Builder, OCR and other material are out
- Folders that start empty carry a README.txt saying what goes in them

## 4th December 2026

### Posts
- Posts are written in rich text: what is typed looks as the post will
- The editor's buttons: B, Heading, Subheading, Normal, List, Numbered, Link, Code, Rule
- Posts are still kept as wiki markup; what is pasted goes in as plain text

### Threads
- A thread is a list of its posts like every other list: #, By, When and the start of the post
- Open (or a double tap) opens the post in a window of its own

### Phones
- Windows fit a phone's screen
- A toolbar is one row; the buttons that do not fit go under More

### Security
- The shipped account files carry no device keys
- A page left open stops working once its login is gone from the account

## 3rd December 2026

### System Board
- New System board: always there, listed last, read only for members
- About, Privacy, Terms, Etiquette - one post per language (31), English first
- What this forum is, and how to use it

### Page Assets
- The page is a one-line stub; every script, style sheet and the body is fetched by name and sealed

### Connection
- The sealed session is held in the page's memory only, never in the browser's storage

## 30th November 2026

### Cyborg Forums
- A web product of its own: a copy of CyborgShell with the forum laid on it, in one repo

### Sealed Connection
- On and required: the page exchanges keys before the gate and nothing after it crosses the wire in the clear
- The spec is docs/JSCONNECT.md

### Key Login
- Members register and log in with two pictures of their own in place of a password
- Only a signature is sent to the server; the pictures never leave the browser
- Save signature keeps a file that is the login on another browser
- The Password button stays for the keepers' accounts; nobody can sign up with a password
- The description is docs/KEYLOGIN.md

### Secured Messages
- A private message can be secured under two pictures the two members share
- What is sent and kept is an address list; the forum cannot read it
- The other member opens it with the same two pictures, either order

## 29th November 2026

### First Release
- Boards, threads and posts; attachments (pictures inline, other files as links)
- Messages between members, with Inbox and Sent
- Members, contacts and profiles
- Search over titles and posts
- Report a post or a message to the keepers
- Keepers lock and pin threads, remove any post or thread, set the boards and read the reports
- Sign up at the gate with the terms and conditions shown and accepted
- Every window is the desktop's standard form: lists with the toolbar at the top, record forms with Close and Save
- YouTube and the ZOSCII Web Radio stay as applications beside it

## Security Notes

- Use the original picture files, unchanged; they never leave your computer
- On a shared computer keep your pictures and your saved signature on a USB stick
- A saved signature file is your login: keep it as you would a key
- HTML in a post is never rendered: angle brackets are stored and shown as text
- A secured message hides what was said, not who wrote to whom and when
- Be lawful. Be nice.

---

**Cyborg Forums** - built on CyborgShell. (c) 2026 Cyborg Unicorn Pty Ltd.
