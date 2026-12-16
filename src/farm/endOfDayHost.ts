// Calling it a day (#1890, from game.js; farm/endOfDay.js): E on the wall calendar in the evening, with the girls in the barn, judges the show
// if it is show day, writes the day's story, saves the farm and puts the recap card up over the dark; a press on the card fades to black and
// loads the next day. Built in Game.load where setUpEndOfDay was, as `game.dayEnd`; the fade, the card's state, the day's events and the kept
// stories stay on the game, where the save, the banter, the pause and the calendar's own view read them. Tested on a stand-in game in
// tests/jobsLoadParts.test.js.

import { createRandom } from '../core/random.ts';
import { endOfDay, DayFade } from './endOfDay.js';
import { dayRecap, todaysLog, DayRecap } from './dayRecap.js';
import { DayEvents, writeStory, keepStory, validStories } from './dayStory.js';
import { StoriesView } from './storiesView.js';
import { DEFAULT_SHOW_PARAMS, isShowDay, isShowEve, runShow, showCard, showSpeech, rosetteSvg } from './showDay.js';
import { moneyFacts } from './classifieds.js';
import { formatEntry } from '../workshop/logbook.js';
import { QUAD_SPECS } from '../vehicle/quadSpecs.js';

interface Point { x: number; z: number }

/** A girl, as the end of the day sees her. */
interface DayGirl {
  character: { id: string, name: string };
  root: { position: Point };
  voice: { say(key: string, o?: object): unknown };
  homeQuad?: unknown;
  quad?: unknown;
}

/** A vehicle, as the show enters it. */
interface DayUnit { model: string; label: string; quad: unknown }

/** What the calendar says about calling it a day. */
export interface DayNow { ok: boolean; text: string }

/** The show's result (farm/showDay.js runShow): where your quad was placed, or null for not at all. */
interface Show { place: number | null }

/** A line one of the girls says over the card, `at` seconds in. */
interface RecapLine { girl: string; situation: string; at: number; done?: boolean }

/** The farm's tunings the end of the day reads (farm/farmState.js). */
interface FarmParams { endDayHour: number; endDayHomeRadius: number; recapJessDelay: number; recapLogLines: number; recapTickLines: number }

interface ShowKeeper {
  results: { month: string, place: number }[];
  wins(): number;
  add(day: number, date: Date, show: Show): void;
  shelf(): unknown;
  recordLine(): unknown;
}

interface Achievements {
  note(id: string): void;
  n(id: string): number;
  score(): { count: number, totalCount: number };
  entries(): { id: string, name: string, done: boolean }[];
  unlocked: Map<string, number>;
}

interface Fade { active: boolean; start(): void; update(dt: number, p: FarmParams): { alpha: number, done: boolean } }
interface Card { active: boolean; open(): void; dismiss(p: FarmParams): boolean; update(dt: number): void }

/** The game, as the end of the day reads it. The fields it makes are optional, as they are not there until it has made them. */
interface DayGame {
  world: { layout: { barn: Point } };
  companions: DayGirl[];
  units: DayUnit[];
  drivingTest: { away: boolean };
  farmParams: FarmParams;
  daylight: { hour: number, p: { sunset: number } };
  farm: { seeded: boolean, day: number, save?: { stories?: unknown } | null };
  farmStorage: unknown;
  date: Date;
  showForced?: boolean;
  showParams: typeof DEFAULT_SHOW_PARAMS;
  showKeeper: ShowKeeper;
  trophyShelf: { show(shelf: unknown): void };
  records: { extra: unknown[] };
  jobBoardView: { refresh(): void };
  jobBoard: { lines(): { done: boolean }[], cleared: number };
  favour: { add(id: string, n: number): void };
  achievements: Achievements;
  notebook: { book: { entries: unknown[], day: number } };
  market: { today: unknown, purse: number };
  farmSeed: number;
  hud: { toast(text: string, seconds?: number): void };
  goingHome: { active: boolean };
  later: { clear(): void };
  input: { wasPressed(code: string): boolean };
  interaction: { add(o: object): void };
  wallCalendar: { group: object };
  showPreview(): string;
  showEntry(): DayUnit | null;
  showCondition(unit: DayUnit): object;
  sendGirlsHome(): boolean;
  saveFarm(): void;
  dayFade?: Fade;
  dayRecap?: Card;
  dayEvents?: { add(kind: string, o: object): void, list: unknown[] };
  stories?: unknown[];
  storiesView?: { open(): void };
}
const ASKS = [
  'world', 'companions', 'units', 'drivingTest', 'farmParams', 'daylight', 'farm', 'farmStorage', 'date', 'showParams', 'showKeeper', 'trophyShelf',
  'records', 'jobBoardView', 'jobBoard', 'favour', 'achievements', 'notebook', 'market', 'farmSeed', 'hud', 'goingHome', 'later', 'input',
  'interaction', 'wallCalendar', 'showPreview', 'showEntry', 'showCondition', 'sendGirlsHome', 'saveFarm',
];
const isDayGame = (g: object): g is DayGame => ASKS.every((n) => n in g);

