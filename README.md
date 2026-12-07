# FoundryVTT Image Showcase

A system-agnostic Foundry VTT module that improves the usage of the core Journals.

Status: skeleton only. The feature set is not defined yet.

## Compatibility

- Foundry VTT 14 (minimum 14, verified on 14.371)
- Any game system

## Installation

Once a release exists, install through Foundry's Setup screen (Add-on Modules, Install Module) using this manifest URL:

```
https://github.com/AprilLiar/FoundryVTT_Image_Showcase/releases/latest/download/module.json
```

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
| `scripts/constants.mjs` | Module id and shared constants |
| `scripts/settings.mjs` | Settings registration |
| `scripts/logger.mjs` | Console logging helper with optional debug output |
| `styles/module.css` | Module stylesheet |
| `lang/en.json` | English localization strings |
| `docs/foundry-v14-notes.md` | Research notes on module development for Foundry 14 |

### Releasing

1. Update `CHANGELOG.md`.
2. Tag a commit on the default branch and push the tag. The tag must look like `v1.2.3`.

```bash
git tag v0.1.0
git push origin v0.1.0
```

The `Release` workflow writes the version and download URLs into `module.json`, builds `module.zip`, and publishes a GitHub release with both files attached.

## License

MIT, see [LICENSE](LICENSE).
