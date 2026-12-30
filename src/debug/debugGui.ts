import { lensCoverage } from '../effects/lensMud.ts';
import { screenCover } from '../effects/screenRain.ts';
import { cabMistCover } from '../effects/cabMist.ts';
import { debugLens } from '../vehicle/glass.ts';
import { plateOf } from '../vehicle/ownPlates.ts';
import GUI from 'lil-gui';
import { getTuningGroups, exportTuning } from '../core/tuning.ts';
import { FAULT_KINDS, PLASTIC_PIECES, PLASTIC_WORDS } from '../vehicle/faults.ts';
import { applicableQuirks, featuresOf, bulbLamps } from '../vehicle/quirks.ts';
import { categoryOf, sortTuneGroups } from './tuneCategories.ts';
import { buildGirlsTab } from './girlsTab.ts';
import { buildFrameTime } from './frameTimeFolder.ts';
import { buildSeeds, type SeedsGame } from './seedsFolder.ts';
import { setQuirk, setBlownBulb, setBodge, setOddTyre, oddTyreName, setFault, clearFaults, putRight, setCrackedPlastic, setTiedPlastic, problemSummary, quirkLabel, startWarm, switchOff, engineReadouts, setStarterStuck } from './vehicleDebug.ts';
import { netCharge } from '../engine/charging.ts';
import { sickness, sickEvidence } from '../npc/keepAlive.ts';
import { BRANDS, WHEEL_NAMES } from '../vehicle/tyres.ts';
import { LIGHT_MODES } from '../vehicle/lightSwitch.ts';
import { STATIONS } from '../audio/radioStation.ts';
import { SIGNAL_MODES } from '../vehicle/indicators.ts';
import { DRIVE_MODES } from '../vehicle/driveMode.ts';
import { RANGES, setRange } from '../vehicle/manualDrivetrain.ts';
import { canStick } from '../vehicle/stickyStarter.ts';
import { Trace, TRACE_LINES } from './trace.ts';
import { angleName, BLADE_ANGLE_OF } from '../vehicle/snowBlade.ts';
import { chainWheels } from '../vehicle/snowChains.ts';
import { addRadioMusic, describeRadioStation, setAllRadios } from '../vehicle/radiosHost.ts';
import { debugBack, debugLoad, debugUnload } from './loadDebug.ts';
import type { Controller } from 'lil-gui';
import { entryOf, toastText, type PanelGame } from './girlsTab.ts';
import type { GameCall } from './girlActions.ts';
import type { SceneUnit } from './sceneSetups.ts';
import type { TreeUnit } from '../console/tree/vehicles.ts';
import type * as loadDebug from './loadDebug.ts';
import type * as glass from '../vehicle/glass.ts';
import type { Lens } from '../effects/lensMud.ts';
import type { Winch } from '../items/winch.ts';
import type { TowRope } from '../items/towRope.ts';
import type { TowHost } from '../items/towHost.ts';
import type { ToolsHost } from '../items/toolsHost.ts';
import type { MowBlade } from '../world/mowing.ts';
import type { TyreSet } from '../vehicle/tyres.ts';
import type { Input } from '../core/input.ts';
import type { DEFAULT_KEEPALIVE_PARAMS } from '../npc/keepAlive.ts';
import type { TuningEntry, TuningRange } from '../core/tuning.ts';
import { isObjectLike, prop } from '../core/saveData.ts';
import { needs } from '../core/needs.ts';
import { FOR_SALE } from '../farm/classifieds.ts';
import { SPAWN_CONDITIONS, spawnVehicle, removeVehicle, farmGame } from '../farm/spawnVehicle.ts';

/** A vehicle as the Vehicles tab reads and sets it: as the scenes and the console's tree do. */
export type PanelUnit = PanelGame['units'][number] & SceneUnit & TreeUnit & {
  spec: { tyreSize?: string };
  /** where it was first put on the farm (game.ts, farm/deliveryJoin.ts) */
  where?: string;
};

/** The game as the panel reads it: as the Girls tab does, and the vehicles and their kit for the Vehicles tab. */
export type DebugGame = Omit<PanelGame, keyof DebugUnits> & DebugUnits & DebugOwnGame & Pick<SeedsGame, 'seed' | 'farmSeed' | 'farm'>;

/** The vehicles, as the Vehicles tab reads them: each with all it reads. */
interface DebugUnits {
  units: PanelUnit[];
  riddenUnit: PanelUnit | null;
  // The mower's blade (world/mowHost.ts), on the vehicle picked.
  bladeOf(unit: PanelUnit): MowBlade;
  toggleBlade(unit: PanelUnit): unknown;
}

interface DebugOwnGame {
  lastUnit: PanelUnit;
  interaction: { focused?: { unit?: PanelUnit | null } | null };
  input: Pick<Input, 'exitPointerLock' | 'requestPointerLock'>;
  winch: Winch | null;
  towRope: TowRope;
  towing: TowHost;
  tools: ToolsHost;
  lens: Lens;
  keepParams: typeof DEFAULT_KEEPALIVE_PARAMS;
  debugJackknife: GameCall<typeof loadDebug.debugJackknife>;
  debugScreenRain: GameCall<typeof glass.debugScreenRain>;
  debugCabMist: GameCall<typeof glass.debugCabMist>;
}

/** A range of numbers, `[min, max, step]`, rather than a list of choices (core/tuning.ts). */
const isNumbers = (r: TuningRange): r is readonly number[] => typeof r[0] !== 'string';

/** A tab's name: the panel's three. */
const TABS = ['Vehicles', 'Girls', 'Tune'] as const;
type Tab = (typeof TABS)[number];

/**
 * lil-gui panel built from the tuning registry, plus live engine readouts and
 * a few shortcuts. Hidden until backtick is pressed.
 */
export class DebugGui {
  // The fields are declared only (`declare`), so stripping the types leaves the class as it was: each is made where the constructor sets it.
  declare game: DebugGame;
  declare gui: GUI;
  declare visible: boolean;
  declare pickedId: string | null;
  declare tabs: Record<Tab, GUI[]>;
  declare tab: Tab;
  declare search: { text: string };
  declare tuningParent: GUI;
  declare searchFolder: GUI;
  declare tuneCategories: Record<string, GUI>;
  declare tabButtons: Record<string, HTMLButtonElement>;
  declare vehicleHeading: { readonly now: string, readonly problems: string };
  declare vehicleFolders: { running: GUI, problems: GUI, quirks: GUI, tyres: GUI, character: GUI };
  declare trace: Trace;
  declare traceCanvas: HTMLCanvasElement;
  declare traceKey: HTMLSpanElement[];
  declare builtFor: string;
  declare lastWatch: number | undefined;
  /** the rows stopped while the panel is hidden, to start again when it opens (settleListening) */
  declare wantsListen: WeakSet<Controller>;

