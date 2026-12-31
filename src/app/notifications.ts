import { h, render as mount } from "preact";

import { tr } from "../i18n/i18n";
import { element } from "../ui/elements";
import type { Session } from "./session";

export function createNotifications(app: Session) {
  const message = element("#saveNotice", HTMLElement);

  let messageTimer = 0;
  function saveNotice(text: string) {
    clearTimeout(messageTimer);
    message.textContent = tr(text);
    message.hidden = false;
    messageTimer = window.setTimeout(() => {
      message.hidden = true;
    }, 5500);
  }

  const toastEl = element("#toast", HTMLElement);
  const toasts: string[] = [];
  let toastOn = false;
  function nextToast() {
    if (["film", "launch", "ending"].includes(app.screen) && toasts.length) {
      toastOn = true;
      toastEl.hidden = true;
      setTimeout(nextToast, 900);
      return;
    }
    const n = toasts.shift();
    toastOn = !!n;
    toastEl.hidden = !n;
    if (!n) return;
    mount([h("small", null, tr("実績")), h("b", null, tr(n))], toastEl);
    app.snd.play("ok");
    setTimeout(() => {
      toastEl.hidden = true;
      setTimeout(nextToast, 350);
    }, 3400);
  }

  return {
    save: saveNotice,
    achievements(names: string[]) {
      toasts.push(...names);
      if (!toastOn) nextToast();
    },
  };
}
