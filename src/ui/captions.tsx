import { Fragment, render } from "preact";

export function caption(element: HTMLElement, text: string) {
  if (!text) {
    element.firstElementChild?.classList.add("off");
    return;
  }
  render(
    <p key={text}>
      {text.split("<br>").map((line, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {line.split("|").map((phrase, j) => (
            <span key={j}>{phrase}</span>
          ))}
        </Fragment>
      ))}
    </p>,
    element,
  );
}

export function playCues(cues: [number, () => void][], next: number, time: number) {
  for (let cue = cues[next]; cue && time > cue[0]; cue = cues[++next]) cue[1]();
  return next;
}
