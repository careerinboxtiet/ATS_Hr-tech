// Keep the two names in step with src/lib/constants.js.
(function () {
  var theme = null;
  try { theme = localStorage.getItem('ats-theme'); } catch (e) { /* storage is blocked: use the default */ }
  document.documentElement.dataset.theme = theme === 'glass-dark' ? theme : 'glass-light';
})();
