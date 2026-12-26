# The tablet in flight mode: games, films and music

Researched 2026-12-26. Nothing is tried on the tablet yet. The games part is built (docs/plans/2026-12-25-tablet.md, "In flight mode"). The tablet is a Galaxy Tab A 10.1 2019 (SM-T510, Android 11, 2 GB RAM, microSD slot, Family Link account, "only approved sites").

**The answer**

- **Games: make our own page work offline.** Use a service worker that stores the page. The questions and the results are on the tablet already (section 9). No store and no APK. Chrome checks the approved-sites list on the tablet itself, so an approved page should also open without a network.
- **Films: use a ready-made app, not our page.** Our Jellyfin server is 10.11.7, so it is the official Jellyfin app. Findroid has the better offline switch, but needs server 12.0 since its version 1.2.0. Look at it again when the server is on 12.
- **Always have a plan B for films:** the same files on the SD card, played with VLC.
- **Music from Qobuz: only in Qobuz's own app.** The terms allow offline listening there, for 30 days at a time. The music may not be moved out of the app.
- **Music we own as files: Finamp (through Jellyfin) or VLC.** Music Assistant has no offline playback.
- **Do not build an Android app now.** It gives nothing the ready-made apps lack, and rules for apps from outside the store get stricter worldwide in 2027.
- **Nothing counts as working until it has been started cold, in flight mode, on this tablet.**

How to read the marks: **[doc]** the owner's documentation or terms, **[src]** read in source code at the version named, **[inference]** our own conclusion, **[not found]** looked for, no primary source.
`cr/<path>` means Chromium 159.0.8154.112, the Android stable release on this date: `https://chromium.googlesource.com/chromium/src/+/refs/tags/159.0.8154.112/<path>`.

## 1. A web page that starts offline

