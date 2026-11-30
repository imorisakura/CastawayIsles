import { COL, Px, ramp } from "./core";

/** 16x16 inventory icons for the items added with fishing, crabs and treasure. */

function spear() {
  const p = new Px(16, 16);
  p.line(2, 14, 12, 4, COL.wood);
  p.line(3, 14, 12, 5, COL.barkLight);
  p.line(11, 5, 14, 2, COL.rockLight);
  p.set(14, 1, COL.rockTip);
  p.set(13, 3, COL.rock);
  p.line(9, 7, 10, 6, COL.rope);
  p.set(8, 8, COL.ropeDark);
  return p.outline();
}

function shovel() {
  const p = new Px(16, 16);
  p.line(3, 3, 9, 9, COL.wood);
  p.line(3, 4, 8, 9, COL.barkLight);
  p.rect(2, 2, 3, 1, COL.bark);
  p.ellipse(11.5, 11.5, 3, 3, (x, y, nx, ny) => ramp([COL.rockDark, COL.rock, COL.rockLight], 0.6 - (nx + ny) * 0.3, x, y));
  return p.outline();
}

function fishIcon(cooked: boolean) {
  const p = new Px(16, 16);
  const body = cooked ? [COL.barkLight, COL.wood, COL.woodLight] : [COL.mid, COL.shallow, COL.lagoonLight];
  p.ellipse(7, 8, 5.5, 3, (x, y, nx, ny) => ramp(body, 0.6 - ny * 0.4 - nx * 0.1, x, y));
  for (let i = 0; i < 3; i++) {
    p.set(12 + i, 8 - i - 1, body[1]);
    p.set(12 + i, 8 + i, body[1]);
  }
  p.set(4, 7, COL.ink);
  if (cooked) for (const x of [6, 8, 10]) p.line(x, 6, x - 1, 10, COL.barkDeep);
  else {
    p.set(7, 7, COL.white);
    p.set(9, 7, COL.white);
  }
  return p.outline();
}

function crabMeat(cooked: boolean) {
  const p = new Px(16, 16);
  const c = cooked ? [COL.ember, COL.crab, COL.sunset] : [COL.crabDark, COL.crab, COL.crabLight];
  p.ellipse(7, 9, 5, 3.5, (x, y, nx, ny) => ramp(c, 0.6 - (nx + ny) * 0.35, x, y));
  p.ellipse(12, 5, 2.2, 1.8, c[1]);
  p.set(13, 4, c[2]);
  p.rect(5, 8, 3, 2, cooked ? COL.flowerW : COL.shell);
  return p.outline();
}

export function buildIcons(): Record<string, HTMLCanvasElement> {
  return {
    item_fishing_spear: spear().canvas(),
    item_shovel: shovel().canvas(),
    item_raw_fish: fishIcon(false).canvas(),
    item_grilled_fish: fishIcon(true).canvas(),
    item_crab_meat: crabMeat(false).canvas(),
    item_cooked_crab: crabMeat(true).canvas(),
  };
}