const esc = (t: unknown): string => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] ?? c);

export class DayEndHost {
  game: DayGame;
  fade: Fade;
  card: Card;
  cardEl: HTMLDivElement;
  fadeEl: HTMLDivElement;
  /** the show judged as the day was called, or null */
  lastShow: Show | null = null;
  /** the day's story, as sentences, once written */
  story: string[] | null = null;
  recapSpeech: RecapLine[] = [];
  recapClock = 0;

  /** Makes the fade, the card, the day's events and the kept stories, puts them on the game, and adds E at the calendar. */
  constructor(target: object) {
    if (!isDayGame(target)) throw new Error('the end of the day needs the farm, the calendar and the girls');
    const g = target;
    this.game = g;
    g.dayFade = this.fade = new DayFade();
    g.dayRecap = this.card = new DayRecap();
    g.dayEvents = new DayEvents(); // what happened today, for the story on the card (farm/dayStory.js)
    const stories: unknown[] = validStories(g.farm.save?.stories); // the last few days' stories, read on the calendar
    g.stories = stories;
    const storiesView: { open(): void } = new StoriesView({ game: g });
    g.storiesView = storiesView;
    this.cardEl = document.createElement('div');
    this.cardEl.id = 'day-recap';
    this.cardEl.addEventListener('click', () => this.dismissRecap());
    document.body.appendChild(this.cardEl);
    this.fadeEl = document.createElement('div');
    this.fadeEl.id = 'day-fade';
    this.fadeEl.innerHTML = '<p></p>';
    document.body.appendChild(this.fadeEl);
    g.interaction.add({
      target: g.wallCalendar.group,
      isAvailable: () => !this.fade.active && !this.card.active && !g.goingHome.active,
      prompt: () => {
        const now = this.now();
        return { text: g.stories?.length && !now.ok ? `${now.text}. Press E to read the last few days` : now.text };
      },
      feedback: 'own',
      interact: () => (g.stories?.length && !this.now().ok ? storiesView.open() : this.callItADay()),
    });
  }

  /** Whether you could call it a day now, and what the calendar says about it. */
  now(): DayNow {
    const g = this.game;
    const b = g.world.layout.barn;
    const girls = g.companions.map((c) => ({
      name: c.character.name,
      home: (c.character.id === 'amy' && g.drivingTest.away) || Math.hypot(c.root.position.x - b.x, c.root.position.z - b.z) < g.farmParams.endDayHomeRadius,
    }));
    const now: DayNow = endOfDay(
      { hour: g.daylight.hour, seeded: g.farm.seeded, canSave: !!g.farmStorage, girls, day: g.farm.day },
      { ...g.farmParams, endDayHour: Math.min(g.farmParams.endDayHour, g.daylight.p.sunset - 0.25) }, // a winter evening comes sooner
    );
    if (this.isShowToday()) now.text = now.ok ? `Press E to take your quad to the show (${g.showPreview()})` : `${now.text}. The show is today: ${g.showPreview()}`;
    return now;
  }

  /** The last Sunday of the month (farm/showDay.js), or made so from the debug panel. */
  isShowToday(): boolean {
    return !!this.game.showForced || isShowDay(this.game.date);
  }

