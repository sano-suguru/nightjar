import { LISTS, type Slot, type Loadout } from "../../content/equipment";

export function purchase(
  account: { own: string[]; money: number; lo: Loadout },
  slot: Slot,
  id: string,
) {
  const part = LISTS[slot].find((item) => item.id === id);
  if (!part || account.money < part.price || account.own.includes(id)) return false;
  account.money -= part.price;
  account.own.push(id);
  account.lo[slot] = id;
  return true;
}
