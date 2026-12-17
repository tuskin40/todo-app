(() => {
  const names = ["neumorphism", "neobrutalism", "flat", "material"];
  const root = document.documentElement;
  try {
    const saved = JSON.parse(
      localStorage.getItem("interlard-settings") ||
        localStorage.getItem("daymark-settings") ||
        "{}",
    );
    const legacyTheme = saved.theme;
    let theme = names.includes(saved.theme) ? saved.theme : "flat";
    if (saved.autoRotate) {
      const choices = names.filter((name) => name !== (saved.lastTheme || theme));
      theme = choices[Math.floor(Math.random() * choices.length)];
    }
    saved.theme = theme;
    saved.lastTheme = theme;
    saved.mode = saved.mode || (legacyTheme === "dark" ? "dark" : "light");
    saved.border = saved.border || "round";
    localStorage.setItem("interlard-settings", JSON.stringify(saved));
    localStorage.removeItem("daymark-settings");
    root.dataset.theme = theme;
    root.dataset.mode = saved.mode;
    root.dataset.border = saved.border;
  } catch {
    root.dataset.theme = "flat";
    root.dataset.mode = "light";
    root.dataset.border = "round";
  }
})();
