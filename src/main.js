// Сценарий дня в стиле scapes: сцена с задачами → уровень за ресурсами →
// задача → сцена преображается → катсцена → следующая глава.
// Логика — в модулях src/*.js (покрыта тестами), поле и анимации — src/ui/boardView.js.
import { newGame, playSwap } from "./game.js";
import { createRng, findPossibleMove } from "./board.js";
import { RECIPES, RESOURCE_IDS, RESOURCE_COLOR, COLOR_RESOURCE } from "./resources.js";
import { newInventory, addResources } from "./craft.js";
import { makeDirector, fmtLuck, luckForTier, MIN_TIER, MAX_TIER, BASE } from "./director.js";
import { levelSpec } from "./levels.js";
import { levelSummary, LUCKY_SHARE, SLOW_THINK_SEC, MANY_HINTS } from "./signals.js";
import { loadProfile, saveProfile, clearProfile, recordLevel, failsAtEnd, emptyProfile } from "./profile.js";
import {
  newRun, currentChapter, openTasks, chapterComplete, completeTask, choose,
  advanceChapter, levelTarget, canDoTask, TASKS, BRANCH_INFO, FIRST_LEVEL, mapPiecesOnPath,
} from "./run.js";
import { pickLine } from "./lines.js";
import { BG, ITEM_ICONS, RES_ICON, JAKE, GNOME, preloadAll } from "./ui/assets.js";
import { createBoardView } from "./ui/boardView.js";
import { installDebug } from "./debug.js";
import { LANG, tr, switchLang } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Ресурс в реплике «нужно 18 дерева»: по-русски родительный падеж.
const RES_NAME = tr({ камень: "камня", дерево: "дерева", ткань: "ткани" }, { камень: "stone", дерево: "wood", ткань: "cloth" });
const movesWord = (n) => tr("ход.", n === 1 ? "move" : "moves");
const TASK_ICON = { firewood: ITEM_ICONS.firewood, matches: ITEM_ICONS.matches, boots: ITEM_ICONS.boots, jacket: ITEM_ICONS.jacket, campfire: ITEM_ICONS.campfire };

// ---------- состояние прогона ----------
let run, director, history, failsInARow, inventory, game, params, levelNo, levelTargetRes;
let dirLog = []; // журнал решений директора — для панели
let inventoryBeforeLevel = null;
// Память директора между играми (localStorage). В режиме скриншотов — в памяти, чтобы кадры были воспроизводимы.
const memStore = { data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; } };
const store = new URLSearchParams(location.search).has("shot") ? memStore : safeLocalStorage();
let profile = loadProfile(store);
// Поведение на текущем уровне, которое видит только интерфейс.
let behavior = { thinkMs: [], hints: 0 };
let readyAt = 0; // когда поле стало доступно для следующего хода
function safeLocalStorage() {
  try { return window.localStorage; } catch { return memStore; }
}
let shown = {}; // счётчики на экране (анимируются по шагам каскада)
let jakeFlags = {};
let campBuilt = false;
let tutorialShown = false;
let mapPieces = 0; // найдено кусочков карты подземелья за день
let chatterTimer = null;
let idleIdx = 0; // какую «болтовню» Джейка в сцене показать следующей

// Пока идёт переход (анимация задачи, катсцена) — сцена не кликается,
// иначе можно запустить уровень посреди сюжета и сломать последовательность.
function lockHub(v) {
  $("hub").classList.toggle("locked", v);
}

// ---------- режимы экрана ----------
// title | hub | level — CSS показывает нужные слои
function setMode(mode) {
  $("app").dataset.mode = mode;
}

// ---------- поле ----------
let view;
function fitBoard() {
  const wrap = $("boardWrap");
  const size = Math.floor(Math.min(wrap.clientWidth, wrap.clientHeight));
  if (size > 0) view.resize(size);
}

// ---------- фон ----------
let bgFront = "bgA";
function setBackground(src) {
  const front = $(bgFront);
  if (front.dataset.src === src) return;
  const backId = bgFront === "bgA" ? "bgB" : "bgA";
  const back = $(backId);
  back.style.backgroundImage = `url("${src}")`;
  back.dataset.src = src;
  back.classList.add("on");
  front.classList.remove("on");
  bgFront = backId;
}

function sceneBackground() {
  const scene = currentChapter(run).scene;
  if (scene === "river") return BG.river;
  if (scene === "mountain") return BG.mountain;
  if (scene === "night") {
    if (campBuilt) return run.branch === "mountain" ? BG.campMountain : BG.campRiver;
    return run.branch === "mountain" ? BG.mountainNight : BG.riverNight;
  }
  return BG.forest;
}

// ---------- Джейк на уровне (маленький портрет с репликой) ----------
function bark(kind, vars) {
  const { mood, text } = pickLine(kind, vars);
  say(mood, text);
}