- **Installed app or shortcut:**
  - A page needs HTTPS and a manifest with a name, 192 and 512 px icons, `start_url` and a `display` value ([install criteria](https://web.dev/articles/install-criteria)) **[doc]**. That page does not list a service worker as a requirement, and Chrome's own check does not look for one ([installable_evaluator.cc](https://chromium.googlesource.com/chromium/src/+/refs/tags/159.0.8154.112/components/webapps/browser/installable/installable_evaluator.cc)) **[src]**.
  - Chrome then makes a small Android package, a **WebAPK**, and installs it through Google Play (`cr/chrome/android/java/src/org/chromium/chrome/browser/webapps/WebApkInstaller.java`) **[src]**.
  - A plain shortcut "always open[s] in a browser tab" (`cr/components/webapps/browser/android/add_to_homescreen_mediator.cc` L107) **[src]**. Our page is a WebAPK: the package `org.chromium.webapk.*` was seen on the tablet on 2026-12-25.
  - The WebAPK keeps its data in Chrome's profile. If Chrome's data is cleared, the page's data goes too ([WebAPKs](https://web.dev/articles/webapks)) **[doc]**.
- **Family Link, with no network:**
  - Allowed and blocked sites are matched on the tablet. An explicit "allowed" gives its answer at once. Only sites that fall under the default "allow" go to Google's online check (`cr/components/supervised_user/core/browser/family_link_url_filter.cc` L383-409 and L486-517) **[src]**.
  - The list is kept in a file in the Chrome profile (`cr/…/family_link_settings_service.cc` L112-123) **[src]**.
  - So an approved page should open in flight mode **[inference]**. Google's [help page](https://support.google.com/families/answer/7087030) says nothing about offline or about installing web apps.
  - Chrome cancels prerendering for supervised users (`cr/chrome/browser/supervised_user/classify_url_navigation_throttle.cc` L96) **[src]**. Do not build on it.
  - I found no check for supervised accounts in Chrome's web-app install code **[src]**. Whether Google Play asks a parent for a WebAPK is **[not found]**.
- **Good practice [inference, from the above]:**
  - The build writes a list of its own files. The service worker stores all of them under one version, and changes version only when every file is in.
  - Give the worker only the tablet page's path as its scope, so it cannot touch other pages on the server.
  - Keep results on the tablet and send them the next time the server answers (in place, section 9).
  - Bedtime must be worked out from the tablet's clock, with the last hours the server gave.
  - Show a parent line, "Ready for the trip", that really looks up every file, with the date.

## 2. Big files in the browser

- **How much:** one site may use up to 60 % of the disk ([web.dev](https://web.dev/articles/storage-for-the-web)) **[doc]**. Chrome gives nothing more when free space is under 10 % or 2 GB, whichever is less (`cr/storage/browser/quota/quota_settings.cc` L70-141) **[src]**.
  - The 2 GB model was sold with [32 GB of storage](https://www.samsung.com/ie/business/tablets/galaxy-tab-a/galaxy-taba-t510-sm-t510nzkdbtu/), and Android uses part of it. A handful of films fills it.
- **Will Chrome delete it?** Ordinary data can be removed when the disk is full, oldest-used site first. With `navigator.storage.persist()` granted, only the user can remove it ([web.dev](https://web.dev/articles/storage-for-the-web)) **[doc]**.
  - Chrome never asks. It says yes if a WebAPK is installed for the domain, or if the site is among the ten most important ones by use, bookmark or notifications (`cr/chrome/browser/storage/persistent_storage_permission_context.cc` L119 on) **[src]**. Call it from the page and show the answer to the parent.
  - "Clear browsing data" with site data, or clearing Chrome in Android Settings, still deletes everything **[doc]**.
- **Which store for 0.5-2 GB files:** the private file system (OPFS).
  - `createWritable()` normally writes to a temporary file that only counts after `close()` ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/FileSystemFileHandle/createWritable), 2025-07-04) **[doc]**. A break at 90 % loses it all. In-place writing exists only in a worker ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system)) **[doc]**. Use that if a download must resume.
  - Play it with `URL.createObjectURL(await handle.getFile())`. Chrome answers single Range requests on such addresses, so seeking should work (`cr/storage/browser/blob/blob_url_loader.cc` L130-166) **[src]**. The file is read from disk, not loaded into memory **[inference]**.
  - The Cache API needs extra code for Range ([Workbox](https://developer.chrome.com/docs/workbox/serving-cached-audio-and-video)) **[doc]**. It is right for the games' small files, not for films.
- **SD card: no.** Chrome's manifest has no `installLocation` **[src]**, and such apps stay on internal storage ([Android](https://developer.android.com/guide/topics/data/install-location)) **[doc]**. Even apps that can move keep their private data inside.

## 3. Downloading from the browser

- **Background Fetch** works in Chrome for Android since version 74, not in Firefox, Safari or WebView ([compat data](https://github.com/mdn/browser-compat-data/blob/main/api/BackgroundFetchManager.json)) **[doc]**.
  - It goes on when the page is closed, and waits when the network is gone. The result must be copied into storage at the end. It is a draft, not on the standards track ([Chrome](https://developer.chrome.com/blog/background-fetch)) **[doc]**. The copy may briefly need double space **[inference]**.
- **Wake lock** keeps the screen on, but is dropped when the page is hidden, and can be refused on low battery ([Chrome](https://developer.chrome.com/docs/capabilities/web-apis/wake-lock)) **[doc]**.
- **Resume:** ask for `Range: bytes=<size so far>-`. Jellyfin's file endpoint supports it (see `22-jellyfin-music-videos.md`).

## 4. Sound from a web page with the screen off

- Chrome on Android freezes a hidden, silent page after one minute. A page that plays sound is not frozen, and counts as playing for 30 seconds after the sound stops (`cr/third_party/blink/renderer/platform/scheduler/main_thread/page_scheduler_impl.cc` L55 and L791, header L162) **[src]**.
- So the next track must start at once. With files on the tablet that is easy **[inference]**.
- [Media Session](https://web.dev/articles/media-session) gives title, cover and buttons on the lock screen. A button shows only if the page handles it, and sounds under 5 seconds get no notification **[doc]**.
- What Samsung's battery saving does to Chrome here is **[not found]**. It must be tried.

## 5. Our own Android app, or a wrapper

| Kind | What it gives | What it does not |
|---|---|---|
| Trusted Web Activity | An APK that shows our page in Chrome ([Android](https://developer.android.com/develop/ui/views/layout/webapps/trusted-web-activities)) | Same Chrome storage, so nothing gained over the WebAPK |
| Capacitor 9 | Our page in a WebView, with native plugins. Needs Android 8 ([docs](https://capacitorjs.com/docs/android)) | No Background Fetch. We keep up with every new version |
| Kotlin with Media3 | Real background downloads and offline playback, in a folder we choose ([docs](https://developer.android.com/media/media3/exoplayer/downloading-media)) | A new code base for one tablet |

- **Apps from outside the store on a Family Link tablet:** forum posts describe a switch, "Apps from unknown sources", per device in the Family Link app. I found no Google help article on it **[not found]**. Play Protect may ask to scan such an app, and may stop unverified ones that want sensitive permissions ([Google](https://support.google.com/googleplay/answer/2812853)) **[doc]**.
- **Developer verification** ([guide](https://developer.android.com/developer-verification/guides), [FAQ](https://developer.android.com/developer-verification/guides/faq)) **[doc]**:
  - Since 2026-09-30 it applies in Brazil, Indonesia, Singapore and Thailand, and only to installs from the listed app stores. Direct installs are not affected yet.
  - "Globally for all apps on certified Android devices in 2027", on Android 8 and newer. No date for Norway **[not found]**.
  - After that there are three ways: a free account for up to 50 devices without government ID ([limited distribution](https://developer.android.com/developer-verification/guides/limited-distribution)), installing by cable with ADB, or a one-time "advanced flow" with a day's wait.
  - Children's accounts are not mentioned on any of these pages.
- Updates must be signed with the same key ([Android](https://developer.android.com/studio/publish/app-signing)), so the key has to be kept safe for years.
- **Chrome itself** needs Android 10 at version 159 (`cr/build/config/android/config.gni`) **[src]**. Android 11 is next in line. When it is dropped is **[not found]**.

## 6. Films: ready-made apps for Jellyfin

Google Play data read 2026-12-26 for Norway. All five are free and rated PEGI 3 there.

| App | Latest | Needs | Licence | Downloads | SD card | Offline start |
|---|---|---|---|---|---|---|
| [Findroid](https://github.com/jarnedemeulemeester/findroid) | 1.2.1, 2026-11-29 | Android 10, server 12.0 | GPL-3.0 | Original file | Yes, asks where | Switch in settings, then only downloads show |
| [Jellyfin](https://github.com/jellyfin/jellyfin-android) (official) | 2.7.3, 2026-09-14 | Android 5, server 10.10 | GPL-2.0 | Original file, resumes | Any folder you pick | Error page after 10 s, then "View downloads" |
| [Streamyfin](https://github.com/streamyfin/streamyfin) | 0.55.2, 2026-10-16 (0.55.1 in Play) | Android 8, server 10.10 | MPL-2.0 | Original or converted | No, app's own storage | Notices by itself |
| [Fladder](https://github.com/DonutWare/Fladder) | 0.12.1, 2026-11-20 (0.12.0 in Play) | Android 7 | GPL-3.0 | Original or converted | No, app's own storage | README says offline playback, not checked further |
| [VLC](https://www.videolan.org/vlc/download-android.html) (plain player) | 3.7.0 | Android 4.2 | GPL-2.0 | None, copy files yourself | Yes, not tried here | Always |

- **Findroid:**
  - It offers the SD card through Android's own app folders (`DownloaderImpl.kt` L69 at `v1.2.1`) **[src]**. Those files are deleted if the app is removed ([Android](https://developer.android.com/reference/android/content/Context)) **[doc]**.
  - Without the offline switch a downloaded film loads forever when there is no network. The answer in the issue is to turn the switch on ([#1310](https://github.com/jarnedemeulemeester/findroid/issues/1310)).
  - A download that failed on a full disk can look finished after "retry" and not play ([#1251](https://github.com/jarnedemeulemeester/findroid/issues/1251), open). Delete it and start again.
  - The README says "early stages so expect bugs".
- **The official app:** 2.7 rebuilt downloads, and films play in its own player. Better offline support is announced, not finished ([blog](https://jellyfin.org/posts/android-v2.7)) **[doc]**. Android 11 does not let an app pick the root of the card, so make a folder first ([Android](https://developer.android.com/about/versions/11/privacy/storage)) **[doc]**.
- **VLC** has a safe mode: with a PIN set, files cannot be deleted without it ([source strings](https://github.com/videolan/vlc-android/blob/master/application/resources/src/main/res/values/strings.xml)) **[src]**.
- **A short list for the child:** make a separate Jellyfin user.
  - Turn off "access to all libraries", or set "Allow items with tags" to one tag, such as `trip`, and tag the films ([docs](https://jellyfin.org/docs/general/server/users/adding-managing-users)) **[doc]**. A rating limit and an access schedule sit on the same page.
  - The official app downloads through an endpoint that needs the user's download permission (`LibraryController.cs` L669 at `v12.4`) **[src]**. Findroid uses the ordinary stream address, so that permission probably does not stop it **[inference]**. Use tags to limit, not the download switch.
  - In flight mode the list is simply what the parent downloaded.
  - The bedtime hours on our server do not reach these apps. Family Link's own time limits must do that job **[inference]**.
- **What the chip can decode:** H.264, HEVC and VP8 both ways, VP9 decoding, up to 4K at 30 frames ([Samsung](https://semiconductor.samsung.com/processor/mobile-processor/exynos-7-series-7904/)) **[doc]**.
  - The tablet's own firmware lists hardware decoders for the same four ([media_codecs.xml](https://github.com/AndroidBlobs/device_samsung_gta3xlwifi/blob/gta3xlwifixx-user-9-PPR1.180610.011-T510XXU2ASJD-release-keys/configs/media/media_codecs.xml), copied from Android 9 firmware by a third party) **[src]**.
  - 10-bit is mentioned in neither. Treat it as not supported.
  - Safest file: H.264, 8-bit, 720p or 1080p, AAC sound, MP4. At 2.5 Mbit/s, 90 minutes is about 1.7 GB.

## 7. Music

- **Qobuz** ([terms, Norway](https://www.qobuz.com/no-en/legal/terms), read 2026-12-26, page undated) **[doc]**:
  - Offline listening is for music imported in Qobuz's own apps. The import is "temporary and encrypted".
  - It lasts 30 days. Then the app must log in again. It ends with the subscription.
  - It "does not allow the imported music to be transferred or burnt onto any media". Getting around the protection is forbidden. So storing Qobuz streams for our own page is out.
  - A single plan is for one listening device at a time. If the speaker and the tablet share an account, they may get in each other's way **[inference]**.
  - Duo adds one person and Family up to five, at the same address. Accounts for children under 16 are made by a parent. The [Family page](https://www.qobuz.com/no-en/music/streaming/offers/household) says 250 kr a month, with a limit on explicit content per user.
  - The web player has no offline mode ([help](https://help.qobuz.com/en/articles/10133-is-it-possible-to-listen-to-music-without-internet-connection), 2025-12-05).
  - SD card: a [2018 note](https://community.qobuz.com/news-en/2018/11/09/qobuz-update-to-android-application) says the Android app can use one. Whether it still can, and which Android it needs, is **[not found]**.
- **Bought from Qobuz:** "playing, transfer and burning of downloaded music files are free and unlimited", for private use (terms, 21.8.3). They can be played in [any player](https://www.qobuz.com/us-en/magazine/story/Qobuz-Vous/How-to-buy-and-download-albums-on180070/) **[doc]**. The words "DRM-free" are not on the pages I read, but this amounts to it **[inference]**.
- **Music Assistant:** the official app's README says "This app is not intended to provide offline playback" ([README](https://github.com/music-assistant/mobile-app)) **[doc]**.
- **[Finamp](https://github.com/finamp-app/finamp)** plays music from Jellyfin: 1.1.0 (2026-12-25; 1.0.2 in Play), Android 7, MPL-2.0. It downloads for offline use, can go offline by itself, and lets you pick a folder **[doc, src]**. If that folder can be on the SD card on Android 11 is not confirmed.
- **Norwegian law** ([åndsverkloven](https://lovdata.no/dokument/NL/lov/2018-06-15-40), last changed 2025-01-01) **[doc]**. This is not legal advice:
  - § 26 allows single copies for private use, if the source is lawful. For music and film you may not have an outsider make the copy.
  - § 99 forbids getting around technical protection. The exception is for playing a lawfully bought work on "relevant avspillingsutstyr".
  - So copying our own open files to the tablet is fine. Copying out of a streaming app is not. Copying a protected disc to a file is not clearly covered **[inference]**.

## 8. Loudness

- Settings → Sounds and vibration → Volume → ⋮ → Media volume limit. It works only for headphones and Bluetooth speakers ([Samsung](https://www.samsung.com/us/support/troubleshooting/TSG10004902/)) **[doc]**. The slider "Custom volume limit" sets the top ([Samsung](https://www.samsung.com/us/support/troubleshoot/TSG10002070/)).
- Older Samsung manuals and forum posts describe a PIN for it. I did not find that in Samsung's current help. Look on the tablet.
- It covers every app. Headphones with their own limit are a good second line **[inference]**.

## 9. What our own side did before

Looked at 2026-12-26, version 0.9.70. The games were run in a browser on a Mac with the made-up server switched off after the page had loaded.

- **All 18 learning games open and draw** with no server. Questions are made in the page, and the pictures are drawn in code. One whole round was played: it was kept, and sent when the server was back.
- **The page itself does not open** without a network. That is the main thing missing.
- The page is two files, 0.53 MB together. It uses the tablet's own fonts.
- **Limits that are too small for a long trip:** the page keeps the last 50 unsent rounds (`UNSENT` in `veggen/api.ts`), and the server takes a round's own day only up to 14 days back (`LATE_DAYS` in `store/practice.ts`).
- **Opened cold without a server** the page would know no name, records, stars, chosen new games or bedtime: it asks for all of them at the start and keeps none.
- The records on the wall are Qobuz streams.

## Suggested implementation

1. **Games, one release.** A service worker with the scope `/nettbrett`, so the kiosks' pages are never touched. The tablet's build writes its list of files. The last answers (name, records with covers, stars, new games, the week's words, bedtime hours) are kept on the tablet and shown until the server answers. Room for 500 rounds and 60 days. With no server the page opens on the games, and the button that plays a record says that the speaker is at home. Bedtime follows the last hours known and the tablet's clock. A line for the parent says when everything is stored.
2. **Films, no code.** A Jellyfin user for the child who sees only films with one tag. The official app on the tablet, with its downloads in a folder on a memory card. VLC plays the same files if the app fails.
3. **Music.** The child has a seat on the plan, but does not know Qobuz's app. Two ways to keep our covers in front of it: a button on a record that opens it in Qobuz's app (`open.qobuz.com` names the app in its [assetlinks.json](https://open.qobuz.com/.well-known/assetlinks.json), read 2026-12-26 **[doc]**; whether that works from our page, and in flight mode, must be tried), or albums bought as files and played by our own page.
4. **Later, only if 1 has worked on a real trip:** albums owned as files, played in our page behind their own covers.

## Comparison

| Route | Flight mode | Effort | Upkeep | Risk of losing files | For a child | Verdict |
|---|---|---|---|---|---|---|
| **A** Service worker on our page | Yes, once stored | Small to medium | Low, same build | Low, and easy to fetch again | Same icon as today | **Do this** |
| A Wrapped in an APK | Yes | Medium | High: key, 2027 rules | Low | Same | No |
| **B** Findroid | Yes, with the switch on | Small | Low, Play updates it | Low; gone if the app is removed | Good: posters, only the chosen films | When our server is on 12 |
| B Official Jellyfin app | Yes, by "View downloads" | Small | Low | Low, files in a normal folder | Fair: an error page comes first | **Do this** (server 10.11.7) |
| B SD card and VLC | Yes, always | Small, by hand | None | Lowest | Fair: a plain file list | **Plan B, always bring it** |
| B In our own page | Probably | Large | Medium | Medium: Chrome's storage, no SD card | Best | Not now |
| B Own Kotlin app | Yes | Large | High | Low | Best | No |
| **C** Qobuz app | Yes, 30 days | Small | Go online before each trip | Medium: ends with the plan | Fair: the whole catalogue when online | **For Qobuz music** |
| C Finamp | Yes | Small | Low | Low | Good, only our own music | **For music we own** |
| C Files and VLC | Yes, always | Small | None | Lowest | Fair | Good enough for a few albums |
| C Own files in our page | Probably | Medium | Medium | Medium | Best: her covers | Later, if A works well |

## Try on the real tablet first

1. **Games:** open the page once online, turn on flight mode, restart the tablet, start from the icon. Try again after a night, and after an update of the page. Read what `persist()` answers.
2. **Family Link:** the same, with the approved list on and no network since the restart. This is the claim we only know from source code.
3. **Films:** one short film to the SD card in the official app. Flight mode, restart, play, jump in the film, look at battery and heat. Play the same file in VLC. Then a full-length one.
4. **Music:** screen off for a whole album with headphones. For Qobuz, check that its app installs on the child's account, and where it stores music.
5. **Loudness:** set the limit, then try every app with the headphones she will use.

## What would change this

- Family Link stops the page offline → the games need an APK with its own WebView (Capacitor). A Trusted Web Activity would not help, because it runs in the same Chrome.
- The server moves to 12.0 → Findroid instead of the official app.
- No SD card is wanted → Streamyfin with converted, smaller files becomes interesting.
- No free Qobuz seat for the child → buy a few albums as files, and use Finamp or VLC.
- She finds three apps confusing → first her own albums in our page, then maybe films. Not before the games have worked offline on a real trip.
- The official app fails twice in testing → VLC and the card become the main way.
