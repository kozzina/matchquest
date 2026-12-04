// Прогон дня как сюжет в стиле scapes: главы → задачи за ресурсы → катсцены.
// Уровни match-3 приносят ресурсы, задачи их тратят и двигают историю.
// Чистые данные и функции, без DOM — покрыто тестами.
import { RECIPES } from "./resources.js";
import { canCraft, craft } from "./craft.js";
import { tr } from "./i18n.js";

// Реплика: who — "jake" | "narrator" | "map"; mood — эмоция портрета Джейка.
// "map" — найден кусочек карты подземелья: главный предмет сюжета и коллекция.
const J = (mood, text) => ({ who: "jake", mood, text });
const N = (text, extra = {}) => ({ who: "narrator", text, ...extra }); // showJake — показать Джейка в сцене
const MAP = (text) => ({ who: "map", text });
const G = (mood, text) => ({ who: "gnome", mood, text }); // гном Борин из таверны

// Задачи сцены. Цена — в RECIPES (весь баланс в одной таблице).
// Сюжетный стержень (чтобы все реплики держались одной логики):
//  цель — собрать карту к подземелью до полуночи, иначе вход закроется на сто лет;
//  загадка «Свет откроет путь» — ключ: огонь в древнем каменном круге горит синим и проявляет карту;
//  хворост, спички, сапоги, куртка — обычные вещи-расходники, сюжет к ним не привязан;
//  загадка «Король спит под огнём» — вход прямо под древним кострищем;
//  финал — карта собрана, вход найден, и из-под земли кто-то стучит.
// Английский текст — адаптация: те же события и шутки, но звучит как написанное по-английски.
const THIRD_PIECE = [
  MAP(tr("Третий кусочек! Крест стоит на холме, в кругу из камней. Подпись: «Король спит под огнём».",
    "The third piece! The cross sits on a hill, inside a ring of stones. The note says: “The King sleeps beneath the fire.”")),
  J("thinking", tr("«Король спит под огнём»… Ещё одна загадка. Ладно, главное — добраться до холма до полуночи.",
    "“The King sleeps beneath the fire”… Another riddle. Fine — the main thing is to reach that hill before midnight.")),
];

export const TASKS = {
  firewood: {
    title: tr("Собрать хворост", "Gather firewood"),
    after: [
      N(tr("Под последней вязанкой хвороста — дупло. В дупле свёрнутый кусок пергамента.",
        "Under the last bundle of firewood there’s a hollow in a tree. Inside is a rolled-up scrap of parchment.")),
      MAP(tr("Второй кусочек карты! На нём развилка: две тропы, и обе ведут к холму с красным крестом. На полях приписка: «Свет откроет путь».",
        "The second piece of the map! It shows a fork: two trails, both leading to a hill with a red cross. Scribbled in the margin: “Light will open the way.”")),
      J("thinking", tr("«Свет откроет путь»… Пока не понимаю, что это значит. Но запомню.",
        "“Light will open the way”… No idea what that means yet. But I’ll remember it.")),
    ],
  },
  matches: {
    title: tr("Сделать спички", "Make matches"),
    after: [J("happy", tr("Спички готовы. Будет чем развести костёр на ночь.", "Matches done. Now I can light a fire tonight."))],
  },
  boots: {
    title: tr("Починить сапоги", "Fix the boots"),
    after: [
      N(tr("Джейк переходит брод. Посреди реки из воды торчит каменная голова с одним глазом. Во рту у неё зажат свёрток.",
        "Jake wades across the ford. In the middle of the river a one-eyed stone head pokes out of the water, with a scroll clamped in its mouth.")),
      ...THIRD_PIECE,
    ],
  },
  jacket: {
    title: tr("Сшить тёплую куртку", "Sew a warm jacket"),
    after: [
      N(tr("Джейк поднимается на вершину. Там стоит каменный трон, вросший в скалу. На сиденье, под инеем, — свёрток.",
        "Jake climbs to the summit. A stone throne grows right out of the rock, and on its frosty seat lies a scroll.")),
      ...THIRD_PIECE,
    ],
  },
  campfire: {
    title: tr("Развести костёр в каменном круге", "Light a fire in the stone ring"),
    scene: "camp", // не предмет, а преображение всей сцены
    after: [
      N(tr("Джейк разводит костёр в каменном круге. Хворост разгорается — и пламя вдруг становится синим.",
        "Jake lights a fire in the stone ring. The firewood catches — and suddenly the flames turn blue.")),
      J("surprise", tr("Синий огонь! Вот он, свет, который откроет путь!", "Blue fire! That’s it — the light that opens the way!")),
      N(tr("Он раскладывает карту у костра. В синем свете на пустом месте проступает последний кусочек.",
        "He spreads the map by the fire. In the blue light, the last piece slowly appears in the empty gap.")),
      MAP(tr("Карта собрана! Вход в подземелье короля Гримбольда — прямо под этим кострищем. Внизу приписка: «В полночь постучи трижды».",
        "The map is complete! The entrance to King Grimbold’s dungeon is right under this fire pit. At the bottom: “At midnight, knock three times.”")),
      J("anxious", tr("Уже полночь. Постучать… в землю? Что-то страшновато.", "It’s midnight already. Knock… on the ground? That’s a little creepy.")),
      N(tr("Не успевает Джейк решиться, как из-под земли, прямо под костром, раздаётся стук. Тук. Тук. Тук.",
        "Before Jake can make up his mind, a knock comes from under the ground, right beneath the fire. Knock. Knock. Knock.")),
      J("surprise", tr("Я ещё не стучал! Там внизу кто-то есть!", "I haven’t knocked yet! Someone’s down there!")),
    ],
  },
};