function say(mood, text) {
  const face = $("jakeFace");
  face.src = JAKE[mood] || JAKE.happy;
  face.classList.remove("bump");
  void face.offsetWidth;
  face.classList.add("bump");
  const b = $("jakeSay");
  b.textContent = text;
  b.classList.remove("show");
  void b.offsetWidth;
  b.classList.add("show");
}

// ---------- катсцены (диалоги в стиле scapes) ----------
let dialogSkip = false;
async function playDialog(lines) {
  if (!lines || !lines.length) return;
  const d = $("dialog");
  dialogSkip = false;
  d.classList.remove("hidden");
  $("hub").classList.add("talking"); // пока Джейк говорит портретом, в сцене его нет
  // кусочки карты засчитываем все, даже если катсцену пропустили
  const piecesBefore = mapPieces;
  mapPieces += lines.filter((l) => l.who === "map").length;
  let pieceNo = piecesBefore;
  for (const line of lines) {
    if (dialogSkip) break;
    const isJake = line.who === "jake";
    d.classList.toggle("narrator", line.who === "narrator");
    d.classList.toggle("gnome", line.who === "gnome");
    const isMap = line.who === "map";
    d.classList.toggle("map", isMap);
    if (isMap) {
      pieceNo += 1;
      const m = $("dlgMap");
      m.src = ITEM_ICONS.map;
      m.style.animation = "none"; // перезапуск анимации появления
      void m.offsetWidth;
      m.style.animation = "";
    }
    const portrait = $("dlgPortrait");
    $("hub").classList.toggle("show-jake", !!line.showJake);
    if (isJake || line.who === "gnome") {
      const src = isJake ? JAKE[line.mood] || JAKE.happy : GNOME[line.mood] || GNOME.grumpy;
      if (!portrait.src.endsWith(src)) {
        portrait.src = src;
        portrait.classList.remove("enter");
        void portrait.offsetWidth;
        portrait.classList.add("enter");
      }
    }
    $("dlgName").textContent = isJake ? tr("Джейк", "Jake") : line.who === "gnome" ? tr("Гном Борин", "Borin the gnome") : isMap ? tr(`Кусочек карты · ${pieceNo} из ${mapPiecesOnPath(run.branch || "river")}`, `Map piece · ${pieceNo} of ${mapPiecesOnPath(run.branch || "river")}`) : "";
    await typeLine(line.text);
  }
  d.classList.add("hidden");
  d.classList.remove("map", "narrator", "gnome");
  $("hub").classList.remove("talking");
}

// Печатаем текст по буквам; тап — допечатать сразу, второй тап — дальше.
function typeLine(text) {
  return new Promise((resolve) => {
    const el = $("dlgText");
    const d = $("dialog");
    let i = 0;
    let done = false;
    el.textContent = "";
    d.classList.remove("ready");
    const timer = setInterval(() => {
      i += 1;
      el.textContent = text.slice(0, i);
      if (i >= text.length) finish();
    }, 22);
    function finish() {
      clearInterval(timer);
      el.textContent = text;
      done = true;
      d.classList.add("ready");
    }
    d.onclick = (e) => {
      if (e.target.id === "dlgSkip") {
        dialogSkip = true;
        finish();
        resolve();
        return;
      }
      if (!done) return finish();
      resolve();
    };
  });
}

// ---------- HUD ----------
function renderResbar() {
  $("resbar").innerHTML = RESOURCE_IDS.map(
    (r) => `<div class="res-chip" data-res="${r}"><img src="${RES_ICON[r]}" alt=""><b>${shown[r] ?? inventory[r] ?? 0}</b></div>`
  ).join("");
}
const chipFor = (r) => document.querySelector(`.res-chip[data-res="${r}"]`);

function renderHud() {
  if (!game) return;
  $("moves").textContent = game.movesLeft;
  $("moves").parentElement.classList.toggle("low", game.movesLeft <= 3);
  const res = COLOR_RESOURCE[game.goal.color];
  const got = Math.min(shown.goal ?? game.collected, game.goal.count);
  $("goalIcon").src = RES_ICON[res];
  $("goalText").textContent = `${got}/${game.goal.count}`;
  $("goalBar").style.width = `${(got / game.goal.count) * 100}%`;
  $("score").textContent = game.score;
}

