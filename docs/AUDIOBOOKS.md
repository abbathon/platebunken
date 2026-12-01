# Audiobooks: Audiobookshelf behind Music Assistant

Audiobooks (and podcasts) reach the speakers the same way the records do: through Music
Assistant. MA's own Jellyfin provider has no audiobooks, so the books live in
**Audiobookshelf** (ABS), and MA reads them through its Audiobookshelf provider. ABS keeps
where she is in each book; MA syncs that position both ways.

**No real hostname, address, password or key appears in this file.** Credentials go in
Bitwarden (mgmt), never in git.

Every step below is taken from the vendors' docs, read on 2026-11-30 (sources at the end).
Where the docs did not say, this file says so instead of guessing.

---

## 1. Run ABS on the Docker host (infra)

The Docker host is infra's. This section is a request to them, not something to run by hand.

From the ABS Docker docs:

```yaml
services:
  audiobookshelf:
    image: ghcr.io/advplyr/audiobookshelf:2.38.0   # newest stable on 2026-12-01; ≥ 2.26.0
    ports:
      - 13378:80            # change only the left side
    volumes:
      - <config>:/config        # SQLite database: LOCAL disk only, never NFS/SMB/NAS
      - <metadata>:/metadata
      - <audiobooks>:/audiobooks
      - <podcasts>:/podcasts
    environment:
      - TZ=Europe/Oslo
    restart: unless-stopped
```

- **Version:** pin a release tag (`:#.#.#`), not `:latest`, as the rest of the stack does.
  It must be **2.26.0 or newer**: API keys (§3) arrived in 2.26, and MA is tested against
  2.19 and up. Pick the newest stable from the ABS releases page at the time.
- **`/config` must be on local disk** of the host. The docs are explicit: the database breaks
  over network shares.
- Each mount is its own directory; none may sit inside another.
- ABS ignores `PUID`/`PGID`. To run as another user, use compose's `user: 1000:1000`.
- No health check (the docs advise against one; the container has `wget`, not `curl`).
- Upgrade: `docker compose pull && docker compose down && docker compose up -d`.

Back up `/config` like the crate volume: it holds where she is in every book.

## 2. Put the books in the folders

ABS reads **one book per folder**, named so it can tell author, series and title apart:

```
audiobooks/
  Astrid Lindgren/
    Brødrene Løvehjerte/
      01.mp3
      02.mp3
  Thorbjørn Egner/
    Folk og røvere i Kardemomme by/
      book.m4b
  Some Author/
    Some Series/
      1 - First Book/
        ...
```

- `{Author}/{Book}` or `{Author}/{Series}/{Book}`. A number first (`1 - Title`,
  `Vol 1 - Title`) gives the place in the series.
- **Never a loose file in an author folder** (`Author/Book Two.mp3`). ABS then groups books
  wrongly, and fixing it means removing and rescanning — which **resets her progress** in
  those books.
- Disc subfolders (`Disc 1`, `CD 2`) are fine inside a book folder.
- Tags in the files are read (album → title, artist → author, composer → narrator); a cover
  image in the folder wins over an embedded one.
- Matching against online metadata is manual, done by an admin in ABS. Not needed for MA.

Podcasts go in `podcasts/`; ABS can also subscribe and download them itself. (The podcast
library's folder rules were not read for this file.)

## 3. Set up ABS (owner, in the ABS web page)

1. Open `http://<docker-host>:13378`. The first account is the **root** account (admin that
   other admins cannot edit). Store it in Bitwarden. *(The docs read did not describe the
   first-run screen itself.)*
2. Create a **Book** library pointing at `/audiobooks`, and if wanted a **Podcast** library at
   `/podcasts`. *(The exact dialog and when ABS rescans were not in the docs read; if a book
   does not show up, run a scan on the library.)*
3. Make a user for Music Assistant: Settings → Users, type **User** (not Guest: MA does not
   support Guest). By default a user sees all non-explicit content in every library; it can
   be limited by library and tags in the same screen.
4. Make an API key for that user: **Settings → Users → API Keys → Create API Key**. Name it
   (e.g. `music-assistant`), choose the user from step 3, no expiry. **It is shown once.**
   Store it in Bitwarden (mgmt) straight away.

## 4. Add the provider in Music Assistant (owner)

In MA's settings, add the **Audiobookshelf** music provider. Its fields:

- **Server:** `http://<docker-host>:13378/`
- **Token:** the API key from §3.4. On ABS 2.26+, use an API key, not one of the old
  per-user tokens. (Username + password also works, but the key is the one to revoke if
  needed.)
- Verify SSL: leave as is (plain HTTP on the LAN does not use it).

Then, per the MA docs:

- Audiobooks, podcasts and ABS playlists appear in MA, browsable by author, series, narrator.
- **Progress syncs both ways**, read from ABS just before a book plays. Listening in the ABS
  app and then on her speaker picks up where she left off.
- New and removed books in ABS show up in MA straight away while MA is running; after MA was
  down, or after adding a whole library, run a sync on the provider.
- Known: books made of many files show as "PCM" in MA. Harmless.
- Playlists can only be edited from MA if ABS has exactly one book and one podcast library.

## 5. On her wall

Platebunken already has an audiobook shelf (`src/server/listenShelves.ts`): once a book is in
MA, add it in /admin → her kiosk → Oppsett → Hyllene hennes → Lydbøker (or
`pb profile <id> --shelf audiobook add <uri>`). Her wall shows it with its cover, author and how
far she has listened (MA's resume position), under "Lydbøker".

To check with the first real book: that MA resumes it where she left off on her speaker, and
how chapters behave (the MA docs say nothing about chapters reaching a player).

---

Sources (read 2026-11-30):

- https://www.audiobookshelf.org/docs/documentation/install/docker
- https://www.audiobookshelf.org/docs/documentation/libraries/book-library/directory-structure
- https://www.audiobookshelf.org/docs/documentation/libraries/common-content/overview
- https://www.audiobookshelf.org/docs/documentation/server-management/user-management
- https://www.audiobookshelf.org/guides/api-keys/
- https://www.music-assistant.io/music-providers/audiobookshelf/ (MA docs 2.10.14)