export const CHAPTERS = {
  forest: {
    title: tr("Утро в лесу", "Morning in the woods"),
    scene: "forest",
    // пролог играется на фоне таверны, до первой главы
    prologue: [
      N(tr("Таверна «Хромой гусь». Джейк мечтает стать искателем приключений, но пока у него не было ни одного приключения.",
        "The Limping Goose tavern. Jake dreams of being an adventurer, but so far he hasn’t had a single adventure."), { showJake: true }),
      N(tr("У камина старый гном играет в кости.", "By the fireplace, an old gnome is playing dice.")),
      G("smug", tr("Ставлю карту к подземелью гномьего короля Гримбольда! Там спрятаны его сокровища. Ну, кто рискнёт?",
        "I’ll bet a map to the dungeon of Grimbold, King of the Gnomes! His treasure’s hidden down there. Well? Who’s brave enough?")),
      J("surprise", tr("Карта к сокровищам? Ставлю свою последнюю монету!", "A treasure map? I’ll bet my last coin!")),
      N(tr("Кости катятся по столу. Две шестёрки.", "The dice roll across the table. Double six.")),
      J("delight", tr("Выиграл! Я выиграл!", "I won! I actually won!")),
      G("angry", tr("Две шестёрки?! Да быть такого не может!", "Double six?! That’s impossible!")),
      G("sulking", tr("Хм… Уговор есть уговор. Карта твоя. Вернее, её первый кусочек.",
        "Hmph… A deal’s a deal. The map is yours. Well — the first piece of it.")),
      MAP(tr("Первый кусочек карты: лес, река и красный крест. Подпись: «Затерянное подземелье короля Гримбольда».",
        "The first piece of the map: a forest, a river and a red cross. The caption reads: “The Lost Dungeon of King Grimbold.”")),
      G("skeptical", tr("Остальные кусочки спрятаны вдоль лесной тропы. Собери карту до полуночи — найдёшь вход. Не успеешь — он закроется ещё на сто лет.",
        "The other pieces are hidden along the forest trail. Put the map together by midnight and you’ll find the way in. Miss it, and it stays shut for another hundred years.")),
      J("thinking", tr("До полуночи? Тогда выхожу на рассвете.", "By midnight? Then I’m leaving at dawn.")),
    ],
    intro: [
      N(tr("Рассвет. Джейк выходит на лесную тропу с кусочком карты в кармане.", "Dawn. Jake sets off down the forest trail with a piece of the map in his pocket.")),
      J("delight", tr("Сокровища гномьего короля! Осталось найти три кусочка карты — и успеть до полуночи.",
        "The Gnome King’s treasure! Just three more pieces of the map to find — and I have to make it before midnight.")),
      J("thinking", tr("Идти весь день, а ночевать придётся в лесу. Для костра нужны хворост и спички. С них и начнём!",
        "It’s a full day’s walk, and I’ll be sleeping in the woods. A fire needs firewood and matches. Let’s start there!")),
    ],
    tasks: ["firewood", "matches"],
    outro: [
      J("happy", tr("Два кусочка карты, спички и полный рюкзак хвороста. Хорошее начало!", "Two pieces of the map, matches and a backpack full of firewood. Not a bad start!")),
      J("thinking", tr("Карта ведёт к развилке. Солнце уже высоко, надо спешить.", "The map leads to a fork in the trail. The sun’s already high — better hurry.")),
    ],
    idle: [
      tr("Интересно, гном правда проиграл карту случайно?", "I wonder if that gnome really lost the map by accident."),
      tr("Король Гримбольд… Звучит как имя того, кто кусается.", "King Grimbold… Sounds like someone who bites."),
      tr("Найду сокровища — первым делом куплю новые сапоги. Мои совсем худые.", "Once I find the treasure, the first thing I’m buying is new boots. Mine are falling apart."),
      tr("До полуночи далеко. Но лучше не тянуть.", "Midnight’s a long way off. Still, no time to dawdle."),
    ],
    next: "fork",
  },
  fork: {
    title: tr("Развилка", "The fork"),
    scene: "forest",
    intro: [
      N(tr("К полудню тропа раздваивается, точно как на карте.", "By noon the trail splits in two, just like on the map.")),
      J("thinking", tr("Налево — вдоль реки. На карте посреди брода нарисован глаз. Направо — через перевал. Там на вершине корона.",
        "Left — along the river. The map has an eye drawn in the middle of the ford. Right — over the pass. There’s a crown on the summit.")),
      J("anxious", tr("Значит, кусочки спрятаны на обеих тропах. Обе ведут к холму с крестом, но до полуночи я успею пройти только одну. Куда идём?",
        "So there are pieces on both trails. Both lead to the hill with the cross, but I only have time for one before midnight. Which way?")),
    ],
    choice: ["river", "mountain"],
    idle: [],
  },
  river: {
    title: tr("Брод", "The ford"),
    scene: "river",
    intro: [
      J("thinking", tr("Вот он, брод. Глаз на карте нарисован прямо посреди реки, значит, кусочек где-то там.",
        "Here’s the ford. The eye on the map is right in the middle of the river, so the piece must be out there.")),
      J("anxious", tr("Но сапоги у меня дырявые. Полезу в ледяную воду в таких — промокну и замёрзну.",
        "But my boots are full of holes. If I wade into icy water in these, I’ll be soaked and frozen.")),
      J("happy", tr("Сначала починю сапоги, потом за кусочком!", "Fix the boots first, then go get that piece!")),
    ],
    tasks: ["boots"],
    outro: [
      J("thinking", tr("Холм с кругом из камней уже виден за рекой. Солнце садится — успеваю!",
        "I can already see the hill with the stone ring across the river. The sun’s setting — I’ll make it!")),
    ],
    idle: [
      tr("Каменный глаз смотрит на меня. Даже когда я отворачиваюсь.", "The stone eye is watching me. Even when I look away."),
      tr("Где-то здесь, посреди реки, спрятан кусочек карты.", "Somewhere out in this river there’s a piece of the map."),
      tr("Вода ледяная. Без хороших сапог тут делать нечего.", "The water’s ice-cold. No chance without decent boots."),
    ],
    next: "night",
  },
  mountain: {
    title: tr("Перевал", "The pass"),
    scene: "mountain",
    intro: [
      J("thinking", tr("Корона на карте нарисована на самой вершине. Значит, кусочек там, наверху.",
        "The crown on the map is right at the summit. So the piece is up there.")),
      J("anxious", tr("Но там ледяной ветер, а моя куртка продувается насквозь. В ней я до вершины не дойду.",
        "But the wind up there is freezing, and it goes straight through my jacket. I’ll never make the top in this.")),
      J("happy", tr("Сначала сошью тёплую куртку, потом наверх, за кусочком!", "Sew a warm jacket first, then up we go for the piece!")),
    ],
    tasks: ["jacket"],
    outro: [
      J("thinking", tr("С вершины видно холм с кругом из камней. Солнце садится — спускаюсь, пока успеваю!",
        "From the summit I can see the hill with the stone ring. The sun’s going down — time to head down while I still can!")),
    ],
    idle: [
      tr("Эге-гей! …Эхо ответило гномьим басом. Мне показалось. Наверное.", "Hello-o-o! …The echo answered in a deep gnome voice. I imagined that. Probably."),
      tr("Отсюда видно всю тропу. И тот холм с крестом.", "You can see the whole trail from here. And that hill with the cross."),
      tr("Горный козёл смотрит на меня с жалостью.", "A mountain goat is giving me a pitying look."),
    ],
    next: "night",
  },
  night: {
    title: tr("Ночлег", "Camp for the night"),
    scene: "night",
    intro: [
      N(tr("Совсем стемнело. Джейк поднимается на холм. В траве лежит круг из старых камней, внутри зола. Это древнее кострище — то самое место, где на карте крест.",
        "It’s fully dark now. Jake climbs the hill. In the grass lies a ring of old stones with ashes inside — an ancient fire pit, right where the cross is on the map.")),
      J("thinking", tr("Но в середине карты всё ещё дыра: последнего кусочка нет. Где же его искать?",
        "But there’s still a hole in the middle of the map — the last piece is missing. Where do I even look?")),
      J("surprise", tr("Погоди… «Свет откроет путь». «Король спит под огнём». Кажется, понял! Надо развести здесь костёр!",
        "Wait… “Light will open the way.” “The King sleeps beneath the fire.” I think I get it! I need to light a fire right here!")),
      J("anxious", tr("Скоро полночь. Скорее!", "Midnight’s almost here. Hurry!")),
    ],
    tasks: ["campfire"],
    outro: [],
    idle: [
      tr("Камни кострища тёплые, хотя огня тут не было сто лет. Странно.", "The stones are warm, though no one’s lit a fire here in a hundred years. Strange."),
      tr("Кто-то шуршит в кустах. Пусть это будет ёжик.", "Something’s rustling in the bushes. Please be a hedgehog."),
      tr("Скоро полночь. Карта в рюкзаке будто шевелится.", "Almost midnight. I swear the map is moving in my backpack."),
    ],
    next: null,
  },
};