  constructor(game: DebugGame) {
    this.wantsListen = new WeakSet();
    this.game = game;
    this.gui = new GUI({ title: 'Debug  ( ` to hide )', width: 340 });
    this.gui.hide();
    // lil-gui keeps a name on one line and lets a long one push its widget right, so the right-hand column drifts row by row.
    // Let names wrap inside their column instead, so every widget starts at the same place.
    const style = document.createElement('style');
    style.textContent = `.lil-gui { --name-width: 45%; }
.lil-gui .lil-controller > .lil-name { width: var(--name-width); max-width: var(--name-width); white-space: normal; overflow-wrap: anywhere; line-height: 1.25; padding-top: 3px; padding-bottom: 3px; box-sizing: border-box; }`;
    document.head.appendChild(style);
    this.visible = false;
    this.pickedId = null; // the vehicle chosen on the Vehicles tab; null follows whichever you are on or looking at
    this.tabs = { Vehicles: [], Girls: [], Tune: [] };
    this.tab = 'Vehicles';
    this.search = { text: '' };
    const unitNames = new Set(game.units.map((u) => u.name));

    buildSeeds(this.gui, game);
    this.buildVehicles();
    this.buildVehicleActions();
    this.buildVehicleFolders();
    buildGirlsTab(this);
    // Every vehicle's own registered tuning, together at the bottom of the Vehicles tab.
    this.tuningParent = this.addFolder('Vehicles', 'Tuning for each vehicle (engine, controls, sound...)');
    this.tuningParent.close();
    buildFrameTime(this);
    this.searchFolder = this.addFolder('Tune', 'Search');
    this.searchFolder.add(this.search, 'text').name('Find a folder').onChange(() => this.applyVisibility());
    this.searchFolder
      .add(
        {
          copy: () => {
            const text = JSON.stringify(exportTuning(), null, 2);
            navigator.clipboard?.writeText(text);
            console.log(text);
            game.hud.toast('Tuning values copied');
          },
        },
        'copy',
      )
      .name('Copy all values as JSON');
    const folders: Record<string, GUI> = {};
    // The Tune tab: groups gathered under categories (tuneCategories.ts), sorted, so it reads the same every time.
    this.tuneCategories = {};
    const categoryFolder = (name: string): GUI => {
      if (!this.tuneCategories[name]) {
        const f = this.addFolder('Tune', name);
        f.close();
        this.tuneCategories[name] = f;
      }
      return this.tuneCategories[name];
    };
    // "Red quad/Engine" becomes an Engine folder inside a Red quad folder.
    const folderFor = (path: string, group: TuningEntry): GUI => {
      const made = folders[path];
      if (made) return made;
      const cut = path.lastIndexOf('/');
      const parent = cut < 0 ? (unitNames.has(path) ? this.tuningParent : categoryFolder(categoryOf(group))) : folderFor(path.slice(0, cut), group);
      const f = parent.addFolder(path.slice(cut + 1));
      f.close();
      folders[path] = f;
      return f;
    };
    for (const group of sortTuneGroups(getTuningGroups())) {
      const folder = folderFor(group.name, group);
      // A module's params are read and written by name (core/tuning.ts); every one registered is an object of them.
      const params = group.params;
      if (!isObjectLike(params)) continue;
      for (const [key, range] of Object.entries(group.ranges)) {
        let c;
        if (!isNumbers(range)) {
          // A list of strings is a dropdown of choices.
          c = folder.add(params, key, [...range]);
        } else if (typeof params[key] === 'number') {
          const [min, max, step] = range;
          c = folder.add(params, key, min, max, step);
        } else {
          continue;
        }
        if (group.onChange) c.onChange(group.onChange);
      }
      for (const [key, value] of Object.entries(params)) {
        if (typeof value === 'boolean') folder.add(params, key);
      }
      folder.close();
    }
    this.buildTabBar();
    this.showTab('Vehicles');
    this.settleListening();
  }

  /** The vehicle the Vehicles tab is about: the one picked, or else whichever you're on, else looking at on foot, else the last one. */
  unit(): PanelUnit {
    const g = this.game;
    return g.units.find((u) => u.id === this.pickedId) ?? g.riddenUnit ?? g.interaction.focused?.unit ?? g.lastUnit;
  }

  /** A folder on a tab. Tabs show and hide their folders; the Tune tab's folders can also be searched. */
  addFolder(tab: Tab, title: string): GUI {
    const f = this.gui.addFolder(title);
    (this.tabs[tab] ??= []).push(f);
    return f;
  }

  /** A row of buttons across the top, one per tab. */
  buildTabBar(): void {
    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:2px;padding:4px;background:#1a1a1a;position:sticky;top:0;z-index:2';
    this.tabButtons = {};
    for (const name of TABS) {
      const b = document.createElement('button');
      b.textContent = name;
      b.style.cssText = 'flex:1;padding:4px 0;border:0;cursor:pointer;font:inherit;color:#ddd;background:#333';
      b.onclick = () => this.showTab(name);
      bar.appendChild(b);
      this.tabButtons[name] = b;
    }
    this.gui.$children.prepend(bar);
  }

  showTab(name: Tab): void {
    this.tab = name;
    for (const [tab, folders] of Object.entries(this.tabs)) for (const f of folders) f.show(tab === name);
    for (const [tab, b] of Object.entries(this.tabButtons)) b.style.background = tab === name ? '#2c7be5' : '#333';
    this.applyVisibility();
  }

  /** On the Tune tab the search narrows the folders (and opens the categories that still have some). */
  applyVisibility(): void {
    if (this.tab !== 'Tune') return;
    const q = this.search.text.trim().toLowerCase();
    for (const cat of Object.values(this.tuneCategories)) {
      const kids = cat.folders;
      let any = false;
      for (const k of kids) {
        const hit = !q || k._title.toLowerCase().includes(q) || cat._title.toLowerCase().includes(q);
        k.show(hit);
        any ||= hit;
      }
      cat.show(any);
      if (q && any) cat.open();
    }
  }

  /** Every control that follows the picked vehicle is rebuilt when it changes, so it only lists what that vehicle has. */
  buildVehicles(): void {
    const g = this.game;
    const self = this;
    const pick = { vehicle: '' };
    const options: Record<string, string> = { 'Follow me (the one I am on or looking at)': '' };
    for (const u of g.units) options[`${u.name} (${u.label})`] = u.id;
    const f = this.addFolder('Vehicles', 'Which vehicle');
    f.add(pick, 'vehicle', options).name('Vehicle').onChange((v: string) => {
      this.pickedId = v || null;
      this.rebuildVehicle();
    });
    this.vehicleHeading = {
      get now() {
        return `${self.unit().name}${self.pickedId ? '' : ' (following you)'}`;
      },
      get problems() {
        return problemSummary(self.unit());
      },
    };
    f.add(this.vehicleHeading, 'now').name('Showing').listen().disable();
    f.add(this.vehicleHeading, 'problems').name('Wrong with it').listen().disable();
  }

