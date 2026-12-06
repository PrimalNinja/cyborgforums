# Cyborg Forums Release Notes

Cyborg Forums is a forum built on CyborgShell: people sign up, read and start threads on boards, write posts in rich
text, attach files, message each other, keep contacts and report what should not be there. What it is made of, how it
is set up and how it is deployed: `README-FORUM.md`.

## 6th December 2026

### First Release
- Cyborg Forums: a forum built on CyborgShell, a web product of its own

### Boards, Threads And Posts
- Boards, threads and posts; search over titles and posts
- Posts are written in rich text: what is typed looks as the post will
- The editor's buttons: B, Heading, Subheading, Normal, List, Numbered, Link, Code, Rule
- Posts are kept as wiki markup; what is pasted goes in as plain text
- Attachments: pictures inline, other files as links
- A thread is a list of its posts; Open (or a double tap) opens a post in a window of its own
- Report a post or a message to the keepers

### Messages And Members
- Messages between members, with Inbox and Sent
- Members, contacts and profiles
- A private message can be secured under two pictures the two members share: what is sent and kept is an address list the forum cannot read

### Keepers
- Keepers lock and pin threads, remove any post or thread, set the boards and read the reports
- Keepers see how each member's latest login came in: Connected by (DH or No DH, then keys, password or token) and Last connected

### System Board
- Always there, listed last, read only for members
- About Cyborg Forums, Privacy, Terms and Etiquette - one post per language (31), English first
- What this forum is, and how to use it

### Logging In
- Sign up at the gate with the terms and conditions shown and accepted
- Members register and log in with two pictures of their own in place of a password
- Only a signature is sent to the server; the pictures never leave the browser
- Save signature keeps a file that is the login on another browser
- The Password button stays for the keepers' accounts; nobody can sign up with a password

### Sealed Connection
- On and required: the page exchanges keys before the gate and nothing after it crosses the wire in the clear
- The page is a one-line stub; every script, style sheet and the body is fetched by name and sealed
- The sealed session is held in the page's memory only, never in the browser's storage
- The exchanges are settable: how many (exchanges, 1 to 256) and in a group of what size (groupbytes: 32 to 512 bytes) in system/jsconnect.json
- As shipped: 64 exchanges, each in a 256-bit group (exchanges 64, groupbytes 32)
- The spec is docs/JSCONNECT.md; the order of events from an empty tab to a logged-in member is docs/JSCONNECT-HOW-IT-CONNECTS.md

### The Desktop
- Every window is the desktop's standard form: lists with the toolbar at the top, record forms with Close and Save
- Every list pages on the server; a list's search box and column order are the server's
- Windows fit a phone's screen; the toolbar buttons that do not fit go under More
- YouTube and the ZOSCII Web Radio stay as applications beside the forum

## Security Notes

- Use the original picture files, unchanged; they never leave your computer
- On a shared computer keep your pictures and your saved signature on a USB stick
- A saved signature file is your login: keep it as you would a key
- HTML in a post is never rendered: angle brackets are stored and shown as text
- A secured message hides what was said, not who wrote to whom and when
- Be lawful. Be nice.

---

**Cyborg Forums** - built on CyborgShell. (c) 2026 Cyborg Unicorn Pty Ltd.