// ---------- летящие ресурсы ----------
function flyResources(step, _index, cellToClient) {
  const app = $("app").getBoundingClientRect();
  const perColor = {};
  for (const { x, y, c } of step.matched) {
    const res = COLOR_RESOURCE[c];
    if (!res) continue;
    perColor[c] = (perColor[c] || 0) + 1;
    if (perColor[c] > 4) continue; // не засыпаем экран иконками
    const chip = chipFor(res);
    if (!chip) continue;
    const from = cellToClient(x, y);
    const to = chip.querySelector("img").getBoundingClientRect();
    const img = document.createElement("img");
    img.src = RES_ICON[res];
    img.className = "fly";
    const size = from.size * 0.8;
    img.style.width = img.style.height = size + "px";
    img.style.left = from.x - app.left - size / 2 + "px";
    img.style.top = from.y - app.top - size / 2 + "px";
    $("fx").appendChild(img);
    const dx = to.left + to.width / 2 - from.x;
    const dy = to.top + to.height / 2 - from.y;
    const anim = img.animate(
      [
        { transform: "translate(0,0) scale(1)", opacity: 1 },
        { transform: `translate(${dx * 0.3}px, ${dy * 0.3 - 40}px) scale(1.1)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.45)`, opacity: 0.9 },
      ],
      { duration: 520 + perColor[c] * 70, easing: "cubic-bezier(.5,0,.6,1)" }
    );
    anim.onfinish = () => {
      img.remove();
      bump(chipFor(res));
    };
  }
  for (const { c } of step.matched) {
    const res = COLOR_RESOURCE[c];
    if (res) shown[res] = (shown[res] ?? inventory[res] ?? 0) + 1;
    if (game && c === game.goal.color) shown.goal = (shown.goal ?? 0) + 1;
  }
  setTimeout(() => {
    for (const r of RESOURCE_IDS) {
      const b = chipFor(r)?.querySelector("b");
      if (b) b.textContent = shown[r] ?? inventory[r] ?? 0;
    }
    renderHud();
  }, 480);
}

function bump(el) {
  if (!el) return;
  el.classList.remove("bump");
  void el.offsetWidth;
  el.classList.add("bump");
}

// Блёстки вокруг точки (в % от экрана) — момент «сделано!»
function sparkle(xPct, yPct, n = 14) {
  for (let i = 0; i < n; i++) {
    const s = document.createElement("span");
    s.className = "spark";
    s.textContent = i % 3 ? "✦" : "★";
    s.style.left = xPct + "%";
    s.style.top = yPct + "%";
    const a = (i / n) * Math.PI * 2;
    const r = 60 + Math.random() * 70;
    s.style.setProperty("--dx", Math.cos(a) * r + "px");
    s.style.setProperty("--dy", Math.sin(a) * r + "px");
    s.style.animationDelay = Math.random() * 120 + "ms";
    $("fx").appendChild(s);
    setTimeout(() => s.remove(), 1300);
  }
}

// ---------- оверлеи-попапы ----------
function overlay(html, cls = "") {
  const o = $("overlay");
  o.className = `overlay ${cls}`;
  o.innerHTML = `<div class="card">${html}</div>`;
  return o;
}
function hideOverlay() {
  $("overlay").className = "overlay hidden";
  $("overlay").innerHTML = "";
}
const icon = (src, cls = "") => `<img class="ico ${cls}" src="${src}" alt="">`;

// ---------- панель директора ----------
let lastPlayedLabel = ""; // подпись последнего сыгранного уровня — для разбора в панели

// Сигналы директору: память игрока + переход между играми.
function directorSignals() {
  return {
    tier: profile.tier,
    recent: profile.recent,
    failsInARow: failsAtEnd(profile.recent),
    carried: history.length === 0 && profile.levels > 0, // первый уровень новой игры — со ступени из прошлых игр
  };
}

