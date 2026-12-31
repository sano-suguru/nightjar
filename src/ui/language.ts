import { setLang, tr, type Lang } from "../i18n/i18n";

const labels = Array.from(
  document.querySelectorAll("#gl, #pause, #quick button[aria-label], #pad button[aria-label]"),
  (element) => ({ element, text: element.getAttribute("aria-label") ?? "" }),
);
const controls = Array.from(document.querySelectorAll("#quick button, #pad b"), (element) => ({
  element,
  text: element.textContent ?? "",
}));

export function selectLanguage(language: Lang) {
  setLang(language);
  document.documentElement.lang = language === "zh" ? "zh-Hans" : language;
  document.title =
    language === "ja"
      ? "ナイトジャー 灰域残存"
      : language === "zh"
        ? "夜鹰 灰域残存"
        : "NIGHTJAR: What the Ash Left";
  for (const { element, text } of controls) element.textContent = tr(text);
  for (const { element, text } of labels) element.setAttribute("aria-label", tr(text));
}
