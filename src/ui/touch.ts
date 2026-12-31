import { weaponSlots } from "../content/equipment";
import type { Game } from "../game/game";
import { tr } from "../i18n/i18n";
import { element } from "./elements";

export function touchControls(pad: HTMLElement) {
  const weapons = weaponSlots.map(([index, key]) => {
    const button = element(`[data-k=${key}]`, HTMLButtonElement, pad);
    return {
      index,
      button,
      label: element("b", HTMLElement, button),
      ammo: element("small", HTMLElement, button),
      cooldown: -1,
    };
  });
  const kits = element("[data-k=repair] small", HTMLElement, pad);
  const update = ({ p, spec }: Game) => {
    for (const weapon of weapons) {
      const { index, button, ammo } = weapon,
        w = spec.wp[index];
      const count = w.ammo > 0 ? String(p.ammo[index]) : "∞";
      if (ammo.textContent !== count) ammo.textContent = count;
      const cooldown = w.cd > 0.5 ? Math.round(Math.min(1, p.cd[index] / w.cd) * 100) : 0;
      if (weapon.cooldown !== cooldown) {
        weapon.cooldown = cooldown;
        button.style.setProperty("--c", String(cooldown));
      }
    }
    if (kits.textContent !== String(p.kits)) kits.textContent = String(p.kits);
  };
  return {
    show(game: Game) {
      for (const { index, label } of weapons) label.textContent = tr(game.spec.wp[index].short);
      update(game);
    },
    update,
  };
}
