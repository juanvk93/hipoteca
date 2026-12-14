// tema-inicial.js · Script clásico (no módulo) que se carga en el <head> para
// aplicar el tema y el color de acento ANTES de pintar, evitando el parpadeo del
// tema oscuro por defecto mientras se leen los ajustes de IndexedDB.
// app.js guarda una copia de ambos en localStorage cada vez que cambian.
(function () {
  try {
    var raiz = document.documentElement;
    var tema = localStorage.getItem('hipoteca_tema') || 'auto';
    if (tema === 'auto') {
      tema = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'claro' : 'oscuro';
    }
    raiz.setAttribute('data-tema', tema);
    var acento = localStorage.getItem('hipoteca_acento');
    if (acento && /^#[0-9a-fA-F]{6}$/.test(acento)) {
      raiz.style.setProperty('--acento', acento);
      raiz.style.setProperty('--acento-rgb', parseInt(acento.slice(1, 3), 16) + ', ' + parseInt(acento.slice(3, 5), 16) + ', ' + parseInt(acento.slice(5, 7), 16));
    }
  } catch (e) { /* sin localStorage: tema por defecto */ }
})();
