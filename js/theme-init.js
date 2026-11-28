/**
 * THEME INITIALIZER (js/theme-init.js)
 * Loaded synchronously in <head> (CSP script-src 'self' compliant, zero inline script).
 * Defaults to warm sunlit archival paper; restores Night Studio if saved in localStorage.
 */
(function () {
  "use strict";
  try {
    var saved = localStorage.getItem("jd_theme");
    var theme = saved === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", theme);
    var metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute("content", theme === "dark" ? "#080e0b" : "#f7f3ea");
    }
  } catch (_e) {
    document.documentElement.setAttribute("data-theme", "light");
  }
})();
