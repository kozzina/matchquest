// Отладочные хуки (только при ?debug или ?shot=…) — в обычной игре не активны.
//  ?debug          — window.mq: доступ к состоянию + autoMove/fastMove
//  ?shot=<экран>   — автопрогон дня до экрана (для скриншотов и проверки сценария):
//                    tavern | gnome | story | hub | level | lose | task | choice | camp | end
//  &path=river|mountain — какую ветку выбрать на развилке (по умолчанию river)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (id) => document.getElementById(id);
const dialogOpen = () => !$("dialog").classList.contains("hidden");
const mode = () => $("app").dataset.mode;
const bgIsCamp = () => [...document.querySelectorAll(".bg.on")].some((b) => (b.dataset.src || "").includes("camp-"));

const STOP = {
  story: () => dialogOpen() && $("dialog").classList.contains("map") && $("dlgText").textContent.length > 60,
  tavern: () => dialogOpen() && $("hub").classList.contains("show-jake") && $("dlgText").textContent.length > 90,
  gnome: () => dialogOpen() && $("dialog").classList.contains("gnome") && $("dlgText").textContent.length > 70,
  hub: () => mode() === "hub" && !dialogOpen() && !!document.querySelector(".task-do") && !$("hubSay").classList.contains("hidden"),
  level: () => window.mq.game && window.mq.game.status === "playing" && window.mq.game.movesLeft < window.mq.game.movesTotal - 2,
  lose: () => !!$("retry"),
  task: () => mode() === "hub" && !dialogOpen() && !!document.querySelector(".task.done") && !!document.querySelector(".task-do"),
  choice: () => !!document.querySelector(".choice"),
  camp: () => bgIsCamp() && dialogOpen() && $("dialog").classList.contains("map") && $("dlgText").textContent.length > 100,
  end: () => !!$("again"),
};

export function installDebug(api) {
  const params = new URLSearchParams(location.search);
  if (!params.has("debug") && !params.has("shot")) return;
  window.mq = api;
  const shot = params.get("shot");
  if (shot) document.body.classList.add("shot");
  if (shot && STOP[shot]) autoplay(STOP[shot], params.get("path") || "river", shot === "lose");
}

async function autoplay(stop, path, forceLose) {
  const mq = window.mq;
  for (let i = 0; i < 400; i++) {
    await sleep(150);
    if (stop()) break;
    if ($("go")) { $("go").click(); continue; }
    if (dialogOpen()) { $("dialog").click(); continue; } // допечатать / дальше
    if ($("play")) {
      $("play").click();
      if (forceLose) mq.game.goal.count = 999;
      await sleep(900); // дать полю «упасть»
      continue;
    }
    if ($("next")) { $("next").click(); continue; }
    if ($("retry")) { $("retry").click(); continue; }
    const ch = document.querySelector(`.choice[data-opt="${path}"]`);
    if (ch) { ch.click(); continue; }
    if ($("hub").classList.contains("locked") && mode() === "hub") continue; // идёт переход
    const task = document.querySelector(".task-do:not(:disabled)");
    if (task && mode() === "hub") { task.click(); await sleep(1300); continue; }
    if (mode() === "hub" && $("hubPlay") && !$("overlay").innerHTML) { $("hubPlay").click(); continue; }
    if (mq.game && mq.game.status === "playing") {
      if (stop === STOP.level) { mq.fastMove(); continue; } // пара ходов — и стоп
      let k = 0;
      while (mq.game.status === "playing" && k++ < 60) mq.fastMove();
      await sleep(600);
    }
  }
  document.body.dataset.shotReady = "1";
}
