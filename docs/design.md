# Design: Image Showcase catalogue

Status: IMPLEMENTED in version 0.1.0 with the decisions below (all proposals in section 9 were accepted as written, except that the optional extras of proposal 4 and 5 that were not marked as recommended are not built). Verified only against the Foundry V14 type definitions and in a headless browser, never in a running Foundry.

## 1. Goal

A Journal page that holds a catalogue of media (images, GIFs, videos, YouTube links) shown as a square grid. A page Owner clicks an item and it appears as a full-screen overlay for every connected user, with fades and an optional sound.

## 2. Confirmed decisions

| Topic | Decision |
| --- | --- |
| Architecture | New Journal page type holding the catalogue, plus a thin Journal sheet named "FoundryVTT Image Showcase" that looks like the regular one. |
| Background dim | Default 80% dark (black at 80% opacity), covering the whole screen for every show type. |
| Presenter disconnects | The item stays for everyone until the presenter returns and closes it, or a GM force-closes it. Timed items still end by their own clock. The presenter sees it again on reconnect. |
| Second item while one is showing | Replace. Only one item is active at a time. The new one fades in over the old one, and the old one's sound fades out. |
| Fade, Show Duration, Infinite | Set per item. Module Settings (world scope) supply the defaults for new items: 1000 ms fade, 4000 ms duration. |
| Permissions | Anyone with Owner permission on the page can add, edit and show. Observers see the grid and clicking does nothing. File upload and browse still follow Foundry's own file permissions. |
| Video duration | The video plays once, then fades out. Show Duration and Infinite are hidden for videos. A click or key press still skips to the fade-out. |
| Video audio | The video's own audio only. Sound Bite is disabled for videos and YouTube. |

## 3. Media types

- Images and animated GIF, WebP, APNG: shown as images. Sound Bite is available.
- Video files (webm, mp4, m4v, ogv): shown in a video element. The grid tile shows the first frame with a small play badge.
- YouTube links: shown in a YouTube embed on the privacy-enhanced domain. 16:9 frame, so Fill Type is limited to Best Fit and Cover. Some videos disallow embedding. The overlay detects the end of the video through the YouTube player API.
- A world setting can disable YouTube links, because players' browsers load third-party content when one is shown.

## 4. Grid and controls

- Square tiles of fixed pixel size. Columns equal sheet width divided by tile size, rows are unlimited. The default tile size gives 4 columns at the default sheet width. Resizing the sheet changes the column count, not the tile size.
- Preview crop: Cover (the image is cropped to the square).
- Name stripe at the bottom of each tile: full tile width, one fifth of the tile height, text cut with "..." when too long. Always visible.
- Buttons on top of each catalogue page:
  - "+ New": opens the file picker, or accepts a YouTube link. The new item goes to the end and the settings dialog opens. Cancelling the dialog discards the item.
  - "Edit": toggles edit mode and becomes "Done". In edit mode tiles shake, each gets a medium "-" delete button at the top right, and double-clicking a tile opens its settings. Clicking a tile does not show it in edit mode.
- Deleting removes the catalogue entry only. The file stays on disk, because modules cannot delete files.
- Default name is "Picture N", where N is a per-catalogue counter that is never reused.

## 5. Item settings dialog

Shown after "+ New" and on double-click in edit mode.

| Setting | Default | Notes |
| --- | --- | --- |
| Name | Picture N | |
| Show type | Fullscreen | Fullscreen 100%, Large 75%, Half 50%, Small 25%, Original size (native pixels, capped to the screen). Always centered. |
| Fill type | Best Fit | Fullscreen only. Best Fit, Cover (crop), Stretch, Original size. |
| Fade | 1000 ms | Same duration for fade in and out. Also fades the sound. |
| Show Duration | 4000 ms | Disabled while Infinite is on. Fade time is added before and after it. Hidden for video. |
| Infinite | On | Shown as the infinity sign next to Show Duration. Hidden for video. |
| Background color | Black | |
| Background opacity | 80% | |
| Sound Bite | None | Pick a sound from any playlist visible to the user. Disabled for video and YouTube. |

