# Description

<p align="center">
  <a href="https://github.com/Artieficr/daggerheart-enhanced-ui/releases/latest"><img alt="Current Version" src="https://img.shields.io/github/v/release/Artieficr/daggerheart-enhanced-ui?style=for-the-badge&label=Current%20Version"></a>
  <a href="https://github.com/Artieficr/daggerheart-enhanced-ui/releases"><img alt="Total Download Count" src="https://img.shields.io/github/downloads/Artieficr/daggerheart-enhanced-ui/total?label=Downloads&style=for-the-badge"></a>
  <img alt="Foundry Core Compatible Version" src="https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2FArtieficr%2Fdaggerheart-enhanced-ui%2Fmain%2Fmodule.json&label=Foundry%20Version&query=$.compatibility.verified&colorB=green&style=for-the-badge">
  <a href="https://ko-fi.com/artieficr"><img alt="Ko-fi" src="https://img.shields.io/badge/Ko--fi-Support-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white"></a>
</p>

![Description](.github/assets/mini-sheet-cards-widgets.png)

Alternative actor sheets with UI/UX improvements for Foundryborne's Daggerheart System.

## Requirements

- Foundry VTT v14 (minimum/verified)
- The [Daggerheart](https://github.com/Foundryborne/daggerheart/) game system, version 2.14.0 or newer

## How To

In Foundry's **Add-on Modules** tab, install via manifest URL:<br>
`https://github.com/Artieficr/daggerheart-enhanced-ui/releases/latest/download/module.json`<br>
(or install manually and drop the repo contents into `Data/modules/daggerheart-enhanced-ui/`), then activate the module in your Daggerheart world.

# Credits

This module incorporates code and assets from other projects, restyled to match its own UI:

- **Fork base** — this repo is forked from [Daggerheart Sleek UI](https://github.com/pasoktcm/daggerheart-sleek-ui) by pasoktcm, used under its MIT license.
- **Card Hand panel** — code and visual assets ported from [Card Hand](https://github.com/Happytreedice/happytreedice-daggerheart-card-hand)
  by Happytreedice, used with the author's direct permission. That repository does not
  currently publish a LICENSE file, so this use is under informal permission rather than a
  public license — see [LICENSE](LICENSE) for details.
- **Countdown Tracker widget** — adapted from [Improved Countdowns](https://git.geeks.gay/cosmo/dh-improved-countdowns)
  by CPTN Cosmo, MIT licensed — see [LICENSE](LICENSE).

# Features

![Character sheet](.github/assets/character-sheet.png)

- Clean and organized layout with usability and readability improvements.
- Interactable resources (Hope, HP, Stress, Armor, item usage, etc) with left and right click to quickly manipulate their values.
- Easily readable resource pips for HP, Stress and Armor Slots that resizes based on value (respecting Daggerheart's ceiling of 12, but still great looking at higher values).
- Clickable damage thresholds to easily increase and decrease HP.
- Toggleable and persistent category headers to improve space usage when necessary.
- Better organization of basic features into Heritage, Class and Multiclass category headers.
- Better automation of the Vault, with a dedicated Recall button that increases your stress.
- Displays hope cost availability at a glance, as well as armor slots usage for each armor in your inventory.
- Sidebar equipment and loadout cards functioning as shortcuts to the corresponding domain card or item on the main sheet when clicked.
- Character description questions from DH's core rulebook sheets inside the Biography tab.
- Optional setting that changes the default sidebar's Equipment and Loadout sections with a universal Quick Access section where you can drag anything, create dividers and organize it however you want.
- Adversary, Environment, NPC, Companion and Party Sheets with similar style, layout and usability.
- Mini Sheets for Characters, Adversaries, Environments, Parties and Companions at the bottom of the screen when their token is selected, with easily reachable resources, actions and features. Players also see their own character without a token, for theater of the mind scenes.
- Expanded or Compact Mini Sheet style, with the option to keep Foundry's macro bar visible.
- Rest, Tag Team and Group Roll buttons on the Party Mini Sheet.
- Shared adversary pools on the Adversary Sheet and Mini Sheet.
- Colossus adversaries with a list of their parts and a button to place them on the scene.
- Reload and Versatile buttons on weapons.
- Changes to Foundryborne's default styling and chat cards, with optional fire particles on critical rolls.
- Visual fan of cards representing character features.
- Improved countdown widget.
- Party HP and Stress overview for the GM: click a member to open their Mini Sheet, double click for the full sheet.

# License

This module's own code is MIT licensed — see [LICENSE](LICENSE).

Daggerheart Enhanced UI is not affiliated with, endorsed by, or sponsored by Darrington Press or Critical Role.

This product includes materials from the Daggerheart System Reference Document 1.0, © Critical Role, LLC. under the terms of the Darrington Press Community Gaming (DPCGL) License, available at https://www.darringtonpress.com/license. More information can be found at https://www.daggerheart.com. There are no previous modifications by others.

Darrington Press™ and the Darrington Press authorized work logo are trademarks of Critical Role, LLC and used with permission.

![CGL](.github/assets/DH_CGL_logos_final_full_color.png)

# Disclaimer

This module is not built from scratch. It stands on the work of other creators — see Credits above. What's original here was built by Claude Code, under my direction.

I'm not a Software Engineer. I had ideas for tools and UI I wanted at my own table, but couldn't code them myself. I also couldn't afford hiring a human coder, so I paid for a Claude Code subscription (a manageable spend) instead, and it wrote this module under my supervision.

I don't think LLM coding is just a tool — it's a whole service, and I couldn't have released this without it. I'm generally against AI in creative work, and I recognize the hypocrisy in
that stance given what's under this module's hood — coding has its own creativity, and I owe software engineers an apology for that. I hope the creativity this module frees up at other people's tables is worth something against the cost behind how its code got written.

AI is changing the world, mostly not for the better — but it still opens doors for people trying to be fair and responsible about it.
I want to encourage you, and myself, to keep creativity human: write things, make things, share them, and remember why you're doing it.