  /** The farm's entries: yours first, then each girl's own quad (if it is not yours). */
  showEntries(): { id: string, name: string, label: string, quad: object }[] {
    const g = this.game;
    const mine = g.showEntry(); // on the game, as the show's preview there reads it too
    const out = [];
    if (mine) out.push({ id: 'you', name: 'You', label: `the ${mine.label}`, quad: g.showCondition(mine) });
    for (const c of g.companions) {
      const own = c.homeQuad ?? c.quad;
      const unit = own ? g.units.find((u) => u.quad === own) : undefined;
      if (unit && unit !== mine && QUAD_SPECS.some((s: { id: string }) => s.id === unit.model)) out.push({ id: c.character.id, name: c.character.name, label: `the ${unit.label}`, quad: g.showCondition(unit) });
    }
    return out;
  }

  /** The show: your quad and each girl's are judged against the others, the girls ride the slow race, and the result is kept (rosette, favour, bucket list). */
  judgeShow(): Show {
    const g = this.game;
    const show: Show = runShow({ entries: this.showEntries(), farmSeed: g.farmSeed, date: g.date, rnd: createRandom((g.farmSeed ^ (g.farm.day * 7919)) >>> 0)(), p: g.showParams });
    if (show.place) {
      g.showKeeper.add(g.farm.day, g.date, show);
      g.trophyShelf.show(g.showKeeper.shelf());
      g.records.extra = [g.showKeeper.recordLine()];
      g.jobBoardView.refresh();
      for (const c of g.companions) g.favour.add(c.character.id, g.showParams.favourEntered + (show.place <= 2 ? g.showParams.favourWon : 0));
      if (show.place === 1) g.achievements.note('showFirst');
    }
    return show;
  }

  /** One line about the show, for the debug panel and the console. */
  describeShow(): string {
    const g = this.game;
    const d = g.date;
    const k = g.showKeeper;
    const last = k.results[k.results.length - 1];
    return `${isShowDay(d) ? 'the show is today' : isShowEve(d) ? 'the show is tomorrow' : g.showForced ? 'made show day' : 'no show today'}; ${k.results.length} rosette${k.results.length === 1 ? '' : 's'}, ${k.wins()} first${k.wins() === 1 ? '' : 's'}${last ? `; latest: ${last.month} ${['', '1st', '2nd', '3rd', '4th'][last.place] ?? 'commended'}` : ''}`;
  }

  /** Crosses the day off: the recap card comes up over the dark while the farm saves, and a press on it starts the fade (update). */
  callItADay({ force = false } = {}): void {
    const g = this.game;
    if (this.fade.active || this.card.active) return;
    const now = this.now();
    if (!now.ok && !(force && !g.farm.seeded)) return g.hud.toast(now.text);
    if (g.goingHome.active) return;
    if (!force && g.sendGirlsHome()) return; // the recap comes when they have gone (npc/goingHomeFeature.ts)
    this.finish();
  }

  /** The rest of calling it a day, once the girls are off home: the show judged, the day's story written, the farm saved, and the card up. */
  finish(): void {
    this.lastShow = this.isShowToday() ? this.judgeShow() : null;
    this.writeDayStory();
    this.game.saveFarm();
    this.showRecap();
  }

  /** The day's story, written from what happened and kept with the last few: it goes on the card and into the save (farm/dayStory.js). */
  writeDayStory(): void {
    const g = this.game;
    if (this.lastShow) g.dayEvents?.add('show', { place: this.lastShow.place });
    this.story = this.storyNow();
    g.stories = keepStory(g.stories, g.farm.day, this.story, g.farmParams);
  }

  /** The story as it would read now, as sentences (the console and the panel show it; nothing is kept). */
  storyNow(): string[] {
    const g = this.game;
    const a = g.achievements;
    const lines = g.jobBoard.lines();
    const totals = { metres: a.n('metres'), bogs: a.n('bogged'), jobs: lines.filter((l) => l.done).length, jobsCleared: g.jobBoard.cleared };
    return writeStory(g.dayEvents?.list ?? [], totals, g.farmParams, createRandom((g.farmSeed ^ (g.farm.day * 104729)) >>> 0));
  }

