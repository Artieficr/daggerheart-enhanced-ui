import { FloatingTabs } from "../floating-tabs.js";
import {
  attachDieResourceListeners,
  attachSimpleResourceListeners,
  attachUsesResourceListeners,
  dismissHoverTooltip,
  modifyActorResource,
  getActorAttackContext,
  prepareActorEffectsData,
  prepareNPCFeatures,
  rollActorAttackDamage,
  setCardDescriptionOpen,
  toggleActorResource,
  toggleCardDescription,
} from "../helpers.js";

export function registerAdversarySheet() {
  if (game.system.id !== "daggerheart") return;

  const registeredSheets = CONFIG.Actor.sheetClasses.adversary || {};
  const daggerheartSheet = registeredSheets["daggerheart.AdversarySheet"];
  if (!daggerheartSheet) return;

  const DaggerheartAdversarySheet = daggerheartSheet.cls;

  class EnhancedAdversarySheet extends DaggerheartAdversarySheet {
    collapsedCategories = [];
    openCards = new Set();
    tabs = {};
    floatingTabs = null;

    static DEFAULT_OPTIONS = foundry.utils.mergeObject(
      super.DEFAULT_OPTIONS,
      {
        classes: ["daggerheart", "sheet", "actor", "enhanced-ui", "enhanced-adversary"],
        window: { controls: [] },
        position: { width: 750, height: 750 },
        actions: {
          useActorAttack: EnhancedAdversarySheet._onUseActorAttack,
          toggleCategory: EnhancedAdversarySheet._onToggleCategory,
        },
      },
      { inplace: false },
    );

    static PARTS = {
      sidebar: {
        template: "modules/daggerheart-enhanced-ui/templates/sheets/adversaries/adversary-sheet-sidebar.hbs",
      },
      mainSheet: {
        template: "modules/daggerheart-enhanced-ui/templates/sheets/adversaries/adversary-sheet-main.hbs",
      },
      limited: {
        template: "systems/daggerheart/templates/sheets/actors/character/limited.hbs", // Use system's limited template
      },
    };

    async close(options = {}) {
      if (this.floatingTabs) {
        this.floatingTabs.close();
        this.floatingTabs = null;
      }
      return super.close(options);
    }

    async _prepareContext(options) {
      const context = await super._prepareContext(options);

      const typeEntry = CONFIG.DH.ACTOR.allAdversaryTypes()[this.document.system.type];
      context.adversaryTypeLabel = typeEntry?.label
        ? game.i18n.localize(typeEntry.label)
        : (this.document.system.type ?? "");

      context.tabsPosition = game.settings.get("daggerheart-enhanced-ui", "tabsPosition");
      context.showTooltip = game.settings.get("daggerheart-enhanced-ui", "showTooltip");

      await this._prepareNotesContext(context, options);

      if (Object.keys(this.tabs).length === 0) {
        this.tabs = {
          features: {
            id: "features",
            label: game.i18n.localize("DAGGERHEART.GENERAL.Tabs.features"),
            icon: "fa-solid fa-list-ul",
            active: true,
          },
          effects: {
            id: "effects",
            label: game.i18n.localize("DAGGERHEART.GENERAL.Tabs.effects"),
            icon: "fa-solid fa-sparkles",
            active: false,
          },
          notes: {
            id: "notes",
            label: game.i18n.localize("DAGGERHEART.GENERAL.Tabs.notes"),
            icon: "fa-solid fa-feather-pointed",
            active: false,
          },
        };
      }

      context.tabs = this.tabs;

      context.currentFear = game.settings.get(CONFIG.DH.id, CONFIG.DH.SETTINGS.gameSettings.Resources.Fear);

      context.hasExperiences = Object.keys(this.actor.system.experiences ?? {}).length > 0;

      if (options.isFirstRender && this.collapsedCategories.length === 0) {
        this.collapsedCategories = this.actor.getFlag("daggerheart-enhanced-ui", "collapsedCategories") || [];
      }
      context.collapsedCategories = this.collapsedCategories || [];

      await this._prepareSidebarContext(context, options);
      context.pools = this._preparePools(context.adversaryTags);
      Object.assign(context, this._prepareColossusParts(context.colossusData));
      Object.assign(context, getActorAttackContext(this.actor.system.attack));
      context.attackRange = this.actor.system.attack?.range;

      await this._prepareFeaturesData(context);
      await this._prepareEffectsData(context);

      return context;
    }

    async _prepareFeaturesData(context) {
      if (typeof this._prepareFeaturesContext === "function") {
        await this._prepareFeaturesContext(context, {});
      }

      const featureItems = [...(context.features ?? []), ...(context.evolutionFeatures ?? [])];

      context.adversaryFeatures = await prepareNPCFeatures(this.actor, featureItems);
    }

    /** The pools in use, each with the feature that gives it, which can belong to another adversary in the scene. */
    _preparePools(activeTags = []) {
      if (!activeTags.length) return [];

      const { scene } = this.document.token ?? this.document.getActiveTokens()[0] ?? {};
      const features = [this.actor, ...(scene?.tokens.map((token) => token.actor) ?? [])].flatMap((actor) => actor?.system.features ?? []);
      return Object.entries(this.actor.system.tags)
        .filter(([, tag]) => activeTags.includes(tag))
        .map(([id, { label, pool }]) => ({
          id,
          label,
          pool,
          feature: features.find((item) => item.system.pools?.some(({ tag }) => tag === id)),
        }));
    }

    /**
     * Cards for the framework and parts of a colossus.
     * @param {object} [colossusData] From the system's sidebar context. Only set for a colossus
     */
    _prepareColossusParts(colossusData) {
      const parts = colossusData?.actors ?? [];
      return {
        colossusParts: parts.map(({ actor, role, active }) => ({
          uuid: actor?.uuid,
          name: actor?.name ?? game.i18n.format("DAGGERHEART.GENERAL.missingX", { x: game.i18n.localize("DOCUMENT.Actor") }),
          img: actor?.img,
          framework: role === "framework",
          current: actor?.uuid === this.document.uuid,
          active,
        })),
        // The system can only place parts from the framework's token
        canPlaceColossusParts:
          !!colossusData?.isFramework &&
          !!this.document.token &&
          parts.some(({ actor, role }) => role === "part" && actor && !actor.token),
      };
    }

    async _prepareEffectsData(context) {
      const { activeEffects, inactiveEffects } = await prepareActorEffectsData(this.actor);
      context.activeEffects = activeEffects;
      context.inactiveEffects = inactiveEffects;
    }

    async _prepareNotesContext(context, options) {
      await super._prepareNotesContext(context, options);

      if (context.notes?.value) {
        context.notes.enriched = await foundry.applications.ux.TextEditor.enrichHTML(context.notes.value, {
          relativeTo: this.document,
          rollData: this.actor.getRollData(),
        });
      }
    }

    _onRender(context, options) {
      super._onRender(context, options);

      this.element.id = "enhanced-ui-sheet";
      this._element = this.element;

      this.element.addEventListener("mousemove", dismissHoverTooltip);

      const tabsPosition = game.settings.get("daggerheart-enhanced-ui", "tabsPosition");

      if (tabsPosition === "floating") {
        if (!this.floatingTabs) {
          this.floatingTabs = new FloatingTabs(this, this.tabs);
          this.floatingTabs.render(true);
        } else {
          this.floatingTabs.tabs = this.tabs;
          this.floatingTabs.render(false, { parts: ["tabs"] });
        }
      } else {
        // Close floating tabs if they exist
        if (this.floatingTabs) {
          this.floatingTabs.close();
          this.floatingTabs = null;
        }
      }

      this._restoreCardStates();
    }

    _restoreCardStates() {
      this.openCards.forEach((uuid) => {
        const header = this.element.querySelector(`.card-container.header[data-item-uuid="${uuid}"]`);
        if (header) {
          const cardWrapper = header.closest(".card-wrapper");
          const description = cardWrapper?.querySelector(".card-container.description");
          setCardDescriptionOpen(description, true, { animate: false });
        }
      });
    }

    _attachPartListeners(partId, htmlElement, options) {
      super._attachPartListeners?.(partId, htmlElement, options);
      this._attachResourceListeners(htmlElement);
      this._attachAdversaryAttackListener(htmlElement);
      this._attachCardListeners(htmlElement);
      attachUsesResourceListeners(htmlElement);
      attachSimpleResourceListeners(htmlElement);
      attachDieResourceListeners(htmlElement);
      this._attachDiceResourceListeners(htmlElement);
      this._attachActionListeners(htmlElement);
      this._attachBasicTabListeners(htmlElement);
    }

    _attachResourceListeners(htmlElement) {
      htmlElement.querySelectorAll('[data-action="modifyResource"]').forEach((element) => {
        element.addEventListener("click", (event) => modifyActorResource(event, this.actor, element));
        element.addEventListener("contextmenu", (event) => modifyActorResource(event, this.actor, element));
      });

      htmlElement.querySelectorAll('[data-action="toggleResource"]').forEach((element) => {
        element.addEventListener("click", (event) => toggleActorResource(event, this.actor, element));
        element.addEventListener("contextmenu", (event) => {
          event.preventDefault();
          toggleActorResource(event, this.actor, element);
        });
      });
    }

    _attachAdversaryAttackListener(htmlElement) {
      htmlElement.querySelectorAll(".actor-attack-roll").forEach((button) => {
        button.addEventListener("click", async (event) => {
          event.preventDefault();
          event.stopPropagation();

          await rollActorAttackDamage(event, this.actor);
        });
      });
    }

    _attachCardListeners(htmlElement) {
      const cardNameContainers = htmlElement.querySelectorAll(".card-text, .card-resource");
      cardNameContainers.forEach((nameContainer) => {
        nameContainer.addEventListener("click", (event) => {
          if (event.target.closest('.card-controls, [data-action="useItem"], [data-action="useActorAttack"], [data-action="useAction"], .uses-resource, .actor-attack-roll, .simple-resource, .die-resource, .dice-resource')) return;

          const cardWrapper = nameContainer.closest(".card-wrapper");
          if (!cardWrapper) return;

          const description = cardWrapper.querySelector(".card-container.description");
          const itemUuid = nameContainer.closest("[data-item-uuid]")?.dataset.itemUuid;

          if (description && itemUuid) {
            const isNowOpen = toggleCardDescription(description);
            if (isNowOpen) {
              this.openCards.add(itemUuid);
            } else {
              this.openCards.delete(itemUuid);
            }
          }
        });
      });
    }

    _attachDiceResourceListeners(htmlElement) {
      htmlElement.querySelectorAll(".dice-resource").forEach((resource) => {
        resource.querySelectorAll(".dice-value").forEach((diceValue) => {
          diceValue.addEventListener("click", async (event) => {
            event.stopPropagation();
            const itemUuid = diceValue.closest("[data-item-uuid]")?.dataset.itemUuid;
            const item = await fromUuid(itemUuid);
            const diceIndex = diceValue.dataset.dice;
            const currentState = item.system.resource.diceStates[diceIndex];
            if (!currentState) return;
            await item.update({
              [`system.resource.diceStates.${diceIndex}.used`]: !currentState.used,
            });
          });
        });
      });
    }

    _attachActionListeners(htmlElement) {
      htmlElement.querySelectorAll('[data-action="useAction"]').forEach((button) => {
        button.addEventListener("click", async (event) => {
          event.preventDefault();
          event.stopPropagation();

          const itemUuid = button.dataset.itemUuid;
          const actionId = button.dataset.actionId;
          if (!itemUuid || !actionId) return;

          const item = await fromUuid(itemUuid);
          if (!item) return;

          const action = item.system.actions?.get(actionId);
          if (!action) return;

          await action.use(event);
        });
      });
    }

    _attachBasicTabListeners(htmlElement) {
      htmlElement.querySelectorAll(".basic-tabs .tab-button").forEach((btn) => {
        btn.addEventListener("click", async (event) => {
          event.preventDefault();
          const tabId = btn.dataset.tab;

          Object.keys(this.tabs).forEach((key) => {
            this.tabs[key].active = key === tabId;
          });

          await this.render(true);
        });
      });
    }

    static async _onUseActorAttack(event, target) {
      const action = this.actor.system.attack;
      await action?.use(event);
    }

    static async _onToggleCategory(event, target) {
      const wrapper = target.closest(".category-wrapper");
      if (!wrapper) return;

      wrapper.classList.toggle("collapsed");

      const categoryId = wrapper.dataset.categoryId;
      if (!categoryId) return;

      const isCollapsed = wrapper.classList.contains("collapsed");

      if (isCollapsed) {
        if (!this.collapsedCategories.includes(categoryId)) {
          this.collapsedCategories.push(categoryId);
        }
      } else {
        const index = this.collapsedCategories.indexOf(categoryId);
        if (index > -1) {
          this.collapsedCategories.splice(index, 1);
        }
      }
      this.actor.setFlag("daggerheart-enhanced-ui", "collapsedCategories", [...this.collapsedCategories]);
    }

    async render(options = {}, _options = {}) {
      if (this.actor.limited && !this.actor.isOwner) {
        const systemSheet = CONFIG.Actor.sheetClasses.adversary["daggerheart.AdversarySheet"];
        if (systemSheet) {
          const defaultSheet = new systemSheet.cls({ document: this.actor });
          return defaultSheet.render(true, _options);
        }
      }
      return super.render(options, _options);
    }
  }

  foundry.applications.apps.DocumentSheetConfig.registerSheet(Actor, "daggerheart", EnhancedAdversarySheet, {
    types: ["adversary"],
    makeDefault: true,
    label: "DH Enhanced UI",
  });

  Hooks.on("updateSetting", (setting) => {
    if (setting.key !== `${CONFIG.DH.id}.${CONFIG.DH.SETTINGS.gameSettings.Resources.Fear}`) return;

    canvas.tokens.placeables
      .filter((t) => t.actor?.type === "adversary")
      .forEach((t) => {
        const sheet = t.actor?.sheet;
        if (sheet instanceof EnhancedAdversarySheet && sheet.rendered) {
          sheet.render();
        }
      });
  });
}