// Короткое обучение перед самым первым уровнем — голосом Джейка.
export const FIRST_LEVEL = [
  J("happy", tr("Смотри: тут всё перемешано — поленья, камни, клубки ткани.", "Look — it’s all jumbled up: logs, stones, balls of cloth.")),
  J("thinking", tr("Меняй соседние фишки местами, чтобы собрать три в ряд. Каждая фишка — это ресурс для наших задач.",
    "Swap neighbouring pieces to line up three in a row. Every piece is something we need for our tasks.")),
  J("delight", tr("Собери сколько нужно, и пойдём дальше по карте. Поехали!", "Gather as much as we need, and we’ll follow the map. Let’s go!")),
];

export const BRANCH_INFO = {
  river: {
    title: tr("Вдоль реки", "Along the river"),
    text: tr("На карте посреди брода нарисован глаз. Придётся лезть в ледяную воду.", "The map shows an eye in the middle of the ford. That means wading through icy water."),
    item: "boots",
  },
  mountain: {
    title: tr("Через перевал", "Over the pass"),
    text: tr("На карте на вершине нарисована корона. Наверху ледяной ветер.", "The map shows a crown on the summit. The wind up there is freezing."),
    item: "jacket",
  },
};

// Сколько кусочков карты игрок найдёт на выбранной ветке (для счётчика «N из M»).
export function mapPiecesOnPath(branch = "river") {
  const isMap = (l) => l.who === "map";
  let n = 0;
  for (const id of ["forest", "fork", branch, "night"]) {
    const ch = CHAPTERS[id];
    n += [...(ch.prologue || []), ...ch.intro, ...(ch.outro || [])].filter(isMap).length;
    for (const t of ch.tasks || []) n += TASKS[t].after.filter(isMap).length;
  }
  return n;
}