  /** The card over the dark: Amy's logbook for today, what was ticked off, and each girl's sign-off. */
  showRecap(): void {
    const g = this.game;
    const a = g.achievements;
    const ticked = a.entries().filter((e) => e.done && (a.unlocked.get(e.id) ?? -1) >= 0).map((e) => e.name);
    const r = dayRecap(
      {
        day: g.farm.day,
        entries: todaysLog(g.notebook.book.entries, formatEntry, g.notebook.book.day),
        ticked,
        score: a.score(),
        metres: a.n('metres'),
        bogs: a.n('bogged'),
        money: moneyFacts(g.market.today, g.market.purse),
        story: this.story,
      },
      g.farmParams,
    );
    const list = (items: string[], more: number, none: string): string =>
      items.length ? `<ul>${items.map((t) => `<li>${esc(t)}</li>`).join('')}${more ? `<li>and ${more} more</li>` : ''}</ul>` : `<p class="none">${none}</p>`;
    const show: { title: string, rosette: number | null, headline: string, lines: string[], ranking: { you: boolean, text: string }[], race: string } | null =
      this.lastShow && showCard(this.lastShow);
    const showHtml = show
      ? `<h3>${esc(show.title)}</h3>${show.rosette !== null ? rosetteSvg(show.rosette) : ''}<p class="total">${esc(show.headline)}</p>${show.lines.length ? `<ul>${show.lines.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}` +
        `${show.ranking.length ? `<ul class="ranking">${show.ranking.map((r) => `<li>${r.you ? '<b>' : ''}${esc(r.text)}${r.you ? '</b>' : ''}</li>`).join('')}</ul>` : ''}<p class="facts">${esc(show.race)}</p>`
      : '';
    this.cardEl.innerHTML =
      `<h2>${esc(r.title)}</h2>${r.story ? `<p class="story">${esc(r.story)}</p>` : ''}${showHtml}<h3>Amy's logbook</h3>${list(r.log, r.logMore, 'Nothing written down today.')}` +
      `<h3>Bucket list</h3>${list(r.ticked, r.tickedMore, 'Nothing new ticked off.')}<p class="total">${esc(r.total)}</p>` +
      `${r.facts.length ? `<p class="facts">${esc(r.facts.join(', '))}</p>` : ''}${r.money ? `<p class="facts">${esc(r.money)}</p>` : ''}<p class="go">Press E to carry on</p>`;
    this.cardEl.classList.add('shown');
    this.card.open();
    g.later.clear(); // the day is over: nothing still to come from it
    const speech: RecapLine[] = this.lastShow
      ? showSpeech(this.lastShow, g.farmParams.recapJessDelay)
      : [{ girl: 'amy', situation: 'dayDone', at: 0 }, { girl: 'jess', situation: 'dayDone', at: g.farmParams.recapJessDelay }];
    this.recapSpeech = speech.map((x) => ({ ...x }));
    this.recapClock = 0;
  }

  /** E, Enter or a click on the card: the fade to black begins. */
  dismissRecap(): void {
    if (!this.card.dismiss(this.game.farmParams)) return;
    this.cardEl.classList.remove('shown');
    this.fade.start();
    const p = this.fadeEl.querySelector('p');
    if (p) p.textContent = `Day ${this.game.farm.day} done`;
  }

  /** Each frame, paused or not: the girls' sign-offs over the card, then the fade, and at the end of it the save and the next day. */
  update(dt: number): void {
    const g = this.game;
    if (this.card.active) {
      this.card.update(dt);
      this.recapClock += dt;
      for (const x of this.recapSpeech) {
        if (x.done || this.recapClock < x.at) continue;
        x.done = true;
        g.companions.find((c) => c.character.id === x.girl)?.voice.say(x.situation, { force: true });
      }
      if (g.input.wasPressed('KeyE') || g.input.wasPressed('Enter')) this.dismissRecap();
    }
    if (!this.fade.active) return;
    const f = this.fade.update(dt, g.farmParams);
    this.fadeEl.style.opacity = String(f.alpha);
    this.fadeEl.classList.toggle('words', f.alpha >= 1);
    if (!f.done) return;
    g.saveFarm();
    try {
      sessionStorage.setItem('quadBikeFarmNextDay', '1'); // the start screen fades in from black (startScreen.js)
    } catch {
      // it just comes up without the fade
    }
    location.reload();
  }
}
