// Shared helpers. All files share the CFU namespace.
const CFU = {};

CFU.KEYS = {
  STATE: "cf_ext_state_v2",
  OLD_STATE: "cf_ext_state_v1",
  MANUAL: "cf_ext_manual_v1",
  SKIPPED: "cf_ext_skipped_v1",
  UPSOLVED: "cf_ext_upsolved_v1",
  NOTES: "cf_ext_notes_v1",
  PROBLEMSET: "cf_ext_problemset_v2",
  GYMS: "cf_ext_gyms_v2",
  DAILY: "cf_ext_daily_v2",
  FILTER: "cf_ext_filter_v2",
  LAST_REQUEST: "cf_ext_last_request_v2",
  REVIEWS: "cf_ext_reviews_v3",
  PROMPTS: "cf_ext_prompts_v3",
  HINTS: "cf_ext_hints_v3",
  TOPICS: "cf_ext_topics_v3",
  LEVELUP: "cf_ext_levelup_v3",
  LEVEL_LOG: "cf_ext_levellog_v3",
  VIRTUAL: "cf_ext_virtual_v3",
  VPREFS: "cf_ext_vprefs_v3",
  THEME: "cf_ext_theme_v3"
};

CFU.esc = s => String(s ?? "").replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

CFU.key = (contestId, index) => `${contestId}-${index}`;

CFU.parseKey = key => {
  const i = key.indexOf("-");
  return { contestId: Number(key.slice(0, i)), index: key.slice(i + 1) };
};

CFU.problemUrl = (contestId, index) =>
  `https://codeforces.com/${Number(contestId) >= 100000 ? "gym" : "contest"}/${Number(contestId)}/problem/${encodeURIComponent(index)}`;

CFU.problemLink = p =>
  `<a href="${CFU.problemUrl(p.contestId, p.index)}" target="_blank" rel="noopener">${CFU.esc(p.contestId)}${CFU.esc(p.index)} - ${CFU.esc(p.name)}</a>`;

CFU.ratingColor = r => {
  if (!r) return "#8a8a8a";
  if (r < 1200) return "#808080";
  if (r < 1400) return "#008000";
  if (r < 1600) return "#03a89e";
  if (r < 1900) return "#0000ff";
  if (r < 2100) return "#aa00aa";
  if (r < 2400) return "#ff8c00";
  return "#ff0000";
};

// Local calendar day, YYYY-MM-DD.
CFU.dayKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

CFU.formatDate = ms => (ms ? new Date(ms).toLocaleDateString("en-GB") : "-");

CFU.ago = ms => {
  if (!ms) return "never";
  const min = Math.floor((Date.now() - ms) / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  if (min < 1440) return `${Math.floor(min / 60)} h ago`;
  return `${Math.floor(min / 1440)} d ago`;
};

CFU.pickRandom = list => (list.length ? list[Math.floor(Math.random() * list.length)] : null);

CFU.handleFromHref = href => decodeURIComponent((href || "").split("/profile/")[1] || "").split(/[?#/]/)[0].trim();

CFU.getHandle = () => {
  const a = document.querySelector(".lang-chooser a[href^='/profile/']");
  return a ? CFU.handleFromHref(a.getAttribute("href")) : null;
};

// Simple change notification between modules.
CFU.listeners = [];
CFU.onChange = fn => CFU.listeners.push(fn);
CFU.changed = () => CFU.listeners.forEach(fn => Promise.resolve(fn()).catch(console.error));
