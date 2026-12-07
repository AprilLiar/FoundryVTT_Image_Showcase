import { I18N_ROOT } from "../constants.mjs";
import { HEX_COLOR, clampInt } from "../data/entry.mjs";
import { classifySource } from "../data/media.mjs";
import { LIMITS, SHOW_TYPES, allowsSoundBite, fillTypesFor, usesShowDuration } from "../data/options.mjs";
import { h } from "../util/dom.mjs";
import { t } from "../util/i18n.mjs";

const STORED_SOUND = "__stored__";

/**
 * @typedef {object} SoundChoice
 * @property {string} value         Unique option value
 * @property {string} label         Sound name
 * @property {string} group         Playlist name
 * @property {string} path          File path of the sound
 * @property {string} playlistName
 * @property {string} soundName
 */

/**
 * Build the settings form of a catalogue item. Pure DOM, so it also runs in the test harness.
 *
 * @param {object} config
 * @param {object} config.entry                      The item being edited (not mutated)
 * @param {SoundChoice[]} [config.sounds]            Playlist sounds the user can pick from
 * @param {boolean} [config.allowYoutube]
 * @param {((current: string) => Promise<string|null>)|null} [config.pickFile]  Opens a file browser
 * @param {(entry: object) => void} config.onSave
 * @param {() => void} config.onCancel
 * @returns {{element: HTMLFormElement, read: () => ({ok: true, entry: object}|{ok: false, error: string}), sync: () => void}}
 */
