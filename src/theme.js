// Follow whatever theme the page currently has (native, dark-mode extensions, custom CSS).
CFU.applyTheme = () => {
  const transparent = c => !c || c === "transparent" || /rgba\(.*,\s*0\)$/.test(c);
  let el = document.querySelector("#pageContent .roundbox:not(.cf-ext-root)") ||
    document.getElementById("pageContent") || document.body;
  let bg = null;
  for (; el && !bg; el = el.parentElement) {
    const c = getComputedStyle(el).backgroundColor;
    if (!transparent(c)) bg = c;
  }
  const base = getComputedStyle(document.getElementById("pageContent") || document.body);
  const link = document.querySelector("#sidebar a, #pageContent a:not(.cf-ext-root a)");
  const vars = {
    "--cfu-bg": bg || "#ffffff",
    "--cfu-text": base.color,
    "--cfu-link": link ? getComputedStyle(link).color : base.color,
    "--cfu-font": base.fontFamily
  };
  const style = document.documentElement.style;
  for (const [name, value] of Object.entries(vars)) {
    if (style.getPropertyValue(name) !== value) style.setProperty(name, value);
  }
};

CFU.watchTheme = () => {
  let timer;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(CFU.applyTheme, 200); };
  const observer = new MutationObserver(schedule);
  const options = { attributes: true, attributeFilter: ["class", "style", "data-theme", "data-cfu-theme", "data-darkreader-scheme"] };
  observer.observe(document.documentElement, options);
  observer.observe(document.body, options);
  observer.observe(document.head, { childList: true });
  CFU.applyTheme();
  setTimeout(CFU.applyTheme, 1000); // theme extensions may load late
};
