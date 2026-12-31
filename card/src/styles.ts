import { css } from "lit";

export const styles = css`
  :host {
    display: block;
    container-type: inline-size;
    --tx: var(--primary-text-color);
    --tx2: var(--secondary-text-color);
    --sf: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    --sf2: color-mix(in srgb, var(--primary-text-color) 13%, transparent);
    --ln: color-mix(in srgb, var(--primary-text-color) 45%, transparent);
    --page: var(--ha-dialog-surface-background, var(--card-background-color));
    --up: var(--card-background-color);
  }
  :host([hidden]) { display: none; }
  ha-card { --pri: var(--primary-color); padding: 16px; color: var(--tx); font-size: 14px; line-height: 20px; }
  ha-card.plain { padding: 0; background: none; border: 0; box-shadow: none; border-radius: 0; backdrop-filter: none; overflow: visible; }
  ha-card.dark { --up: color-mix(in srgb, var(--primary-text-color) 18%, var(--card-background-color)); }
  /* A fixed number of rows in the grid: it scrolls inside. */
  ha-card.fit { height: 100%; overflow: hidden auto; }
  * { box-sizing: border-box; }
  :where(button, input, select) { font: inherit; color: inherit; margin: 0; -webkit-tap-highlight-color: transparent; }
  :where(button) { border: 0; background: none; padding: 0; cursor: pointer; text-align: start; }
  :focus-visible { outline: 2px solid var(--pri); outline-offset: 2px; }
  svg { fill: currentColor; display: block; flex: none; width: 24px; height: 24px; }
  .col { display: flex; flex-direction: column; gap: 12px; }
  .hs { scrollbar-width: none; }
  .hs::-webkit-scrollbar { display: none; }
  .sub { font-size: 13px; line-height: 18px; color: var(--tx2); }
  .cut { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; }
  .grow { flex: 1; min-width: 0; }
  h2 { margin: 0; font-size: 16px; line-height: 22px; font-weight: 500; }
  h3 { margin: 0 0 8px; font-size: 15px; line-height: 22px; font-weight: 500; }

  .tb { height: 44px; padding: 0 12px; border-radius: 12px; color: color-mix(in srgb, var(--pri) 74%, var(--primary-text-color)); font-weight: 500; white-space: nowrap; }
  .ib { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; flex: none; }
  .sw { position: relative; width: 52px; height: 32px; border-radius: 16px; background: var(--sf2); flex: none; transition: background-color 0.18s; }
  .sw::before { content: ""; position: absolute; inset: -6px 0; }
  .sw::after { content: ""; position: absolute; left: 4px; top: 4px; width: 24px; height: 24px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.4); transition: transform 0.18s; }
  .sw[aria-checked="true"] { background: var(--pri); }
  .sw[aria-checked="true"]::after { transform: translateX(20px); }
  .sw:disabled { opacity: 0.45; cursor: default; }
  .sel { position: relative; display: inline-flex; align-items: center; min-width: 0; }
  .sel select { appearance: none; border: 0; background: var(--sf); height: 44px; border-radius: 12px; padding: 0 38px 0 14px; font-weight: 500; font-size: 15px; max-width: 210px; text-overflow: ellipsis; cursor: pointer; }
  .sel svg { position: absolute; right: 10px; pointer-events: none; }
  .sel option { color: var(--tx); background: var(--card-background-color); }

  .fan { --closed: 44px; --open: 164px; --name: 20px; display: flex; gap: 6px; height: 200px; overflow-x: auto; overflow-y: hidden; overscroll-behavior-x: contain; touch-action: pan-y pinch-zoom; border-radius: 12px; }
  .it { position: relative; flex: 0 0 var(--closed); height: 200px; border-radius: 12px; overflow: hidden; background: var(--sf); }
  .it.on { flex-basis: var(--open); }
  .sec { flex: 0 0 var(--name); height: 200px; display: flex; align-items: center; justify-content: flex-end; writing-mode: vertical-rl; transform: rotate(180deg); font-size: 12px; line-height: var(--name); font-weight: 500; color: var(--tx2); gap: 8px; }
  .sec::before { content: ""; order: 1; flex: 1; width: 1px; min-height: 12px; background: var(--ln); }
  .sec span { max-height: 160px; }
  .it::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px var(--sf2); pointer-events: none; }
  .strip { display: flex; flex-direction: column; width: 100%; height: 100%; }
  .strip:focus-visible { outline-offset: -3px; border-radius: 12px; }
  .pal { display: flex; flex-direction: column; height: 80px; width: 100%; }
  .pal > span { flex: 1 1 0; }
  .vn { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; writing-mode: vertical-rl; transform: rotate(180deg); font-weight: 500; font-size: 13px; line-height: 15px; padding: 8px 0; }
  .vn span { max-height: 100%; }
  .panel { position: absolute; inset: 0; width: var(--open); animation: in 0.3s both; }
  .panel img { display: block; width: 100%; height: 130px; object-fit: cover; }
  .panel .t { padding: 9px 12px 0; }
  .panel b { display: block; font-size: 15px; font-weight: 500; }
  .acts { position: absolute; top: 0; left: 0; right: 0; display: flex; justify-content: space-between; }
  .rb { width: 44px; height: 44px; display: grid; place-items: center; color: #fff; }
  .rb > span { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: rgba(0, 0, 0, 0.55); }
  .rb svg { width: 20px; height: 20px; }
  .bar { display: flex; height: 8px; overflow: hidden; }
  .bar > span { flex: 1 0 0; transition: background-color 1s linear; }
  @keyframes in { from { opacity: 0.2; } to { opacity: 1; } }
  .hint { min-height: 84px; border-radius: 12px; background: var(--sf); padding: 12px 16px; display: flex; align-items: center; gap: 14px; }
  .hint svg { color: var(--tx2); }
  .run { min-height: 60px; border-radius: 12px; background: var(--sf); padding: 8px 8px 8px 14px; display: flex; align-items: center; gap: 12px; }
  .run b { display: block; font-weight: 500; }
  .run button { display: flex; align-items: center; gap: 6px; flex: none; height: 44px; padding: 0 14px 0 10px; border-radius: 12px; background: var(--sf2); font-weight: 500; }
  .run svg { width: 20px; height: 20px; }
  .fan .hint { width: 100%; min-height: 100%; }

  .find { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; gap: 4px; padding: 4px 0; background: var(--page); }
  .find label { position: relative; flex: 1; display: flex; align-items: center; }
  .find label svg { position: absolute; left: 12px; width: 22px; color: var(--tx2); }
  .find input { width: 100%; height: 44px; border: 0; border-radius: 12px; background: var(--sf); padding: 0 14px 0 42px; font-size: 16px; }
  .find input::placeholder { color: var(--tx2); opacity: 1; }
  .grp { content-visibility: auto; contain-intrinsic-size: auto var(--h); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; padding: 5px; margin: 0 -5px; }
  .tile { position: relative; height: 92px; border-radius: 12px; overflow: hidden; background: var(--sf); }
  .tile.on { outline: 3px solid var(--pri); outline-offset: 2px; }
  .hit { position: absolute; inset: 0; width: 100%; height: 100%; }
  .tile img { position: absolute; inset: 0; width: 100%; height: calc(100% - 7px); object-fit: cover; }
  .tile .bar { position: absolute; left: 0; right: 0; bottom: 0; height: 7px; }
  .cap { position: absolute; left: 0; right: 0; bottom: 7px; padding: 22px 8px 6px; color: #fff; font-size: 13px; line-height: 16px; font-weight: 500; background: linear-gradient(transparent, rgba(0, 0, 0, 0.72)); }
  .fv { position: absolute; right: 0; top: 0; }
  .fv::before { content: ""; position: absolute; right: 0; top: 0; width: 64px; height: 56px; background: radial-gradient(farthest-side at 100% 0, rgba(0, 0, 0, 0.42), transparent); pointer-events: none; }
  .fv > span { position: relative; background: none; }
  .fv svg { width: 22px; height: 22px; filter: drop-shadow(0 0 1.5px rgba(0, 0, 0, 0.6)); }

  .rng { appearance: none; -webkit-appearance: none; display: block; width: 100%; height: 40px; border-radius: 12px; cursor: pointer; touch-action: pan-y; --p: calc(8px + (100% - 16px) * var(--f)); background: linear-gradient(to right, var(--c, var(--pri)) var(--p), var(--sf) var(--p)); }
  .rng::-webkit-slider-thumb { -webkit-appearance: none; width: 16px; height: 40px; background: linear-gradient(#fff, #fff) center/4px 20px no-repeat; border: 0; filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.6)); }
  .rng::-moz-range-track { background: none; }
  .rng::-moz-range-thumb { width: 16px; height: 40px; border: 0; border-radius: 0; background: linear-gradient(#fff, #fff) center/4px 20px no-repeat; filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.6)); }
  .tm label { display: block; padding-bottom: 2px; }
  .tm > div { display: flex; gap: 8px; }
  .tm .rng { flex: 1; min-width: 0; }
  .num { position: relative; flex: 0 0 84px; display: flex; align-items: center; height: 40px; border-radius: 12px; background: var(--sf); }
  .num input { width: 100%; height: 40px; border: 0; background: none; border-radius: 12px; padding: 0 28px 0 8px; text-align: right; font-size: 16px; appearance: textfield; -moz-appearance: textfield; font-variant-numeric: tabular-nums; }
  .num input::-webkit-inner-spin-button, .num input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
  .num > span { position: absolute; right: 12px; color: var(--tx2); pointer-events: none; }

  .tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; padding: 4px; border-radius: 14px; background: var(--sf); }
  .tabs button { display: flex; align-items: center; gap: 10px; height: 52px; padding: 0 10px; border-radius: 11px; min-width: 0; color: var(--tx2); }
  .tabs button[aria-selected="true"] { background: var(--up); color: var(--tx); box-shadow: 0 1px 3px rgba(0, 0, 0, 0.26); }
  .tabs b { display: block; font-weight: 500; line-height: 18px; }
  .tabs i { display: block; font-style: normal; font-size: 13px; line-height: 17px; }
  .dots { display: flex; flex: none; padding-left: 8px; }
  .dots > span { width: 20px; height: 20px; border-radius: 50%; margin-left: -8px; box-shadow: 0 0 0 1.5px var(--up); transition: background-color 0.9s; }
  .orbs { display: grid; grid-template-columns: repeat(auto-fill, minmax(64px, 1fr)); gap: 12px 4px; padding-top: 6px; align-items: start; }
  .orb { display: flex; flex-direction: column; align-items: center; gap: 10px; min-width: 0; }
  .orb .o { width: 48px; height: 48px; border-radius: 50%; display: grid; place-items: center; outline: 2px solid var(--rc); outline-offset: 3px; transition: background-color 0.6s, transform 0.2s; --mdc-icon-size: 24px; }
  .orb .o ha-state-icon { color: inherit; }
  .orb .on2 { width: 100%; font-size: 12px; line-height: 15px; text-align: center; overflow: hidden; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; }
  .orb.out .o { transform: scale(0.86); outline-width: 1.5px; outline-offset: -1.5px; }
  .orb.out .on2 { color: var(--tx2); }
  .native { min-height: 148px; }
  .seg { display: flex; background: var(--sf); border-radius: 12px; padding: 4px; gap: 4px; margin-bottom: 8px; }
  .seg button { flex: 1; height: 40px; border-radius: 9px; text-align: center; font-weight: 500; }
  .seg button[aria-pressed="true"] { background: var(--up); box-shadow: 0 1px 3px rgba(0, 0, 0, 0.28); }

  @container (min-width: 480px) {
    .fan { --closed: 46px; --open: 226px; }
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { transition: none !important; animation: none !important; }
  }
`;
