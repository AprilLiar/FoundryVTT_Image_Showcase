# FoundryVTT Image Showcase

A system-agnostic Foundry VTT module that adds an image-focused page type to the core Journals. A page holds a grid of pictures, GIFs, videos and YouTube links. Clicking one shows it full screen to every connected user, with fades and an optional sound.

## Compatibility

- Foundry VTT 14 (minimum 14, verified on 14.371)
- Any game system

## Installation

Install through Foundry's Setup screen (Add-on Modules, Install Module) using this manifest URL:

```
https://github.com/AprilLiar/FoundryVTT_Image_Showcase/releases/latest/download/module.json
```

## Usage

1. Create a Journal entry and add a page. Choose the page type **Image Showcase Catalogue**. (Optionally set the entry's sheet to **FoundryVTT Image Showcase** in the sheet configuration. The page works in the regular Journal sheet too.)
2. Click **+ New**, pick a file (image, GIF, webm, mp4, m4v, ogv) or paste a YouTube link, adjust the settings and save. Cancelling discards the item.
3. Click **Edit** to rearrange and maintain the grid. Tiles shake, a **-** button deletes an item, double-click opens its settings, drag a tile to reorder. Click **Done** to leave edit mode.
4. Outside edit mode, a left click on a tile shows it to everyone. Only users with Owner permission on the page can add, edit or show items. Observers see the grid, and clicking does nothing.

### What the viewers see

- The picture appears as a seamless full-screen overlay with no window or header, fading in over the configured time.
- **Infinite** items stay until the presenter clicks or presses a key. Timed items fade in, stay for the Show Duration and fade out. Clicking or pressing a key skips to the fade-out.
- Videos play once with their own audio and then fade out.
- Other users can click or press a key to dismiss the picture for themselves only. A glowing **Picture** button appears at the bottom-left while it is still shown to others, and brings it back from the beginning.
- A GM sees a **Close for everyone** button on pictures started by someone else.
- Showing a new item replaces the current one with a crossfade.
- The picture stays when its presenter disconnects, and the presenter sees it again after reconnecting. Users who join or reload while a picture is shown see it fade in. Timed pictures keep their shared end time.

### Item settings

| Setting | Notes |
| --- | --- |
| Name | Default "Picture N". N never repeats within a catalogue. |
| Show type | Fullscreen (100%), Large (75%), Half (50%), Small (25%) or Original size. Always centered. |
| Fill type | Fullscreen only: Best fit, Cover, Stretch, Original. YouTube supports Best fit and Cover. |
| Fade | Milliseconds, used for the fade in and the fade out (and the sound). |
| Show Duration / Infinite | Images only. The duration field is greyed out while Infinite is on. |
| Background color and opacity | Dims the whole screen behind the picture. Default black at 80%. |
| Sound Bite | Images only. A sound from any playlist, with volume and loop. Fades with the picture. |

### Module settings

World settings (GM): default fade, show duration, show type, fill type, background color and opacity, and Infinite for new items; allow YouTube links; allow viewers to dismiss a picture for themselves.

Client settings: tile size, name stripe (always or on hover), picture sound volume, mute picture sounds, reduce motion (no shaking tiles, no glowing button), confirm before deleting, debug logging.

### Macro API

```js
const api = game.modules.get("foundryvtt-image-showcase").api;
api.present(item);   // show an item (the plain object stored in the page) to everyone
api.close();         // close the picture you are presenting
api.forceClose();    // GM only: close the active picture, whoever started it
api.getActive();     // the active presentation record, or null
```

### Notes and limits

- YouTube is loaded from `youtube-nocookie.com` through the YouTube IFrame API, so every player's browser contacts YouTube when a link is shown. Some videos forbid embedding. A GM can disable YouTube links in the module settings.
- Browsers may refuse to play sound before the user has clicked on the page. Videos then play muted rather than not at all.
- The presentation is stored in the presenting user's own flags. Every client trusts what it reads there, which suits a table of trusted players.
- Not included: on-screen captions, blurred backgrounds, per-player audiences and a private GM preview.

## Development

Foundry requires the module folder name to equal the module `id`, which is `foundryvtt-image-showcase`. The repository folder is named differently, so clone or link it under the `id`:

```bash
git clone https://github.com/AprilLiar/FoundryVTT_Image_Showcase.git foundryvtt-image-showcase
```

Place (or symlink) that folder inside the `Data/modules` directory of your Foundry user data, then enable the module in a world. There is no build step: the files in this repository are the module. Reload the browser tab after changing a script, stylesheet, or language file.

### Layout

| Path | Purpose |
| --- | --- |
| `module.json` | Package manifest |
| `scripts/main.mjs` | Entry point (`esmodules`), hook registration |
| `scripts/constants.mjs`, `settings.mjs`, `logger.mjs` | Shared constants, settings registration, logging |
| `scripts/data/` | Page data model, item defaults, option lists, media classification |
| `scripts/ui/` | Catalogue grid (plain DOM), item form, settings dialog, page sheet, entry sheet |
| `scripts/present/` | Presentation engine: timeline rules, records, overlay, media views, sound bite, controller, Foundry glue |
| `scripts/util/` | DOM, i18n, id and fade helpers |
| `templates/catalogue.hbs` | Page sheet template (a mount point for the grid) |
| `styles/module.css` | Stylesheet |
| `lang/en.json` | English localization strings |
| `docs/design.md` | Design decisions and behavior |
| `docs/foundry-v14-notes.md` | Research notes on module development for Foundry 14 |
| `tests/` | Browser tests for everything that does not need a running Foundry |

### Tests

The DOM and logic modules run in headless Chromium through Playwright. The Foundry-specific glue (sheets, data model, hooks, settings) runs only against a small fake of Foundry's API (`tests/smoke.test.mjs`). The module has not been run in a real Foundry instance yet, so expect to find problems there that this suite cannot see.

Requirements: Node 20+, Playwright with Chromium, and `ffmpeg` for the video fixtures (video tests are skipped without it).

```bash
node tests/run.mjs
node tests/run.mjs overlay
```

### Releasing

Releases are automatic and need no local commands:

1. Raise `version` in `module.json` and describe the change in a new `## [x.y.z]` section of `CHANGELOG.md`.
2. Merge the change to `main`.

The `Release` workflow sees a version without a release, writes the version and download URLs into `module.json`, builds `module.zip`, creates the tag `vX.Y.Z` and publishes a GitHub release with both files attached and the changelog section as notes. Pushes that do not change the version do nothing. The workflow can also be started from the Actions tab (Run workflow), and pushing a tag such as `v1.2.3` by hand still works.

## License

MIT, see [LICENSE](LICENSE).
