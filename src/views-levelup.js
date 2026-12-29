// Level Up (two sub-tabs) and the topic/tag editor.
CFU.levelTabs = view => `<div class="cf-ext-header-row">
  <div class="cf-ext-tabs">
    ${CFU.link("levelup", "Random", view === "levelup" ? "cf-ext-active" : "")}
    ${CFU.link("leveltopic", "By Topic", view === "leveltopic" ? "cf-ext-active" : "")}
  </div>${CFU.link("settings", "⚙ Topics", "cf-ext-btn")}</div>`;

CFU.levelSet = (data, a, mode) => {
  const session = data.levelup[mode];
  const config = CFU.topicConfig(data);
  const rows = session.items.map((item, n) => {
    const key = item.key;
    const time = item.since
      ? `<b data-since="${item.since}" data-elapsed="${item.elapsed}">${CFU.clock(item.elapsed + Date.now() - item.since)}</b>`
      : `<b>${CFU.clock(item.elapsed)}</b>`;
    const timer = item.solvedAt ? time : `${time}
      ${item.since ? CFU.button("tPause", "Pause", key, `data-mode="${mode}"`) : CFU.button("tStart", "Start", key, `data-mode="${mode}"`)}
      ${CFU.button("tReset", "Reset", key, `data-mode="${mode}"`)}`;
    const status = !item.solvedAt ? "Not solved"
      : `✅ ${item.wrong} wrong · ${CFU.VIA[data.reviews[key]?.via || "alone"]}`;
    // The topic is a spoiler in Random mode, so it appears only after solving.
    const topic = mode === "topic" || item.solvedAt ? CFU.esc(CFU.topicOf(config, a.info(key).tags)?.name || "") : "?";
    return `<tr><td>${n + 1}. ${CFU.problemLink(a.info(key))}</td><td>${topic}</td>
      <td>${item.expected ? CFU.clock(item.expected * 1000) : "-"}</td><td class="cf-ext-actions">${timer}</td><td>${status}</td></tr>`;
  });
  const done = session.items.filter(i => i.done).length;
  return `<div class="cf-ext-controls"><span>Finished ${done}/${CFU.SET_SIZE}</span></div>
    ${CFU.table(["Problem", "Topic", "Target", "Timer", "Result"], rows, "")}
    <p><small>Start the timer before you open a problem and try to beat the target time. A solve counts as Alone unless you change it on the problem page; the set unlocks when all five are Accepted.</small></p>`;
};

CFU.views.levelup = (data, a) => ({
  title: "Level Up",
  html: CFU.levelTabs("levelup") + (data.levelup.random ? CFU.levelSet(data, a, "random")
    : `<p>5 problems from random topics, matched to your Level Up rating in each.</p>${CFU.button("levelRandom", "▶ Generate set")}`)
});

CFU.views.leveltopic = (data, a) => {
  const ratings = CFU.topicRatings(data, a);
  return {
    title: "Level Up",
    html: CFU.levelTabs("leveltopic") + (data.levelup.topic ? CFU.levelSet(data, a, "topic")
      : `<div class="cf-ext-controls">
          <label>Topic <select class="cf-ext-input" id="cf-ext-topic">
            ${CFU.topicConfig(data).topics.filter(t => Object.keys(t.tags).length).map(t => `<option value="${CFU.esc(t.id)}" ${t.id === CFU.topicChoice ? "selected" : ""}>${CFU.esc(t.name)} (${ratings[t.id]?.rating || 0})</option>`).join("")}
          </select></label>${CFU.button("levelTopic", "▶ Generate set")}</div>`)
  };
};

CFU.views.settings = (data, a) => {
  const config = CFU.topicConfig(data);
  const used = new Set(config.topics.flatMap(t => Object.keys(t.tags)));
  const every = new Set([...Object.values(a.problems).flatMap(p => p.tags), ...CFU.RARE_TAGS,
    ...CFU.DEFAULT_TOPICS.topics.flatMap(t => Object.keys(t.tags))]);
  const blocked = [...every].filter(t => !used.has(t) && t !== "*special").sort();
  const chip = (tag, inner = "") => `<div class="cf-ext-tag" draggable="true" data-tag="${CFU.esc(tag)}">
    <span>⠿ ${CFU.esc(tag)}</span>${inner}</div>`;
  const stepper = (tag, p) => `<span class="cf-ext-step">${CFU.button("priority", "−", tag, 'data-by="-5"')}
    <b>${p}</b>${CFU.button("priority", "+", tag, 'data-by="5"')}${CFU.button("blockTag", "✕", tag, 'title="Block"')}</span>`;
  return {
    title: "Topics",
    html: `<div class="cf-ext-controls">${CFU.link("levelup", "← Level Up", "cf-ext-btn")}
        ${CFU.button("addTopic", "+ Topic")} ${CFU.button("resetTopics", "Reset")}</div>
      <p>Drag a tag to another topic, or use the menu. The higher number wins when a problem has tags from several topics.
      Changes save automatically.</p>
      <div class="cf-ext-editor">
        ${config.topics.map(t => `
          <div class="cf-ext-card" data-drop="${CFU.esc(t.id)}">
            <div class="cf-ext-header-row"><b>${CFU.esc(t.name)}</b>
              <span>${CFU.button("renameTopic", "✎", t.id, 'title="Rename"')}${CFU.button("deleteTopic", "🗑", t.id, 'title="Delete"')}</span></div>
            ${Object.entries(t.tags).sort((x, y) => y[1] - x[1]).map(([tag, p]) => chip(tag, stepper(tag, p))).join("")}
            <select class="cf-ext-input" data-addto="${CFU.esc(t.id)}"><option value="">+ Add tag</option>
              ${[...every].filter(x => !t.tags[x] && x !== "*special").sort().map(x => `<option>${CFU.esc(x)}</option>`).join("")}</select>
          </div>`).join("")}
        <div class="cf-ext-card cf-ext-blocked" data-drop="">
          <div class="cf-ext-header-row"><b>🚫 Blocked</b></div>
          ${blocked.map(t => chip(t)).join("") || "<small>Drop tags here to block them.</small>"}
        </div>
      </div>`
  };
};

