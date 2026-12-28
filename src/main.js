(() => {
  // The stored choice wins over the per-site cache used for the early paint.
  CFU.load().then(d => { cfuSetTheme(d.theme); cfuThemeWidget(d.theme); CFU.applyTheme(); });
  CFU.watchTheme();
  CFU.injectMenu();

  const refresh = async () => {
    await CFU.render();
    await CFU.renderDaily();
    await CFU.renderHeatmap();
    await CFU.renderProblemButtons();
    await CFU.renderBadges();
    await CFU.renderPrompt();
    cfuThemeWidget((await CFU.load()).theme);
  };
  CFU.onChange(refresh);

  // Keep open tabs up to date when another tab changes the data.
  let timer;
  chrome.storage.onChanged.addListener(changes => {
    if (Object.keys(changes).every(k => k === CFU.KEYS.LAST_REQUEST || k === CFU.KEYS.DAILY)) return;
    clearTimeout(timer);
    timer = setTimeout(CFU.changed, 400);
  });

  CFU.route().then(refresh).catch(console.error).finally(() => {
    CFU.watchSubmissions();
    CFU.startAutoSync();
  });
})();
