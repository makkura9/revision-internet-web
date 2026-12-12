/* Requête Express — outils communs et sauvegarde locale */
(function () {
  'use strict';
  var RX = (window.RX = window.RX || {});

  /** Typographie française : espaces insécables avant ? ! : ; » et après «,
      pour qu'un signe ne se retrouve jamais seul en début de ligne.
      (\u2060 est un « gluon » invisible qui interdit le retour à la ligne.) */
  RX.typo = function (s) {
    return String(s)
      .replace(/ ([?!:;»])/g, '\u00a0$1')
      .replace(/« /g, '«\u00a0')
      .replace(/\b(Wi|e)-(Fi|mail)\b/g, '$1-\u2060$2'); // pas de coupure dans Wi-Fi ni e-mail
  };

  /** Crée un élément à partir d'une chaîne HTML. */
  RX.h = function (html) {
    var t = document.createElement('template');
    t.innerHTML = RX.typo(html.trim());
    // Variables CSS écrites data-css="--c:#6C9BFF;--ct:#E3ECFF" puis posées via le CSSOM,
    // autorisé par une CSP stricte (style-src 'self', sans 'unsafe-inline').
    Array.prototype.forEach.call(t.content.querySelectorAll('[data-css]'), function (n) {
      n.getAttribute('data-css').split(';').forEach(function (d) {
        var i = d.indexOf(':');
        if (i > 0 && d.trim().indexOf('--') === 0) n.style.setProperty(d.slice(0, i).trim(), d.slice(i + 1).trim());
      });
      n.removeAttribute('data-css');
    });
    return t.content.firstElementChild;
  };

  /** Icône de la bibliothèque (voir le <svg class="sprite"> dans index.html). */
  RX.ico = function (id, cls) {
    return '<svg class="ico ' + (cls || '') + '" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><use href="#i-' + id + '"/></svg>';
  };

  RX.esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  RX.shuffle = function (list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  };

  RX.pick = function (list) { return list[Math.floor(Math.random() * list.length)]; };

  RX.reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** Étoiles obtenues pour un score (1 à 3 dès que la mission est terminée). */
  RX.starsFor = function (earned, total) {
    var p = total ? earned / total : 0;
    return p >= 0.9 ? 3 : p >= 0.65 ? 2 : 1;
  };

  RX.starsHtml = function (n, max) {
    max = max || 3;
    n = Math.max(0, Math.min(max, Math.floor(Number(n)) || 0)); // toujours un entier 0..max
    var out = '<span class="stars" role="img" aria-label="' + n + ' étoile' + (n > 1 ? 's' : '') + ' sur ' + max + '">';
    for (var i = 0; i < max; i++) out += RX.ico('star', 'star' + (i < n ? '' : ' off'));
    return out + '</span>';
  };

  /* ---------- Sauvegarde (uniquement sur l'appareil de l'élève) ----------
     Le localStorage est commun à TOUS les sites publiés sous la même origine
     (makkura9.github.io) et modifiable par l'utilisateur : son contenu est une
     entrée NON FIABLE. On n'en garde que des valeurs du type et de la plage attendus. */
  var KEY = 'requete-express-v1';
  var NOM_MAX = 30;
  // Liste blanche du prénom : lettres et diacritiques de toutes les langues, espace, ' ’ . -
  var NOT_NAME = (function () {
    try { return new RegExp('[^\\p{L}\\p{M}\\s\'\u2019.-]', 'gu'); }
    catch (e) { return /[^A-Za-z\u00C0-\u024F\s'\u2019.-]/g; } // navigateurs sans \p{…}
  })();

  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isInt(v, min, max) {
    return typeof v === 'number' && Math.floor(v) === v && v >= min && v <= max;
  }

  /** Prénom : texte brut, liste blanche, espaces normalisés, 30 caractères au plus. */
  RX.cleanNom = function (v) {
    if (typeof v !== 'string') return '';
    var s = (v.normalize ? v.normalize('NFC') : v).replace(NOT_NAME, '').replace(/\s+/g, ' ').trim();
    return Array.from(s).slice(0, NOM_MAX).join('').trim(); // découpe par caractère, pas par moitié d'emoji
  };

  /** Résultat d'une mission relu depuis la sauvegarde, ou null s'il est invalide. */
  function cleanRes(r) {
    if (!r || typeof r !== 'object' || !isInt(r.t, 1, 1000) || !isInt(r.e, 0, r.t) || !Array.isArray(r.missed)) return null;
    var notions = RX.NOTIONS || {}, seen = {}, missed = [];
    r.missed.forEach(function (k) {
      if (typeof k === 'string' && own(notions, k) && !own(seen, k)) { seen[k] = 1; missed.push(k); }
    });
    return { e: r.e, t: r.t, stars: RX.starsFor(r.e, r.t), missed: missed, n: isInt(r.n, 1, 1e6) ? r.n : 1 };
  }

  RX.store = {
    load: function () {
      var out = { v: 1, nom: '', res: {} };
      try {
        var s = JSON.parse(localStorage.getItem(KEY));
        if (!s || typeof s !== 'object' || s.v !== 1) return out;
        out.nom = RX.cleanNom(s.nom);
        if (s.res && typeof s.res === 'object') {
          (RX.MISSIONS || []).forEach(function (m) {          // seules les missions connues
            var r = own(s.res, m.id) ? cleanRes(s.res[m.id]) : null;
            if (r) out.res[m.id] = r;
          });
        }
      } catch (e) { /* stockage indisponible ou illisible : on repart de zéro */ }
      return out;
    },
    save: function (s) {
      try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* navigation privée */ }
    },
    clear: function () {
      try { localStorage.removeItem(KEY); } catch (e) { /* rien à effacer */ }
    }
  };

  /** Adresse publique du site : sert au lien et au QR code de la synthèse. */
  RX.siteUrl = function () {
    var l = window.location;
    var local = /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(l.hostname) || l.hostname === '';
    if (/^https?:$/.test(l.protocol) && !local) {
      return l.origin + l.pathname.replace(/index\.html$/, '');
    }
    return RX.SITE.url;
  };

  /** QR code en SVG (net à l'impression). */
  RX.qrSvg = function (text, cls) {
    var qr = window.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    var n = qr.getModuleCount(), q = 2, size = n + q * 2, d = '';
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (qr.isDark(r, c)) d += 'M' + (c + q) + ' ' + (r + q) + 'h1v1h-1z';
      }
    }
    return '<svg class="qr ' + (cls || '') + '" viewBox="0 0 ' + size + ' ' + size + '" role="img" aria-label="QR code vers ' + RX.esc(text) + '" shape-rendering="crispEdges">' +
      '<rect width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  };
})();
