/* Étincelle · BRILLE — petit questionnaire d'avis (lancement)
   Affiché à partir de la date « debut » de enquete.json. Sans date « fin », il reste ouvert en permanence (si « fin » est ajoutée, il disparaît après).
   Réponses anonymes (ni nom, ni e-mail), envoyées vers la feuille Google de BRILLE.
   Sans « serveur » dans enquete.json, le questionnaire n'apparaît pas. */
(() => {
  'use strict';
  const app = document.getElementById('app');
  if (!app) return;
  const CLE = 'brille-etincelle-enquete', CLE_APP = 'brille-etincelle-v1';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dateLongue = s => { const [a, m, j] = s.split('-').map(Number); return new Date(a, m - 1, j).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); };

  const QUESTIONS = [
    { id: 'acces', q: 'Depuis combien de temps testez-vous Étincelle ?', choix: ['Quelques jours', '1 à 2 semaines', '3 semaines', '1 mois'] },
    { id: 'ouvrir', q: 'Avez-vous compris facilement comment l\'utiliser ?', choix: ['Oui, tout de suite', 'Oui, après quelques essais', 'Non, c’est compliqué'] },
    { id: 'activite', q: 'Faites-vous le défi du jour en famille ?', choix: ['Presque tous les jours', 'Quelques fois par semaine', 'Rarement', 'Pas encore'] },
    { id: 'temps', q: 'Dans votre quotidien, le temps demandé vous semble…', choix: ['Trop court', 'Juste bien', 'Trop long'] },
    { id: 'suite', q: 'Étincelle vous a-t-elle permis de vivre un moment de lien avec vos enfants ?', choix: ['Oui, vraiment', 'Un peu', 'Pas encore'] },
    { id: 'prix', q: 'Après ce mois de test, aimeriez-vous garder Étincelle dans votre quotidien ?', choix: ['Oui', 'Oui, avec des changements', 'Non'] }
  ];

  let cfg = null;
  const lireEtat = () => { try { return JSON.parse(localStorage.getItem(CLE) || '{}') || {}; } catch { return {}; } };
  const ecrireEtat = o => { try { localStorage.setItem(CLE, JSON.stringify(o)); } catch { } };
  const estAdmin = () => document.body.dataset.admin === '1';
  const aCommence = () => {                       // la famille a déjà fait quelque chose dans l'application
    try {
      const S = JSON.parse(localStorage.getItem(CLE_APP) || '{}') || {};
      return ['bilans', 'enfant', 'ensembleFaits', 'defisFaits', 'parcours'].some(k => S[k] && Object.keys(S[k]).length);
    } catch { return false; }
  };
  const actif = () => {
    if (!cfg || cfg.actif === false || !String(cfg.serveur || '').trim()) return false;
    const auj = iso(new Date());
    if (cfg.fin && auj > cfg.fin) return false;               // date de fin facultative : sans elle, le questionnaire reste ouvert
    if (cfg.debut && auj < cfg.debut) return false;           // avant la date de début : rien non plus
    const e = lireEtat();
    if (e.fait || e.plusTard === auj) return false;
    return !estAdmin() && aCommence();
  };

  /* Style ajouté ici pour ne pas toucher aux autres fichiers */
  const st = document.createElement('style');
  st.textContent = `
  .carte.enquete{background:#fff!important;border:2px solid #cbe1b6;box-shadow:0 4px 14px -8px rgba(0,0,0,.2)}
  .enquete .etiquette{background:none;padding:0;color:#6b8f4e;font-weight:700;letter-spacing:0;text-transform:none;font-size:.95rem;line-height:1.35}
  .enquete h2{font-size:1.2rem;line-height:1.3}
  .enquete p.petit{text-align:justify;hyphens:auto;line-height:1.5}
  .enquete .btn.plein[data-enq="ouvrir"],.enquete .btn.plein[data-enq="envoyer"]{background:#e6f0da!important;color:#2E2A2A!important;border-radius:12px}
  .enquete .enq-signe{margin:8px 0 0;font-size:.8rem;font-style:italic;opacity:.7;text-align:right}
  .enquete .opt{display:block;margin:6px 0;padding:11px 14px;border:2px solid #e7e2ea;border-radius:16px;cursor:pointer;font-weight:500;background:#fff;min-height:44px}
  .enquete .opt input{position:absolute;opacity:0;pointer-events:none}
  .enquete .opt.sel{border-color:#f49f4c;background:#fff3e2}
  .enquete .opt:focus-within{outline:3px solid #a4c2e7}
  .enquete fieldset{border:0;margin:14px 0 0;padding:0}
  .enquete legend{font-weight:600;margin-bottom:4px;padding:0}
  .enquete textarea{width:100%;min-height:80px;border:2px solid #e7e2ea;border-radius:16px;padding:10px;font:inherit;box-sizing:border-box}
  .enquete .rang{display:flex;gap:10px;margin-top:14px;flex-wrap:wrap}
  .enquete .rang .btn{flex:1;min-width:140px}
  .enquete .err{color:#a33;margin:8px 0 0}`;
  document.head.appendChild(st);

  const html = () => `
    <span class="etiquette">💛 Vous êtes les créateurs d'Étincelle : elle existe pour vous</span>
    <h2>Vous êtes parmi les premières familles à essayer Étincelle</h2>
    <p class="petit" style="margin:0 0 8px">Pour qu'elle vous ressemble vraiment, j'ai besoin de vos mots : ce qui vous a plu, ce qui vous a manqué. 6 petites questions, environ 1 minute, sans nom ni adresse e-mail. ${cfg.fin ? `Ce questionnaire disparaît après le ${esc(dateLongue(cfg.fin))}.` : ''}</p>
    <button type="button" class="btn plein" data-enq="ouvrir">💬 Je partage mon ressenti</button>
    <p class="enq-signe">— Rindra Tsiory</p>
    <form data-enq="form" hidden novalidate>
      ${QUESTIONS.map(x => `<fieldset><legend>${esc(x.q)}</legend>${x.choix.map(c => `<label class="opt"><input type="radio" name="${x.id}" value="${esc(c)}"> ${esc(c)}</label>`).join('')}</fieldset>`).join('')}
      <fieldset><legend>Un mot pour m'aider (facultatif)</legend>
        <label for="enq-libre" class="aide">Qu'est-ce que vous garderiez, enlèveriez ou changeriez ? Merci de ne pas écrire de prénom ni de nom.</label>
        <textarea id="enq-libre" maxlength="400"></textarea></fieldset>
      <p class="err" role="alert" data-enq="err"></p>
      <div class="rang"><button type="button" class="btn plein" data-enq="envoyer">Envoyer mes réponses</button><button type="button" class="btn" data-enq="plus-tard">Plus tard</button></div>
    </form>`;

  const envoyer = async carte => {
    const err = carte.querySelector('[data-enq="err"]'), form = carte.querySelector('form');
    const rep = {}; QUESTIONS.forEach(x => { const c = form.querySelector(`input[name="${x.id}"]:checked`); if (c) rep[x.id] = c.value; });
    const libre = form.querySelector('#enq-libre').value.trim().slice(0, 400);
    if (!Object.keys(rep).length && !libre) { err.textContent = 'Répondez à au moins une question, ou cliquez sur « Plus tard ».'; return; }
    err.textContent = ''; const b = carte.querySelector('[data-enq="envoyer"]'); b.disabled = true; b.textContent = 'Envoi…';
    try {
      const r = await fetch(String(cfg.serveur).trim(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'enquete', v: 1, d: iso(new Date()), reponses: rep, libre }) });
      if (!r.ok) throw new Error('reseau');
      const j = await r.json().catch(() => ({})); if (j && j.ok === false) throw new Error('refus');
      ecrireEtat({ fait: iso(new Date()) });
      carte.innerHTML = `<span class="etiquette">💬 Merci !</span><h2>Merci beaucoup 🌟</h2><p style="margin:0">Vos réponses m'aident à améliorer Étincelle pour toutes les familles.</p>`;
    } catch { err.textContent = 'Impossible d\'envoyer pour le moment. Vérifiez votre connexion et réessayez.'; b.disabled = false; b.textContent = 'Envoyer mes réponses'; }
  };

  const brancher = carte => {
    carte.addEventListener('click', ev => {
      const t = ev.target.closest('[data-enq]'); if (!t) return;
      const a = t.dataset.enq;
      if (a === 'ouvrir') { t.hidden = true; carte.querySelector('form').hidden = false; try { carte.querySelector('form legend').scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { } }
      else if (a === 'plus-tard') { ecrireEtat(Object.assign(lireEtat(), { plusTard: iso(new Date()) })); carte.remove(); }
      else if (a === 'envoyer') envoyer(carte);
    });
    carte.addEventListener('change', ev => {
      const i = ev.target; if (!i.matches('input[type=radio]')) return;
      carte.querySelectorAll(`input[name="${i.name}"]`).forEach(o => o.closest('.opt').classList.toggle('sel', o.checked));
    });
  };

  const poser = () => {
    // Toujours disponible dans « Plus », même en accès conceptrice ou après une première réponse
    if (location.hash === '#/plus' && !document.body.classList.contains('verrouille') && cfg && cfg.actif !== false && String(cfg.serveur || '').trim()) {
      const titre = app.querySelector('.vue h1');
      if (titre && !document.getElementById('enquete')) {
        const c = document.createElement('div');
        c.className = 'carte enquete'; c.id = 'enquete'; c.innerHTML = html();
        titre.after(c); brancher(c);
      }
      return;
    }
  };

  fetch('enquete.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).then(c => { cfg = c; poser(); }).catch(() => { });
  new MutationObserver(poser).observe(app, { childList: true });
})();