// Панель всегда показывает живое состояние: разбор последнего уровня
// и решение — на текущий уровень (если идёт) или на следующий (решение чистое, можно посчитать заранее).
function renderDirector() {
  const el = $("dirBody");
  const playing = game && game.status === "playing" && dirLog.length;
  const signals = directorSignals();
  const p = playing ? dirLog[dirLog.length - 1].params : director.decide(signals, currentLevelBase());
  const decisionFor = playing ? dirLog[dirLog.length - 1].label : history.length || profile.levels ? tr("следующий уровень", "next level") : tr("первый уровень", "first level");
  const results = profile.recent.slice(-8);
  const prev = results[results.length - 1];
  const pct = (x) => `${Math.round(x * 100)}%`;
  const at = (tier) => ((tier - MIN_TIER) / (MAX_TIER - MIN_TIER)) * 100; // помощь слева, вызов справа
  const fromTier = p.tier - (p.step || 0);
  const changed = (p.step || 0) !== 0;

  // 1. Что увидел — разбор последнего уровня человеческим языком.
  const tag = (good, text) => `<em class="tag ${good ? "good" : "warn"}">${text}</em>`;
  const seen = prev
    ? `<div class="dcard">
      <div class="dstep"><span>1</span>${tr("Что увидел", "What I saw")} · ${lastPlayedLabel || tr("прошлая игра", "last session")}</div>
      <div class="result ${prev.won ? "ok" : "bad"}">${prev.won ? tr(`✓ Победа · осталось ${prev.movesLeft} ход.`, `✓ Win · ${prev.movesLeft} ${movesWord(prev.movesLeft)} left`) : tr(`✗ Не хватило ${pct(1 - prev.progress)} до цели`, `✗ ${pct(1 - prev.progress)} short of the goal`)}</div>
      <ul class="obs">
        <li><span>${tr("Собрано цели", "Goal collected")}</span><b>${pct(prev.progress)}</b></li>
        <li><span>${tr("Принесли каскады", "From cascades")}</span><b>${pct(prev.luckShare)}</b>${tag(prev.luckShare < LUCKY_SHARE, prev.luckShare < LUCKY_SHARE ? tr("сам", "skill") : tr("везение", "luck"))}</li>
        ${prev.thinkSec != null ? `<li><span>${tr("Думал над ходом", "Time per move")}</span><b>${tr(`${String(prev.thinkSec).replace(".", ",")} с`, `${prev.thinkSec} s`)}</b>${tag(prev.thinkSec < SLOW_THINK_SEC, prev.thinkSec < SLOW_THINK_SEC ? tr("уверенно", "confident") : tr("сомневался", "hesitant"))}</li>` : ""}
        ${prev.hints != null ? `<li><span>${tr("Подсказок хода", "Move hints")}</span><b>${prev.hints}</b>${tag(prev.hints < MANY_HINTS, prev.hints < MANY_HINTS ? tr("норма", "normal") : tr("искал ход", "stuck"))}</li>` : ""}
      </ul>
    </div>`
    : `<div class="dcard muted-card"><div class="dstep"><span>1</span>${tr("Что увидел", "What I saw")}</div>
      <p class="dir-hint">${tr("Пока ничего: директор ещё не знает игрока. После уровня здесь будет разбор.", "Nothing yet: the director doesn’t know the player. After a level, the breakdown appears here.")}</p></div>`;

  // 2. Решение — вывод и что поменял в скрытой удаче.
  const decision = `<div class="dcard kind-${p.kind}">
    <div class="dstep"><span>2</span>${tr("Решение", "Decision")} · ${decisionFor}</div>
    <p class="dreason">${p.reason}</p>
    <div class="luck-line">${tr("Нужные фишки падают:", "Needed tiles fall:")}
      <b>${changed ? `${fmtLuck(luckForTier(fromTier))} → ${fmtLuck(p.spawnWeight)}` : fmtLuck(p.spawnWeight)}</b></div>
    <div class="luck-track">
      ${changed ? `<div class="luck-ghost" style="left:${at(fromTier)}%"></div>` : ""}
      <div class="luck-mark" style="left:${at(p.tier)}%"></div>
    </div>
    <div class="gauge-labels"><span>${tr("помогаю", "helping")}</span><span>${tr("честно", "fair")}</span><span>${tr("усложняю", "harder")}</span></div>
    <p class="dir-hint">${tr("Ходы и цель задаёт уровень, и после провала они те же. Меняется только то, что сверху падает.", "Moves and goal come from the level and stay the same after a loss. Only what falls from above changes.")}</p>
  </div>`;

  // 3. История уровней и журнал решений.
  const sigTitle = (r) =>
    (r.won ? tr(`победа, осталось ${r.movesLeft} ход.`, `win, ${r.movesLeft} ${movesWord(r.movesLeft)} left`) : tr(`провал, собрано ${pct(r.progress)}`, `loss, ${pct(r.progress)} collected`)) +
    tr(` · каскады ${pct(r.luckShare)}`, ` · cascades ${pct(r.luckShare)}`) +
    (r.thinkSec != null ? tr(` · думал ${r.thinkSec} с`, ` · ${r.thinkSec} s per move`) : "") + (r.hints != null ? tr(` · подсказок ${r.hints}`, ` · hints ${r.hints}`) : "");
  const past = results.length
    ? `<div class="dcard">
      <div class="dstep"><span>3</span>${tr("История игрока", "Player history")}${profile.levels > results.length ? tr(` · всего уровней ${profile.levels}`, ` · ${profile.levels} levels in total`) : ""}</div>
      <div class="signals">${results.map((r) => `<span class="sig ${r.won ? "w" : "l"}" title="${sigTitle(r)}">${r.won ? "✓" : "✗"}</span>`).join("")}</div>
      <div class="dir-hint">${tr("✓ победа · ✗ провал. Наведите, чтобы увидеть детали.", "✓ win · ✗ loss. Hover for details.")}</div>
      ${dirLog.length ? `<details class="dir-journal"><summary>${tr("Журнал решений", "Decision log")} (${dirLog.length})</summary>
        <ol class="dir-log">${dirLog
          .slice()
          .reverse()
          .map((d) => `<li><b>${d.label}</b> — ${d.params.reason} <span class="muted">${tr("Нужные фишки", "Needed tiles")}: ${fmtLuck(d.params.spawnWeight)}.</span></li>`)
          .join("")}</ol></details>` : ""}
      <button class="btn-link dir-forget" id="dirForget">${tr("Забыть игрока", "Forget the player")}</button>
    </div>`
    : "";

  el.innerHTML = seen + decision + past;
  if ($("dirForget")) {
    $("dirForget").onclick = () => {
      clearProfile(store);
      profile = emptyProfile();
      lastPlayedLabel = "";
      renderDirector();
    };
  }
}

