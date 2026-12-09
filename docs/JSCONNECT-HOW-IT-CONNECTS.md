# jsconnect: how it connects, and when each protocol comes in

(c) 2026 Cyborg Unicorn Pty Ltd

This is the order of events from an empty browser tab to a logged-in member, and which encoding is in use at each
point. The full specification is `docs/JSCONNECT.md`; the picture login is `docs/KEYLOGIN.md`.

Updated 6 December 2026 with everything changed on 5 and 6 December: microBRICS2's 16-bit block offset, the exchanged
secrets interleaved into the micro ROM in place of XORed, the record of how each member connected, the four closing bytes that make the rolling hash count every byte of a payload, and
the ZOSCII MQ's new access settings.
The last section sets out what was decided in discussion and is **not built yet**, so that nothing here reads as
done when it is not.

## The protocols, in one table

| Protocol | What it is | Where it is used |
|---|---|---|
| Diffie-Hellman in trits | key agreement: 2048-bit group (RFC 3526 group 14), big numbers held as trits | the handshake only, once per page load |
| Rolling hash | the 4-byte integrity check put inside everything that is encoded | every encoded block, from the session ROM onward |
| microBRICS2 | the nibble encoding: a 2-byte position header, then blocks that each start from their own random 16-bit offset into up to 32 KB of the key file (65,536 nibbles); a block's content is 1-byte addresses into the 256 nibbles from its offset | delivering the session ROM; the inner layer of every request and reply; the browser's saved login; a locked publish to the ZOSCII MQ |
| BRICS2 | the large-ROM encoding (128 KB of key) behind a 2-byte position header; unchanged | the outer layer of every request and reply; the browser's saved login; the server's key store; a locked publish to the ZOSCII MQ |
| base64 + JSON | the carrier: encoded bytes placed in the shell's ordinary JSON request and reply | every sealed message |

### microBRICS2 as changed on 6 December 2026 (spec version 4.0)

- **Before:** one position per message chose 256 bytes of the key file, and every block of the message was encoded
  from those same 256 bytes.
- **Now:** the position chooses up to 32 KB of the key file. Every block, the first included, starts from its own
  random offset into that, carried as an indirected 16-bit value (four 1-byte addresses). The block's content is
  still one byte per nibble.
- **What it gives:** a message is spread over the whole ROM, block by block. Working out one block's 256 nibbles says
  nothing about the next block's. The output has the same shape whatever the size of the key file, so nothing on the
  wire shows whether the key is 256 bytes or 32 KB.
- **What it costs:** two more bytes in the file header and in each block header. A 200-byte request went from 960 to
  1,336 sealed bytes; a 20 KB one from 82,286 to 82,978. Encoding time in PHP is within 5 to 25 percent of what it was.
- **With the exchanged key** (the micro ROM of step 2: four secrets interleaved, 1024 bytes) the ROM is 2048 nibbles.
  It was 512 when the secrets were XORed into 256 bytes.
- **BRICS2 did not change.** microBRICS (version 1) did not change.
- **The same in all three:** `inc-zoscii.php`, `js/zoscii.js` and the nuget (`Brics2.MicroEncode` / `MicroDecode`),
  checked against each other in both directions. Nothing had been released under the old layout; a login a browser
  kept under it no longer opens and needs its saved signature file once.

## The sequence

### 1. The page arrives (nothing protected yet)

- The browser asks for `index.php` and gets a stub: one line of text ("Securing connection...") and a few lines of
  script.
- The stub asks the server what the page is made of (`fetchassets`) and fetches the **connect-stage** files in the
  clear: the settings, `js/trits.js`, `js/zoscii.js`, `js/jsconnect.js`.
- These cannot be protected, because there is no session yet. They are served unminified so anyone can read what is
  about to run.

**In use:** nothing. Plain text over whatever carries the page (http or https).

### 2. The handshake (Diffie-Hellman in trits)

- The page draws N private values (N = 4 as shipped, `exchanges` in `system/jsconnect.json`) and sends their public
  values with the `jsconnect` command. This command is always served plain.
- The server checks each public value, draws its own N private values, and works out N shared secrets of 256 bytes
  each. It **interleaves** them byte by byte into the **micro ROM**: byte 0 of each secret in turn, then byte 1 of
  each, and so on. Four secrets make 1024 bytes (6 December 2026; until then they were XORed into 256 bytes).
- The page works out the same N secrets and the same micro ROM.

**In use:** Diffie-Hellman only. The public values travel in the clear, as hex. The micro ROM itself never travels.

**Cost:** about half a second per power in the browser, eight powers for four exchanges. On the server it is
milliseconds with gmp.

