import {
  hideMacrobar,
  raiseMacrobar,
  collapseMinisheet,
  injectReopenButton,
  removeReopenButton,
  isMinisheetCollapsed,
  setMinisheetCollapsed,
  showMacrobar,
  attachResourceListeners,
  attachToggleResourceListeners,
  attachHopeListeners,
  attachTraitRollListeners,
  attachFavoritesListeners,
  renderFavorites,
  attachDowntimeListeners,
  attachActorPickerListeners,
  patchMinisheetTooltipManager,
  mountEffectsDisplay,
  unmountEffectsDisplay,
} from "./utils-minisheet.js";

import { applyMinisheetScale } from "../../settings.js";
import { toggleResourceManagement, toggleArmorManagement, formatWeaponDamageDisplay, getBeastformPortrait, resolveUnarmedAttack } from "../../helpers.js";
import { renderCardHandWindow, getCardHandOpenState, setCardHandOpenState, renderCardHandReorderPopover } from "../../card-hand.js";
import { renderInventoryWindow, renderInventoryFilterPopover, getInventoryOpenState, setInventoryOpenState } from "../../inventory-panel.js";
import { renderEffectsPanel } from "../../effects-panel.js";
import { renderEffectResources } from "../../effect-resources.js";
import { injectMinisheetContainer, slideMinisheetIn, slideMinisheetOut } from "./minisheet-position.js";
import { buildActorPickerContext, syncPinnedMinisheet } from "./minisheet-pin.js";

// CharacterMiniSheet is a static-only class scoped inside registerCharacterMiniSheet()'s
// closure, so a module-scope reference is needed for other modules (card-hand.js's
// favoritesDisplayMode setting) to force a re-render — that setting changes which
// buttons/windows the minisheet's own template renders, not just a CSS toggle, so a
// live setting change needs a real re-render to take effect without a page reload.
let _characterMiniSheetRef = null;

export function refreshCharacterMiniSheet() {
  if (_characterMiniSheetRef?.currentActor) _characterMiniSheetRef._render();
}

// Entry points for minisheet-pin.js's cross-type coordinator — it decides
// *which* actor (and which minisheet class) should be showing, these just
// carry that decision out against this class's own static state.
export function showCharacterMiniSheetActor(actor) {
  if (!_characterMiniSheetRef) return;
  if (_characterMiniSheetRef.currentActor === actor && _characterMiniSheetRef.element) return;
  _characterMiniSheetRef.currentActor = actor;
  _characterMiniSheetRef._render();
}

export function teardownCharacterMiniSheet() {
  if (!_characterMiniSheetRef?.currentActor && !_characterMiniSheetRef?.element) return;
  _characterMiniSheetRef._teardown();
}