// ---------- прогон ----------
function reset() {
  run = newRun();
  director = makeDirector();
  history = [];
  failsInARow = 0;
  inventory = newInventory();
  game = null;
  levelNo = 0;
  dirLog = [];
  lastPlayedLabel = "";
  shown = {};
  jakeFlags = {};
  campBuilt = false;
  mapPieces = 0;
  view.setEnabled(false);
  view.clear();
  $("dialog").classList.add("hidden");
  $("hub").classList.remove("ended");
  lockHub(false);
  renderResbar();
  renderDirector();
  titleScreen();
}

function titleScreen() {
  setMode("title");
  setBackground(BG.tavern);
  $("locName").textContent = tr("Таверна «Хромой гусь»", "The Limping Goose");
  overlay(
    `<div class="hero-card"><img src="${JAKE.idle}" alt="${tr("Джейк", "Jake")}"></div>
     <h1 class="logo">MatchQuest</h1>
     <p class="tagline">${tr("Джейк выиграл в таверне обрывок карты к Затерянному подземелью гномьего короля. Собери карту до полуночи!", "In a tavern, Jake won a scrap of a map to the Lost Dungeon of the Gnome King. Put the map together before midnight!")}</p>
     <ul class="howto">
       <li>${icon(RES_ICON["дерево"])}<span>${tr("Собирай ресурсы в «три в ряд»", "Gather supplies by matching three in a row")}</span></li>
       <li>${icon(ITEM_ICONS.map)}<span>${tr("Выполняй задачи и находи кусочки карты", "Complete tasks and find pieces of the map")}</span></li>
       <li>${icon(ITEM_ICONS.campfire)}<span>${tr("Успей найти вход в подземелье до полуночи", "Find the way into the dungeon before midnight")}</span></li>
     </ul>
     <button class="btn primary" id="go">${tr("Начать", "Start")}</button>`,
    "title"
  );
  $("go").onclick = () => {
    hideOverlay();
    startChapter();
  };
}

// Глава: вступительная катсцена → сцена с задачами (или выбор пути).
async function startChapter() {
  const ch = currentChapter(run);
  lockHub(true);
  setMode("hub");
  setBackground(sceneBackground());
  renderHub({ quiet: true });
  if (ch.prologue && !run.prologueSeen) {
    // пролог: отдельная сцена (таверна) без панели задач
    run.prologueSeen = true;
    $("hub").classList.add("ended", "prologue");
    $("locName").textContent = tr("Таверна «Хромой гусь»", "The Limping Goose");
    setBackground(BG.tavern);
    await playDialog(ch.prologue);
    $("hub").classList.remove("ended", "prologue", "show-jake");
    $("locName").textContent = ch.title;
    setBackground(sceneBackground());
  }
  // Джейк появляется в сцене только после вступительного диалога
  $("hub").classList.add("talking");
  await playDialog(ch.intro);
  if (ch.choice) return choiceScreen(ch); // выбор сам вызовет startChapter
  lockHub(false);
  renderHub();
}

// ---------- сцена-хаб ----------
function renderHub({ quiet = false } = {}) {
  setMode("hub");
  $("locName").textContent = currentChapter(run).title;
  renderResbar();
  const ch = currentChapter(run);
  const tasks = ch.tasks || [];

  $("tasks").innerHTML = tasks
    .map((t) => {
      const done = run.done.has(t);
      const ok = !done && canDoTask(inventory, t);
      const cost = Object.entries(RECIPES[t].cost)
        .map(([r, n]) => {
          const have = inventory[r] || 0;
          return `<span class="cost ${have >= n ? "ok" : ""}">${icon(RES_ICON[r])}${Math.min(have, n)}/${n}</span>`;
        })
        .join("");
      return `<div class="task ${done ? "done" : ""} ${ok ? "ready" : ""}">
        ${icon(TASK_ICON[t], "task-ico")}
        <div class="task-body"><div class="task-title">${TASKS[t].title}</div><div class="task-cost">${done ? `<span class="muted">${tr("выполнено", "done")}</span>` : cost}</div></div>
        ${done ? `<span class="task-check">✓</span>` : `<button class="task-do" data-task="${t}" ${ok ? "" : "disabled"}>${tr("Сделать", "Make")}</button>`}
      </div>`;
    })
    .join("");
  $("tasks").querySelectorAll(".task-do").forEach((b) => (b.onclick = () => doTask(b.dataset.task)));

  $("hubPlay").textContent = tr("Играть", "Play");
  $("hubPlay").onclick = () => {
    if (!$("hub").classList.contains("locked")) levelIntro(levelTarget(run, inventory));
  };
  $("hubPlay").classList.toggle("calm", openTasks(run).some((t) => canDoTask(inventory, t)));

  // подсказка Джейка в сцене; если игрок задумался — Джейк сам заговорит о локации
  clearTimeout(chatterTimer);
  if (quiet) return hubSay("");
  chatterTimer = setTimeout(hubChatter, 9000);
  const ready = openTasks(run).find((t) => canDoTask(inventory, t));
  if (ready) return hubSay(tr(`Всё есть! Можно ${TASKS[ready].title.toLowerCase()}.`, `Got everything! Time to ${TASKS[ready].title.toLowerCase()}.`), { always: true });
  const target = levelTarget(run, inventory);
  const need = openTasks(run).map((t) => (RECIPES[t].cost[target] || 0) - (inventory[target] || 0)).filter((n) => n > 0)[0];
  if (need) hubSay(pickNeedLine(target));
  else hubSay("");
}

