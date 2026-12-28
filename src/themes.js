// Runs before the page is drawn so the chosen theme does not flash.
// Each theme: [label, group, page, box, text, link, accent, extra style]
const CFU_THEMES = {
  original: ["Original", "Default"],
  midnight: ["Midnight", "Calm dark", "#0f172a", "#1e293b", "#e2e8f0", "#7dd3fc", "#334155", "soft"],
  nord: ["Nord", "Calm dark", "#2e3440", "#3b4252", "#eceff4", "#88c0d0", "#4c566a", "soft"],
  forest: ["Forest", "Calm dark", "#132019", "#1c2e24", "#dcebe0", "#86d7a3", "#2f4a3a", "soft"],
  coffee: ["Coffee", "Calm dark", "#1f1a17", "#2b2420", "#eaddcf", "#e0aa6d", "#46392f", "soft"],
  classic: ["Classic Dark", "Classic", "#121212", "#1e1e1e", "#d4d4d4", "#6cb6ff", "#3a3a3a", "flat"],
  gruvbox: ["Gruvbox", "Classic", "#282828", "#32302f", "#ebdbb2", "#83a598", "#504945", "flat"],
  dracula: ["Dracula", "Vivid dark", "#282a36", "#343746", "#f8f8f2", "#8be9fd", "#bd93f9", "soft"],
  tokyo: ["Tokyo Night", "Vivid dark", "#1a1b26", "#24283b", "#c0caf5", "#7aa2f7", "#bb9af7", "glow"],
  cyberpunk: ["Cyberpunk", "Vivid dark", "#0d0221", "#190b3a", "#f5f0ff", "#00f0ff", "#ff2a6d", "glow"],
  matrix: ["Matrix", "Vivid dark", "#000500", "#031003", "#b6ffb6", "#39ff14", "#146b14", "mono"],
  sunset: ["Sunset", "Vivid dark", "#24101f", "#361a2e", "#ffe8dc", "#ffb26b", "#d65a7a", "glow"],
  paper: ["Paper", "Calm light", "#f4ecd8", "#fbf6e9", "#43382a", "#8a4b12", "#d8c9a8", "serif"],
  solarized: ["Solarized Light", "Calm light", "#eee8d5", "#fdf6e3", "#3d5359", "#1a6fa8", "#d6cdb1", "flat"],
  sakura: ["Sakura", "Vivid light", "#fff0f5", "#ffffff", "#4a2b3a", "#c2185b", "#f4a9c4", "soft"],
  ocean: ["Ocean", "Vivid light", "#e6f6fb", "#ffffff", "#123a4a", "#0277bd", "#81d4fa", "soft"]
};

function cfuSetTheme(id) {
  const t = CFU_THEMES[id];
  const root = document.documentElement;
  const names = ["page", "box", "text", "link", "accent"];
  if (!t || !t[2]) {
    delete root.dataset.cfuTheme;
    delete root.dataset.cfuStyle;
    delete root.dataset.cfuDark;
    names.forEach(n => root.style.removeProperty(`--th-${n}`));
  } else {
    root.dataset.cfuTheme = id;
    root.dataset.cfuStyle = t[7];
    root.dataset.cfuDark = String(!/light/.test(t[1]));
    names.forEach((n, i) => root.style.setProperty(`--th-${n}`, t[i + 2]));
  }
  try { localStorage.setItem("cfuTheme", id); } catch (e) {}
}

try { cfuSetTheme(localStorage.getItem("cfuTheme") || "original"); } catch (e) {}

// Compact switcher pinned to the left side of the screen.
function cfuThemeWidget(current) {
  let box = document.getElementById("cf-ext-theme");
  if (!box) {
    box = document.createElement("div");
    box.id = "cf-ext-theme";
    box.className = "cf-ext-root cf-ext-theme";
    const groups = {};
    for (const [id, t] of Object.entries(CFU_THEMES)) (groups[t[1]] || (groups[t[1]] = [])).push([id, t[0]]);
    box.innerHTML = `<span title="Theme">🎨</span><select aria-label="Theme">${Object.entries(groups).map(([g, list]) =>
      `<optgroup label="${g}">${list.map(([id, name]) => `<option value="${id}">${name}</option>`).join("")}</optgroup>`).join("")}</select>`;
    document.body.appendChild(box);
    box.querySelector("select").addEventListener("change", async e => {
      cfuSetTheme(e.target.value);
      await CFU.save(CFU.KEYS.THEME, e.target.value);
      CFU.applyTheme();
    });
  }
  box.querySelector("select").value = current;
}
