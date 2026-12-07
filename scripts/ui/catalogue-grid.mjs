import { I18N_ROOT } from "../constants.mjs";
import { youtubeThumbnailUrl } from "../data/media.mjs";
import { h } from "../util/dom.mjs";
import { t } from "../util/i18n.mjs";
import { applyDisplayPrefs } from "./display.mjs";

const DRAG_TYPE = "application/x-foundryvtt-image-showcase-entry";

/**
 * @typedef {object} CatalogueViewModel
 * @property {object[]} entries            Catalogue items in display order
 * @property {boolean} canManage           Whether the user may add, edit and show items
 * @property {boolean} editMode            Whether the catalogue is in edit mode
 * @property {boolean} allowYoutube        Whether YouTube items may be displayed
 * @property {{tileSize: number, nameStripe: string, reduceMotion: boolean}} prefs
 * @property {object} handlers
 * @property {() => void} handlers.onNew
 * @property {() => void} handlers.onToggleEdit
 * @property {(id: string) => void} handlers.onDelete
 * @property {(id: string) => void} handlers.onEdit
 * @property {(id: string) => void} handlers.onPresent
 * @property {(ids: string[]) => void} handlers.onReorder
 */

/**
 * Render a catalogue (toolbar and grid of tiles) into a host element, replacing its content.
 * The host is rebuilt from scratch on every call, so no listeners leak.
 * @param {HTMLElement} host
 * @param {CatalogueViewModel} vm
 */
export function mountCatalogue(host, vm) {
  host.classList.add("isc-catalogue");
  host.classList.toggle("isc-editing", vm.canManage && vm.editMode);
  applyDisplayPrefs(host, vm.prefs);
  const parts = [];
  if (vm.canManage) parts.push(buildToolbar(vm));
  parts.push(vm.entries.length ? buildGrid(vm) : buildEmptyNotice(vm));
  host.replaceChildren(...parts);
}

function buildToolbar(vm) {
  const editing = vm.editMode;
  const toolbar = h("div", { class: "isc-toolbar" });
  const newButton = h(
    "button",
    { type: "button", class: "isc-btn isc-btn-new", "data-action": "new" },
    t(`${I18N_ROOT}.Toolbar.New`)
  );
  const editButton = h(
    "button",
    {
      type: "button",
      class: `isc-btn isc-btn-edit${editing ? " active" : ""}`,
      "data-action": "toggle-edit",
      "aria-pressed": String(editing)
    },
    t(`${I18N_ROOT}.Toolbar.${editing ? "Done" : "Edit"}`)
  );
  newButton.addEventListener("click", event => {
    event.preventDefault();
    vm.handlers.onNew();
  });
  editButton.addEventListener("click", event => {
    event.preventDefault();
    vm.handlers.onToggleEdit();
  });
  toolbar.append(newButton, editButton);
  return toolbar;
}

function buildEmptyNotice(vm) {
  const key = vm.canManage ? "EmptyManage" : "Empty";
  return h("p", { class: "isc-empty" }, t(`${I18N_ROOT}.Grid.${key}`));
}

function buildGrid(vm) {
  const grid = h("div", { class: "isc-grid", role: "list" });
  grid.append(...vm.entries.map(entry => buildTile(entry, vm)));

  const idOf = target => target.closest(".isc-tile")?.dataset.id;
  const editing = vm.canManage && vm.editMode;

  grid.addEventListener("click", event => {
    const id = idOf(event.target);
    if (!id) return;
    if (event.target.closest(".isc-delete")) {
      event.stopPropagation();
      vm.handlers.onDelete(id);
      return;
    }
    if (vm.canManage && !editing) vm.handlers.onPresent(id);
  });

  grid.addEventListener("dblclick", event => {
    if (!editing || event.target.closest(".isc-delete")) return;
    const id = idOf(event.target);
    if (id) vm.handlers.onEdit(id);
  });

  grid.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const tile = event.target.closest?.(".isc-tile");
    if (!tile || event.target !== tile) return;
    event.preventDefault();
    if (editing) vm.handlers.onEdit(tile.dataset.id);
    else if (vm.canManage) vm.handlers.onPresent(tile.dataset.id);
  });

  if (editing) enableReordering(grid, vm);
  return grid;
}