  buildVehicleFolders(): void {
    this.vehicleFolders = {
      running: this.addFolder('Vehicles', 'Running'),
      problems: this.addFolder('Vehicles', 'Problems (drag to set, 0 clears)'),
      quirks: this.addFolder('Vehicles', 'Quirks (untick to remove)'),
      tyres: this.addFolder('Vehicles', 'Tyres'),
      character: this.addFolder('Vehicles', 'How this one was dealt'),
    };
    this.trace = new Trace();
    this.buildTraceGraph(this.vehicleFolders.running);
    this.rebuildVehicle();
  }

  /** The graph of revs, speed, wheel slip and throttle over the last ten seconds, at the top of Running (a canvas, so rebuilding the rows leaves it be). */
  buildTraceGraph(folder: GUI): void {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'padding:4px 6px';
    this.traceCanvas = document.createElement('canvas');
    this.traceCanvas.width = 320;
    this.traceCanvas.height = 90;
    this.traceCanvas.style.cssText = 'width:100%;height:90px;background:#111;display:block';
    const key = document.createElement('div');
    key.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;font-size:10px;margin-top:2px';
    this.traceKey = TRACE_LINES.map((l) => {
      const span = document.createElement('span');
      span.style.color = l.colour;
      key.appendChild(span);
      return span;
    });
    wrap.append(this.traceCanvas, key);
    folder.$children.prepend(wrap);
  }

  /** Takes this moment's sample and redraws the graph. */
  updateTrace(dt: number): void {
    const u = this.unit();
    this.trace.tick(dt, () => ({
      rpm: u.engine.rpm,
      speed: Math.abs(u.quad.speed),
      slip: u.quad.physics.spinSlip,
      throttle: u.engine.throttle,
    }));
    const ctx = needs(this.traceCanvas.getContext('2d'), 'the trace\'s 2D context');
    const { width: w, height: h } = this.traceCanvas;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#2a2a2a';
    ctx.beginPath();
    for (const f of [0.25, 0.5, 0.75]) {
      ctx.moveTo(0, h * f);
      ctx.lineTo(w, h * f);
    }
    ctx.stroke();
    const lines = this.trace.lines({ rpm: u.engine.params.maxRpm });
    lines.forEach((line, i) => {
      ctx.strokeStyle = line.colour;
      ctx.beginPath();
      // Newest on the right; a trace still filling starts part way across.
      const x0 = w - (line.values.length - 1) * (w / (this.trace.size - 1));
      line.values.forEach((v, j) => {
        const x = x0 + j * (w / (this.trace.size - 1));
        if (j === 0) ctx.moveTo(x, h - 2 - v * (h - 4));
        else ctx.lineTo(x, h - 2 - v * (h - 4));
      });
      ctx.stroke();
      const now = line.values.length ? line.values[line.values.length - 1] * line.top : 0;
      this.traceKey[i].textContent = `${line.label} ${Math.round(now * (line.key === 'rpm' ? 1 : 10)) / (line.key === 'rpm' ? 1 : 10)}`;
    });
  }

