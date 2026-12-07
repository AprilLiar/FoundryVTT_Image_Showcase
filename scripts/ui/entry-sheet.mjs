const { JournalEntrySheet } = foundry.applications.sheets.journal;

/**
 * The Journal sheet named "FoundryVTT Image Showcase". It behaves like the regular Journal sheet
 * and is offered as an alternative in the sheet configuration of a Journal entry. The catalogue
 * itself lives in the page sheet (see catalogue-sheet.mjs), which also works inside the regular
 * Journal sheet, so this class stays deliberately thin: it only adds a CSS class that lets the
 * stylesheet tune the Journal layout for galleries.
 */
export class ImageShowcaseEntrySheet extends JournalEntrySheet {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["isc-entry-sheet"]
  };
}
