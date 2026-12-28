// "How did you solve it", the Need Review list and the prompt after a new Accepted.
CFU.VIA = {
  alone: "Alone",
  hint: "Hint",
  ai: "AI",
  tutorial: "Tutorial/Editorial"
};

CFU.viaSelect = (data, key) => {
  const current = data.reviews[key]?.via || "alone";
  return `<select class="cf-ext-input" data-via="${CFU.esc(key)}" aria-label="How did you solve it?">
    ${Object.entries(CFU.VIA).map(([v, l]) => `<option value="${v}" ${v === current ? "selected" : ""}>${l}</option>`).join("")}
  </select>`;
};

// AI/Tutorial puts a problem in Need Review. Only "Alone" or a permanent skip takes it out.
CFU.saveVia = async (key, via) => {
  await CFU.update(CFU.KEYS.REVIEWS, reviews => {
    const r = reviews[key] || {};
    r.via = via;
    if ((via === "ai" || via === "tutorial") && !r.redo && !r.redoSkipped) {
      r.redo = true;
      r.markedAt = Date.now();
    }
    if (via === "alone") r.redo = false;
    reviews[key] = r;
  });
  // A change corrects the Level Up score, unless you have since solved the problem again (after 24 hours).
  const lastAc = CFU.analyze(await CFU.load()).perProblem[key]?.lastAcAt || 0;
  await CFU.update(CFU.KEYS.LEVEL_LOG, log => {
    for (const rec of log.list || []) {
      if (rec.key === key && (lastAc <= rec.solvedAt || Date.now() - rec.viaAt < CFU.CORRECTION_MS)) rec.via = via;
    }
  });
  await CFU.dismissPrompt(key);
  await CFU.processLevel();
};

CFU.dismissPrompt = async key => {
  const data = await CFU.load();
  await CFU.save(CFU.KEYS.PROMPTS, data.prompts.filter(k => k !== key));
};

// Called by sync: remember problems that just got a new Accepted.
CFU.queuePrompts = async (before, after) => {
  const old = CFU.analyze(before).perProblem;
  const fresh = Object.entries(CFU.analyze(after).perProblem)
    .filter(([key, p]) => p.lastAcAt > (old[key]?.lastAcAt || 0) && Date.now() - p.lastAcAt < 24 * 3600 * 1000)
    .map(([key]) => key);
  if (!fresh.length) return;
  const { prompts } = await CFU.load();
  await CFU.save(CFU.KEYS.PROMPTS, [...new Set([...fresh, ...prompts])].slice(0, 10));
};

CFU.renderPrompt = async () => {
  const data = await CFU.load();
  let box = document.getElementById("cf-ext-prompt");
  const key = data.prompts[0];
  if (!key) return box?.remove();
  const info = CFU.analyze(data).info(key);
  if (!box) {
    box = document.createElement("div");
    box.id = "cf-ext-prompt";
    box.className = "cf-ext-root cf-ext-prompt";
    document.body.appendChild(box);
  }
  box.innerHTML = `<b>🎉 Accepted</b>
    <div class="cf-ext-actions">${CFU.problemLink(info)} ${CFU.button("later", "Dismiss", key)}</div>`;
};
