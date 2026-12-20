// Applies the saved theme before the page is drawn. Keep in step with
// src/context/ThemeContext.jsx.
(function () {
  var saved = null;
  try {
    saved = localStorage.getItem('docAssistant.theme');
  } catch (e) {
    // Storage is blocked: follow the device.
  }
  var dark = saved === 'dark' || (saved !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