function buildTile(entry, vm) {
  const editing = vm.canManage && vm.editMode;
  const label = entry.name ?? "";
  const tile = h("figure", {
    class: "isc-tile",
    dataset: { id: entry.id, media: entry.mediaType },
    role: "listitem",
    tabindex: "0",
    title: label,
    "aria-label": label,
    draggable: editing ? "true" : null
  });
  tile.append(buildThumbnail(entry, vm));
  tile.append(h("figcaption", { class: "isc-name" }, h("span", { text: label })));
  if (editing) {
    tile.append(
      h(
        "button",
        {
          type: "button",
          class: "isc-delete",
          tabindex: "-1",
          title: t(`${I18N_ROOT}.Grid.Delete`),
          "aria-label": t(`${I18N_ROOT}.Grid.Delete`)
        },
        h("span", { "aria-hidden": "true", text: "−" })
      )
    );
  }
  return tile;
}

function buildThumbnail(entry, vm) {
  if (entry.mediaType === "youtube") {
    if (!vm.allowYoutube || !entry.youtubeId) {
      return h(
        "div",
        { class: "isc-thumb isc-thumb-blocked", title: t(`${I18N_ROOT}.Grid.YoutubeDisabled`) },
        h("i", { class: "fa-brands fa-youtube", "aria-hidden": "true" })
      );
    }
    return thumbWithBadge(
      h("img", { class: "isc-thumb", src: youtubeThumbnailUrl(entry.youtubeId), alt: "", loading: "lazy", decoding: "async", draggable: "false" }),
      "fa-brands fa-youtube"
    );
  }
  if (entry.mediaType === "video") {
    const video = h("video", {
      class: "isc-thumb",
      src: `${entry.src}#t=0.1`,
      muted: true,
      playsinline: true,
      preload: "metadata",
      tabindex: "-1",
      disablepictureinpicture: true
    });
    video.muted = true;
    return thumbWithBadge(video, "fa-solid fa-play");
  }
  return h("img", { class: "isc-thumb", src: entry.src, alt: "", loading: "lazy", decoding: "async", draggable: "false" });
}

function thumbWithBadge(thumb, iconClass) {
  return h(
    "div",
    { class: "isc-thumb-wrap" },
    thumb,
    h("span", { class: "isc-badge", "aria-hidden": "true" }, h("i", { class: iconClass }))
  );
}

/**
 * Drag and drop reordering, active in edit mode only.
 * @param {HTMLElement} grid
 * @param {CatalogueViewModel} vm
 */
function enableReordering(grid, vm) {
  let draggedId = null;
  const clearMarkers = () => {
    for (const tile of grid.querySelectorAll(".isc-drop-before, .isc-drop-after, .isc-dragging")) {
      tile.classList.remove("isc-drop-before", "isc-drop-after", "isc-dragging");
    }
  };
  const isBefore = (event, tile) => event.clientX < tile.getBoundingClientRect().left + tile.offsetWidth / 2;

  grid.addEventListener("dragstart", event => {
    const tile = event.target.closest?.(".isc-tile");
    if (!tile) return;
    draggedId = tile.dataset.id;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData(DRAG_TYPE, draggedId);
    tile.classList.add("isc-dragging");
  });

  grid.addEventListener("dragover", event => {
    if (!draggedId) return;
    const tile = event.target.closest?.(".isc-tile");
    if (!tile || tile.dataset.id === draggedId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const before = isBefore(event, tile);
    for (const other of grid.querySelectorAll(".isc-drop-before, .isc-drop-after")) {
      other.classList.remove("isc-drop-before", "isc-drop-after");
    }
    tile.classList.add(before ? "isc-drop-before" : "isc-drop-after");
  });

  grid.addEventListener("drop", event => {
    if (!draggedId) return;
    const tile = event.target.closest?.(".isc-tile");
    if (!tile || tile.dataset.id === draggedId) return;
    event.preventDefault();
    event.stopPropagation();
    const before = isBefore(event, tile);
    const order = vm.entries.map(entry => entry.id).filter(id => id !== draggedId);
    const index = order.indexOf(tile.dataset.id);
    order.splice(before ? index : index + 1, 0, draggedId);
    draggedId = null;
    clearMarkers();
    vm.handlers.onReorder(order);
  });

  grid.addEventListener("dragend", () => {
    draggedId = null;
    clearMarkers();
  });
}
