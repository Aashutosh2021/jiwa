// Parse only a complete utterance from the user. This is deliberately separate
// from the AI tools: screen text cannot manufacture a layout/undo command.
const { appName, declinedAction, local } = require("./commands");
const { windowTarget } = require("./window-control");

function clean(input) {
  return input
    .trim()
    .toLowerCase()
    .replace(/[.!?।]+$/u, "")
    .replace(/\s+/gu, " ")
    .replace(
      /^(?:(?:hey jiwa|jiwa|bhai|please|zara|ab|अभी|भाई|जरा)[, ]+)+/u,
      "",
    )
    .replace(/(?:,? please)$/, "");
}

function targetName(value, platform) {
  const name = value
    .trim()
    .replace(/^(?:the |open |launch |put |move |snap |place )/, "")
    .replace(
      /(?: ko| को| ki window| window| ko kholo| kholo| खोलो| khol do| open karo)$/u,
      "",
    )
    .trim();
  const key = appName(name);
  if (platform === "win32" && ["notes", "textedit"].includes(key))
    return "notepad";
  if (key === "active" || (key === "browser" && platform === "win32")) return;
  if (platform === "darwin") {
    if (key === "textedit") return "notepad";
    if (key === "browser" || key === "notes") return key;
  }
  const target = windowTarget(key, platform);
  if (target && target !== "active") return target;
}
const join =
  /\s*(?:,\s*(?:(?:and|aur|और) )?|\s+(?:and|aur|और|&|\+|plus)\s+)\s*/u;

