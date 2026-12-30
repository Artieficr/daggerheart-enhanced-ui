import { FloatingTabs } from "../floating-tabs.js";
import {
  attachDieResourceListeners,
  attachSimpleResourceListeners,
  attachUsesResourceListeners,
  dismissHoverTooltip,
  prepareNPCFeatures,
  setCardDescriptionOpen,
  toggleCardDescription,
} from "../helpers.js";

const MODULE_ID = "daggerheart-enhanced-ui";

export function registerNPCSheet() {
  if (game.system.id !== "daggerheart") return;

  const DaggerheartNPCSheet = CONFIG.Actor.sheetClasses.npc?.["daggerheart.NPCSheet"]?.cls;
  if (!DaggerheartNPCSheet) return;

  class EnhancedNPCSheet extends DaggerheartNPCSheet {
    collapsedCategories = null;
    openCards = new Set();
    floatingTabs = null;
    tabs = {
      notes: {
        id: "notes",
        label: game.i18n.localize("DAGGERHEART.GENERAL.Tabs.notes"),
        icon: "fa-solid fa-feather-pointed",
        active: true,
      },
      features: {
        id: "features",
        label: game.i18n.localize("DAGGERHEART.GENERAL.Tabs.features"),
        icon: "fa-solid fa-list-ul",
        active: false,
      },
    };

    static DEFAULT_OPTIONS = foundry.utils.mergeObject(
      super.DEFAULT_OPTIONS,
      {
        classes: ["daggerheart", "sheet", "actor", "enhanced-ui", "enhanced-npc"],
        window: { controls: [] },
        position: { width: 750, height: 630 },
        actions: {
          toggleCategory: EnhancedNPCSheet._onToggleCategory,
        },
      },
      { inplace: false },
    );

    static PARTS = {
      sidebar: {
        template: "modules/daggerheart-enhanced-ui/templates/sheets/npcs/npc-sheet-sidebar.hbs",
      },
      mainSheet: {
        template: "modules/daggerheart-enhanced-ui/templates/sheets/npcs/npc-sheet-main.hbs",
      },
      limited: {
        template: "systems/daggerheart/templates/sheets/actors/character/limited.hbs", // Use system's limited template
      },
    };

    async close(options = {}) {
      this.floatingTabs?.close();
      this.floatingTabs = null;
      return super.close(options);
    }

    async _prepareContext(options) {
      const context = await super._prepareContext(options);

      this.collapsedCategories ??= [...(this.actor.getFlag(MODULE_ID, "collapsedCategories") ?? [])];

      await this._prepareHeaderContext(context, options);
      await this._prepareNotesContext(context, options);
      await this._prepareFeaturesContext(context, options);

      return Object.assign(context, {
        tabs: this.tabs,
        tabsPosition: game.settings.get(MODULE_ID, "tabsPosition"),
        showTooltip: game.settings.get(MODULE_ID, "showTooltip"),
        collapsedCategories: this.collapsedCategories,
        currentFear: game.settings.get(CONFIG.DH.id, CONFIG.DH.SETTINGS.gameSettings.Resources.Fear),
        // The adversary sheet's tabs show these, and skip its attack and effects when they are missing
        adversaryFeatures: await prepareNPCFeatures(this.actor, context.features),
      });
    }

    _onRender(context, options) {
      super._onRender(context, options);

      this.element.id = "enhanced-ui-sheet";
      this.element.addEventListener("mousemove", dismissHoverTooltip);

      if (context.tabsPosition === "floating") {
        if (this.floatingTabs) {
          this.floatingTabs.render(false, { parts: ["tabs"] });
        } else {
          this.floatingTabs = new FloatingTabs(this, this.tabs);
          this.floatingTabs.render(true);
        }
      } else {
        this.floatingTabs?.close();
        this.floatingTabs = null;
      }

      for (const uuid of this.openCards) {
        const header = this.element.querySelector(`.card-container.header[data-item-uuid="${uuid}"]`);
        const description = header?.closest(".card-wrapper").querySelector(".card-container.description");
        if (description) setCardDescriptionOpen(description, true, { animate: false });
      }
    }

    _attachPartListeners(partId, htmlElement, options) {
      super._attachPartListeners?.(partId, htmlElement, options);
      attachUsesResourceListeners(htmlElement);
      attachSimpleResourceListeners(htmlElement);
      attachDieResourceListeners(htmlElement);

      htmlElement.querySelectorAll(".card-text, .card-resource").forEach((el) => {
        el.addEventListener("click", (event) => this._onToggleCard(event, el));
      });
      htmlElement.querySelectorAll('[data-action="useAction"]').forEach((button) => {
        button.addEventListener("click", async (event) => {
          event.preventDefault();
          event.stopPropagation();
          const item = await fromUuid(button.dataset.itemUuid);
          await item?.system.actions?.get(button.dataset.actionId)?.use(event);
        });
      });
      htmlElement.querySelectorAll(".basic-tabs .tab-button").forEach((button) => {
        button.addEventListener("click", (event) => {
          event.preventDefault();
          for (const tab of Object.values(this.tabs)) tab.active = tab.id === button.dataset.tab;
          this.render();
        });
      });
    }

    _onToggleCard(event, element) {
      if (event.target.closest(".uses-resource, .simple-resource, .die-resource, .dice-resource")) return;

      const card = element.closest(".card-wrapper");
      const description = card?.querySelector(".card-container.description");
      if (!description) return;

      if (toggleCardDescription(description)) this.openCards.add(card.dataset.itemUuid);
      else this.openCards.delete(card.dataset.itemUuid);
    }

    static _onToggleCategory(event, target) {
      const wrapper = target.closest(".category-wrapper");
      const { categoryId } = wrapper.dataset;
      const collapsed = wrapper.classList.toggle("collapsed");
      this.collapsedCategories = this.collapsedCategories.filter((id) => id !== categoryId);
      if (collapsed) this.collapsedCategories.push(categoryId);
      this.actor.setFlag(MODULE_ID, "collapsedCategories", this.collapsedCategories);
    }

    async render(options = {}, _options = {}) {
      if (this.actor.limited && !this.actor.isOwner) {
        return new DaggerheartNPCSheet({ document: this.actor }).render(true, _options);
      }
      return super.render(options, _options);
    }
  }

  foundry.applications.apps.DocumentSheetConfig.registerSheet(Actor, "daggerheart", EnhancedNPCSheet, {
    types: ["npc"],
    makeDefault: true,
    label: "DH Enhanced UI",
  });

  // Feature cards show whether there is enough Fear for them
  Hooks.on("updateSetting", (setting) => {
    if (setting.key !== `${CONFIG.DH.id}.${CONFIG.DH.SETTINGS.gameSettings.Resources.Fear}`) return;
    for (const app of foundry.applications.instances.values()) if (app instanceof EnhancedNPCSheet) app.render();
  });
}
