# Release notes for the deploy

The deploy skill in the infra repo reads this file. Each release says what the server needs. Key
names only: never values, hostnames or addresses (use `<docker-host>`).

The newest release goes at the top. A release under "Unreleased" is not tagged yet and must not
be deployed.

## Unreleased (branch `feature/studio-and-sibling`)

- **Tag:** not yet. The image is built by CI on a `v*` tag; set `PLATEBUNKEN_TAG` to it.
- **Schema migration:** yes, store v6 → v7 (profiles, block list). Additive, in one transaction.
  - Before `up -d`: `docker compose exec platebunken pb backup /data/backup-pre-v7.sqlite`, then
    copy the file off the host.
  - Rollback: put the previous tag back in `.env` and run `up -d`. The old image still reads
    a v7 store, so no restore is needed unless data is damaged.
- **`.env` keys:**
  - **Check, don't change:** `PROFILE_ID`. The existing child's data is keyed by it, so it must
    keep its current value. If it is unset, the code default applies; keep it unset.
  - **Add:** `LISTENBRAINZ_TOKEN__<PROFILE ID>`, the second child's ListenBrainz token. The
    profile id is written upper-cased, with `-` as `_`. The value lives in Bitwarden `mgmt`. It must
    not equal `LISTENBRAINZ_TOKEN`; the server refuses a copied token. After the restart, the boot
    log shows `listens  <id>: <speaker>, ListenBrainz on`.
- **Compose changes:** none.
- **Secret mapping (Bitwarden `mgmt` → host `.env`):**
  - `LISTENBRAINZ_TOKEN__<PROFILE ID>` → `LISTENBRAINZ_TOKEN__<PROFILE ID>` (same name). Profile id
    `<profile id>`. The id is not secret; the account behind the token is never named here.
- **After deploy:**
  - Create the second profile inside the container:
    `pb profile <profile id> --label <label> --gate open-with-review --text --search`
  - Assign its speaker. It must differ from the first profile's speaker.
- **Kiosk (Ansible, run from this repo, separate from the server deploy):** nothing required.
  The new switches `audio_stack` (default `alsa`) and `kiosk_studio` (default `false`) change
  nothing until the parent turns them on.