// Тап по Джейку: облачко с репликой о локации. Если облачко уже открыто —
// тап его закрывает: Джейк не обязан говорить всё время.
function onJakeTap() {
  if ($("hub").classList.contains("locked") || $("app").dataset.mode !== "hub") return;
  if (!$("hubSay").classList.contains("hidden")) return hubSay("");
  hubChatter({ always: true });
}

// Болтовня о локации. Сам по себе (по таймеру) Джейк заговаривает не всегда.
function hubChatter({ always = false } = {}) {
  clearTimeout(chatterTimer);
  if ($("hub").classList.contains("locked") || $("app").dataset.mode !== "hub") return;
  const idle = currentChapter(run).idle || [];
  if (!idle.length) return;
  hubSay(idle[idleIdx++ % idle.length], { always });
}

// Реплика-подсказка «чего не хватает» — в роли, без игровых терминов и цифр.
function pickNeedLine(target) {
  const task = openTasks(run).find((t) => RECIPES[t].cost[target]);
  const what = task ? TASKS[task].title.toLowerCase() : tr("идти дальше", "keep going");
  const res = RES_NAME[target];
  const lines = tr(
    [`Чтобы ${what}, нужно ещё немного ${res}.`, `Мне бы ещё ${res} — и можно ${what}.`],
    [`I need a bit more ${res} to ${what}.`, `A little more ${res} and I can ${what}.`]
  );
  return lines[Math.floor(Math.random() * lines.length)];
}

const SAY_SHOW_MS = 6000; // облачко само прячется — Джейк не говорит без остановки
const SAY_CHANCE = 0.6; // необязательные реплики звучат не всегда
let sayTimer = null;

function hubSay(text, { always = false } = {}) {
  const b = $("hubSay");
  clearTimeout(sayTimer);
  const shot = document.body.classList.contains("shot"); // для скриншотов — без случайности
  if (text && !always && !shot && Math.random() > SAY_CHANCE) text = "";
  b.textContent = text;
  b.classList.toggle("hidden", !text);
  if (!text) return;
  bump(b);
  if (!shot) sayTimer = setTimeout(() => b.classList.add("hidden"), SAY_SHOW_MS);
}

async function doTask(taskId) {
  if ($("hub").classList.contains("locked")) return;
  if (!completeTask(run, inventory, taskId)) return;
  lockHub(true);
  shown = {};
  renderResbar();
  hubSay("");
  $("tasks").querySelectorAll(".task-do").forEach((b) => (b.disabled = true));
  const t = TASKS[taskId];
  if (t.scene === "camp") {
    // преображение всей сцены: ночь → лагерь с палаткой и костром
    $("flash").classList.remove("go");
    void $("flash").offsetWidth;
    $("flash").classList.add("go");
    await sleep(350);
    campBuilt = true;
    setBackground(sceneBackground());
    sparkle(50, 62, 22);
    await sleep(1100);
  } else {
    await sleep(300); // короткая пауза перед катсценой
  }
  await playDialog(t.after);
  if (chapterComplete(run)) {
    await playDialog(currentChapter(run).outro);
    if (!advanceChapter(run)) return dayEnd();
    return startChapter();
  }
  lockHub(false);
  renderHub();
}

// ---------- выбор пути ----------
function choiceScreen(ch) {
  overlay(
    `<div class="result-title">${tr("Куда пойдёт Джейк?", "Which way should Jake go?")}</div>
     <div class="choices">${ch.choice
       .map((o) => {
         const b = BRANCH_INFO[o];
         return `<button class="choice" data-opt="${o}" style="background-image:url('${o === "river" ? BG.river : BG.mountain}')">
           <span class="choice-body">
             <span class="choice-title">${b.title}</span>
             <span class="choice-text">${b.text}</span>
           </span></button>`;
       })
       .join("")}</div>`,
    "wide"
  );
  document.querySelectorAll(".choice").forEach((b) => {
    b.onclick = () => {
      choose(run, b.dataset.opt);
      hideOverlay();
      startChapter();
    };
  });
}

// ---------- уровень ----------
// Ходы и цель задаёт уровень (levels.js), директор добавляет только скрытую удачу.
function currentLevelBase() {
  return { ...BASE, ...levelSpec(levelNo) };
}

