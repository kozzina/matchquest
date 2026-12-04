// Язык игры: русский или английский.
// Выбирает его маленький скрипт в <head> index.html (?lang=en|ru → сохранённый выбор → язык браузера)
// и пишет в <html lang>, чтобы статичная разметка сразу показалась на нужном языке.
// Здесь только читаем результат. Вне браузера (тесты) — русский.
export const LANG = globalThis.document?.documentElement?.lang === "en" ? "en" : "ru";

// Строка на текущем языке. Пара пишется прямо на месте использования, чтобы структура сюжета
// и интерфейса была одна на оба языка. Английский — адаптация, а не дословный перевод.
export const tr = (ru, en) => (LANG === "en" ? en : ru);

// Сменить язык: запомнить выбор и перезагрузить страницу с ?lang (тексты собираются при загрузке).
export function switchLang(lang) {
  const url = new URL(location.href);
  url.searchParams.set("lang", lang);
  location.href = url.toString();
}