// Every editor change goes through here and is saved right away.
CFU.editTopics = async mutate => {
  const config = structuredClone(CFU.topicConfig(await CFU.load()));
  mutate(config);
  await CFU.save(CFU.KEYS.TOPICS, config);
  await CFU.render();
};

// topicId "" means blocked. A moved tag keeps its priority.
CFU.moveTag = (tag, topicId) => CFU.editTopics(config => {
  const from = config.topics.find(t => t.tags[tag]);
  const priority = from?.tags[tag] || 50;
  if (from) delete from.tags[tag];
  const to = config.topics.find(t => t.id === topicId);
  if (!to) return;
  // A new unnamed topic takes the name of its first tag.
  if (to.auto) { to.name = tag.replace(/\b\w/, c => c.toUpperCase()); delete to.auto; }
  to.tags[tag] = priority;
});

document.addEventListener("dragstart", e => {
  const tag = e.target.closest?.(".cf-ext-tag");
  if (tag) e.dataTransfer.setData("text/cfu-tag", tag.dataset.tag);
});
document.addEventListener("dragover", e => {
  if (e.target.closest?.("[data-drop]") && e.dataTransfer.types.includes("text/cfu-tag")) e.preventDefault();
});
document.addEventListener("drop", e => {
  const zone = e.target.closest?.("[data-drop]");
  const tag = e.dataTransfer.getData("text/cfu-tag");
  if (!zone || !tag) return;
  e.preventDefault();
  CFU.moveTag(tag, zone.dataset.drop).catch(console.error);
});
document.addEventListener("change", e => {
  const el = e.target;
  if (!el.dataset?.addto || !el.value) return;
  el.blur();
  CFU.moveTag(el.value, el.dataset.addto).catch(console.error);
});

Object.assign(CFU.actions, {
  levelRandom: async () => { await CFU.startLevel("random", null); CFU.changed(); },
  levelTopic: async el => {
    await CFU.startLevel("topic", el.closest(".cf-ext-panel").querySelector("#cf-ext-topic").value);
    CFU.changed();
  },
  tStart: async el => { await CFU.timerAction(el.dataset.mode, el.dataset.key, "start"); CFU.changed(); },
  tPause: async el => { await CFU.timerAction(el.dataset.mode, el.dataset.key, "pause"); CFU.changed(); },
  tReset: async el => { await CFU.timerAction(el.dataset.mode, el.dataset.key, "reset"); CFU.changed(); },
  priority: el => CFU.editTopics(config => {
    const t = config.topics.find(x => x.tags[el.dataset.key]);
    t.tags[el.dataset.key] = Math.max(5, Math.min(100, t.tags[el.dataset.key] + Number(el.dataset.by)));
  }),
  blockTag: el => CFU.moveTag(el.dataset.key, ""),
  addTopic: () => CFU.editTopics(config => {
    config.topics.unshift({ id: `t${Date.now()}`, name: "New topic", tags: {}, auto: true });
  }),
  renameTopic: el => {
    const name = prompt("Topic name:")?.trim();
    if (!name) return;
    return CFU.editTopics(config => {
      const t = config.topics.find(x => x.id === el.dataset.key);
      t.name = name;
      delete t.auto;
    });
  },
  deleteTopic: el => {
    if (!confirm("Delete this topic? Its tags become blocked.")) return;
    return CFU.editTopics(config => { config.topics = config.topics.filter(t => t.id !== el.dataset.key); });
  },
  resetTopics: async () => {
    if (!confirm("Restore the default topics?")) return;
    await chrome.storage.local.remove(CFU.KEYS.TOPICS);
    await CFU.render();
  }
});
