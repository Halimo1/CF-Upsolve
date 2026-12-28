// Level Up (two sub-tabs) and the topic/tag editor.
CFU.levelTabs = view => `<div class="cf-ext-header-row">
  <div class="cf-ext-tabs">
    ${CFU.link("levelup", "Random (5)", view === "levelup" ? "cf-ext-active" : "")}
    ${CFU.link("leveltopic", "By Topic (5)", view === "leveltopic" ? "cf-ext-active" : "")}
  </div>${CFU.link("settings", "⚙ Topics & tags", "cf-ext-btn")}</div>`;

CFU.levelSet = (data, a, mode) => {
  const session = data.levelup[mode];
  const topics = Object.fromEntries(CFU.topicConfig(data).topics.map(t => [t.id, t.name]));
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
    const topic = mode === "topic" || item.solvedAt ? CFU.esc(topics[item.topic] || "") : "?";
    return `<tr><td>${n + 1}. ${CFU.problemLink(a.info(key))}</td><td>${topic}</td>
      <td class="cf-ext-actions">${timer}</td><td>${status}</td></tr>`;
  });
  const done = session.items.filter(i => i.done).length;
  return `<div class="cf-ext-controls"><span>Finished ${done}/${CFU.SET_SIZE}</span></div>
    ${CFU.table(["Problem", "Topic", "Timer", "Result"], rows, "")}
    <p><small>Start the timer before you open a problem. A solve counts as Alone unless you change it on the problem page; the set unlocks when all five are Accepted.</small></p>`;
};

CFU.views.levelup = (data, a) => ({
  title: "Level Up",
  html: CFU.levelTabs("levelup") + (data.levelup.random ? CFU.levelSet(data, a, "random")
    : `<p>5 problems from random topics, matched to your Level Up rating in each.</p>${CFU.button("levelRandom", "▶ Generate set")}`)
});

CFU.views.leveltopic = (data, a) => {
  const ratings = CFU.topicRatings(data.levelLog);
  return {
    title: "Level Up",
    html: CFU.levelTabs("leveltopic") + (data.levelup.topic ? CFU.levelSet(data, a, "topic")
      : `<div class="cf-ext-controls">
          <label>Topic <select class="cf-ext-input" id="cf-ext-topic">
            ${CFU.topicConfig(data).topics.map(t => `<option value="${CFU.esc(t.id)}" ${t.id === CFU.topicChoice ? "selected" : ""}>${CFU.esc(t.name)} (${ratings[t.id]?.rating || 0})</option>`).join("")}
          </select></label>${CFU.button("levelTopic", "▶ Generate set")}</div>`)
  };
};

CFU.views.settings = data => {
  const config = CFU.topicConfig(data);
  return {
    title: "Topics & tags",
    html: `<div class="cf-ext-controls">${CFU.link("levelup", "← Level Up", "cf-ext-btn")}</div>
      <p>One <code>tag: weight</code> per line. A problem belongs to a topic that holds at least 75% of its mapped weight.
      Each tag should appear in one topic only.</p>
      <div data-editor>
        <div class="cf-ext-editor">${config.topics.map(t => `
          <div data-topic="${CFU.esc(t.id)}">
            <input type="text" value="${CFU.esc(t.name)}" aria-label="Topic name">
            <textarea rows="6" spellcheck="false">${CFU.esc(Object.entries(t.tags).map(([k, w]) => `${k}: ${w}`).join("\n"))}</textarea>
          </div>`).join("")}</div>
        <label>Excluded tags (comma separated)
          <textarea rows="2" id="cf-ext-excluded" spellcheck="false">${CFU.esc(config.excluded.join(", "))}</textarea></label>
      </div>
      <div class="cf-ext-controls">${CFU.button("saveTopics", "Save")} ${CFU.button("resetTopics", "Reset to defaults")}</div>`
  };
};

Object.assign(CFU.actions, {
  levelRandom: async () => { await CFU.startLevel("random", null); CFU.changed(); },
  levelTopic: async el => {
    await CFU.startLevel("topic", el.closest(".cf-ext-panel").querySelector("#cf-ext-topic").value);
    CFU.changed();
  },
  tStart: async el => { await CFU.timerAction(el.dataset.mode, el.dataset.key, "start"); CFU.changed(); },
  tPause: async el => { await CFU.timerAction(el.dataset.mode, el.dataset.key, "pause"); CFU.changed(); },
  tReset: async el => { await CFU.timerAction(el.dataset.mode, el.dataset.key, "reset"); CFU.changed(); },
  saveTopics: async el => {
    const panel = el.closest(".cf-ext-panel");
    const seen = new Set();
    const topics = [];
    for (const box of panel.querySelectorAll("[data-topic]")) {
      const tags = {};
      for (const line of box.querySelector("textarea").value.split("\n")) {
        if (!line.trim()) continue;
        const m = line.match(/^\s*(.+?)\s*:\s*([0-9]*\.?[0-9]+)\s*$/);
        const tag = m?.[1].toLowerCase();
        if (!m || !(Number(m[2]) > 0)) return alert(`Invalid line: ${line}`);
        if (seen.has(tag)) return alert(`"${tag}" appears twice.`);
        seen.add(tag);
        tags[tag] = Number(m[2]);
      }
      topics.push({ id: box.dataset.topic, name: box.querySelector("input").value.trim() || box.dataset.topic, tags });
    }
    const excluded = panel.querySelector("#cf-ext-excluded").value.split(",").map(t => t.trim().toLowerCase()).filter(Boolean);
    await CFU.save(CFU.KEYS.TOPICS, { version: 2, topics, excluded });
    CFU.dirty = false;
    el.blur();
    alert("Saved. New sets use these settings.");
    await CFU.render();
  },
  resetTopics: async el => {
    if (!confirm("Restore the default topics, weights and excluded tags?")) return;
    await chrome.storage.local.remove(CFU.KEYS.TOPICS);
    CFU.dirty = false;
    el.blur();
    await CFU.render();
  }
});