export function newRun() {
  return { chapterId: "forest", chapterNo: 1, branch: null, done: new Set(), finished: false };
}

export function currentChapter(run) {
  return CHAPTERS[run.chapterId];
}

export function openTasks(run) {
  return (currentChapter(run).tasks || []).filter((t) => !run.done.has(t));
}

export function chapterComplete(run) {
  const ch = currentChapter(run);
  return !ch.choice && openTasks(run).length === 0;
}

// Выполнить задачу: списать ресурсы. false — если нечем платить или задача не из этой главы.
export function completeTask(run, inventory, taskId) {
  if (!openTasks(run).includes(taskId)) return false;
  if (!craft(inventory, taskId)) return false;
  run.done.add(taskId);
  return true;
}

export function choose(run, option) {
  const ch = currentChapter(run);
  if (!ch.choice || !ch.choice.includes(option)) return false;
  run.branch = option;
  run.chapterId = option;
  run.chapterNo++;
  return true;
}

export function advanceChapter(run) {
  const next = currentChapter(run).next;
  if (!next) {
    run.finished = true;
    return null;
  }
  run.chapterId = next;
  run.chapterNo++;
  return currentChapter(run);
}

// Какой ресурс сделать целью следующего уровня: тот, которого больше всего
// не хватает на открытые задачи. Так уровень всегда «про» текущую цель сюжета.
export function levelTarget(run, inventory, fallback = "дерево") {
  const deficit = {};
  for (const t of openTasks(run))
    for (const [r, need] of Object.entries(RECIPES[t].cost))
      deficit[r] = (deficit[r] || 0) + need;
  for (const r in deficit) deficit[r] -= inventory[r] || 0;
  const best = Object.entries(deficit).sort((a, b) => b[1] - a[1])[0];
  return best && best[1] > 0 ? best[0] : fallback;
}

export function canDoTask(inventory, taskId) {
  return canCraft(inventory, taskId);
}