function layoutRequest(input, platform = process.platform) {
  if (
    !["win32", "darwin"].includes(platform) ||
    typeof input !== "string" ||
    input.length > 420
  )
    return;
  let text = clean(input);
  if (
    /^(?:type|write|likho|लिखो|search|dictate) /u.test(text) ||
    declinedAction(text)
  )
    return;
  if (
    /^(?:(?:undo|restore) (?:the )?(?:last |previous )?(?:window )?layout|(?:pichhla|pichla|purana) layout (?:wapas (?:lao|kar do)|restore karo)|layout undo(?: karo| kar do)?|पिछला लेआउट वापस लाओ)$/u.test(
      text,
    )
  )
    return { kind: "undo" };
  if (
    /^(?:swap (?:the )?(?:windows|sides|positions|left and right)|(?:dono |inki |in dono ki )?(?:windows? |side[s]? |position[s]? )?(?:swap|exchange) (?:kar do|karo)|जगह बदल दो)$/u.test(
      text,
    )
  )
    return { kind: "swap" };
  let monitor;
  text = text
    .replace(
      /(?:^| )(?:on (?:the )?)?(?:monitor|display|screen) (one|two|three|four|[1-9])(?: par| pe| mein)?(?= |,|$)/,
      (_, n) => {
        monitor = Number(n) || { one: 1, two: 2, three: 3, four: 4 }[n];
        return " ";
      },
    )
    .trim()
    .replace(/^,\s*/, "");
  text = text
    .replace(/(?:बाईं|बाएं|लेफ्ट|baaye|baye|baayi)(?= |$)/gu, "left")
    .replace(/(?:दाईं|दाएं|राइट|daaye|daye|daayi)(?= |$)/gu, "right")
    .replace(/(?:साइड|तरफ|taraf)/gu, "side")
    .replace(
      /(?:साथ साथ|saath saath|sath sath|side-by-side|अगल बगल|side बाय side|side बाई side|left aur right(?: mein| me)?|left और right(?: में)?)/gu,
      "side by side",
    )
    .replace(
      /(?:ek saath |ek sath )?side by side(?: mein| me| में)?/gu,
      "side by side",
    );
  if (
    /^(?:(?:put |show |arrange )?(?:both(?: windows)?|them|these two|the last two apps) side by side|(?:in )?dono(?: ko)? side by side (?:laga do|lagao|rakho|kar do)|(?:इन )?दोनों को side by side (?:लगा दो|लगाओ|रखो))$/u.test(
      text,
    )
  )
    return { kind: "pair", monitor };
  const marker =
    /(?:^| )(?:side by side|next to each other|in (?:a |the )?(?:grid|split screen)|(?:ek |2x2 |2 by 2 )?grid(?: mein| me)?|split screen(?: mein| me)?|saath mein|sath me)(?= |$)/;
  const grid =
    marker.test(text) || /^(?:tile|arrange|split|layout) /.test(text);
  text = text
    .replace(marker, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(
      /^(?:tile|arrange|split|layout|open|place|put|move|snap|show) /,
      "",
    )
    .replace(
      / (?:laga ?(?:do|de)|lagao|rakho|rakh do|kar do|karo|dikhao|kholo|khol do|open karo|लगा दो|लगाओ|रखो|खोलो)$/u,
      "",
    )
    .replace(/ (?:ko|को|dono|dono ko)$/u, "");
  const list = text.split(join);
  if (grid && list.length === 1) {
    const group =
      /^(?:(?:my|the|all|both) )?(.+?) (?:ki |की )?(?:dono |saari |दोनों |सभी )?(?:windows|विंडो|विंडोज़)$/u.exec(
        text,
      );
    const app = group && targetName(group[1], platform);
    if (app)
      return {
        kind: "group",
        app,
        monitor,
        both: /(?:^| )(?:both|dono|दोनों) /u.test(text),
      };
  }
  if (list.length < 2 || list.length > 4) return;
  const names = [];
  const sides = [];
  for (const part of list) {
    const side =
      /^(.+?) (?:ko |को )?(?:(?:to |on )?(?:the )?)(left|right)(?: (?:side|half))?(?: (?:mein|me|pe|par|पर|में))?(?: (?:lagao|rakho|laga do|लगा दो))?$/u.exec(
        part,
      );
    const name = targetName(
      side?.[1] || part.replace(/ windows$/, ""),
      platform,
    );
    if (!name) return;
    names.push(name);
    sides.push(side?.[2]);
  }
  if (sides.some(Boolean)) {
    if (
      list.length !== 2 ||
      !sides.includes("left") ||
      !sides.includes("right")
    )
      return;
    if (sides[0] === "right") names.reverse();
  } else if (!grid) return;
  if (new Set(names).size !== names.length)
    return {
      kind: "clarify",
      message: "Name a different app for each position.",
    };
  return { kind: "layout", apps: names, monitor };
}

function desktopRequest(input, platform = process.platform) {
  if (
    !["darwin", "win32"].includes(platform) ||
    typeof input !== "string" ||
    input.length > 420
  )
    return;
  const layout = layoutRequest(input, platform);
  if (layout) return layout;
  const text = clean(input);
  if (
    declinedAction(text) ||
    /^(?:type|write|likho|लिखो|dictate|search) /u.test(text)
  )
    return;
  const amount =
    /^(?:(?:scroll )?(thoda|thoda sa|zyada|a little|a bit|a lot|थोड़ा) (up|down|upar|neeche|niche|ऊपर|नीचे)(?: scroll)?(?: karo| kar do| करो)?|scroll (up|down) (a little|a bit|a lot|thoda|zyada))$/u.exec(
      text,
    );
  if (amount)
    return {
      kind: "scroll",
      dy:
        (/^(up|upar|ऊपर)$/u.test(amount[2] || amount[3]) ? -1 : 1) *
        (/^(zyada|a lot)$/.test(amount[1] || amount[4]) ? 1200 : 200),
    };
  const eng =
    /^(?:(right|double|left)[ -])?click (?:on )?(?:the )?(.{1,72})$/.exec(text);
  const hi =
    /^(.{1,72}?) (?:par|pe|पर) (?:(right|double|left|राइट|डबल|लेफ्ट) )?(?:click|क्लिक)(?: karo| kar do| kar de| करो| कर दो)?$/u.exec(
      text,
    );
  if (!eng && !hi) return;
  const label = eng?.[2] || hi[1];
  if (
    /^(?:left|right|top|bottom|upper|lower|middle|center|red|green|blue|yellow|mouse|above|below|next|previous|back of|where|that|the one)(?: |$)|(?:^| )(?:mat|nahi|nahin|नहीं|मत|instead|unless|except)(?: |$)/u.test(
      label,
    )
  )
    return;
  // Leave numbered, positional and multi-step requests to their usual handlers.
  if (
    /^(?:\d+|here|there|karo|kar do|it|this|that|first|second|third|last|current|yahan|wahan|isme|is|us)(?: |$)|[,;]| (?:and|aur|then|phir|और) /u.test(
      label,
    ) ||
    local(text, "auto", platform)
  )
    return;
  const how = eng?.[1] || hi?.[2];
  return {
    kind: "target",
    label,
    gesture: /^(right|राइट)$/u.test(how)
      ? "right_click"
      : /^(double|डबल)$/u.test(how)
        ? "double_click"
        : "click",
  };
}
module.exports = { layoutRequest, desktopRequest };
