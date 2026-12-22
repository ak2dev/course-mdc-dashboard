// Runs before first paint so the saved theme never flashes. Light is the default.
(function () {
  var root = document.documentElement;
  var theme;
  try { theme = localStorage.getItem('mdc-theme'); } catch (e) {}
  root.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');

  // Hold the first paint back for the entrance in motion.js. The first visit in a tab also gets
  // the logo intro. motion.css lifts both by itself if the scripts never arrive.
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var seen = '1';
  try { seen = sessionStorage.getItem('mdc-intro'); } catch (e) {}
  root.classList.add('fx-hold');
  if (!seen) root.classList.add('fx-intro');
})();