export function registerCharacterMiniSheet() {
  if (game.system.id !== "daggerheart") return;
  if (!game.settings.get("daggerheart-enhanced-ui", "enableMinisheet")) return;

  class CharacterMiniSheet {
    static currentActor = null;
    // See the identical note on _render() below.
    static _renderGeneration = 0;
    static element = null;
    static _tooltipPatched = false;
    static _effectsObserver = null;
    static _effectsOriginalParent = null;
    static _outsideClickListener = null;

    static _mountEffectsDisplay() {
      mountEffectsDisplay(this, ".minisheet.character");
    }

    static _unmountEffectsDisplay() {
      unmountEffectsDisplay(this);
    }

    static _patchTooltipManager() {
      patchMinisheetTooltipManager(this, { excludeSelector: ".favorites-window, .card-hand-window" });
    }

    static _onUpdateActor(actor) {
      if (actor?.uuid === this.currentActor?.uuid) this._render();
    }

    static _onUpdateItem(item, changed) {
      // .uuid, not === — more robust against an unlinked token's synthetic
      // actor object potentially not being the same reference as
      // currentActor even when it's the same logical actor.
      if (!this.currentActor || item.parent?.uuid !== this.currentActor.uuid) return;
      // Equipping and vaulting switch an item's effects on or off, which can change any stat on the minisheet.
      // Checked on the change itself: once unequipped, armor is no longer the actor's system.armor.
      const togglesEffects = "equipped" in (changed?.system ?? {}) || "inVault" in (changed?.system ?? {});
      if (togglesEffects || item === this.currentActor.system.armor) {
        this._render();
      } else {
        this._renderFavorites();
        this._renderCardHand();
        this._renderInventory();
        // A tracker's value lives on the item, so this (not an effect
        // update) is what changes the number it shows.
        renderEffectResources(this.element, this.currentActor);
      }
    }

    /** Items gained or lost (transfers included) can bring effects with them, so this redraws everything. */
    static _onItemsChanged(item) {
      if (!this.currentActor || item.parent?.uuid !== this.currentActor.uuid) return;
      this._render();
    }

    static async _render() {
      if (!this.currentActor) return;

      // Guards against a slower, earlier-started render overwriting a
      // faster, later-started one's already-current result with stale data
      // — see the identical, more detailed note in minisheet-adversary.js.
      const generation = ++this._renderGeneration;

      // For an effect that sits on an item, Foundry recalculates the actor only after the effect's hook, in the same
      // synchronous run. Yielding once is enough to read current stats, and folds a burst of hooks into one redraw.
      await null;
      if (!this.currentActor || generation !== this._renderGeneration) return;

      // Preserve open-window state across re-renders. ".favorites-window"
      // alone would also match the Inventory window (it carries that class
      // too, to reuse its styling) — excluding ".inventory-window" keeps
      // this specifically about the real Quick Access window.
      const favWasActive = this.element?.querySelector(".favorites-window:not(.inventory-window)")?.classList.contains("active") ?? false;
      // On a fresh mount (this.element didn't exist yet — e.g. reselecting a
      // token, or a fresh page load) there's no DOM to read the prior state
      // off of, so fall back to the persisted setting instead of always
      // defaulting closed: "if the user didn't close it, it's always open."
      const cardHandWasActive = this.element ? (this.element.querySelector(".card-hand-window")?.classList.contains("active") ?? false) : getCardHandOpenState();
      const inventoryWasActive = this.element ? (this.element.querySelector(".inventory-window")?.classList.contains("active") ?? false) : getInventoryOpenState();

      // Carried across the innerHTML wipe below (see where they're swapped
      // back in) so renderCardHandWindow/renderInventoryWindow's own
      // reconciliation sees the cards/rows that already exist instead of an
      // empty container — otherwise ANY actor/effect update (HP, stress,
      // hope, a status effect — constant during play, unrelated to Hand
      // content) would make every card look newly-added and replay its
      // entrance animation, even though nothing about the Hand actually
      // changed. Item updates already dodge this (_onUpdateItem calls the
      // targeted _renderCardHand()/_renderInventory(), never this full
      // _render()), but actor/effect updates go through here.
      const oldCardHandWindow = this.element?.querySelector(".card-hand-window") ?? null;
      const oldInventoryWindow = this.element?.querySelector(".inventory-window") ?? null;

      const effectsEl = document.getElementById("effects-display");
      const wasInMinisheet = effectsEl && this.element?.contains(effectsEl);
      if (wasInMinisheet) document.body.appendChild(effectsEl);

      const context = await this._prepareContext(this.currentActor);
      if (!this.currentActor || generation !== this._renderGeneration) return;

      const html = await foundry.applications.handlebars.renderTemplate("modules/daggerheart-enhanced-ui/templates/sheets/characters/minisheet.hbs", context);
      if (!this.currentActor || generation !== this._renderGeneration) return;

      if (!this.element) {
        this._injectContainer();
        hideMacrobar();
      }

      const scaleWrapper = this.element.querySelector(".minisheet-transform-wrapper");
      scaleWrapper.innerHTML = html;

      // Swap the freshly-templated (always-empty) containers back out for
      // the ones carrying real content, if any survived — see where these
      // were captured above. Each `?.` no-ops harmlessly if the new
      // template doesn't render that container at all (e.g. favoritesDisplayMode
      // switched to "quickAccess", which drops the Hand/Inventory buttons).
      if (oldCardHandWindow) this.element.querySelector(".card-hand-window")?.replaceWith(oldCardHandWindow);
      if (oldInventoryWindow) this.element.querySelector(".inventory-window")?.replaceWith(oldInventoryWindow);

      const collapsed = isMinisheetCollapsed();

      // Inject close button into the minisheet
      const minisheet = this.element.querySelector(".minisheet");
      if (minisheet) {
        const closeBtn = document.createElement("button");
        closeBtn.classList.add("toggle-minisheet", "close");
        closeBtn.dataset.tooltip = game.i18n.localize("daggerheart-enhanced-ui.minisheet.close");
        closeBtn.innerHTML = `<i class="fa-solid fa-chevron-down"></i>`;
        minisheet.appendChild(closeBtn);

        closeBtn.addEventListener("click", () => {
          setMinisheetCollapsed(true);
          collapseMinisheet(this.element, () => {
            this._unmountEffectsDisplay();
            injectReopenButton(this.element, () => {
              hideMacrobar();
              this.element.style.transition = "transform 0.3s ease";
              slideMinisheetIn(this.element);
              this._mountEffectsDisplay();
              setTimeout(() => applyMinisheetScale(), 310);
            });

            raiseMacrobar();
          });
        });
      }

      if (favWasActive) {
        const favWindow = this.element.querySelector(".favorites-window:not(.inventory-window)");
        const tabBtn = this.element.querySelector('.tab-button[data-hand-target="favorites"]');
        favWindow?.classList.add("active");
        tabBtn?.classList.add("active");
      }

      if (cardHandWasActive) {
        const cardHandWindow = this.element.querySelector(".card-hand-window");
        const tabBtn = this.element.querySelector('.tab-button[data-hand-target="cardHand"]');
        cardHandWindow?.classList.add("active");
        tabBtn?.classList.add("active");
      }

      if (inventoryWasActive) {
        const inventoryWindow = this.element.querySelector(".inventory-window");
        const tabBtn = this.element.querySelector('.tab-button[data-hand-target="inventory"]');
        inventoryWindow?.classList.add("active");
        tabBtn?.classList.add("active");
      }

      this._attachListeners();
      this._patchTooltipManager(); // skip in party minisheet, it doesn't have this
      renderCardHandWindow(this.element, this.currentActor);
      renderInventoryWindow(this.element, this.currentActor);
      renderEffectsPanel(this.element, this.currentActor);
      renderEffectResources(this.element, this.currentActor);

      if (collapsed) {
        this.element.style.transition = "none";
        slideMinisheetOut(this.element);
        showMacrobar();
        injectReopenButton(this.element, () => {
          hideMacrobar();
          this.element.style.transition = "transform 0.3s ease";
          slideMinisheetIn(this.element);
          this._mountEffectsDisplay();
          setTimeout(() => applyMinisheetScale(), 310);
        });
      } else {
        this.element.style.transition = "";
        slideMinisheetIn(this.element);
        applyMinisheetScale();
      }

      // Effects display — only mount if not collapsed
      if (wasInMinisheet && !collapsed) {
        const ms = this.element.querySelector(".minisheet");
        if (ms) {
          ms.appendChild(effectsEl);
          effectsEl.removeAttribute("hidden");
        }
      } else if (!collapsed) {
        this._mountEffectsDisplay();
      }
    }

    static async _renderFavorites() {
      if (!this.currentActor || !this.element) return;

      const context = await this._prepareContext(this.currentActor);
      await renderFavorites(this.element, this.currentActor, "modules/daggerheart-enhanced-ui/templates/sheets/characters/main/favorites.hbs", context);
    }

    static _renderCardHand() {
      if (!this.currentActor || !this.element) return;
      renderCardHandWindow(this.element, this.currentActor);
    }

    static _renderInventory() {
      if (!this.currentActor || !this.element) return;
      renderInventoryWindow(this.element, this.currentActor);
    }

    static _teardown() {
      this._unmountEffectsDisplay();
      removeReopenButton(this.element);

      if (this._outsideClickListener) {
        document.removeEventListener("click", this._outsideClickListener);
        this._outsideClickListener = null;
      }

      this.currentActor = null;

      if (this.element) {
        this.element.remove();
        this.element = null;
      }

      showMacrobar();
    }

    static _injectContainer() {
      this.element = injectMinisheetContainer();
    }

    static async _prepareContext(actor) {
      const systemContext = await actor.sheet._prepareContext({});
      await actor.sheet._prepareHeaderContext(systemContext, {});

      let { weapons, armors, loadoutCards, quickAccess, quickAccessItems, unarmedAttack } = systemContext;

      const isEnhancedSheet = actor.sheet?.constructor?.name === "EnhancedCharacterSheet";

      if (!isEnhancedSheet) {
        weapons = actor.items.filter((i) => i.type === "weapon").map((item) => ({
          item,
          tags: [],
          hopeCost: 0,
          usesData: null,
          enrichedDescription: "",
          damage: formatWeaponDamageDisplay(item.system.attack, {
            rollData: item.getRollData?.() ?? actor.getRollData(),
          }),
        }));

        armors = actor.items
          .filter((i) => i.type === "armor")
          .map((item) => ({
            item,
            tags: [],
            hopeCost: 0,
            usesData: null,
            marks: item.system.marks ?? null,
            enrichedDescription: "",
          }));

        loadoutCards = (actor.system.domainCards?.loadout ?? []).map((item) => ({
          item,
          tags: [],
          hopeCost: 0,
          usesData: null,
        }));

        const unarmed = resolveUnarmedAttack(actor);
        unarmedAttack = unarmed
          ? {
              item: {
                name: game.i18n.localize(unarmed.name || "DAGGERHEART.GENERAL.unarmedAttack"),
                img: unarmed.img,
                uuid: "unarmed-attack",
                system: {
                  actions: new Map([[unarmed._id, unarmed]]),
                  attack: unarmed,
                },
              },
              tags: [],
              hopeCost: 0,
              usesData: null,
              damage: formatWeaponDamageDisplay(unarmed, { rollData: actor.getRollData() }),
              enrichedDescription: "",
            }
          : null;

        quickAccess = false;
        quickAccessItems = [];
      }

      const favoritesDisplayMode = game.settings.get("daggerheart-enhanced-ui", "favoritesDisplayMode");

      return {
        compact: game.settings.get("daggerheart-enhanced-ui", "minisheetStyle") === "compact",
        document: actor,
        source: actor,
        actor,
        hasExtraResources: systemContext.hasExtraResources,
        ownershipLevel: game.user.isGM ? CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER : actor.getUserLevel(game.user),
        showTooltip: game.settings.get("daggerheart-enhanced-ui", "showTooltip"),
        isMinisheet: true,
        isCharacterSheet: true,
        attributes: systemContext.attributes,
        weaponIcons: actor.items
          .filter((item) => item.type === "weapon" && item.system.equipped)
          .sort((a, b) => Number(!!a.system.secondary) - Number(!!b.system.secondary)),
        isDeath: actor.system.deathMoveViable,
        beastformPortrait: getBeastformPortrait(actor),
        quickAccess,
        quickAccessItems,
        unarmedAttack,
        weapons,
        armors,
        loadoutCards,
        favoritesDisplayMode,
        actorPicker: buildActorPickerContext(actor),
      };
    }

    static _attachListeners() {
      if (!this.element || !this.currentActor) return;

      const actor = this.currentActor;

      attachHopeListeners(this.element, actor);
      attachResourceListeners(this.element, actor);
      attachToggleResourceListeners(this.element, actor);
      attachTraitRollListeners(this.element, actor);
      attachDowntimeListeners(this.element, actor);

      this.element.querySelector(".resource-manager")?.addEventListener("click", (event) => {
        toggleResourceManagement(event, event.currentTarget, actor);
      });

      this.element.querySelector(".armor-details-btn")?.addEventListener("click", (event) => {
        toggleArmorManagement(event, event.currentTarget, actor);
      });

      this.element.querySelectorAll("[data-action='openSheet']").forEach((el) => {
        el.addEventListener("click", () => actor.sheet?.render(true));
      });

      this.element.querySelectorAll("[data-action='makeDeathMove']").forEach((el) => {
        el.addEventListener("click", async () => {
          await new game.system.api.applications.dialogs.DeathMove(actor).render({ force: true });
        });
      });

      attachFavoritesListeners(this.element, actor, { isMinisheet: true });
      attachActorPickerListeners(this.element);

      // Tab button toggle — Quick Access mode renders one button, Standard
      // mode renders two (Inventory + Hand) — either way each button just
      // opens/closes its own window.
      const windowSelectorFor = (target) => {
        if (target === "cardHand") return ".card-hand-window";
        if (target === "inventory") return ".inventory-window";
        return ".favorites-window";
      };

      // Inventory and Hand are both meant to behave like persistent HUD
      // elements, not popups — they only close via their own toggle button,
      // never from an outside click, and remember whether they were left
      // open across a minisheet remount (reselecting a token, reloading).
      const isPersistentTarget = (target) => target === "cardHand" || target === "inventory";
      const setPersistentOpenState = (target, value) => {
        if (target === "cardHand") setCardHandOpenState(value);
        else if (target === "inventory") setInventoryOpenState(value);
      };

      this.element.querySelectorAll(".tab-button").forEach((btn) => {
        btn.addEventListener("click", (event) => {
          event.stopPropagation();
          const targetWindow = this.element.querySelector(windowSelectorFor(btn.dataset.handTarget));
          const isActive = targetWindow?.classList.contains("active");
          const nextActive = !isActive;
          targetWindow?.classList.toggle("active", nextActive);
          btn.classList.toggle("active", nextActive);
          if (isPersistentTarget(btn.dataset.handTarget)) setPersistentOpenState(btn.dataset.handTarget, nextActive);
        });
      });

      // Filter/reorder popovers — quick on-the-fly panels next to the
      // Inventory and Hand buttons. Two separate .hand-filter-btn elements
      // can exist now (Inventory's own filter, Hand's own reorder list —
      // Hand has no filter of its own any more: with weapons/consumables
      // moved to Inventory, everything Hand shows is a real card, so
      // there's nothing left to hide), each paired with the popover that's
      // its own sibling within the same .tab-button-group, dispatching to a
      // different render function based on its own data-action.
      this.element.querySelectorAll(".hand-filter-btn").forEach((filterBtn) => {
        filterBtn.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          const popover = filterBtn.closest(".tab-button-group")?.querySelector(".hand-filter-popover");
          if (!popover) return;
          const isActive = popover.classList.contains("active");
          if (!isActive) {
            if (filterBtn.dataset.action === "toggleInventoryFilters") renderInventoryFilterPopover(popover, this.element, actor);
            else if (filterBtn.dataset.action === "toggleHandReorder") renderCardHandReorderPopover(popover, this.element, actor);
          }
          popover.classList.toggle("active", !isActive);
          filterBtn.classList.toggle("active", !isActive);
        });
      });

      // Close on outside click — remove previous listener before adding new one
      if (this._outsideClickListener) {
        document.removeEventListener("click", this._outsideClickListener);
      }

      this._outsideClickListener = (event) => {
        if (!this.element) return;
        this.element.querySelectorAll(".tab-button").forEach((btn) => {
          if (isPersistentTarget(btn.dataset.handTarget)) return;
          const targetWindow = this.element.querySelector(windowSelectorFor(btn.dataset.handTarget));
          if (!targetWindow?.classList.contains("active")) return;
          if (!targetWindow.contains(event.target) && !event.target.closest(".tab-button")) {
            targetWindow.classList.remove("active");
            btn.classList.remove("active");
          }
        });

        this.element.querySelectorAll(".hand-filter-popover").forEach((filterPopover) => {
          const filterBtn = filterPopover.closest(".tab-button-group")?.querySelector(".hand-filter-btn");
          if (filterPopover.classList.contains("active") && !filterPopover.contains(event.target) && event.target !== filterBtn && !filterBtn?.contains(event.target)) {
            filterPopover.classList.remove("active");
            filterBtn?.classList.remove("active");
          }
        });
      };

      document.addEventListener("click", this._outsideClickListener);
    }
    static _onUpdateActiveEffect(effect, _changed, _options, _userId) {
      // Effects can be embedded on the actor directly, or on an item owned by
      // the actor — `effect.parent instanceof Actor` distinguishes the two
      // cases. NOT `effect.parent?.parent ?? effect.parent`: for an unlinked
      // token's synthetic actor, Actor#parent returns the TokenDocument
      // (always truthy, unlike a world actor's undefined), so that pattern
      // silently resolved to the token instead of the actor and never
      // matched. Compared by .uuid, not ===, for the same reason as
      // _onUpdateItem above.
      const parentActor = effect.parent instanceof Actor ? effect.parent : effect.parent?.parent;
      if (parentActor?.uuid === this.currentActor?.uuid) this._render();
    }
  }

  // Token-selection-driven display now goes through minisheet-pin.js's
  // shared controlToken listener (see its own header comment) instead of a
  // listener bound here — that's what lets the toggle button gate display
  // and lets a pinned actor take over with no token controlled at all.
  Hooks.on("updateActor", CharacterMiniSheet._onUpdateActor.bind(CharacterMiniSheet));
  Hooks.on("clientSettingChanged", (key) => {
    if (key === "daggerheart-enhanced-ui.minisheetStyle") CharacterMiniSheet._render();
  });
  Hooks.on("updateItem", CharacterMiniSheet._onUpdateItem.bind(CharacterMiniSheet));
  Hooks.on("createItem", CharacterMiniSheet._onItemsChanged.bind(CharacterMiniSheet));
  Hooks.on("deleteItem", CharacterMiniSheet._onItemsChanged.bind(CharacterMiniSheet));
  // create/delete too, not just update — the Effects & Conditions bar needs
  // to pick up a status effect the instant it's applied/removed, not only
  // when an existing effect's own data changes.
  Hooks.on("createActiveEffect", CharacterMiniSheet._onUpdateActiveEffect.bind(CharacterMiniSheet));
  Hooks.on("updateActiveEffect", CharacterMiniSheet._onUpdateActiveEffect.bind(CharacterMiniSheet));
  Hooks.on("deleteActiveEffect", CharacterMiniSheet._onUpdateActiveEffect.bind(CharacterMiniSheet));

  Hooks.on("renderEnhancedCharacterSheet", (app) => {
    if (app.actor === CharacterMiniSheet.currentActor) {
      CharacterMiniSheet._teardown();
    }
  });

  Hooks.on("closeEnhancedCharacterSheet", () => syncPinnedMinisheet());

  _characterMiniSheetRef = CharacterMiniSheet;
}