  rebuildVehicle(): void {
    const u = this.unit();
    this.builtFor = u.id;
    this.trace?.clear();
    for (const folder of Object.values(this.vehicleFolders)) {
      for (const c of [...folder.controllers]) c.destroy();
    }
    const unit = (): PanelUnit => this.unit();
    const e = u.engine;
    const round = (v: number, n = 2): number => Math.round(v * 10 ** n) / 10 ** n;
    // A read-only line, or a slider that writes back, over whichever vehicle is picked.
    const show = (f: GUI, label: string, get: () => unknown): Controller => f.add({ get v() { return get(); } }, 'v').name(label).listen().disable();
    const set = (f: GUI, label: string, get: () => number, put: (v: number) => unknown, min: number, max: number, step = 0.01): Controller =>
      f.add({ get v() { return get(); }, set v(x: number) { put(x); } }, 'v', min, max, step).name(label).listen();
    const tick = (f: GUI, label: string, get: () => boolean, put: (v: boolean) => unknown): Controller =>
      f.add({ get v() { return get(); }, set v(x: boolean) { put(x); } }, 'v').name(label).listen();

    const r = this.vehicleFolders.running;
    show(r, 'state', () => unit().engine.state);
    show(r, 'speed (mph)', () => round(unit().quad.speed * 2.237, 1));
    show(r, 'rpm', () => Math.round(unit().engine.rpm));
    show(r, 'throttle', () => round(unit().engine.throttle));
    show(r, 'load / lug', () => `${round(unit().engine.load)} / ${round(unit().engine.lug)}`);
    show(r, 'power', () => round(unit().engine.power));
    show(r, 'on the winch', () => { const w = this.game.winch; if (!w || w.state !== 'hooked') return 'no'; const on = unit().quad === w.quad ? !!w.anchor : w.target === unit().quad; return on ? (w.tight ? `tight, ${Math.round(w.load * 100)}% of its pull` : 'slack') : 'no'; });
    show(r, 'on the tow rope', () => {
      const rope = this.game.towRope;
      // The rope's ends are the quads themselves, each knowing its unit (vehicle/quadUnit.ts).
      const on = (end: object | null): boolean => end === unit().quad;
      if (on(rope.target)) return rope.tight ? `tight, ${Math.round(rope.force)} N` : 'slack';
      return on(rope.puller) ? `pulling the ${String(prop(prop(rope.target, 'unit'), 'label') ?? 'rope')}` : 'no';
    });
    show(r, 'on the bale trailer', () => { const load = (): NonNullable<DebugGame['trailer']['load']> => needs(this.game.trailer.load, 'the trailer\'s load'); return unit().quad.loadedOn ? (load().mode === 'aboard' ? (load().strapped ? 'strapped on' : 'on, loose') : 'on the ramps') : 'no'; });
    show(r, 'trailer hitch angle (deg)', () => { const t = this.game.trailerOf(unit().quad); return t ? `${Math.round((t.motion.hitchAngle * 180) / Math.PI)}${t.motion.jammed ? ', folded' : ''}` : 'none'; });
    if (u.quad.manual) show(r, 'turned by the wheels (bump-start)', () => round(unit().engine.rollSpeed));
    set(r, 'temperature', () => round(unit().engine.temperature), (v) => unit().engine.setTemperature(v), 0, 1);
    if (u.bodyAge && !u.barnFind) set(r, 'body wear (0 new, 1 derelict: grows with riding, rain, sun and nights out)', () => round(unit().bodyAge.wear), (v) => unit().bodyAge.set(v), 0, 1);
    // Heat and the rest of what the engine does that you would watch: only what this engine can do (vehicleDebug.ts engineReadouts).
    for (const m of engineReadouts(e, { manual: !!u.quad.manual })) show(r, m.label, () => { const v = m.get(unit().engine); return typeof v === 'number' ? round(v) : v; });
    if (e.params.waterCooled) {
      set(r, 'coolant', () => round(unit().engine.coolant), (v) => (unit().engine.coolant = v), 0, 1);
      show(r, 'radiator fan', () => (unit().engine.fan ? 'on' : 'off'));
    }
    set(r, 'fuel (litres)', () => round(unit().quad.fuel.litres, 1), (v) => (unit().quad.fuel.litres = v), 0, u.quad.fuel.params.tankCapacity, 0.1);
    show(r, 'fuel tap', () => unit().quad.fuel.tap);
    if (!u.quad.fuel.params.noTap) show(r, 'fuel slopped away from the tap (steep bank, low tank)', () => (unit().quad.fuel.uncovered ? 'yes' : 'no'));
    // The Tor or Crag has a choke (Q and Z) but no fuel tap, so the tap's absence doesn't mean no choke.
    if (!u.quad.engine.params.injected && (!u.quad.fuel.params.noTap || (u.quad.landRover && !u.quad.engine.params.compressionIgnition))) set(r, 'choke', () => round(unit().quad.choke), (v) => (unit().quad.choke = v), 0, 1, 0.1);
    if (e.params.manualTiming) set(r, 'spark lever (0 retarded, 1 advanced)', () => round(unit().engine.advance), (v) => (unit().engine.advance = v), 0, 1, 0.05);
    if (e.params.tickler) set(r, 'tickler fuel in the bowl (floods past ' + e.params.tickleFloodAbove + ')', () => round(unit().engine.tickled), (v) => (unit().engine.tickled = v), 0, 3, 0.1);
    if (u.quad.sump) set(r, 'engine oil', () => round(unit().quad.sump?.level ?? 0), (v) => { const sump = unit().quad.sump; return sump && (sump.level = v); }, 0, unit().quad.sump?.params.maxLevel ?? 1); // the picked vehicle can change before the next rebuild (past 1 is overfilled)
    set(r, 'battery', () => round(unit().engine.battery), (v) => (unit().engine.battery = v), 0, 1);
    if (u.spec.mower) {
      tick(r, 'blade lever forward (the engine must be running)', () => unit().quad.bladeOn, (v) => unit().quad.bladeOn !== v && this.game.toggleBlade(unit()));
      show(r, 'blade (spin / load on the engine)', () => `${round(this.game.bladeOf(unit()).spin)} / ${round(this.game.bladeOf(unit()).out.load)}`);
    }
    show(r, 'battery is', () => this.game.power.batteryWhere(unit()));
    show(r, 'charging (battery per minute)', () => {
      const en = unit().engine;
      return en.isRunning ? round(netCharge(en.rpm, en.params.idleRpmWarm, en.params.maxRpm, en.lightLoad, en.params.batteryChargeRate, en.params) * 60, 3) : 'not running';
    });
    show(r, 'hours', () => round(unit().quad.usage.hours));
    if (u.spec.strength) show(r, 'hidden strength', () => unit().spec.strength);
    show(r, 'odometer / trip (mi)', () => `${unit().quad.usage.odoMiles.toFixed(2)} / ${unit().quad.tripMiles.toFixed(2)}`);
    show(r, 'chain oil (1 fresh)', () => (unit().quad.faults.hasChain ? round(unit().quad.faults.kept.chainLube) : 'no chain'));
    show(r, 'mud on your view (0 clean; open vehicles only)', () => round(lensCoverage(this.game.lens)));
    show(r, 'on its rack', () => this.game.rackLoads.rackSummary(unit()));
    show(r, 'brakes wet (0 dry)',() => round(unit().quad.brakes.wet));
    show(r, 'brake heat (1 cooked; fades from 0.45)', () => round(unit().quad.brakes.heat));
    show(r, 'ice in the throttle cable', () => round(unit().quad.iceCable.ice));
    if (canStick(u.engine.params)) show(r, 'starter stuck (worn brushes: clicks, won\'t turn)', () => { const sticky = unit().quad.sticky; return sticky ? (sticky.stuck ? 'stuck' : 'free') : 'sound'; });
    if (u.engine.params.compressionIgnition) show(r, 'diesel waxed (0 clear)', () => round(unit().quad.fuel.wax));
    if (u.engine.params.compressionIgnition) show(r, 'air in the fuel line (0 bled)', () => round(unit().quad.fuel.airLock));
    if (u.quad.carbIce.enabled) show(r, 'ice in the carb', () => round(unit().quad.carbIce.ice));
    if (u.engine.params.strokes === 2) set(r, 'plug-saver in the tank (share)', () => round(unit().quad.fuel.additive), (v) => (unit().quad.fuel.additive = v), 0, 1);
    show(r, 'water reaching the carb', () => round(unit().engine.fuelWater));
    tick(r, 'parking brake', () => !!unit().quad.parkBrake, (v) => (unit().quad.parkBrake = v));
    // The UTV's light switch, and the 2WD / 4WD switch where there is one.
    if (u.quad.lights) r.add({ get v(): string | undefined { return unit().quad.lights?.mode; }, set v(x: string) { unit().quad.lights?.set(x); } }, 'v', LIGHT_MODES).name('lights').listen();
    // The red's lights and HI / LO rockers on its switch pod (off, dipped, main beam): the same three positions, P in the game.
    if (u.quad.barLights) r.add({ get v(): string | undefined { return unit().quad.barLights?.mode; }, set v(x: string) { unit().quad.barLights?.set(x); } }, 'v', u.quad.barLights.modes).name('lights (the bars\' pod or switch)').listen();
    if (u.quad.spotlamps.canFit) {
      // Fitted at the bench in the game; here either way. 9 switches them.
      tick(r, 'spotlamps fitted (the bench job)', () => unit().quad.spotlamps.fitted, (v) => (v ? unit().quad.spotlamps.fit(1) : unit().quad.spotlamps.remove()));
      tick(r, 'spotlamps on', () => unit().quad.spotlamps.on, (v) => (unit().quad.spotlamps.on = v && unit().quad.spotlamps.fitted));
      show(r, 'spotlamps burning (0 to 1)', () => round(unit().quad.spotlamps.level));
    }
    if (u.quad.snorkel.canFit) tick(r, 'snorkel fitted (the bench job)', () => unit().quad.snorkel.fitted, (v) => (v ? unit().quad.snorkel.fit(1) : unit().quad.snorkel.remove()));
    if (u.quad.snowChains?.canFit) {
      // Fitted at each wheel in the game by holding E on foot; here all four at once.
      tick(r, 'snow chains on all four (fitted at a wheel on foot)', () => unit().quad.snowChains.count === 4, (v) => unit().quad.snowChains.setAll(v));
      show(r, 'snow chains on', () => chainWheels(unit().quad.snowChains));
    }
    if (u.quad.snowBlade?.canFit) {
      // Fitted at the bench in the game; here either way. T from the seat lets it down, E at it on foot moves the angle pin.
      tick(r, 'snow blade fitted (the bench job)', () => unit().quad.snowBlade.fitted, (v) => (v ? unit().quad.snowBlade.fit(false) : unit().quad.snowBlade.remove()));
      tick(r, 'snow blade let down', () => unit().quad.snowBlade.lowered, (v) => (unit().quad.snowBlade.lowered = v && unit().quad.snowBlade.fitted));
      r.add({ get v() { return angleName(unit().quad.snowBlade.angle); }, set v(x) { unit().quad.snowBlade.angle = BLADE_ANGLE_OF[x]; } }, 'v', Object.keys(BLADE_ANGLE_OF)).name('snow blade angle (the pin)').listen();
    }
    if (u.quad.radio) {
      tick(r, 'radio on', () => unit().quad.radio?.on ?? false, (v) => unit().quad.radio?.set(v));
      set(r, 'radio volume', () => round(unit().quad.radio?.volume ?? 0), (v) => unit().quad.radio?.setVolume(v), 0, 1);
      r.add({ get v(): string | undefined { return unit().quad.radio?.station; }, set v(x: string) { unit().quad.radio?.setStation(x); } }, 'v', STATIONS.map((s) => s.id)).name('radio station').listen();
      show(r, 'radio station (what is on)', () => (unit().quad.radio ? describeRadioStation(this.game, unit()) : 'none'));
      show(r, 'radio (what you hear, signal)', () => { const radio = unit().quad.radio; return radio ? `${radio.describe()}, signal ${round(radio.signal)}, ${radio.profile.name}` : 'none'; });
    }
    if (u.quad.signals) r.add({ get v(): string | undefined { return unit().quad.signals?.mode; }, set v(x: string) { unit().quad.signals?.set(x); } }, 'v', SIGNAL_MODES).name('indicators').listen();
    if (u.quad.wipers) {
      r.add({ get v(): string | undefined { return unit().quad.wipers?.setting; }, set v(x: string) { unit().quad.wipers?.set(x); } }, 'v', u.quad.wipers.positions()).name('wipers').listen();
      show(r, 'rain on the windscreen (0 clear)', () => { const rain = unit().screenRain; return round(rain ? screenCover(rain.glass) : 0); });
      if (u.quad.model.userData.cabin) show(r, 'mist on the windscreen (0 clear)', () => { const mist = unit().cabMist; return round(mist ? cabMistCover(mist.grid) : 0); });
    }
    if (u.quad.drivetrain.hasLow) r.add({ get v() { return unit().quad.drivetrain.range; }, set v(x) { setRange(unit().quad, x); } }, 'v', RANGES).name('range (low brings 4WD)').listen();
    if (u.quad.drive) r.add({ get v(): string | undefined { return unit().quad.drive?.mode; }, set v(x: string) { const drive = unit().quad.drive; if (drive) drive.mode = unit().quad.drivetrain?.range === 'low' && x === '2wd' ? '4wd' : x; } }, 'v', u.quad.drive.hasLock ? DRIVE_MODES : ['2wd', '4wd']).name('drive').listen();
    show(r, 'mixture', () => round(unit().engine.mixture));
    show(r, 'roughness', () => round(unit().engine.roughness));
    show(r, 'erratic (needs a service)', () => round(unit().engine.erratic));
    show(r, 'shake', () => round(unit().vibration.intensity));
    show(r, 'sick (the girls keep it going)', () => {
      const k = sickness(sickEvidence(unit().quad), this.game.keepParams);
      return k.sick ? `${round(k.score)}: ${k.reasons.join(', ')}` : `no (${round(k.score)})`;
    });

    const p = this.vehicleFolders.problems;
    for (const kind of FAULT_KINDS) {
      set(p, kind, () => (unit().quad.faults.started[kind] ? round(unit().quad.faults.levels[kind]) : 0), (v) => setFault(unit().quad.faults, kind, v), 0, 1);
    }
    set(p, 'hard start (goes it took)', () => unit().quad.startTrouble, (v) => (unit().quad.startTrouble = Math.round(v)), 0, 6, 1);
    show(p, 'flat tyre (wheel)', () => unit().quad.faults.tyre);
    show(p, 'bent track rod / bent rim (wheel)', () => `${unit().quad.faults.rodWheel} / ${unit().quad.faults.rimWheel}`);
    if (u.quad.faults.plasticPieces.length) {
      // A crack as a hard knock leaves it, on the piece picked; the ties as the bench job leaves them (#144).
      const pieceOf = () => (unit().quad.faults.started.plastic ? PLASTIC_PIECES[unit().quad.faults.plasticPiece] ?? 'none' : 'none');
      p.add({ get v() { return pieceOf(); }, set v(x) { setCrackedPlastic(unit().quad.faults, x); } }, 'v', ['none', ...u.quad.faults.plasticPieces.map((i) => PLASTIC_PIECES[i])]).name('cracked plastic (which piece)').listen();
      for (const i of u.quad.faults.plasticPieces) tick(p, `${PLASTIC_WORDS[i]} cable-tied (the bench job)`, () => unit().quad.faults.isTied(i), (v) => setTiedPlastic(unit().quad.faults, PLASTIC_PIECES[i], v));
    }
    tick(p, 'valves too tight (not worn wide)', () => unit().quad.faults.kept.valveTight, (v) => (unit().quad.faults.kept.valveTight = v));
    tick(p, 'chain off the sprocket', () => unit().quad.faults.chainOff, (v) => (unit().quad.faults.kept.chainOff = v));
    set(p, 'chain oil (0 bone dry)', () => round(unit().quad.faults.kept.chainLube), (v) => (unit().quad.faults.kept.chainLube = v), 0, 1);
    if (u.quad.spotlamps.canFit) set(p, 'spotlamps aim (1 is true; lower points low and off to one side)', () => round(unit().quad.spotlamps.aim), (v) => (unit().quad.spotlamps.aim = v), 0, 1);
    if (u.quad.snorkel.canFit) set(p, 'snorkel seal (1 is bedded in; lower lets water in)', () => round(unit().quad.snorkel.seal), (v) => (unit().quad.snorkel.seal = v), 0, 1);
    if (u.quad.snowChains?.canFit) set(p, 'snow chains worn (driven off the snow; all four)', () => round(Math.max(...unit().quad.snowChains.wear)), (v) => unit().quad.snowChains.wear.fill(v), 0, 1);
    if (u.quad.snowBlade?.canFit) tick(p, 'snow blade pin sloppy (it rattles)', () => unit().quad.snowBlade.sloppy, (v) => (unit().quad.snowBlade.sloppy = v && unit().quad.snowBlade.fitted));
    if (u.quad.motWear) {
      // Only a road vehicle has them; the picked one can change before the next rebuild, and then reading one throws as it did.
      const motWear = (): NonNullable<PanelUnit['quad']['motWear']> => needs(unit().quad.motWear, 'an MOT');
      set(p, 'bulbs worn (the MOT fails them from 0.6)', () => round(motWear().bulbs), (v) => (motWear().bulbs = v), 0, 1);
      set(p, 'wiper rubbers worn (the MOT fails them from 0.6)', () => round(motWear().blades), (v) => (motWear().blades = v), 0, 1);
      set(p, 'horn contacts worn (the MOT fails them from 0.6)', () => round(motWear().horn), (v) => (motWear().horn = v), 0, 1);
    }
    set(p, 'wet brakes', () => round(unit().quad.brakes.wet), (v) => (unit().quad.brakes.wet = v), 0, 1);
    set(p, 'hot brakes (they fade)', () => round(unit().quad.brakes.heat), (v) => (unit().quad.brakes.heat = v), 0, 1);
    if (u.quad.carbIce.enabled) set(p, 'iced carb (ice)', () => round(unit().quad.carbIce.ice), (v) => (unit().quad.carbIce.ice = v), 0, 1);
    if (canStick(u.engine.params)) {
      tick(p, 'worn starter brushes (can stick when cold)', () => !!unit().quad.sticky, (v) => unit().quad.giveSticky(v));
      tick(p, 'starter stuck now (tap it with the spanner)', () => !!unit().quad.sticky?.stuck, (v) => setStarterStuck(unit(), v));
    }
    if (u.engine.params.compressionIgnition) {
      set(p, 'waxed diesel (wax)', () => round(unit().quad.fuel.wax), (v) => (unit().quad.fuel.wax = v), 0, 1);
      set(p, 'air in the fuel line (airLock)', () => round(unit().quad.fuel.airLock), (v) => (unit().quad.fuel.airLock = v), 0, 1);
      set(p, 'anti-gel in the tank (share)', () => round(unit().quad.fuel.antiGel), (v) => (unit().quad.fuel.antiGel = v), 0, 1);
    }
    if (u.spec.mower) set(p, 'blade dullness (from running it on gravel or tarmac)', () => round(this.game.bladeOf(unit()).dull), (v) => (this.game.bladeOf(unit()).dull = v), 0, 1);
    set(p, 'frozen throttle cable (ice)', () => round(unit().quad.iceCable.ice), (v) => (unit().quad.iceCable.ice = v), 0, 1);
    tick(p, 'cable freezes open (not shut)', () => unit().quad.iceCable.mode === 'open', (v) => (unit().quad.iceCable.mode = v ? 'open' : 'shut'));
    tick(p, 'brake binding (rides free)', () => unit().quad.brakes.binding, (v) => unit().quad.brakes.setBinding(v));
    set(p, 'plug fouling', () => round(unit().engine.fouling), (v) => (unit().engine.fouling = v), 0, 1);
    if (e.params.tickler) set(p, 'flooded by the tickler (fuel in the bowl)', () => round(unit().engine.tickled), (v) => (unit().engine.tickled = v), 0, 3, 0.1);
    set(p, 'air filter clogged', () => round(unit().engine.clog), (v) => (unit().engine.clog = v), 0, 1);
    set(p, 'wear (a service clears it)', () => round(unit().engine.wear), (v) => (unit().engine.wear = v), 0, e.params.wearMax ?? 1);
    set(p, 'piston looseness (how worn the bore is: rises with wear, a service leaves it, only a new piston clears it; the knock is in Running)', () => round(unit().engine.pistonWear ?? unit().engine.wear), (v) => (unit().engine.pistonWear = v), 0, e.params.wearMax ?? 1);
    set(p, 'scuffing (1 seizes it)', () => round(unit().engine.scuff), (v) => (unit().engine.scuff = v), 0, 1);
    tick(p, 'seized', () => unit().engine.seized, (v) => (unit().engine.seized = v));
    if (e.params.waterCooled) set(p, 'thermostat stuck shut', () => round(unit().engine.thermostat), (v) => (unit().engine.thermostat = v), 0, 1);
    set(p, 'water in it', () => round(unit().engine.water), (v) => (unit().engine.water = v), 0, 1);
    set(p, 'water in the fuel (fraction)', () => round(unit().quad.fuel.water), (v) => (unit().quad.fuel.water = v), 0, 0.3);
    set(p, 'tap bowl full of water', () => round(unit().quad.fuel.sediment), (v) => (unit().quad.fuel.sediment = v), 0, 1);
    set(p, 'diesel soaked', () => round(unit().engine.dieselSoak), (v) => (unit().engine.dieselSoak = v), 0, 1);
    if (e.params.strokes === 2) set(p, 'silencer blown', () => round(unit().engine.silencerBlown), (v) => (unit().engine.silencerBlown = v), 0, 1);
    tick(p, 'engine out (on the floor by the parts rack)', () => !!unit().engineOut, (v) => this.game.debugEngineOut(unit(), v));
    show(p, 'engine in it', () => { const from = unit().engineOrigin; return from ? `the ${from.label}'s` : 'its own'; });
    show(p, 'running in / scar', () => `${round(unit().engine.runIn)} / ${round(unit().engine.scar)}`);
    const buttons = {
      clearFaults: () => clearFaults(unit().quad.faults),
      batteryOut: () => this.game.power.debugBatteryOut(unit()),
      batteryIn: () => this.game.power.debugBatteryIn(unit()),
      fix: () => putRight(unit(), this.game),
      crash: () => unit().quad.crashHeadOn(1),
    };
    p.add(buttons, 'crash').name('Hit a post head-on (bends a rod?)');
    p.add(buttons, 'clearFaults').name('Clear the faults');
    p.add(buttons, 'batteryOut').name('Take the battery out (stands by it)');
    p.add(buttons, 'batteryIn').name('Put the battery back in');
    p.add(buttons, 'fix').name('Put everything right (not quirks)');

    const qf = this.vehicleFolders.quirks;
    const applicable = applicableQuirks(featuresOf(u.spec, !!this.game.podRack.podOn(u.id)));
    for (const kind of applicable) tick(qf, quirkLabel(kind), () => unit().quad.quirks.has(kind), (v) => setQuirk(unit().quad.quirks, kind, v));
    const bulbs = bulbLamps(u.spec.dashStyle);
    if (bulbs.length) qf.add({ get v() { return unit().quad.quirks.blownLamp ?? 'none'; }, set v(x) { setBlownBulb(unit().quad.quirks, x); } }, 'v', ['none', ...bulbs]).name('blown bulb (which lamp)').listen();
    if (u.quad.canBodge) {
      // A previous owner's bodges (vehicle/bodges.ts): one quad a farm has them all.
      tick(qf, 'bodge: loud exhaust', () => unit().quad.bodges.has('exhaust'), (v) => setBodge(unit().quad, 'exhaust', v));
      tick(qf, 'bodge: light bar (key off only)', () => unit().quad.bodges.has('lightBar'), (v) => setBodge(unit().quad, 'lightBar', v));
      tick(qf, 'light bar switched on', () => unit().quad.bodges.barOn, (v) => { if (unit().quad.bodges.has('lightBar')) unit().quad.bodges.barOn = !!v; });
      qf.add({ get v() { return oddTyreName(unit().quad); }, set v(x) { setOddTyre(unit().quad, x); } }, 'v', ['none', 'rear left', 'rear right']).name('bodge: odd tyre (which wheel)').listen();
    }
    qf.add({ none: () => ([...unit().quad.quirks.kinds].forEach((k) => setQuirk(unit().quad.quirks, k, false)), setBlownBulb(unit().quad.quirks, 'none'), unit().quad.giveBodges([])) }, 'none').name('Remove them all');
    if (applicable.includes('tapStiff')) set(qf, 'tap stiffness (1 stuck, 0 free)', () => round(unit().quad.quirks.tapStiff), (v) => (unit().quad.quirks.tapStiff = v), 0, 1);
    if (applicable.includes('seatSplit')) set(qf, 'seat wetness', () => round(unit().quad.quirks.seatWet), (v) => (unit().quad.quirks.seatWet = v), 0, 1);

    const t = this.vehicleFolders.tyres;
    // The tyres as vehicle/tyres.ts makes them. The views the scenes and the bench have of a unit disagree over the worst axle (#1985), which
    // leaves the tyres on the joined unit with no type at all, so they are read as the class that they are.
    const tyres = (): TyreSet => unit().quad.tyres;
    show(t, 'stock pressures', () => tyres().stockText()); // its kind's own, front and rear (#2183)
    // A car's run to 49 psi and its gauge's half a psi, a quad's to 7 and a tenth (tyres.ts maxOf, gaugeStep).
    WHEEL_NAMES.forEach((name, i) => set(t, `${name} psi`, () => round(tyres().psi[i] ?? NaN, 1), (v) => { tyres().psi[i] = v; unit().quad.physics.applyParams(); }, tyres().ventMinOf(i), tyres().maxOf(i), tyres().gaugeStep));
    show(t, 'off the rim (per wheel)', () => [0, 1, 2, 3].map((i) => tyres().rimLevel(i).toFixed(2)).join('  '));
    show(t, 'front tyres', () => entryOf(BRANDS, tyres().brand.front, 'tyre brand').label);
    show(t, 'rear tyres', () => entryOf(BRANDS, tyres().brand.rear, 'tyre brand').label);
    set(t, 'front tread (0 bald, 1 new)', () => round(tyres().tread.front, 2), (v) => (tyres().tread.front = v), 0, 1, 0.01);
    set(t, 'rear tread (0 bald, 1 new)', () => round(tyres().tread.rear, 2), (v) => (tyres().tread.rear = v), 0, 1, 0.01);
    show(t, 'tyre size (what the rack stocks)', () => unit().spec.tyreSize);
    show(t, 'grip on grass (per wheel)', () => [0, 1, 2, 3].map((i) => tyres().grip(i, 0, 0).toFixed(2)).join('  '));
    show(t, 'grip in mud (per wheel)', () => [0, 1, 2, 3].map((i) => tyres().grip(i, 1, 0).toFixed(2)).join('  '));

    // What this game dealt it, which doesn't change while you play.
    const c = this.vehicleFolders.character;
    show(c, 'idle (rpm)', () => Math.round(unit().idleRpm ?? 0));
    show(c, 'top revs (rpm)', () => Math.round(unit().topRpm ?? 0));
    if (plateOf(unit().spec)) show(c, 'registration', () => plateOf(unit().spec) ?? '');
    for (const kind of FAULT_KINDS) {
      show(c, `${kind} luck`, () => `x${unit().quad.faults.prone[kind].toFixed(2)} often, x${unit().quad.faults.worsens[kind].toFixed(2)} fast`);
    }
    show(c, 'where it started', () => unit().where ?? '');
    this.applyVisibility?.();
    this.settleListening();
  }