### 2b. Or the pre-shared key in place of the handshake (9 December 2026)

- With `JSCONNECTPSK` on in `inc-env.php`, the page first asks, explicitly, how to secure the connection:
  Diffie-Hellman key exchange (step 2) or the pre-shared key. Nothing is chosen for the member; Connect is dimmed until
  one is. With `JSCONNECTPSK` off (as shipped) nothing is asked and step 2 runs as before.
- The pre-shared key is three strings of 54 base-62 characters (the nuget's `MicroZOSCII.FromBase62`), typed into the
  form or browsed to as a JSON file `{"keys": [three strings]}` - the same file the server holds as
  `system/jsconnect/presharedkey.json`. The three in order are the 240-nibble micro ROM.
- It simply replaces the Diffie-Hellman: the page asks `{"method": "psk"}`, and step 3 follows with the session ROM
  sealed under the key instead of under the exchanged secrets. A key other than the server's does not open it, and the
  form comes back saying so.
- The key never travels. A login records `"connection": "psk"`; the keepers' list of members shows "PSK" beside "DH".

**In use:** no Diffie-Hellman at all. The trust is the key's - handed over at the office, the first in the order of key
trust - not the exchange's. The full detail is in `docs/JSCONNECT.md`, "The pre-shared key".

### 3. The session ROM comes down (rolling hash + microBRICS2)

- The server makes a **session ROM**: 128 KB of random bytes mixed with a file from its material folder. It saves it
  in `system/jsconnect/sessions/` under a session id.
- It sends the session ROM to the page as `rolling hash + microBRICS2`, with the micro ROM from step 2 as the key.
- The page opens it, checks the hash, and holds `{session, rom, seq}` in memory only. Nothing is written to browser
  storage, so a reload or a new tab starts again at step 1.

**In use:** rolling hash and microBRICS2, under the 1024-byte micro ROM (2048 nibbles). This is the only thing the
micro ROM is ever used for.

**Why the N secrets are interleaved** (changed 6 December 2026):

- **All of every secret is used.** The old microBRICS2 only ever read 256 bytes of its key, so the secrets were XORed
  down to that. The new one gives every block its own offset into the whole key file, so the micro ROM can be all
  N x 256 bytes - four times the ROM behind the delivery of the session ROM.
- **Every block rests on every exchange.** Interleaved, any 256 nibbles a block addresses hold an equal share of
  each secret (64 nibbles of each, of four). Joined end to end, a block would rest on one secret alone.
- **What it gives up against the XOR.** Under the XOR, someone holding all but one of the secrets knew none of the
  key. Interleaved, someone holding one secret knows that secret's share of the ROM - a quarter of its places, of
  four. To make use of them they would still have to follow the chain of blocks, and each block's offset and size
  are carried through the same ROM: four nibbles and two, all of which would have to fall in the quarter they hold.
- **Against breaking the arithmetic it is the same.** The limit is the prime (about 112 bits), not the amount of
  material.

### 4. The rest of the page (depends on `ASSETDELIVERY`)

| Setting | How the page's style sheets, scripts and body arrive |
|---|---|
| `SEALED` | through the web service, each one sealed under the session ROM (as step 5) |
| `PLAIN` | through the web service by name, not sealed |
| `STATIC` | ordinary script and style tags, fetched by address and cached by the browser |

Commands and data are sealed the same in all three. Only the page's own files differ.

### 5. Every request and reply from here on (rolling hash + microBRICS2 + BRICS2)

Request, browser to server:

1. The ordinary request `{seq, metadata, command, parameters}` is turned to JSON.
2. The rolling hash is put in front.
3. It is encoded with microBRICS2, then with BRICS2. Both use the session ROM, each taking its own ROM from its own
   position in it; each position is drawn fresh per message and carried in a 2-byte header. microBRICS2 takes up to
   32 KB from its position and gives every block its own offset into that (above); BRICS2 takes 128 KB.
4. The result is base64'd and sent as command `s` with the session id.

On the server the request is opened before anything else reads it: base64 off, BRICS2 off, microBRICS2 off, hash
checked, then `seq` checked so a captured request cannot be sent twice. The rest of the server sees an ordinary
request.

Reply, server to browser: the same in reverse. The server's output is collected, hashed, encoded in two layers under
the session ROM, base64'd and sent as `sealed`. The reply carries the request's `seq`, so replies cannot be swapped.

**In use:** rolling hash, microBRICS2 and BRICS2, under the 128 KB session ROM, in both directions, for every
command: login, data, files, everything.

### 6. Logging in (travels inside step 5)

- **Picture login** (`KEYLOGIN` on): the member's signature is sent with `keylogin`, sealed like any other request.
  The pictures never leave the browser.
  - In the browser, the saved login is kept as `rolling hash + microBRICS2 under picture 1 + BRICS2 under picture 2`.
  - On the server, the key store keeps the signature encoded against itself (BRICS2 with its rolling hash inside),
    never the signature.
- **Password login** (where the site still allows it): the `login` command, sealed like any other request.

The picture and key-store encodings are separate from the connection. They use the same codecs with different keys.

**How each member connected is recorded** (5 December 2026). When a login is granted the server writes two facts on
the account (`connected`, with the date and time) and on the device key it issues:

| Fact | Values |
|---|---|
| `connection` | `dh` - the request came in over the sealed connection, its keys exchanged; `plain` - it did not |
| `provedby` | `keys` - the pictures' signature; `password`; `token` - a login passed on by a related site |

The Forum shows it to keepers only, as two columns of the Members list: **Connected by** ("DH, keys",
"No DH, password") and **Last connected**. Members are sent neither.

### 7. When something goes wrong

- A request the server cannot open (unknown or expired session, damaged bytes, a repeated `seq`) is answered in the
  clear with an error and "reset". The page drops its session, goes back to step 2, and sends the request once more.
- With `JSCONNECTREQUIRED` on, any plain command except `jsconnect` gets the same answer.
- A session is served for `ttl` seconds (a day as shipped). Expired session files are removed at a later handshake.

### 8. What the rolling hash covers, and the four closing bytes (changed 6 December 2026)

The rolling hash is the nuget's `ZRollingHash`, reverse form, and the PHP and JavaScript copy it exactly. It was not
changed. What changed is the framing a hashed step puts round its payload before encoding.

- **What the hash does.** Each of its four passes starts from the last byte of its stride and XORs that byte back
  out at the end. So it does not count the last byte of each stride: the last four bytes of whatever it is given.
- **What that meant.** With the framing `[hash] + payload`, the payload's own last four bytes were the uncounted ones.
  A change that landed there was not seen. Measured with the nuget's own code before the change: with microBRICS2
  alone, changing the 17th byte from the end was accepted 936 times in 1,000 with the message altered; with both
  layers, one byte changed at a random place was accepted with the message altered 619 times in 20,000.
- **The owner's fix.** Give the hash four bytes to lose. The framing is now
  `[hash 4] + payload + [4 closing bytes]`, the hash taken over payload + closing bytes. Every byte of the payload is
  counted. It is done in the hash step, before any encoding, so the encoders know nothing of it; the decoder knows
  to expect it from the step's `INTEGRITY`, as it always has.
- **The closing bytes are a copy of the hash.** The hash cannot see them, so the decoder checks them directly. A
  change to them is refused, and data framed the old way is refused too, not handed back four bytes short.
- **Measured after the change,** same tests: accepted with the message altered, 0 in 1,000 and 0 in 20,000. Every
  single-byte change to a framed payload, tried one byte at a time, is refused.
- **What it still is.** An XOR per stride, which is 32 parity bits: one for each bit position in each of the four
  strides. A set of changes is missed only when every one of the 32 sees an even number of flips. One tampered
  address always changes the data it carries and is always refused. Two that land in the same stride can cancel by
  chance: about 1 time in 256 where an address carries a whole byte (BRICS, BRICS2), and about 1 time in 34 where it
  carries a nibble (microBRICS, microBRICS2, and so the two layers together). Nobody without the ROM can arrange it -
  a change decodes to whatever the new address holds. `ROLLINGHASH+CRC32` is there for anyone who wants the second
  check.
- **The figure "1 in 4,294,967,296"** is the number of values four bytes can hold. It is the ceiling for any 32-bit
  check and holds for unrelated data, or a tamper that disturbs all four strides at random. It is not the rate for a
  small tamper, which is set by the one stride it lands in.
- **What it costs.** Four more bytes inside every hashed step.
- **What it breaks.** Anything stored under a hashed step before 6 December 2026: the server's key store records and
  the logins browsers kept. Those members register again. Saturn's built-in schemes carry no hash and are unaffected.

### 9. Decodes never refuse (changed 6 December 2026)

A decode always hands back bytes. That is a property of ZOSCII, and the BRICS-family decoders here broke it: they
returned nothing when a number they read did not suit them. They no longer do.

- **What the decoders were doing.** Two checks gave up: a block whose size asked for more bytes than were left, and
  a position header that read above 100. On a small ROM a third did: an address past the end of the ROM. Measured
  before the change, with every refusal logged - a 300,000-byte message under both layers, 300 single-byte edits for
  each kind of byte in the file:
  - a block size address in the outer layer: refused 299 times in 300;
  - a block size address in the inner layer: 223 in 300 (54 more decoded to another length);
  - a block offset address in the outer layer: 203 in 300, because the block it garbles holds inner size addresses;
  - the bytes carrying a position or the prefix and suffix lengths: most of the time;
  - a data address, prefix or suffix noise, the last block's unused "next" values: never.
  About 1.5% of single-byte edits at random places were refused by a decoder.
- **Why that was wrong.** "The encoder only writes 0 to 100" and "the sizes add up exactly" are facts about one
  encoder, not rules a decoder may lean on. A decoder that refuses is judging its input - and telling whoever is
  guessing that a guess was out of range. The decoder's work is to decode. Whether the bytes are right is the
  hash's work.
- **What a decoder does now**, in the nuget, PHP and JavaScript alike:
  - a position is used as it is read. 0 to 100 is the range an encoder draws from; a value above 100 gives an offset
    past the end of the key file, and that goes round it like any other read;
  - an address past the end of the ROM goes round the ROM;
  - a block takes the bytes its size says. When the size says more than is left before the suffix, it takes what is
    there, and the walk ends. In an untouched file that is how the walk always ended: after the last block nothing
    is left, so the unused "next" size never fits;
  - an input too short for its headers decodes to nothing.
- **Measured after the change,** 4,000 single-byte edits at random places, both layers:
  - no hash step: nothing handed back 0 times. One byte of the message wrong 3,635, message unchanged 239, more
    than one byte wrong 56, another length 70;
  - with the rolling hash step: refused by the hash 3,726, message unchanged 274, accepted with the message altered 0.
- **The three implementations agree.** 2,400 damaged inputs - changed, cut short, lengthened, pure noise, the wrong key
  file, across BRICS, microBRICS, BRICS2, microBRICS2 and both pairs - decode to the same bytes in C#, PHP and
  JavaScript, and none is refused.
- **What it changes for a scheme.** Nothing where there is a hash step: a changed input or a wrong key was refused
  before and is refused now, by the hash every time where the decoder used to do it some of the time. Everything
  jsconnect, the key login, the key store and the MQ lock use has a hash step. A scheme with no hash step now gets
  other bytes where it used to get nothing, and cannot tell a wrong key by that.
- **Every ZOSCII decoder, not only the BRICS family.** UNSIGNAL, microUNSIGNAL and microZOSCII in the nuget
  returned nothing for a header address past a small ROM, for prefix and suffix lengths longer than the input, and
  for an odd number of address bytes. They follow the same rules now: an address goes round the ROM, such an input
  decodes to nothing, a last odd byte is left. Plain ZOSCII's in-memory decode already folded an address past the
  ROM. Its two file forms (`ZOSCII.cs`, a class file shared with the CyborgUnicorn.ZOSCII nuget and not to change)
  still return nothing for an address past the ROM or a last odd byte.

## At a glance

| Moment | On the wire | Key in use |
|---|---|---|
| Stub page and connect scripts | plain | none |
| Handshake values | plain hex (public values only) | none; each side's private values stay put |
| Session ROM delivery | rolling hash + microBRICS2, base64 | the micro ROM from the handshake: the four secrets interleaved, 1024 bytes (2048 nibbles) |
| Page files, `SEALED` | rolling hash + microBRICS2 + BRICS2, base64 | the 128 KB session ROM |
| Page files, `PLAIN` or `STATIC` | plain | none |
| Every command and reply | rolling hash + microBRICS2 + BRICS2, base64 | the 128 KB session ROM: up to 32 KB of it at one position for microBRICS2, all of it at another for BRICS2 |
| The browser's saved login | rolling hash + microBRICS2 + BRICS2 | the member's two pictures: up to 32 KB of picture 1, 128 KB of picture 2 |
| The server's key store | the signature encoded against itself with BRICS2, rolling hash inside | the signature; the server never keeps it |

## What it costs (measured 5 December 2026, minified, bundled, sealed assets)

- Page load to the login gate: about 7 seconds with the connection on, 0.1 seconds with it off.
- A sealed message is about 7 times its plain size on the wire (two encodings, then base64 and the JSON wrapper).
  Before base64 it is about 4.1 times: a 20 KB request is 82,978 sealed bytes (6 December, microBRICS2 version 4).
- The time after login is the server's: PHP encodes about 80 KB of plain data a second. The browser's share is
  hundredths of a second per request.
- Opening a window fetches that window's script each time, sealed each time. That, not the data, is most of what is
  sent when a window opens.

## The ZOSCII MQ: access settings (built 5 December 2026, MQ v20261205)

These are in the MQ's `inc-constants.php`, all off as shipped, and they apply to an MQ instance as a whole - a queue
with a random name cannot be set up ahead of time. Nothing in the shell or the forum uses the MQ yet.

| Setting | What it does |
|---|---|
| `FETCH_ONCE`, `$arrFetchOnceQueues` | a fetch removes the message it hands over; of two callers at the same moment only one gets it |
| `LOCK_PUBLISH`, `LOCK_ROM_MICRO`, `LOCK_ROM_BRICS` | publish and store are accepted only as a request sealed with two key files: rolling hash + microBRICS2 under the first, BRICS2 under the second. The MQ opens it and queues what it carried, plain or already encoded |
| `LOCK_WINDOW` and the nonce inside the sealed request | a sealed request is good for 120 seconds and once only, so a recorded one cannot be sent again. The sender's clock and the MQ's must agree to within the window |
| `LOCK_INTEGRITY` | `ROLLINGHASH` (as shipped) or `ROLLINGHASH+CRC32` |
| `$arrLockPublishAddresses` | only these addresses may publish or store |
| `$arrAddressWhitelist`, `$arrAddressBlacklist` | which addresses may call the instance at all; the blacklist always refuses |
| `ALLOW_ORIGIN` | lets a page from another site call the MQ from the browser |
| `QUEUE_EMPTY_EXPIRY` | the cleanup job removes queue folders left empty |

- **The lock is on the act of publishing.** It proves who published and protects the request on its way to the MQ.
  What a fetcher can read is a separate matter, settled by what was put inside.
- **The sealed request's JSON always ends `"z":"end"`**, checked as text. It was put there on 5 December to stand in
  for the four bytes the rolling hash did not count; the framing counts them itself now (section 8), and this stays
  as a second, plain check.
- **A locked instance takes no publish from members.** They do not hold the key files.
- **The key files belong outside the web folder**, where they cannot be fetched by address.
- **Addresses** are single ones or ranges, IPv4 and IPv6. The address is the one the web server saw; forwarded-for
  headers are not trusted.

## Decided in discussion, NOT built yet

None of this exists in code. It is here so the record of what was agreed is in one place.

- **Three kinds of site.** *Open*: no lockdown, nothing sealed, with or without the exchange - this is what exists.
  *Fortress*: keys handed over in person, no exchange. *Mixture*: the exchange with the forum server, its later parts
  carried through up to three more servers.
- **Up to three extra servers, optional, their list supplied by the main server.** They are ZOSCII MQ instances
  holding one-time queues and nothing readable. The forum server reaches them with curl, locked publish; the page
  reaches them from the browser. When this was agreed the parts were combined by XOR, so that one bad queue server
  could break a handshake but never read one. They are interleaved now (step 2): a queue server that swapped one
  part's values would still break the handshake - the two ends' micro ROMs would differ in that part's share and the
  session ROM would fail its hash - but it would hold that part's quarter of the ROM. To be weighed when this is built.
- **The forum behind queues.** MQ in a DMZ, the forum in the intranet, fetching requests and publishing replies
  itself, so no connection ever opens inward. Suited to a corporate site; about a second per action.
- **Whitelist and blacklist**: sparing use on a public forum (the keepers' own logins), fuller use on a corporate
  one. The MQ has them; the forum does not yet.
- **Fortress cannot be built on the picture login as it is.** The server never holds a member's pictures or
  signature, so with no exchange there is nothing both ends hold to seal a session under. It needs a key the server
  also keeps for each member, or another design. Awaiting the owner's choice.
- **Left out unless asked for:** knocking, random ports, a saved stub page, reducing the exchanges from four to one.

## What it does not do

- It does not prove to the page that the server is the real one. A party that can rewrite the handshake, or the
  page's scripts on the way down, can sit in the middle.
- In a plain browser the server that sends the page is the single point: whoever controls it, or the path to it, can
  change the scripts before any of this runs. Extra servers, queues or checks written in the page do not change that.
  Only something held beforehand does - an installed client, or a page saved on the member's own disk. https on the
  forum's own machine narrows who can be in that position; it is a certificate authority's vouching for a name, not
  proof.
- One exchange on a 2048-bit prime is worth about 112 bits of work to break. Four on the same prime are barely
  harder than one, since most of the work is per prime; what the four give is cover for a poorly drawn private value
  and four times the micro ROM.
- It does not protect the stub page or the connect-stage scripts; they have to be readable.
- `GET` requests (an image fetched by address, for example) cannot be sealed; `ENABLEGET` governs them.