Proposed additions, in the proposal list in section 9.

## 6. Presentation behavior

- Clicking an item (Owners, not in edit mode) starts a presentation for all users.
- Infinite: the item stays until the presenter clicks or presses a key. Timed: Fade in, Show Duration, Fade out. Clicking or pressing a key while timed skips straight to the fade-out.
- Viewers who are not the presenter can click or press a key to dismiss it for themselves only. While the presentation is still active for others, they get a glowing button at the bottom-left labeled "Picture" that brings it back from the beginning, with fade and sound.
- The presenter clicking or pressing a key closes it for everyone. A GM can force-close any presentation.
- Users joining or reloading while a presentation is active get the fade-in and sound start as if it had just been shown to them.
- Replacement: showing a new item replaces the active one.

## 7. Technical approach

- Catalogue page type: a Journal page subtype provided by the module, holding an array of item records and the serial counter.
- Presentation state: stored as a record on the presenting user's own User flags (reference to the item plus a full copy of what viewers need: media path, settings, sound path, start time on the server clock). Every client reacts to User updates. This persists across reconnects and needs no GM online. Players without access to the Journal cannot read the page, so the record must carry everything inline. Because of that, a malicious client could show any media path to everyone, which is acceptable for a trusted table.
- Latest start time wins when several records exist, and clients clear their own stale records.
- Sound: the file path is stored with the item (plus the playlist and sound names for display), so players who cannot see the playlist can still hear it.
- The overlay is a plain element added above all other UI, not an application window, so it has no header.

### Verification status

1. Registering a custom JournalEntryPage subtype in V14: `documentTypes` in the manifest, the data model registration, the sheet registration and the type name localization.
2. That a non-GM user can write flags on their own User document.
3. A server-synchronized clock (`game.time.serverTime`) for aligning start times across clients.
4. The V14 file picker API, with image and video filters.
5. The audio API and volume channels for fading a sound.
6. Loading the YouTube player API from a module, and any browser or Foundry restrictions.
7. The `styles` manifest field format (see `foundry-v14-notes.md`).

Items 1, 3, 4, 5 and 7 were checked against the V14 type definitions (see `foundry-v14-notes.md`). Items 2 and 6 and the behavior of the whole module inside a running Foundry are still unverified: a non-GM user writing flags on their own User document, and YouTube loading and autoplay in Foundry's browser context. Test these first.

## 8. Module settings

Requested:

- World: default Fade (ms), default 1000.
- World: default Show Duration (ms), default 4000.

Recommended:

- World: defaults for the other new-item fields (show type, fill type, background color and opacity, infinite).
- World: allow YouTube links, default on.
- World: allow viewers to dismiss a picture for themselves, default on.
- Client: grid tile size.
- Client: name stripe always visible or on hover only.
- Client: picture sound volume and a mute switch.
- Client: reduce motion (no shaking tiles and no glowing button; the fade times are the user's own artistic choice and stay as configured).
- Client: confirm before deleting an item, default on.
- Client: debug logging (already present).

## 9. Proposals awaiting your answer

Each has my proposed default. Reply with changes only.

1. Late joiners and timed items: the fade-in and sound start for them, but the end time stays synchronized with everyone else. If the show has already ended, they see nothing. Infinite items and videos start from the beginning.
2. What dismisses a picture: any mouse click or key press, except modifier keys alone and keys typed into a text field (so typing in chat does not close it).
3. Sound Bite: loops while the picture is shown, with a per-item volume. The sound follows Foundry's interface volume channel, to be confirmed.
4. Extra item settings: per-item sound volume and loop toggle (recommended), on-screen caption showing the name, blurred-image background option, and an audience selector (everyone or chosen players).
5. Extra catalogue features: drag to reorder in edit mode (recommended), and a private preview for the GM.

## 10. Build phases

1. Page type, grid, "+ New", edit mode, settings dialog, module settings.
2. Presentation engine for images: overlay, fades, sync, reconnect, late join, "Picture" button, force-close.
3. Sound Bite, GIF handling, video files, YouTube.
4. Thin entry sheet, polish, documentation, first release.