  /**
   * lil-gui's `listen()` polls a row every animation frame even with the panel hidden, and there are some 13,000 rows (about 0.5 ms a frame,
   * #442). So rows only listen while the panel is open: stopped when it is hidden, and the ones stopped started again when it opens.
   */
  settleListening(): void {
    for (const c of this.gui.controllersRecursive()) {
      if (this.visible && this.wantsListen.has(c)) {
        this.wantsListen.delete(c);
        c.listen();
      } else if (!this.visible && c._listening) {
        this.wantsListen.add(c);
        c.listen(false);
      }
    }
  }

  /** Things to do to the picked vehicle, then to all of them. */
  buildVehicleActions(): void {
    const g = this.game;
    const startOne = startWarm;
    const stopOne = switchOff;
    const one = this.addFolder('Vehicles', 'Do something to this vehicle');
    const row = (f: GUI, label: string, fn: () => unknown): Controller => f.add({ fn }, 'fn').name(label);
    const toast = (m: unknown): void => g.hud.toast(toastText(m));
    row(one, 'Start it (warm, fuel on)', () => startOne(this.unit()));
    row(one, 'Switch it off (fuel off)', () => stopOne(this.unit()));
    row(one, 'Warm it up', () => this.unit().engine.setTemperature(1));
    row(one, 'Cool it right down', () => this.unit().engine.setTemperature(0));
    row(one, 'Add music to its radio from a folder', () => this.unit().quad.radio && addRadioMusic(g, this.unit()));
    row(one, 'Turn every radio on', () => setAllRadios(g, true));
    row(one, 'Turn every radio off', () => setAllRadios(g, false));
    row(one, 'Tickle its carb (the old bike)', () => {
      const q = this.unit().quad;
      if (q.engine.params.tickler) q.tickle();
      else toast('It has no tickler');
    });
    row(one, 'Kick it over for 0.6 s (the old bike)', () => {
      const e = this.unit().engine;
      toast(!e.params.kickStart ? 'It has no kickstart' : e.pull(0.6) === 0 ? 'It kicked back' : 'Kicked');
    });
    row(one, 'Fill the tank', () => (this.unit().quad.fuel.litres = this.unit().quad.fuel.params.tankCapacity));
    row(one, 'Winch it onto the bale trailer', () => toast(debugLoad(g, this.unit())));
    row(one, 'Pay it back off the trailer', () => toast(debugUnload(g, this.unit())));
    row(one, 'Stand the red jerry can on its rack, loose', () => toast(g.rackLoads.debugRack(this.unit(), 'can')));
    row(one, 'Stand the toolbox on its rack, loose', () => toast(g.rackLoads.debugRack(this.unit(), 'toolbox')));
    row(one, 'Strap down what is on its rack / undo the strap', () => toast(g.rackLoads.debugRack(this.unit(), 'strap')));
    row(one, 'Clear its rack', () => toast(g.rackLoads.debugRack(this.unit(), 'clear')));
    row(one, 'Stand the red jerry can in its back (the Tor and the Crag), loose', () => toast(debugBack(g, this.unit(), 'can')));
    row(one, 'Stand the toolbox in its back, loose', () => toast(debugBack(g, this.unit(), 'toolbox')));
    row(one, 'Tip out whatever is in its back', () => toast(debugBack(g, this.unit(), 'clear')));
    row(one, 'Hook the green\'s winch on it (the green: on the nearest tree) / take it off', () => toast(g.towing.debugWinch(this.unit())));
    row(one, 'Hook the tow rope on it / take it off', () => toast(g.towing.debugTowRope(this.unit())));
    row(one, 'Jack-knife the trailer on it', () => toast(g.debugJackknife(this.unit())));
    row(one, 'Straighten the trailer on it', () => toast(g.debugJackknife(this.unit(), false)));
    row(one, 'Pull its dipstick and hold it up read, as you do by hand', () => toast(g.tools.debugDip(this.unit(), 'oil')));
    row(one, 'Take its tank cap off and look in', () => toast(g.tools.debugDip(this.unit(), 'look')));
    row(one, 'Dip its tank and hold the stick up', () => toast(g.tools.debugDip(this.unit(), 'tank')));
    row(one, 'Put the dipstick or the tank cap back', () => toast(g.tools.debugDip(this.unit(), 'down')));
    row(one, 'Put it right (faults, plug, filter, wear; not quirks)', () => putRight(this.unit(), g));
    row(one, 'Splat mud on the lens', () => debugLens(g, 'splat'));
    row(one, 'Wipe the lens (once smears, twice clears)', () => debugLens(g, 'wipe'));
    row(one, 'Soak its windscreen, as in a downpour', () => g.debugScreenRain(this.unit(), 'soak') || toast('It has no windscreen'));
    row(one, 'Dry its windscreen', () => g.debugScreenRain(this.unit(), 'clear') || toast('It has no windscreen'));
    row(one, 'Lift its bonnet onto the stay', () => { const it = this.unit().quad.bonnet; return it ? it.set(true) : toast('Only the Tor, the Crag, the cars and the Yak have a bonnet to lift'); });
    row(one, 'Drop its bonnet shut', () => { const it = this.unit().quad.bonnet; return it ? it.set(false) : toast('Only the Tor, the Crag, the cars and the Yak have a bonnet to lift'); });
    row(one, 'Tip its bed up, to the engine', () => { const it = this.unit().quad.tipBed; return it ? it.set(true) : toast('Only the Yak has a bed that tips'); }); // (#924)
    row(one, 'Let its bed down', () => { const it = this.unit().quad.tipBed; return it ? it.set(false) : toast('Only the Yak has a bed that tips'); });
    row(one, 'Take its seat off', () => {
      const q = this.unit().quad;
      if (!q.liftSeat) return toast('Only the four-wheeled quads have a seat that comes off');
      if (q.rider || q.driver || q.passenger) return toast('Someone is sat on it');
      q.liftSeat.set(true);
    });
    row(one, 'Put its seat back on', () => { const it = this.unit().quad.liftSeat; return it ? it.set(false) : toast('Only the four-wheeled quads have a seat that comes off'); });
    row(one, 'Mist up the glass of its cab', () => g.debugCabMist(this.unit(), 'mist') || toast('It has no cab'));
    row(one, 'Clear the mist off its cab', () => g.debugCabMist(this.unit(), 'clear') || toast('It has no cab'));
    row(one, 'Take me to it', () => {
      const q = this.unit().quad;
      if (g.riddenUnit) return toast('Get off first');
      g.player.moveTo({ x: q.position.x + 2.5, y: g.world.heightAt(q.position.x + 2.5, q.position.z) + 0.5, z: q.position.z });
    });
    row(one, 'Put it back where it started', () => this.unit().resetToSpawn(g.world));
    row(one, 'Remove it from the farm', () => { // as `remove` does (#2006): at once, out of the save, no money
      const { said, unit } = removeVehicle(farmGame(g), this.unit().id);
      toast(said);
      if (!unit) return;
      this.pickedId = null;
      this.rebuildVehicle();
    });
    const all = this.addFolder('Vehicles', 'Do something to every vehicle');
    row(all, 'Start them all (warm, fuel on)', () => g.units.forEach(startOne));
    row(all, 'Switch them all off (fuel off)', () => g.units.forEach(stopOne));
    row(all, 'Warm them all up', () => g.units.forEach((u) => u.engine.setTemperature(1)));
    row(all, 'Put them all right (not quirks)', () => g.units.forEach((u) => putRight(u, g)));
    row(all, 'Put them all back in the yard', () => g.units.forEach((u) => u.resetToSpawn(g.world)));
    all.close();
    // As `spawn` does (#2006): one of a model for sale, on the yard's free ground nearest you, bought for nothing so the save keeps it.
    const put = this.addFolder('Vehicles', 'Put a vehicle on the farm');
    const pick = { model: 'bruin', condition: 'normal' };
    put.add(pick, 'model', Object.keys(FOR_SALE)).name('model');
    put.add(pick, 'condition', [...SPAWN_CONDITIONS]).name('condition');
    row(put, 'Put it on the yard now', () => toast(spawnVehicle(farmGame(g), pick.model, pick.condition).said));
    put.close();
  }

  /** While the panel is open and following you, rebuild the Vehicles tab when the vehicle you are on or looking at changes. */
  watch(): void {
    if (!this.visible) return;
    if (!this.pickedId && this.unit().id !== this.builtFor) this.rebuildVehicle();
    const now = performance.now();
    if (this.tab === 'Vehicles') this.updateTrace(Math.min(0.25, (now - (this.lastWatch ?? now)) / 1000));
    this.lastWatch = now;
    requestAnimationFrame(() => this.watch());
  }

  toggle(): void {
    this.visible = !this.visible;
    if (this.visible) {
      this.gui.show();
      this.game.input.exitPointerLock();
      this.lastWatch = undefined;
      this.watch();
    } else {
      this.gui.hide();
      this.game.input.requestPointerLock();
    }
    needs(document.getElementById('overlay'), 'the overlay').classList.toggle('tuning', this.visible);
    this.settleListening();
  }
}
