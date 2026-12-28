// Problem of the day: one random pending problem, fixed until the date changes.
CFU.renderDaily = async () => {
  const data = await CFU.load();
  if (!data.state) return;
  const a = CFU.analyze(data);
  const today = CFU.dayKey();

  // Locked so that several open tabs agree on the same pick.
  const daily = await navigator.locks.request("cfu-daily", async () => {
    const stored = (await CFU.load()).daily;
    const pool = CFU.pending(data, a);
    const keep = stored && stored.date === today && stored.handle === data.state.handle &&
      (a.solved[stored.key] || pool.some(i => i.key === stored.key));
    if (keep) return stored;
    const others = pool.filter(i => i.key !== stored?.key);
    const pick = CFU.pickRandom(others.length ? others : pool);
    if (!pick) return null;
    const value = { date: today, key: pick.key, handle: data.state.handle };
    await CFU.save(CFU.KEYS.DAILY, value);
    return value;
  });

  let box = document.getElementById("cf-ext-daily");
  if (!box) {
    const host = document.getElementById("sidebar") || document.getElementById("pageContent");
    if (!host) return;
    box = document.createElement("div");
    box.id = "cf-ext-daily";
    box.className = "roundbox sidebox cf-ext-root cf-ext-daily";
    host.prepend(box);
    if (CFU.view && host.id === "pageContent") box.classList.add("cf-ext-page-hidden");
  }
  box.innerHTML = `
    <div class="cf-ext-section-title">⭐ Problem of the day</div>
    ${daily ? `${CFU.problemLink(a.info(daily.key))}
      <div>${a.solved[daily.key] ? "✅ Solved, great job!" : "Not solved yet"}</div>`
      : "<div>Your upsolve list is empty 🎉</div>"}`;
};