export function buildItemForm({ entry, sounds = [], allowYoutube = true, pickFile = null, onSave, onCancel }) {
  const L = key => t(`${I18N_ROOT}.Item.${key}`);

  const form = h("form", { class: "standard-form isc-form", autocomplete: "off", novalidate: true });
  const errorBox = h("p", { class: "isc-form-error", role: "alert", hidden: true });

  // ---- Source ------------------------------------------------------------------------------------
  const srcInput = h("input", { type: "text", name: "src", spellcheck: "false", placeholder: L("SourcePlaceholder") });
  srcInput.value = entry.src ?? "";
  const mediaChip = h("span", { class: "isc-chip" });
  const browseButton = pickFile
    ? h("button", { type: "button", class: "isc-browse", "data-action": "browse" }, h("i", { class: "fa-solid fa-folder-open", "aria-hidden": "true" }), ` ${L("Browse")}`)
    : null;

  // ---- Name ----------------------------------------------------------------------------------------
  const nameInput = h("input", { type: "text", name: "name", maxlength: "120" });
  nameInput.value = entry.name ?? "";

  // ---- Show and fill type -------------------------------------------------------------------------
  const showSelect = h(
    "select",
    { name: "showType" },
    Object.keys(SHOW_TYPES).map(key => h("option", { value: key }, t(`${I18N_ROOT}.ShowType.${key}`)))
  );
  showSelect.value = entry.showType;
  const fillSelect = h("select", { name: "fillType" });

  // ---- Timing ----------------------------------------------------------------------------------------
  const fadeInput = h("input", { type: "number", name: "fadeMs", min: LIMITS.fadeMs.min, max: LIMITS.fadeMs.max, step: LIMITS.fadeMs.step });
  fadeInput.value = String(entry.fadeMs);
  const durationInput = h("input", { type: "number", name: "durationMs", min: LIMITS.durationMs.min, max: LIMITS.durationMs.max, step: LIMITS.durationMs.step });
  durationInput.value = String(entry.durationMs);
  const infiniteInput = h("input", { type: "checkbox", name: "infinite" });
  infiniteInput.checked = !!entry.infinite;
  const infiniteLabel = h(
    "label",
    { class: "isc-infinite", title: L("InfiniteHint") },
    infiniteInput,
    h("span", { class: "isc-infinity", "aria-hidden": "true", text: "∞" }),
    h("span", { class: "isc-sr-only", text: L("Infinite") })
  );

  // ---- Background ------------------------------------------------------------------------------------
  const colorInput = h("input", { type: "color", name: "bgColor" });
  colorInput.value = HEX_COLOR.test(entry.bgColor) ? entry.bgColor : "#000000";
  const opacityInput = h("input", { type: "range", name: "bgOpacity", min: "0", max: "100", step: "1" });
  opacityInput.value = String(entry.bgOpacity);
  const opacityOutput = h("output", { class: "isc-output" });

  // ---- Sound bite ------------------------------------------------------------------------------------
  const soundSelect = h("select", { name: "sound" });
  const volumeInput = h("input", { type: "range", name: "soundVolume", min: "0", max: "100", step: "1" });
  volumeInput.value = String(entry.sound?.volume ?? 100);
  const volumeOutput = h("output", { class: "isc-output" });
  const loopInput = h("input", { type: "checkbox", name: "soundLoop" });
  loopInput.checked = entry.sound?.loop ?? true;
  populateSounds();

  // ---- Rows -----------------------------------------------------------------------------------------------
  const row = (label, fields, { hint = null, name = null } = {}) =>
    h(
      "div",
      { class: "form-group", dataset: name ? { row: name } : {} },
      h("label", {}, label),
      h("div", { class: "form-fields" }, fields),
      hint ? h("p", { class: "hint" }, hint) : null
    );

  const rows = {
    source: row(L("Source"), [srcInput, browseButton, mediaChip], { hint: L("SourceHint"), name: "source" }),
    name: row(L("Name"), nameInput, { name: "name" }),
    show: row(L("ShowType"), showSelect, { name: "show" }),
    fill: row(L("FillType"), fillSelect, { hint: L("FillTypeHint"), name: "fill" }),
    fade: row(L("Fade"), fadeInput, { hint: L("FadeHint"), name: "fade" }),
    duration: row(L("Duration"), [durationInput, infiniteLabel], { hint: L("DurationHint"), name: "duration" }),
    videoNote: h("p", { class: "hint isc-video-note", dataset: { row: "video-note" }, hidden: true }, L("VideoLengthNote")),
    bgColor: row(L("BgColor"), colorInput, { name: "bgColor" }),
    bgOpacity: row(L("BgOpacity"), [opacityInput, opacityOutput], { hint: L("BgOpacityHint"), name: "bgOpacity" }),
    sound: row(L("Sound"), soundSelect, { name: "sound" }),
    soundDetails: row(L("SoundVolume"), [volumeInput, volumeOutput, h("label", { class: "isc-inline" }, loopInput, ` ${L("SoundLoop")}`)], {
      hint: L("SoundVideoNote"),
      name: "soundDetails"
    })
  };
  const soundHint = rows.soundDetails.querySelector(".hint");

  const saveButton = h("button", { type: "submit", class: "isc-primary", "data-action": "save" }, h("i", { class: "fa-solid fa-floppy-disk", "aria-hidden": "true" }), ` ${L("Save")}`);
  const cancelButton = h("button", { type: "button", "data-action": "cancel" }, h("i", { class: "fa-solid fa-xmark", "aria-hidden": "true" }), ` ${L("Cancel")}`);

  form.append(errorBox, ...Object.values(rows), h("footer", { class: "form-footer" }, saveButton, cancelButton));

  // ---- Behavior ----------------------------------------------------------------------------------------------

  function populateSounds() {
    const stored = entry.sound ?? {};
    soundSelect.replaceChildren(h("option", { value: "" }, t(`${I18N_ROOT}.Item.SoundNone`)));
    const groups = new Map();
    for (const choice of sounds) {
      if (!groups.has(choice.group)) groups.set(choice.group, h("optgroup", { label: choice.group }));
      groups.get(choice.group).append(h("option", { value: choice.value }, choice.label));
    }
    soundSelect.append(...groups.values());
    let selected = "";
    if (stored.path) {
      const match = sounds.find(choice => choice.path === stored.path && choice.soundName === stored.soundName);
      if (match) selected = match.value;
      else {
        const label = [stored.playlistName, stored.soundName].filter(Boolean).join(" / ") || stored.path;
        soundSelect.append(h("option", { value: STORED_SOUND }, `${label} ${t(`${I18N_ROOT}.Item.SoundStored`)}`));
        selected = STORED_SOUND;
      }
    }
    soundSelect.value = selected;
  }

  function currentMedia() {
    return classifySource(srcInput.value)?.mediaType ?? "image";
  }

  function rebuildFillOptions(media) {
    const allowed = fillTypesFor(media);
    const previous = fillSelect.value || entry.fillType;
    fillSelect.replaceChildren(...allowed.map(key => h("option", { value: key }, t(`${I18N_ROOT}.FillType.${key}`))));
    fillSelect.value = allowed.includes(previous) ? previous : allowed[0];
  }

  function sync() {
    const classified = classifySource(srcInput.value);
    const media = classified?.mediaType ?? "image";
    mediaChip.textContent = classified ? t(`${I18N_ROOT}.MediaType.${media}`) : L("SourceUnknown");
    mediaChip.dataset.media = classified ? media : "unknown";

    if (fillSelect.dataset.media !== media) {
      fillSelect.dataset.media = media;
      rebuildFillOptions(media);
    }
    fillSelect.disabled = showSelect.value !== "fullscreen";
    rows.fill.classList.toggle("isc-disabled", fillSelect.disabled);

    const timed = usesShowDuration(media);
    rows.duration.hidden = !timed;
    rows.videoNote.hidden = timed;
    durationInput.disabled = infiniteInput.checked;

    const sound = allowsSoundBite(media);
    soundSelect.disabled = !sound;
    volumeInput.disabled = !sound;
    loopInput.disabled = !sound;
    rows.sound.classList.toggle("isc-disabled", !sound);
    soundHint.hidden = sound;

    opacityOutput.textContent = `${opacityInput.value}%`;
    volumeOutput.textContent = `${volumeInput.value}%`;
  }

  function readSound(media) {
    const base = { volume: clampInt(volumeInput.value, 0, 100, 100), loop: loopInput.checked };
    const empty = { path: "", playlistName: "", soundName: "", ...base };
    if (!allowsSoundBite(media)) return { ...empty, volume: entry.sound?.volume ?? 100, loop: entry.sound?.loop ?? true };
    const value = soundSelect.value;
    if (!value) return empty;
    if (value === STORED_SOUND) {
      const { path = "", playlistName = "", soundName = "" } = entry.sound ?? {};
      return { path, playlistName, soundName, ...base };
    }
    const choice = sounds.find(candidate => candidate.value === value);
    if (!choice) return empty;
    return { path: choice.path, playlistName: choice.playlistName, soundName: choice.soundName, ...base };
  }

  function read() {
    const classified = classifySource(srcInput.value);
    if (!classified) return { ok: false, error: t(`${I18N_ROOT}.Errors.InvalidSource`) };
    if (classified.mediaType === "youtube" && !allowYoutube) return { ok: false, error: t(`${I18N_ROOT}.Errors.YoutubeDisabled`) };

    const allowedFills = fillTypesFor(classified.mediaType);
    const next = {
      ...entry,
      name: nameInput.value.trim() || entry.name,
      mediaType: classified.mediaType,
      src: classified.src,
      youtubeId: classified.youtubeId,
      showType: Object.hasOwn(SHOW_TYPES, showSelect.value) ? showSelect.value : entry.showType,
      fillType: allowedFills.includes(fillSelect.value) ? fillSelect.value : allowedFills[0],
      fadeMs: clampInt(fadeInput.value, LIMITS.fadeMs.min, LIMITS.fadeMs.max, entry.fadeMs),
      durationMs: clampInt(durationInput.value, LIMITS.durationMs.min, LIMITS.durationMs.max, entry.durationMs),
      infinite: infiniteInput.checked,
      bgColor: HEX_COLOR.test(colorInput.value) ? colorInput.value.toLowerCase() : entry.bgColor,
      bgOpacity: clampInt(opacityInput.value, LIMITS.percent.min, LIMITS.percent.max, entry.bgOpacity),
      sound: readSound(classified.mediaType)
    };
    return { ok: true, entry: next };
  }

  function showError(message) {
    errorBox.textContent = message ?? "";
    errorBox.hidden = !message;
  }

  form.addEventListener("input", () => {
    showError("");
    sync();
  });
  form.addEventListener("change", sync);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const result = read();
    if (!result.ok) {
      showError(result.error);
      srcInput.focus();
      return;
    }
    onSave(result.entry);
  });
  cancelButton.addEventListener("click", event => {
    event.preventDefault();
    onCancel();
  });
  browseButton?.addEventListener("click", async event => {
    event.preventDefault();
    const current = classifySource(srcInput.value)?.mediaType === "youtube" ? "" : srcInput.value.trim();
    const path = await pickFile(current);
    if (!path) return;
    srcInput.value = path;
    srcInput.dispatchEvent(new Event("input", { bubbles: true }));
  });

  sync();
  return { element: form, read, sync };
}
