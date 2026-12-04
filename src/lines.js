// Реплики Джейка на уровне: короткие «барки» по событиям игры.
// Джейк — персонаж, а не ведущий: про «уровни», «ходы» и «каскады» он не говорит.
// Пулы — чтобы реплики не повторялись слово в слово от уровня к уровню.
import { tr } from "./i18n.js";

export const LEVEL_LINES = {
  start: [
    ["happy", tr("Нужно {goal} {res}. Поехали!", "We need {goal} {res}. Let’s go!")],
    ["happy", tr("{goal} {res} — и снова в путь!", "{goal} {res}, and we’re back on the trail!")],
    ["thinking", tr("Нужно {goal} {res}. Ищу, где побольше!", "{goal} {res}. Let’s find where there’s plenty!")],
  ],
  retry: [
    ["anxious", tr("Ещё разок. Теперь точно получится!", "One more go. This time for sure!")],
    ["thinking", tr("Так, без спешки. В этот раз всё найду.", "Okay, no rushing. I’ll find it all this time.")],
    ["happy", tr("Не беда! Со второй попытки всегда легче.", "No big deal! It’s always easier the second time.")],
  ],
  cascade: [
    ["surprise", tr("Ого, само посыпалось!", "Whoa, it’s all tumbling down!")],
    ["delight", tr("Оно само сыплется! Обожаю!", "It just keeps falling! I love it!")],
    ["surprise", tr("Вот это удача! Ты видел?!", "What luck! Did you see that?!")],
  ],
  half: [
    ["happy", tr("Половина есть! Так держать.", "Halfway there! Keep it up.")],
    ["delight", tr("Рюкзак тяжелеет — хороший знак.", "The backpack’s getting heavy. Good sign.")],
    ["thinking", tr("Уже полпути. Не расслабляемся!", "Half done. No slacking now!")],
  ],
  almost: [
    ["thinking", tr("Ещё чуть-чуть!", "Just a little more!")],
    ["happy", tr("Почти! Последний рывок!", "Almost! One last push!")],
  ],
  lowMoves: [
    ["anxious", tr("Скорее, солнце не ждёт!", "Quick, the sun won’t wait!")],
    ["anxious", tr("Ой-ой, надо торопиться!", "Uh-oh, gotta hurry!")],
  ],
  winEasy: [
    ["delight", tr("Легко! Лес сегодня щедрый.", "Easy! The forest is generous today.")],
    ["delight", tr("Да я просто мастер собирательства!", "I’m a natural at this gathering thing!")],
  ],
  win: [
    ["delight", tr("Готово! Рюкзак потяжелел.", "Done! The backpack’s heavier now.")],
    ["happy", tr("Успел! Фух, впритык.", "Made it! Phew, just in time.")],
    ["delight", tr("Есть! Можно возвращаться.", "Got it! Time to head back.")],
  ],
  lose: [
    ["sad", tr("Эх, не успел… Придётся собирать заново.", "Ugh, too slow… I’ll have to gather it all again.")],
    ["sad", tr("Не вышло. Ничего, со второго раза наберу.", "Didn’t work out. That’s okay, I’ll get it next time.")],
  ],
  loseAgain: [
    ["sad", tr("Опять мимо… Дай перевести дух.", "Missed again… Let me catch my breath.")],
    ["anxious", tr("Что-то сегодня не везёт. Но я не сдаюсь!", "Not my lucky day. But I’m not giving up!")],
  ],
};

// Случайная реплика из пула, но не та же, что в прошлый раз.
const lastPicked = {};
export function pickLine(kind, vars = {}, rnd = Math.random) {
  const pool = LEVEL_LINES[kind];
  let i = Math.floor(rnd() * pool.length);
  if (pool.length > 1 && i === lastPicked[kind]) i = (i + 1) % pool.length;
  lastPicked[kind] = i;
  const [mood, text] = pool[i];
  return { mood, text: text.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "") };
}
