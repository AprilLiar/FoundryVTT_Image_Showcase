import { FILL_TYPES, LIMITS, MEDIA_TYPES, SHOW_TYPES } from "./options.mjs";
import { HEX_COLOR } from "./entry.mjs";

/**
 * Data model of the "catalogue" Journal page subtype.
 * Stored under `page.system`.
 */
export class CatalogueModel extends foundry.abstract.TypeDataModel {
  /** @override */
  static defineSchema() {
    const f = foundry.data.fields;
    return {
      // Number of items ever added. Used for the "Picture N" default names, never reused.
      serial: new f.NumberField({ required: true, nullable: false, integer: true, min: 0, initial: 0 }),
      entries: new f.ArrayField(new f.SchemaField(CatalogueModel.defineEntrySchema()), { initial: [] })
    };
  }

  /**
   * Schema of a single catalogue item.
   * @returns {Record<string, foundry.data.fields.DataField>}
   */
  static defineEntrySchema() {
    const f = foundry.data.fields;
    return {
      id: new f.StringField({ required: true, blank: false, initial: () => foundry.utils.randomID() }),
      name: new f.StringField({ required: true, blank: true, initial: "" }),
      mediaType: new f.StringField({ required: true, choices: [...MEDIA_TYPES], initial: "image" }),
      src: new f.StringField({ required: true, blank: true, initial: "" }),
      youtubeId: new f.StringField({ required: true, blank: true, initial: "" }),
      showType: new f.StringField({ required: true, choices: Object.keys(SHOW_TYPES), initial: "fullscreen" }),
      fillType: new f.StringField({ required: true, choices: [...FILL_TYPES], initial: "contain" }),
      fadeMs: new f.NumberField({
        required: true, nullable: false, integer: true, initial: 1000, min: LIMITS.fadeMs.min, max: LIMITS.fadeMs.max
      }),
      durationMs: new f.NumberField({
        required: true, nullable: false, integer: true, initial: 4000, min: LIMITS.durationMs.min, max: LIMITS.durationMs.max
      }),
      infinite: new f.BooleanField({ required: true, initial: true }),
      bgColor: new f.StringField({
        required: true, blank: false, initial: "#000000", validate: value => HEX_COLOR.test(value)
      }),
      bgOpacity: new f.NumberField({
        required: true, nullable: false, integer: true, initial: 80, min: LIMITS.percent.min, max: LIMITS.percent.max
      }),
      sound: new f.SchemaField({
        path: new f.StringField({ required: true, blank: true, initial: "" }),
        playlistName: new f.StringField({ required: true, blank: true, initial: "" }),
        soundName: new f.StringField({ required: true, blank: true, initial: "" }),
        volume: new f.NumberField({
          required: true, nullable: false, integer: true, initial: 100, min: LIMITS.percent.min, max: LIMITS.percent.max
        }),
        loop: new f.BooleanField({ required: true, initial: true })
      })
    };
  }
}