function levelIntro(target) {
  const signals = directorSignals();
  params = director.decide(signals, currentLevelBase()); // при переигровке levelNo тот же — ходы и цель те же
  levelTargetRes = target;
  const attempt = failsInARow > 0 ? tr(` · попытка ${failsInARow + 1}`, ` · attempt ${failsInARow + 1}`) : "";
  const label = `${tr("Уровень", "Level")} ${levelNo + 1}${attempt}`;
  dirLog.push({ label, params, signals });
  renderDirector();

  overlay(
    `<div class="lvl-tag">${label}</div>
     <div class="goal-big">${icon(RES_ICON[target], "xl")}<div>
       <div class="goal-title">${tr(`Собери ${params.goal} ${RES_NAME[target]}`, `Collect ${params.goal} ${RES_NAME[target]}`)}</div>
       <div class="muted">${tr(`за ${params.moves} ходов`, `in ${params.moves} moves`)}</div></div></div>
     <button class="btn primary" id="play">${tr("Играть", "Play")}</button>
     <button class="btn-link" id="back">${tr("Назад", "Back")}</button>`,
    "compact"
  );
  $("play").onclick = () => startLevel(target);
  $("back").onclick = () => {
    dirLog.pop();
    renderDirector();
    hideOverlay();
  };
}

async function startLevel(target) {
  hideOverlay();
  inventoryBeforeLevel = { ...inventory }; // провал — добыча уровня не засчитывается
  game = newGame({
    width: params.width,
    height: params.height,
    numColors: params.numColors,
    moves: params.moves,
    goal: { color: RESOURCE_COLOR[target], count: params.goal },
    spawnWeight: params.spawnWeight, // скрытый рычаг директора
    rng: createRng((Date.now() ^ (levelNo * 2654435761) ^ (failsInARow * 40503)) >>> 0),
  });
  shown = { goal: 0 };
  jakeFlags = {};
  setMode("level");
  $("locName").textContent = `${tr("Уровень", "Level")} ${levelNo + 1}`;
  if (failsInARow > 0) bark("retry");
  else bark("start", { goal: params.goal, res: RES_NAME[target] });
  renderHud();
  renderResbar();
  fitBoard();
  await view.load(game.board); // сначала фишки на поле — обучение рассказывает про то, что видно
  if (!tutorialShown) {
    tutorialShown = true;
    await playDialog(FIRST_LEVEL);
  }
  behavior = { thinkMs: [], hints: 0 };
  readyAt = performance.now();
  renderDirector();
  if (game && game.status === "playing") view.setEnabled(true);
}

function onMove(a, b) {
  const res = playSwap(game, a, b);
  if (res) behavior.thinkMs.push(performance.now() - readyAt);
  return res;
}

// Уровень закончен: сводка → память директора (переживает перезапуск дня и вкладки).
function recordResult() {
  profile = recordLevel(profile, params.tier, levelSummary(game, behavior));
  saveProfile(store, profile);
  lastPlayedLabel = dirLog.length ? dirLog[dirLog.length - 1].label : "";
}

function onSettled(res) {
  readyAt = performance.now();
  addResources(inventory, res.gained);
  shown = { goal: game.collected }; // сверяемся с реальным состоянием
  renderHud();
  renderResbar();

  if (res.cascades >= 3 && !jakeFlags.cascade) {
    jakeFlags.cascade = true;
    bark("cascade");
  } else if (game.status === "playing" && game.movesLeft <= 3 && !jakeFlags.low) {
    jakeFlags.low = true;
    bark(game.goal.count - game.collected > 6 ? "lowMoves" : "almost");
  } else if (game.status === "playing" && game.collected * 2 >= game.goal.count && !jakeFlags.half) {
    jakeFlags.half = true;
    bark("half");
  }

  if (game.status === "won") setTimeout(levelWin, 450);
  else if (game.status === "lost") setTimeout(levelLose, 450);
}

function gainedList(gained) {
  return RESOURCE_IDS.filter((r) => gained[r])
    .map((r) => `<span class="gain">${icon(RES_ICON[r])}+${gained[r]}</span>`)
    .join("");
}

function levelWin() {
  view.setEnabled(false);
  history.push({ won: true, movesLeft: game.movesLeft });
  failsInARow = 0;
  recordResult();
  renderDirector();
  levelNo++;
  bark(game.movesLeft >= 6 ? "winEasy" : "win");
  const g = game;
  overlay(
    `<div class="result-title win">${tr("Уровень пройден!", "Level complete!")}</div>
     <div class="muted">${tr(`Запас ходов: ${g.movesLeft} · очки: ${g.score}`, `Moves left: ${g.movesLeft} · score: ${g.score}`)}</div>
     <div class="gains">${gainedList(g.gained)}</div>
     <button class="btn primary" id="next">${tr("Продолжить", "Continue")}</button>`,
    "compact"
  );
  $("next").onclick = () => {
    game = null;
    hideOverlay();
    setBackground(sceneBackground());
    renderHub();
  };
}

