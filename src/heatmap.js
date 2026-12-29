// Second heatmap on your own profile: each day is coloured by the hardest problem solved.
CFU.heatmapYear = "last";
CFU.heatmapDay = null;

CFU.solvedByDay = (data, a) => {
  const days = {};
  for (const [key, p] of Object.entries(a.perProblem)) {
    if (!p.solvedAt) continue;
    const day = CFU.dayKey(new Date(p.solvedAt));
    (days[day] || (days[day] = [])).push(a.info(key));
  }
  return days;
};

CFU.renderHeatmap = async () => {
  if (!location.pathname.startsWith("/profile/")) return;
  const handle = CFU.getHandle();
  if (!handle || CFU.handleFromHref(location.pathname).toLowerCase() !== handle.toLowerCase()) return;
  const data = await CFU.load();
  if (!data.state || data.state.handle !== handle) return;

  let box = document.getElementById("cf-ext-heatmap");
  if (!box) {
    const graph = document.getElementById("userActivityGraph");
    const anchor = graph && (graph.closest(".roundbox") || graph.parentElement);
    const page = document.getElementById("pageContent");
    if (!anchor && !page) return;
    box = document.createElement("div");
    box.id = "cf-ext-heatmap";
    box.className = "roundbox cf-ext-root cf-ext-panel";
    if (anchor) anchor.after(box);
    else page.appendChild(box);
    box.addEventListener("click", e => {
      const cell = e.target.closest("[data-day]");
      if (!cell) return;
      CFU.heatmapDay = cell.dataset.day;
      CFU.renderHeatmap();
    });
    box.addEventListener("change", e => {
      CFU.heatmapYear = e.target.value;
      CFU.heatmapDay = null;
      CFU.renderHeatmap();
    });
  }

  const a = CFU.analyze(data);
  const days = CFU.solvedByDay(data, a);
  const years = [...new Set(Object.keys(days).map(d => d.slice(0, 4)))].sort().reverse();
  const now = new Date();
  let start, end;
  if (CFU.heatmapYear === "last") {
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
    start = new Date(end);
    start.setDate(start.getDate() - 364);
  } else {
    start = new Date(Number(CFU.heatmapYear), 0, 1, 12);
    end = new Date(Number(CFU.heatmapYear), 11, 31, 12);
  }

  const cells = Array(start.getDay()).fill("<i></i>"); // weeks start on Sunday
  for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const day = CFU.dayKey(d);
    const list = days[day] || [];
    const max = Math.max(0, ...list.map(p => p.rating || 0));
    const color = list.length ? (max ? CFU.ratingColor(max) : "#000") : "";
    cells.push(`<i data-day="${day}" class="cf-ext-day${list.length && !max ? " cf-ext-unrated" : ""}${day === CFU.heatmapDay ? " cf-ext-selected" : ""}"
      ${color ? `style="background:${color}"` : ""}
      title="${day}: ${list.length} solved${max ? `, max ${max}` : ""}"></i>`);
  }

  const chosen = (CFU.heatmapDay && days[CFU.heatmapDay]) || [];
  const legend = [["<1200", 800], ["1200+", 1200], ["1400+", 1400], ["1600+", 1600], ["1900+", 1900], ["2100+", 2100], ["2400+", 2400]]
    .map(([label, r]) => `<span><i style="background:${CFU.ratingColor(r)}"></i>${label}</span>`).join("") +
    `<span><i class="cf-ext-unrated" style="background:#000"></i>unrated</span>`;

  box.innerHTML = `
    <div class="cf-ext-header-row">
      <strong>Daily heatmap</strong>
      <select class="cf-ext-input cf-ext-year">
        <option value="last">Last 12 months</option>
        ${years.map(y => `<option ${y === CFU.heatmapYear ? "selected" : ""}>${y}</option>`).join("")}
      </select>
    </div>
    <div class="cf-ext-grid-scroll"><div class="cf-ext-grid">${cells.join("")}</div></div>
    <div class="cf-ext-legend">${legend}</div>
    ${CFU.heatmapDay ? `
      <div class="cf-ext-section-title">${CFU.heatmapDay} (${chosen.length} solved)</div>
      <ul>${chosen.sort((x, y) => (y.rating || 0) - (x.rating || 0))
        .map(p => `<li>${CFU.problemLink(p)} <b style="color:${CFU.ratingColor(p.rating)}">(${p.rating || "unrated"})</b></li>`).join("") || "<li>Nothing solved.</li>"}</ul>` : ""}`;
};