function levelLose() {
  view.setEnabled(false);
  history.push({ won: false, movesLeft: 0 });
  failsInARow += 1;
  recordResult();
  renderDirector();
  // Честный провал: добыча уровня пропадает (смягчает провалы директор, а не халява).
  for (const k of Object.keys(inventory)) delete inventory[k];
  Object.assign(inventory, inventoryBeforeLevel);
  shown = {};
  renderResbar();
  bark(failsInARow >= 2 ? "loseAgain" : "lose");
  const g = game;
  overlay(
    `<div class="result-title lose">${tr("Ходы закончились", "Out of moves")}</div>
     <div class="muted">${tr(`Собрано ${g.collected} из ${g.goal.count}. Без цели добыча не засчитывается:`, `Collected ${g.collected} of ${g.goal.count}. Without the goal, the haul doesn’t count:`)}</div>
     <div class="gains lost">${gainedList(g.gained) || '<span class="muted">—</span>'}</div>
     <button class="btn primary" id="retry">${tr("Попробовать снова", "Try again")}</button>
     <button class="btn-link" id="toHub">${tr("В сцену", "Back to Jake")}</button>`,
    "compact"
  );
  $("retry").onclick = () => {
    game = null;
    levelIntro(levelTargetRes);
  };
  $("toHub").onclick = () => {
    game = null;
    hideOverlay();
    renderHub();
  };
}

// ---------- конец дня ----------
function dayEnd() {
  setMode("hub");
  $("hub").classList.add("ended");
  hubSay("");
  $("tasks").innerHTML = "";
  const won = history.filter((h) => h.won).length;
  const lost = history.length - won;
  overlay(
    `<div class="fire">${icon(ITEM_ICONS.campfire, "xxl glow")}</div>
     <div class="result-title win">${tr("Вход найден!", "Entrance found!")}</div>
     <p class="tbc-hook">${tr("Но кто стучит из-под земли?", "But who’s knocking from below?")}</p>
     <div class="notes-found">${icon(ITEM_ICONS.map)} ${tr("Карта собрана:", "Map complete:")} <b>${tr(`${mapPieces} из ${mapPiecesOnPath(run.branch)}`, `${mapPieces} of ${mapPiecesOnPath(run.branch)}`)}</b></div>
     <div class="muted">${tr(
       `Путь: ${run.branch === "river" ? "вдоль реки" : "через перевал"} · уровней: ${won} · провалов: ${lost}`,
       `Route: ${run.branch === "river" ? "along the river" : "over the pass"} · levels won: ${won} · lost: ${lost}`
     )}</div>
     <p class="tbc">${tr("Продолжение следует…", "To be continued…")}</p>
     <button class="btn primary" id="again">${tr("Сыграть день заново", "Play the day again")}</button>`,
    "compact"
  );
  $("again").onclick = reset;
}

// ---------- старт ----------
async function boot() {
  const { tileImgs } = await preloadAll();
  view = createBoardView($("board"), {
    tileImages: tileImgs,
    onMove,
    onStep: flyResources,
    onSettled,
    onHint: () => behavior.hints++,
  });
  new ResizeObserver(fitBoard).observe($("boardWrap"));
  // Подписи, которые не текст разметки: заголовок вкладки, title и alt.
  document.title = tr("MatchQuest — прототип", "MatchQuest — prototype");
  $("restart").title = tr("Начать день заново", "Start the day over");
  for (const id of ["jakeFace", "hubJake"]) $(id).alt = tr("Джейк", "Jake");
  $("dlgMap").alt = tr("Кусочек карты", "Map piece");
  $("langBtn").textContent = LANG === "en" ? "RU" : "EN";
  $("langBtn").title = tr("Switch to English", "Переключить на русский");
  $("langBtn").onclick = () => switchLang(LANG === "en" ? "ru" : "en");
  $("restart").onclick = () => {
    if (confirm(tr("Начать день заново? Прогресс дня сбросится.", "Start the day over? Today’s progress will be lost."))) reset();
  };
  $("hubJake").src = JAKE.full;
  $("hubJake").onclick = onJakeTap;
  document.addEventListener("dragstart", (e) => e.preventDefault()); // никаких «призраков» картинок при свайпе
  document.body.classList.remove("loading");
  reset();
  installDebug({
    get game() { return game; },
    get inventory() { return inventory; },
    get run() { return run; },
    autoMove() {
      const mv = game && findPossibleMove(game.board);
      return mv ? view.play(mv.a, mv.b) : null;
    },
    // ход без анимации — быстрый прогон сценария
    fastMove() {
      const mv = game && game.status === "playing" && findPossibleMove(game.board);
      if (!mv) return null;
      const res = onMove(mv.a, mv.b);
      view.sync();
      if (res) onSettled(res);
      return res;
    },
  });
}

boot();
