/* Étincelle · BRILLE
   La suite des ateliers, à la maison, parent et enfant ensemble.
   Application sans serveur : tout ce que la famille saisit reste sur son appareil (ordinateur, tablette ou téléphone). */
(() => {
  'use strict';

  /* ---------- Outils ---------- */
  const $app = document.getElementById('app');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CLE = 'brille-etincelle-v1';
  const jour = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const debutSemaine = (d = new Date()) => { const x = jour(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return iso(x); };
  const dateCourte = s => { const [, m, d] = s.split('-').map(Number); return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`; };

  /* ---------- Stockage local (avec solution de repli si le téléphone le bloque) ---------- */
  let memoire = null;
  const vide = () => ({ v: 1, mode: 'parent', bilans: {}, enfant: {}, defisFaits: {}, ensembleFaits: {}, parcours: {}, famille: { parents: '', enfants: [] }, actif: null, copie: '' });
  const charger = () => {
    if (memoire) return memoire;
    try { const brut = localStorage.getItem(CLE); memoire = brut ? Object.assign(vide(), JSON.parse(brut)) : vide(); }
    catch { memoire = vide(); }
    return memoire;
  };
  const sauver = () => { try { localStorage.setItem(CLE, JSON.stringify(memoire)); return true; } catch { return false; } };
  const cle = qui => (qui === 'enfant' ? 'enfant' : 'bilans');
  const bilansDe = (id, qui = 'parent') => ((charger()[cle(qui)] || {})[id] || []).slice().sort((a, b) => a.w.localeCompare(b.w));
  const scoreDe = b => { const l = [b.s, b.s2].filter(Boolean); return l.length ? Math.round(l.reduce((t, x) => t + x, 0) / l.length) : 0; };   // parent : moyenne du parent 1 et du parent 2 s'il y en a deux
  const bilanFamille = id => { const a = dernierBilan(id, 'parent'), e = dernierBilan(id, 'enfant'), l = [a, e].filter(Boolean); return l.length ? { s: Math.round(l.reduce((t, x) => t + scoreDe(x), 0) / l.length) } : null; };
  const dernierBilan = (id, qui = 'parent') => { const l = bilansDe(id, qui); return l.length ? l[l.length - 1] : null; };

  /* ---------- La famille : les prénoms des parents et de TOUS les enfants (aucune limite) ---------- */
  const famille = () => {
    const S = charger(), f = S.famille = (S.famille && typeof S.famille === 'object') ? S.famille : { parents: '', enfants: [] };
    if (!Array.isArray(f.enfants)) f.enfants = [];
    if (typeof f.parents !== 'string') f.parents = '';
    return f;
  };
  const alignerAges = () => { const f = famille(); if (!Array.isArray(f.ages)) f.ages = []; while (f.ages.length < f.enfants.length) f.ages.push(null); f.ages.length = f.enfants.length; };
  const MAX_ENFANTS = 10;                                   // nombre maximum d'enfants par famille
  const jointNoms = l => (l.length > 1 ? l.slice(0, -1).join(', ') + ' et ' + l[l.length - 1] : (l[0] || ''));
  const nomDeFamille = () => { const p = famille().parents.trim().replace(/^famille\s+/i, ''); return p ? 'Famille ' + p : ''; };   // « parents » contient désormais le nom de famille
  const nomsFamille = () => { const n = nomDeFamille(), e = jointNoms(famille().enfants); return n && e ? n + ' : ' + e : (n || e); };
  const nomsCarte = pc => ((pc && pc.noms) || '').trim() || nomsFamille();       // un prénom saisi à la main sur une carte reste prioritaire
  let familleOuverte = false; let ageOuvert = -1;   /* enfant dont le choix d'âge est déplié */

  /* ---------- Données ---------- */
  let D = { config: {}, petales: [], defis: [], formes: {} };
  const CLE_CODE = 'brille-etincelle-code';
  let ACCES = null;
  async function chargerDonnees() {
    const lire = async f => { const r = await fetch(`${f}.json`, { cache: 'no-cache' }); if (!r.ok) throw new Error(f); return r.json(); };
    const [config, formes, vitrine, acces, contenuEnc] = await Promise.all([lire('config'), lire('formes'), lire('vitrine'), lire('acces'), lire('contenu.enc')]);
    D = { config, petales: [], defis: [], formes, vitrine };
    ACCES = { acces, contenuEnc };
  }
  const codeMemorise = () => { try { return localStorage.getItem(CLE_CODE) || ''; } catch { return ''; } };

  /* ---------- Essai gratuit d'une semaine (automatique, aucune publication à chaque essai) ----------
     Un code d'essai par pétale (créés une seule fois, voir « Gérer les familles »). La semaine démarre à la première
     ouverture, sur le téléphone de la famille, et se termine toute seule. */
  const CLE_ESSAI = 'brille-etincelle-essai';
  const essaiCfg = () => D.config.essai || {};
  const essaiJours = () => Math.max(1, parseInt(essaiCfg().jours, 10) || 7);
  const normCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const essaiCodes = () => { const o = {}; Object.entries(essaiCfg().codes || {}).forEach(([k, c]) => { if (normCode(c)) o[k] = String(c).trim(); }); return o; };
  /* Avec un « serveur » (petit script Google gratuit, voir SERVEUR-ESSAI.md), l'essai exige un e-mail vérifié : un essai par adresse,
     sur n'importe quel téléphone, et les codes d'essai ne sont plus dans config.json. Sans serveur : verrou sur le téléphone seulement. */
  const essaiServeur = () => String(essaiCfg().serveur || '').trim();
  const essaiPetales = () => essaiServeur() ? (Array.isArray(essaiCfg().petales) && essaiCfg().petales.length ? essaiCfg().petales : (D.vitrine || []).map(v => v.id)) : Object.keys(essaiCodes());
  const essaiDispo = () => essaiCfg().actif !== false && (!!essaiServeur() || Object.keys(essaiCodes()).length > 0);
  const appelServeur = async corps => {
    const r = await fetch(essaiServeur(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(corps) });
    if (!r.ok) throw new Error('reseau'); return r.json();
  };
  const essaiPour = code => { const n = normCode(code); const t = Object.entries(essaiCodes()).find(([, c]) => normCode(c) === n); return t ? t[0] : ''; };
  const essaiPause = () => { const n = parseInt(essaiCfg().pause, 10); return Number.isFinite(n) && n >= 0 ? n : 30; };   // jours d'attente après un essai
  /* Un seul essai à la fois, puis une pause avant le suivant. La date du dernier essai est gardée à deux endroits du téléphone
     (mémoire de l'appli + cookie) : vider l'historique ne suffit pas à le recommencer. */
  const lireEssai = () => {
    const lots = [];
    try { const o = JSON.parse(localStorage.getItem(CLE_ESSAI) || 'null'); if (o && o.d) lots.push({ p: o.p, d: o.d }); else if (o && typeof o === 'object') Object.entries(o).forEach(([p, d]) => { if (/^\d{4}-\d\d-\d\d$/.test(d)) lots.push({ p, d }); }); } catch { }
    try { const m = document.cookie.match(/(?:^|; )brille_essai=([^;]+)/); if (m) { const [p, d] = decodeURIComponent(m[1]).split('|'); if (/^\d{4}-\d\d-\d\d$/.test(d || '')) lots.push({ p, d }); } } catch { }
    return lots.sort((a, b) => a.d < b.d ? 1 : -1)[0] || null;
  };
  const ecrireEssai = R => {
    try { localStorage.setItem(CLE_ESSAI, JSON.stringify(R)); } catch { }
    try { document.cookie = 'brille_essai=' + encodeURIComponent(R.p + '|' + R.d) + '; max-age=63072000; path=/; SameSite=Lax'; } catch { }
  };
  const essaiEtat = () => {
    const R = lireEssai(); if (!R) return null;
    const fin = plusJours(R.d, essaiJours() - 1), libre = plusJours(fin, essaiPause() + 1), auj = iso(new Date());
    return { R, fin, libre, actif: auj <= fin, bloque: auj > fin && auj < libre };
  };
  const joursRestants = fin => Math.max(0, Math.round((new Date(fin + 'T00:00:00') - jour(new Date())) / 86400000) + 1);
  const titreEnfant = id => { const v = (D.vitrine || []).find(x => x.id === id); return v ? (v.miroir || v.titre) : id; };
  /* Âge des enfants : t = moins de 3 ans (découverte), p = 3 à 5 ans, e = 6 à 12 ans (contenu de base), a = 13 à 18 ans. Choisi par la famille, gardé sur l'appareil. */
  const AGES = [['t', 'Les Lucioles · moins de 3 ans'], ['p', 'Les Lanternes · 3 à 5 ans'], ['e', 'Les Éclaireurs · 6 à 12 ans'], ['a', 'Les Phares · 13 à 18 ans']];
  const ICO_AGE = { t: 'lucioles', p: 'lanternes', e: 'eclaireurs', a: 'phares' };   // icônes des tranches d'âge (fichiers age-*.svg)
  const BANDC = { t: '#f8f4b8', p: '#fdd5a5', e: '#a8dbeb', a: '#b8aed7' };
  const AGE_COURT = { t: '–3 ans', p: '3 à 5 ans', e: '6 à 12 ans', a: '13 à 18 ans' };
  const pickerAge = sel => `<div class="age-pick" role="group" aria-label="Tranche d'âge">${AGES.map(([k, t]) => `<button type="button" class="ap" data-k="${k}" style="--c:${BANDC[k]}" aria-pressed="${sel === k}" aria-label="${t}"><img src="age-${ICO_AGE[k]}.svg" alt="" width="38" height="38"><b>${t.split(' · ')[0].replace('Les ', '')}</b><small>${AGE_COURT[k]}</small></button>`).join('')}</div>`;
  const icoAge = (k, n = 22) => ICO_AGE[k] ? `<img src="age-${ICO_AGE[k]}.svg" alt="" width="${n}" height="${n}" style="vertical-align:middle;margin-right:6px">` : '';
  const ageValide = a => a === 't' || a === 'p' || a === 'e' || a === 'a';
  const agesDistincts = () => { try { const f = charger().famille || {}; return [...new Set((f.enfants || []).map((_, i) => f.ages && f.ages[i]).filter(ageValide))]; } catch { return []; } };
  /* Âge pour les textes principaux : l'âge des enfants s'il est unique ; si les âges sont mélangés, le contenu de base (6-12 ans), complété par « À chacun sa façon » et le message « famille » de la carte. */
  const ageFamille = () => { try { const u = agesDistincts(); if (u.length === 1) return u[0]; if (u.length > 1) return 'e'; const a = ((charger().famille || {}).age); return a === 't' || a === 'p' || a === 'a' ? a : 'e'; } catch { return 'e'; } };
  const prenomsParAge = k => { try { const f = charger().famille || {}; return (f.enfants || []).filter((_, i) => f.ages && f.ages[i] === k); } catch { return []; } };
  function varier(det) {                              // applique la variante d'âge (sans jamais modifier D.details)
    const v = det && det.v && det.v[ageFamille()]; if (!v) return det;
    const o = Object.assign({}, det); delete o.v;
    Object.keys(v).forEach(k => { if (k !== 'defis' && k !== 'parcours') o[k] = v[k]; });
    if (v.defis && Array.isArray(o.defis)) o.defis = o.defis.map(d => (v.defis[d.id] ? Object.assign({}, d, v.defis[d.id]) : d));
    if (v.parcours && o.parcours) o.parcours = Object.assign({}, o.parcours, v.parcours);
    return o;
  }
  function composer(ouverts) {                        // ouverts : liste d'identifiants de pétales ouverts
    D.petales = D.vitrine.map(v => Object.assign({}, v, varier(D.details[v.id]) || {}, { ouvert: ouverts.includes(v.id) && !!D.details[v.id] }));
    D.defis = D.petales.filter(p => p.ouvert).flatMap(p => p.defis || []).sort((a, b) => a.id.localeCompare(b.id));
  }
  /* Protection : filigrane au nom de la famille + freins au copier-coller / à l'impression (dissuasion : une capture d'écran reste possible) */
  const xmlesc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  function appliquerProtection() {
    const actif = !D.admin;
    document.body.classList.toggle('protege', actif);
    const ancien = document.getElementById('filigrane'); if (ancien) ancien.remove();
    if (!actif) return;
    const txt = `Accès personnel de ${D.nom || 'la famille'} · merci de ne pas partager`;
    const f = document.createElement('div'); f.id = 'filigrane'; f.setAttribute('aria-hidden', 'true');
    const poser = police => {                          // la police Quicksand est embarquée dans l'image (une image SVG ne voit pas les polices de la page)
      const css = police ? `<style>@font-face{font-family:'QS';src:url(data:font/woff2;base64,${police}) format('woff2');font-weight:600}</style>` : '';
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360">${css}<text x="90" y="200" transform="rotate(-20 320 180)" font-family="${police ? "'QS', " : ''}Quicksand, sans-serif" font-size="14" font-weight="600" fill="#000" fill-opacity="0.03">${xmlesc(txt)}</text></svg>`;
      f.style.backgroundImage = `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
    };
    poser('');
    fetch('quicksand-latin-600-normal.woff2').then(r => r.arrayBuffer()).then(buf => {
      let bin = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 8192) bin += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
      poser(btoa(bin));
    }).catch(() => {});
    document.body.appendChild(f);
  }
  const champSaisie = t => t && /^(INPUT|TEXTAREA)$/.test(t.tagName);
  ['contextmenu', 'copy', 'cut', 'dragstart', 'selectstart'].forEach(ev => document.addEventListener(ev, e => {
    if (document.body.classList.contains('protege') && !champSaisie(e.target)) e.preventDefault();
  }));
  async function deverrouiller(code, exigerAdmin) {    // ouvre le contenu autorisé par ce code
    const r = await Acces.ouvrir(code, ACCES.acces, ACCES.contenuEnc);
    if (exigerAdmin && !r.admin) throw new Error('admin');
    const ess = r.admin ? '' : (essaiPour(code) || (/^Essai ·/.test(r.nom || '') ? Object.keys(r.details || {})[0] || '' : ''));
    if (ess) {
      let s = essaiEtat();
      if (s && s.actif && s.R.p !== ess) { const e = new Error('autre'); e.p = s.R.p; e.fin = s.fin; throw e; }      // déjà un essai en cours ailleurs
      if (s && !s.actif && s.bloque) { const e = new Error('pause'); e.fin = s.fin; e.libre = s.libre; throw e; }   // pause entre deux essais
      if (essaiServeur()) { if (!s || !s.actif) throw new Error('demarrer'); }                                      // seul le serveur démarre un essai
      else if (!s || (!s.actif && !s.bloque)) { ecrireEssai({ p: ess, d: iso(new Date()) }); s = essaiEtat(); }     // sans serveur : démarrage local
      r.fin = s.fin;
    }
    if (r.duree && !r.admin && !ess) {                  // accès dont la durée démarre à la 1re ouverture du code (sur cet appareil)
      const cleDeb = 'brille-etincelle-debut-' + Acces.norm(code);
      let deb = ''; try { deb = localStorage.getItem(cleDeb) || ''; } catch { }
      if (!deb) {
        if (r.limite && iso(new Date()) > r.limite) { const e = new Error('expire'); e.fin = r.limite; e.limite = true; throw e; }   // jamais activé à temps
        deb = iso(new Date()); try { localStorage.setItem(cleDeb, deb); } catch { }
      }
      const dd = new Date(deb + 'T12:00:00'); dd.setFullYear(dd.getFullYear() + (r.duree === '5a' ? 5 : 1)); r.fin = iso(dd);
    }
    if (r.fin && !r.admin && iso(new Date()) > r.fin) { const e = new Error('expire'); e.fin = r.fin; e.essai = !!ess; throw e; }
    document.body.dataset.admin = r.admin ? '1' : ''; D.details = ess ? Object.fromEntries(Object.entries(r.details || {}).map(([k, v]) => { const w = Object.assign({}, v); delete w.parcours; if (w.v) { w.v = Object.assign({}, w.v); Object.keys(w.v).forEach(b => { const x = Object.assign({}, w.v[b]); delete x.parcours; w.v[b] = x; }); } return [k, w]; })) : r.details;   // essai : pas de parcours d'un mois
    D.admin = r.admin; D.nom = ess ? 'Essai BRILLE' : r.nom; D.fin = r.admin ? '' : r.fin; D.essai = ess; D.apercu = null;
    appliquerProtection();
    composer(Object.keys(r.details));
    try { localStorage.setItem(CLE_CODE, code); } catch { }
    return true;
  }
  const dateLongue = d => { const [a, m, j] = d.split('-').map(Number); return `${String(j).padStart(2, '0')}/${String(m).padStart(2, '0')}/${a}`; };
  const messageAcces = x => x && x.message === 'pause'
    ? `Votre semaine d'essai s'est terminée le ${dateLongue(x.fin)}. Merci d'avoir testé Étincelle ! Un nouvel essai sera possible à partir du ${dateLongue(x.libre)}. Pour continuer ce pétale dès maintenant, ${achatActif() ? 'touchez « Obtenir un accès » ci-dessous' : 'écrivez à ' + ((D.config.contact || {}).email || 'BRILLE')}.`
    : x && x.message === 'demarrer'
    ? `Pour démarrer un essai gratuit, touchez « Tester gratuitement » sur l'écran d'accueil.`
    : x && x.message === 'autre'
    ? `Vous avez déjà un essai en cours sur « ${titreEnfant(x.p)} », jusqu'au ${dateLongue(x.fin)}. Un seul pétale à la fois : reprenez-le avec son code.`
    : x && x.message === 'expire'
    ? (x.essai ? `Votre semaine d'essai s'est terminée le ${dateLongue(x.fin)}. Merci d'avoir testé Étincelle ! Pour continuer ce pétale, ${achatActif() ? 'touchez « Obtenir un accès » ci-dessous' : 'écrivez à ' + ((D.config.contact || {}).email || 'BRILLE')}.`
      : x.limite ? `Ce code devait être activé avant le ${dateLongue(x.fin)}. Écrivez à ${(D.config.contact || {}).email || 'BRILLE'}, je vous aide.`
      : `Votre accès s'est terminé le ${dateLongue(x.fin)}. Pour le renouveler, écrivez à ${(D.config.contact || {}).email || 'BRILLE'}.`)
    : '';
  function verrouiller() {
    try { localStorage.removeItem(CLE_CODE); } catch { }
    document.body.dataset.admin = '';
    D.petales = []; D.defis = []; D.details = {}; D.admin = false; D.essai = ''; D.apercu = null;
    appliquerProtection();
    ecranCode();
  }
  function ecranCode(message, onglet) {
    document.body.classList.add('verrouille');
    const c = D.config.contact || {};
    const ing = onglet === 'ing';
    $app.innerHTML = `<section class="vue acces">
      ${heroEtincelle()}
      ${motIngenieure()}
      <div class="onglets-acces" role="tablist" aria-label="Type d'accès">
        <button type="button" role="tab" id="t-fam" aria-selected="${!ing}">Accès famille</button>
        <button type="button" role="tab" id="t-ing" aria-selected="${ing}">Accès conceptrice</button>
      </div>
      <div class="carte" role="tabpanel">
        <span class="etiquette">${ing ? 'Espace conceptrice' : 'Accès famille'}</span>
        <h1>${ing ? 'Espace conceptrice' : 'J\'ai un code'}</h1>
        <p>${ing ? 'Réservé à la conceptrice d\'Étincelle : aperçu complet de tous les pétales et vue « comme une famille ». Entrez votre code personnel.' : 'Entrez le code personnel remis à l\'atelier ou reçu à l\'inscription.'}</p>
        <form id="form-code" autocomplete="off">
          <label for="champ-code">${ing ? 'Votre code conceptrice' : 'Votre code famille'}</label>
          <input id="champ-code" type="text" inputmode="text" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="${ing ? 'XXXX-XXXX-XXXX' : 'XXXX-XXXX'}" maxlength="16">
          <p class="erreur" id="erreur-code" role="alert">${esc(message || '')}</p>
          <button class="btn plein" type="submit" id="valider-code">Entrer</button>
        </form>
        ${!ing && essaiDispo() ? `<button type="button" class="btn plein" id="essai" style="margin-top:10px">🌱 Tester gratuitement ${essaiJours() === 7 ? 'une semaine' : essaiJours() + ' jours'}</button><p class="petit" style="margin:6px 0 0">Répondez à 3 questions : je vous conseille un pétale à essayer, sans paiement ni engagement.</p>` : ''}
        ${!ing && !essaiDispo() && D.config.codeDecouverte ? '<button type="button" class="btn plein gris" id="decouverte" style="margin-top:10px">Découvrir un extrait gratuit</button>' : ''}
        ${ing ? '' : (achatActif() ? `<p class="petit">Vous n'avez pas suivi d'atelier ? <button type="button" class="lien" id="voir-offres">Obtenir un accès</button></p>` : `<p class="petit">Vous n'avez pas encore de code ? Écrivez à <a href="mailto:${esc(c.email || '')}">${esc(c.email || '')}</a>.</p>`)}
        <p class="petit liens-legaux" style="margin-top:14px">${liensLegaux()}</p>
      </div></section>`;
    $app.querySelector('#t-fam').addEventListener('click', () => ecranCode('', 'fam'));
    $app.querySelector('#t-ing').addEventListener('click', () => ecranCode('', 'ing'));
    const voir = $app.querySelector('#voir-offres'); if (voir) voir.addEventListener('click', () => ecranAchat());
    const f = $app.querySelector('#form-code'), champ = $app.querySelector('#champ-code'), err = $app.querySelector('#erreur-code'), bt = $app.querySelector('#valider-code');
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const code = champ.value.trim(); if (!code) { err.textContent = 'Saisissez votre code.'; return; }
      bt.disabled = true; bt.textContent = 'Vérification…'; err.textContent = '';
      try { await deverrouiller(code, ing); document.body.classList.remove('verrouille'); premiere = true; rendre(); }
      catch (x) { if (x.message !== 'admin' && x.message !== 'code' && x.message !== 'expire') console.error(x); err.textContent = x.message === 'expire' ? messageAcces(x) : x.message === 'admin' ? 'Ce code n\'ouvre pas l\'espace conceptrice.' : 'Ce code n\'est pas reconnu. Vérifiez-le, ou écrivez-moi.'; bt.disabled = false; bt.textContent = 'Entrer'; }
    });
    const es = $app.querySelector('#essai'); if (es) es.addEventListener('click', () => ecranEssai());
    const dec = $app.querySelector('#decouverte');
    if (dec) dec.addEventListener('click', async () => { try { await deverrouiller(D.config.codeDecouverte); document.body.classList.remove('verrouille'); premiere = true; rendre(); } catch { err.textContent = 'L\'extrait gratuit n\'est pas disponible pour le moment.'; } });
    champ.addEventListener('input', () => {
      const net = champ.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
      champ.value = net.replace(/(.{4})(?=.)/g, '$1-');
    });
    champ.focus({ preventScroll: true });
  }

  /* ---------- Accès payant ---------- */
  const achatActif = () => !!(D.config.achat && D.config.achat.actif && (D.config.achat.offres || []).length && iso(new Date()) >= (D.config.achat.ouverture || '0000-00-00'));
  /* Prix de lancement jusqu'à « finLancement » (inclus), puis prix normal et lien de paiement normal (config.json) */
  const enLancement = () => { const f = (D.config.achat || {}).finLancement; return !f || iso(new Date()) <= f; };
  const prixDe = o => (enLancement() || !o.prixNormal) ? (o.prix || '') : o.prixNormal;
  const lienDe = o => enLancement() ? (o.lien || '') : (o.lienNormal || '');   // jamais le lien de lancement après la fin du lancement
  const liensLegaux = () => `<a href="legal.html#cgv" target="_blank" rel="noopener">Conditions générales</a> · <a href="legal.html#confidentialite" target="_blank" rel="noopener">Confidentialité</a> · <a href="legal.html#mentions" target="_blank" rel="noopener">Mentions légales</a>`;
  const carteOffre = o => `<div class="offre">
          <h2>${esc(o.nom)}</h2>
          <p class="petit">${esc(o.detail || '')}</p>
          <div class="offre-prix">${esc(prixDe(o))}${enLancement() && o.prixNormal ? ` <s class="petit" style="font-weight:400">${esc(o.prixNormal)}</s>` : ''}</div>
          <button type="button" class="btn plein payer" data-id="${esc(o.id)}" data-sol="${o.solidaire ? '1' : ''}" disabled>Choisir cet accès</button>
        </div>`;
  function htmlAchat(retour) {
    const offres = D.config.achat.offres || [];
    return `<section class="vue achat">
      <button type="button" class="retour lien" id="achat-retour">← ${retour === 'code' ? 'Retour' : 'La fleur'}</button>
      <div class="carte">
        <span class="etiquette">Obtenir un accès</span>
        <h1>Ouvrir Étincelle chez moi</h1>
        <p>Étincelle est <b>gratuite pour les familles accompagnées lors d'un atelier BRILLE</b> : leur code est remis à l'atelier. Si vous n'avez pas suivi d'atelier, vous pouvez acheter un accès.</p>
        <div class="consent">
          <label class="coche"><input type="checkbox" id="ok-cgv"> J'ai lu et j'accepte les conditions générales et la politique de confidentialité.</label>
          <p class="petit" style="margin:8px 0 0">Au moment du paiement, vous choisissez : recevoir votre code tout de suite (vous renoncez alors à votre droit de rétractation de 14 jours) ou attendre 14 jours avant de le recevoir.</p>
        </div>
        ${enLancement() && (D.config.achat || {}).finLancement ? `<p class="petit"><b>Prix de lancement jusqu'au ${esc(dateLongue(D.config.achat.finLancement))}</b>, puis prix normal.</p>` : ''}
        <div class="offres">${offres.filter(o => !o.solidaire).map(carteOffre).join('')}</div>
        ${offres.some(o => o.solidaire) ? `<h2 style="margin-top:22px">Tarif solidaire</h2>
        <p class="petit">Un geste de solidarité, pas une promotion : la moitié du prix pour les familles dont le budget est serré (RSA, ASS, aides CAF…), sur simple déclaration, sans justificatif. Si vous pouvez payer le tarif standard, merci de le choisir : il permet de maintenir ce geste pour d'autres familles. Un accès par foyer.</p>
        <label class="coche"><input type="checkbox" class="decl-solidaire"> Je déclare sur l'honneur que le tarif standard représente une difficulté financière pour mon foyer.</label>
        <div class="offres">${offres.filter(o => o.solidaire).map(carteOffre).join('')}</div>` : ''}
        <p class="ok" id="achat-info" role="status"></p>
        <p class="petit">Votre code vous est envoyé par e-mail après le paiement. Un seul tarif solidaire par foyer.</p>
        <p class="petit liens-legaux">${liensLegaux()}</p>
      </div></section>`;
  }
  function lierAchat(retour) {
    const cgv = $app.querySelector('#ok-cgv'), decl = $app.querySelector('.decl-solidaire'), info = $app.querySelector('#achat-info');
    const maj = () => $app.querySelectorAll('.payer').forEach(b => { b.disabled = !(cgv.checked && (!b.dataset.sol || (decl && decl.checked))); });
    $app.querySelectorAll('.achat input[type=checkbox]').forEach(x => x.addEventListener('change', maj)); maj();
    $app.querySelector('#achat-retour').addEventListener('click', () => { if (retour === 'code') ecranCode(); else location.hash = '#/'; });
    $app.querySelectorAll('.payer').forEach(b => b.addEventListener('click', () => {
      const o = (D.config.achat.offres || []).find(x => x.id === b.dataset.id); if (!o) return;
      const c = D.config.contact || {};
      const lien = lienDe(o);
      if (lien) { window.open(lien, '_blank', 'noopener'); info.textContent = 'Le paiement s\'ouvre dans un nouvel onglet. Votre code vous sera envoyé par e-mail.'; }
      else {
        const corps = `Bonjour, je souhaite l'accès « ${o.nom} » (${prixDe(o)}). J'ai lu les conditions générales. Je choisis (rayer la mention inutile) : l'accès immédiat, en renonçant à mon droit de rétractation / d'attendre 14 jours avant de recevoir mon code.`;
        location.href = `mailto:${c.email || ''}?subject=${encodeURIComponent('Étincelle : ' + o.nom)}&body=${encodeURIComponent(corps)}`;
        info.textContent = 'Votre message est prêt : envoyez-le, je vous réponds avec les moyens de paiement.';
      }
    }));
  }
  function ecranAchat() { document.body.classList.add('verrouille'); $app.innerHTML = htmlAchat('code'); lierAchat('code'); window.scrollTo(0, 0); }

  const petale = id => D.petales.find(p => p.id === id);

  /* ---------- Visages de l'échelle ---------- */
  const VISAGES = [
    { c: '#f4a3a3', b: 'M12 29 Q20 21 28 29', t: 'Pas du tout' },
    { c: '#fdd5a5', b: 'M13 28 Q20 24 27 28', t: 'Un peu' },
    { c: '#fbe88a', b: 'M13 27 L27 27', t: 'Moyen' },
    { c: '#cbe1b6', b: 'M12 25 Q20 32 28 25', t: 'Plutôt oui' },
    { c: '#a9d98a', b: 'M11 24 Q20 36 29 24', t: 'Tout à fait' }
  ];
  const visage = i => `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="${VISAGES[i].c}" stroke="#000" stroke-width="1.8"/><circle cx="14" cy="16" r="1.9" fill="#000"/><circle cx="26" cy="16" r="1.9" fill="#000"/><path d="${VISAGES[i].b}" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round"/></svg>`;

  /* ---------- Fleur interactive (les vraies formes de la fleur QVE, tracées depuis l'image d'origine) ---------- */
  function fleurSVG() {
    const parts = D.petales.map(p => {
      const f = D.formes[p.id]; if (!f) return '';
      const b = p.ouvert ? bilanFamille(p.id) : null;
      const s = b ? 0.9 + 0.03 * b.s : 0.97;
      const titre = p.titre;
      const lab = p.ouvert ? `${titre}${b ? `, dernier bilan ${b.s} sur 5` : ', pas encore de bilan'}` : `${titre}, se découvre en atelier`;
      const t = f.trou, ic = f.icone;
      return `<a href="#/petale/${p.id}" class="petale${p.ouvert ? '' : ' ferme'}" aria-label="${esc(lab)}">
        <g class="forme" transform="translate(${f.cx} ${f.cy}) scale(${s}) translate(${-f.cx} ${-f.cy})">
          <path d="${f.d}" fill="${p.couleur}"/>
          <image href="fl-${p.id}.png" x="${ic.x}" y="${ic.y}" width="${ic.w}" height="${ic.h}"${ic.rot ? ` transform="rotate(${ic.rot} ${ic.x + ic.w / 2} ${ic.y + ic.h / 2})"` : ''} style="pointer-events:none"/>
          <circle cx="${t.x}" cy="${t.y}" r="${t.r}" fill="#fff"/>
          ${!p.ouvert ? `<g transform="translate(${t.x} ${t.y}) scale(1.15)" style="pointer-events:none"><rect x="-9" y="-3" width="18" height="14" rx="3.5" fill="#8d8795"/><path d="M-5.2 -3 v-4.2 a5.2 5.2 0 0 1 10.4 0 v4.2" fill="none" stroke="#8d8795" stroke-width="3" stroke-linecap="round"/></g>` : b ? `<text x="${t.x}" y="${t.y}" text-anchor="middle" dominant-baseline="central" font-family="Quicksand, sans-serif" font-weight="600" font-size="46" fill="#000" style="pointer-events:none">${b.s}</text>` : ''}
        </g>
      </a>`;
    }).join('');
    return `<svg viewBox="30 238 1380 1392" role="group" aria-label="La fleur de la famille : sept pétales à explorer">
      ${parts}
      <image href="centre.png" x="546" y="734" width="352" height="352" style="pointer-events:none"/>
      <circle class="fleur-centre" cx="722" cy="910" r="176" fill="transparent" role="button" tabindex="0" aria-label="Nos niveaux et nos badges" style="cursor:pointer"><title>Nos niveaux et nos badges</title></circle>
    </svg>`;
  }

  const etincelleDeco = '<svg class="etincelle-deco" viewBox="0 0 80 80" aria-hidden="true"><path d="M40 4l7 24 24 7-24 7-7 24-7-24-24-7 24-7z" fill="#fff" stroke="#000" stroke-width="2.5" stroke-linejoin="round"/><path d="M64 50l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" fill="#cbe1b6" stroke="#000" stroke-width="2" stroke-linejoin="round"/></svg>';

  const etoileDeco = (c, pos) => `<svg class="av-etoile av-${pos}" viewBox="0 0 80 80" aria-hidden="true"><path d="M40 4l7 24 24 7-24 7-7 24-7-24-24-7 24-7z" fill="${c}" stroke="#2E2A2A" stroke-width="3" stroke-linejoin="round"/></svg>`;
  const heroEtincelle = () => `<div class="hero-accueil">
        <img class="logo-etincelle" src="logo-etincelle.png" alt="" width="320" height="320">
        <span class="etiquette">La suite des ateliers</span>
        <h1>Étincelle</h1>
        <p>${esc(D.config.messageAccueil)}</p>
        ${essaiDispo() ? `<p class="hero-essai">Pas encore venus en atelier ? <b>Testez gratuitement un pétale pendant ${essaiJours()} jours</b>, en famille.</p>` : ''}
      </div>`;
  const motIngenieure = () => `<figure class="mot">
      <figcaption>Le mot de la fondatrice</figcaption>
      <blockquote>Défendre l'épanouissement et l'harmonie familiale : redonner sa place au lien, à l'écoute et au bien-être de l'enfant, pour mieux vivre le quotidien.</blockquote>
      <p class="signature"><b>Rindra Tsiory</b><span>Fondatrice de BRILLE</span></p>
    </figure>`;

  /* ---------- Notre famille (page d'accueil) ---------- */
  function carteFamille(forcerOuvert) {
    const f = famille(), vide = !f.parents.trim() && !f.enfants.length;
    const optAge = sel => AGES.map(([k, t]) => `<option value="${k}"${sel === k ? ' selected' : ''}>${t}</option>`).join('');
    const puces = f.enfants.map((e, i) => { const cur = ageValide(f.ages && f.ages[i]) ? f.ages[i] : ageFamille(); const ouv = ageOuvert === i; return `<li style="--c:${BANDC[cur]};background:color-mix(in srgb,var(--c) 45%,#fff)"><span class="nom-enf">${esc(e)}</span>${ouv ? '' : `<button type="button" class="age-cur" data-i="${i}" style="--c:${BANDC[cur]}" aria-label="${esc(e)} : ${esc(AGES.find(a => a[0] === cur)[1])}. Changer la tranche d'âge" title="Changer la tranche d'âge"><img src="age-${ICO_AGE[cur]}.svg" alt="" width="40" height="40"></button>`}<button type="button" class="x" data-i="${i}" aria-label="Retirer ${esc(e)}">✕</button>${ouv ? pickerAge(cur) : ''}<select class="age-enf sr" tabindex="-1" aria-hidden="true" data-i="${i}" aria-label="Âge de ${esc(e)}">${optAge(cur)}</select></li>`; }).join('');
    return `<details class="carte famille" id="carte-famille"${vide || familleOuverte || forcerOuvert ? ' open' : ''}>
      <summary>👨‍👩‍👧‍👦 ${esc(nomDeFamille() || 'Notre famille')}</summary>
      <p class="fam-accroche">Chaque enfant compte : son prénom, son âge, sa place.</p>
      <ul class="puces-enfants" aria-label="Enfants de la famille">${puces}</ul>
      <label for="fam-parents" class="aide">Le nom de famille</label>
      <input type="text" id="fam-parents" maxlength="60" value="${esc(f.parents)}" placeholder="Ex. Martin" autocomplete="off">
      <div class="fam-ajout fam-ajout-nom"><input type="text" id="fam-enfant" maxlength="24" placeholder="Prénom d'un enfant" autocomplete="off"></div>
      <label for="fam-enfant" class="aide">Les enfants · jusqu'à ${MAX_ENFANTS}</label>
      <p class="fam-accroche age" id="fam-age-aide">L'âge de chacun adapte les idées « À chacun sa façon ».</p>
      <div class="fam-ajout fam-ajout-age">${pickerAge('e')}<select id="fam-enfant-age" class="sr" tabindex="-1" aria-hidden="true" aria-label="Âge de l'enfant">${optAge('e')}</select><button type="button" class="btn plein" id="fam-ajouter">Ajouter</button></div>
      <p class="ok" id="fam-ok" role="status"></p>
    </details>`;
  }
  const txtLegende = () => 'Notre fleur de famille. Touchez un pétale pour le vivre ensemble : plus il est grand, mieux la famille s\'y sent.';
  function lierFamille() {
    const zone = $app.querySelector('#carte-famille'); if (!zone) return;
    const maj = () => {
      const lg = $app.querySelector('.fleur-carte .legende'); if (lg) lg.textContent = txtLegende();
    };
    const redessiner = () => { familleOuverte = true; zone.outerHTML = carteFamille(); maj(); lierFamille(); };
    zone.querySelector('#fam-parents').addEventListener('input', e => { famille().parents = e.target.value.slice(0, 60); sauver(); });
    zone.querySelector('#fam-parents').addEventListener('change', () => { familleOuverte = true; const s = zone.querySelector('summary'); if (s) s.textContent = '👨‍👩‍👧‍👦 ' + (nomDeFamille() || 'Notre famille'); });
    const ajouter = () => {
      const champ = zone.querySelector('#fam-enfant'), nom = champ.value.trim().replace(/\s+/g, ' ').slice(0, 24);
      if (!nom) return;
      if (famille().enfants.length >= MAX_ENFANTS) { const o = $app.querySelector('#fam-ok'); if (o) o.textContent = `Vous pouvez ajouter jusqu'à ${MAX_ENFANTS} enfants.`; return; }
      alignerAges(); famille().enfants.push(nom); famille().ages.push((ageSel => ageValide(ageSel) ? ageSel : 'e')((zone.querySelector('#fam-enfant-age') || {}).value));
      const ok = sauver(); redessiner(); composer(D.petales.filter(p => p.ouvert).map(p => p.id)); rendre();
      const c = $app.querySelector('#fam-enfant'); if (c) c.focus({ preventScroll: true });
      const o = $app.querySelector('#fam-ok'); if (o) o.textContent = ok ? `${nom} est dans l'aventure !` : 'Impossible d\'enregistrer sur cet appareil.';
    };
    zone.querySelectorAll('.age-enf').forEach(sel => sel.addEventListener('change', e => {
      alignerAges(); famille().ages[Number(sel.dataset.i)] = ageValide(e.target.value) ? e.target.value : 'e'; sauver();
      composer(D.petales.filter(p => p.ouvert).map(p => p.id)); familleOuverte = true; rendre();
    }));
    zone.querySelectorAll('.age-cur').forEach(b => b.addEventListener('click', () => { ageOuvert = Number(b.dataset.i); familleOuverte = true; redessiner(); }));
    zone.querySelectorAll('.age-pick .ap').forEach(b => b.addEventListener('click', () => {
      const sel = b.closest('li, .fam-ajout').querySelector('select'); if (!sel) return;
      if (b.closest('li')) ageOuvert = -1;
      b.parentNode.querySelectorAll('.ap').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      sel.value = b.dataset.k; sel.dispatchEvent(new Event('change', { bubbles: true }));
    }));
    zone.querySelector('#fam-ajouter').addEventListener('click', ajouter);
    zone.querySelector('#fam-enfant').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ajouter(); } });
    zone.querySelectorAll('.puces-enfants .x').forEach(b => b.addEventListener('click', () => { ageOuvert = -1; alignerAges(); famille().enfants.splice(Number(b.dataset.i), 1); famille().ages.splice(Number(b.dataset.i), 1); sauver(); redessiner(); composer(D.petales.filter(p => p.ouvert).map(p => p.id)); rendre(); }));
  }

  /* ---------- Vues ---------- */
  const rappelCopie = () => {
    const S = charger();
    const aDesDonnees = Object.values(S.bilans || {}).some(l => l && l.length) || Object.keys(S.defisFaits || {}).length || Object.keys(S.parcours || {}).length;
    if (!aDesDonnees) return '';
    const age = S.copie ? Math.floor((Date.now() - new Date(S.copie + 'T12:00:00').getTime()) / 864e5) : 999;
    if (age < 30) return '';
    return `<p class="petit" style="margin:0 0 14px;padding:10px 14px;border-radius:14px;background:#fff6e8">💾 Pensez à enregistrer une copie de vos données, pour les retrouver si vous changez de téléphone. <a href="#/plus">Je le fais</a></p>`;
  };
  /* ---------- Version allégée : démarrage en 3 étapes, Aujourd'hui / Ma fleur / Plus ---------- */
  const CLE_DEPART = 'brille-etincelle-depart';
  const departFait = () => { try { return !!localStorage.getItem(CLE_DEPART); } catch { return true; } };
  const marquerDepart = () => { try { localStorage.setItem(CLE_DEPART, '1'); } catch { } };
  const departAProposer = () => !D.admin && petalesChoisissables().length > 0 && !departFait() && !(famille().enfants.length && petaleActif());
  let depart = null;
  function vueDemarrer() {
    if (!depart) {
      const f = famille(); alignerAges();
      depart = { etape: 1, petale: (charger().actif || {}).id || '', enfants: f.enfants.length ? f.enfants.map((n, i) => ({ n, a: ageValide(f.ages[i]) ? f.ages[i] : 'e', i })) : [{ n: '', a: '', i: -1 }] };
    }
    const E = depart, pts = `<div class="dp-points" aria-label="Étape ${E.etape} sur 3">${[1, 2, 3].map(k => `<i${k === E.etape ? ' class="on"' : ''}></i>`).join('')}</div>`;
    let corps;
    if (E.etape === 1) corps = `<h1>Combien d'enfants avez-vous&nbsp;?</h1>
      <div class="stepper dp-nb"><button type="button" data-dp="moins" aria-label="Un enfant de moins">−</button><output>${E.enfants.length}</output><button type="button" data-dp="plus" aria-label="Un enfant de plus">+</button></div>
      ${E.enfants.map((e, k) => `<div class="carte dp-enfant"><input type="text" data-nom="${k}" maxlength="24" value="${esc(e.n)}" placeholder="Son prénom" aria-label="Prénom de l'enfant ${k + 1}" autocomplete="off">
        <div class="dp-ages" role="group" aria-label="Son âge">${AGES.map(([c, t]) => `<button type="button" data-age="${c}" data-k="${k}" aria-pressed="${e.a === c}">${icoAge(c, 34)}<span><b>${t.split(' · ')[0].replace('Les ', '')}</b><small>${t.split(' · ')[1]}</small></span></button>`).join('')}</div></div>`).join('')}
      <details class="dp-pourquoi"><summary>Pourquoi ces lumières ?</summary>${htmlLumieres()}</details>
      <p class="dp-err" role="alert"></p>
      <button type="button" class="btn plein" data-dp="suite">Continuer</button>`;
    else if (E.etape === 2) corps = `<h1>Quel pétale vous parle en ce moment&nbsp;?</h1>
      <p class="dp-sous">Vous pourrez en changer quand vous voulez.</p>
      <div class="choix-grille dp-petales">${boutonsPetales(E.petale)}</div>
      <p class="dp-err" role="alert"></p>
      <button type="button" class="btn plein" data-dp="suite">Continuer</button><button type="button" class="dp-lien" data-dp="retour">Retour</button>`;
    else corps = `<div class="dp-fin" aria-hidden="true">✨</div><h1>C'est parti !</h1>
      <p class="dp-sous">Chaque jour, un petit geste à vivre en famille, chacun à sa façon. Et une fois par semaine, votre bilan.</p>
      <p class="dp-sous">Un jour oublié ? Ce n'est pas grave.</p>
      <button type="button" class="btn plein" data-dp="fin">Voir mon geste du jour</button><button type="button" class="dp-lien" data-dp="retour">Retour</button>`;
    return `<section class="vue dp">${pts}${corps}${E.etape < 3 ? '<button type="button" class="dp-lien" data-dp="tard">Plus tard</button>' : ''}</section>`;
  }
  function lierDemarrer() {
    const E = depart, err = t => { const e = $app.querySelector('.dp-err'); if (e) e.textContent = t; };
    const redessiner = () => { const y = window.scrollY; $app.innerHTML = vueDemarrer(); lierDemarrer(); window.scrollTo(0, y); };
    const sortir = () => { marquerDepart(); depart = null; if (location.hash === '#/demarrer') { history.replaceState(null, '', location.pathname + location.search + '#/'); } premiere = false; rendre(); };
    $app.querySelectorAll('[data-nom]').forEach(c => c.addEventListener('input', () => { E.enfants[+c.dataset.nom].n = c.value; }));
    $app.querySelectorAll('[data-age]').forEach(b => b.addEventListener('click', () => {
      E.enfants[+b.dataset.k].a = b.dataset.age;
      b.parentNode.querySelectorAll('[data-age]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); err('');
    }));
    $app.querySelectorAll('.dp-petales .choix-p').forEach(b => b.addEventListener('click', () => { E.petale = b.dataset.petale; redessiner(); }));
    $app.querySelectorAll('[data-dp]').forEach(b => b.addEventListener('click', () => {
      const x = b.dataset.dp;
      if (x === 'tard') return sortir();
      if (x === 'retour') { E.etape--; return redessiner(); }
      if (x === 'plus') { if (E.enfants.length < MAX_ENFANTS) E.enfants.push({ n: '', a: '', i: -1 }); return redessiner(); }
      if (x === 'moins') {
        if (E.enfants.length < 2) return;
        const d = E.enfants[E.enfants.length - 1];
        if (d.n.trim() && !confirm('Retirer ' + d.n.trim() + ' de la famille ?')) return;
        E.enfants.pop(); return redessiner();
      }
      if (x === 'suite') {
        if (E.etape === 1) {
          if (E.enfants.some(e => !e.n.trim())) return err('Indiquez le prénom de chaque enfant.');
          if (E.enfants.some(e => !e.a)) return err('Touchez la lumière qui correspond à l\'âge de chaque enfant.');
        } else if (!E.petale) return err('Touchez le pétale qui vous parle.');
        E.etape++; $app.innerHTML = vueDemarrer(); lierDemarrer(); window.scrollTo(0, 0); return;
      }
      if (x === 'fin') {
        const S = charger(), f = famille();
        f.enfants = E.enfants.map(e => e.n.trim().replace(/\s+/g, ' ').slice(0, 24));
        f.ages = E.enfants.map(e => e.a);
        if (E.petale && !(S.actif && S.actif.id === E.petale)) choisirPetale(E.petale);
        sauver(); composer(D.petales.filter(p => p.ouvert).map(p => p.id));
        return sortir();
      }
    }));
  }
  function htmlLumieres() {
    const T = { t: 'Une lumière toute petite et fragile. Je m\'approche pour la voir.', p: 'Une lumière qui grandit mais qui a besoin d\'être tenue. On la porte ensemble.', e: 'Une lumière qui part explorer. Elle avance devant, et se retourne pour vérifier que je suis là.', a: 'Une lumière qui brille loin et trouve sa propre direction. Je reste le port où revenir.' };
    return `<div class="lumieres"><p>Chaque enfant porte une lumière. Elle ne brille pas de la même façon à chaque âge, et ma place de parent change avec elle.</p>
      ${AGES.map(([k, t]) => `<div class="lum">${icoAge(k, 56)}<div><b>${t.split(' · ')[0]}</b><small>${t.split(' · ')[1]}</small><p>${T[k]}</p></div></div>`).join('')}
      <p>Aucune n'est plus belle que l'autre. Ensemble, elles font briller la famille.</p>
      <p class="lum-sign">Rindra Tsiory · © BRILLE, tous droits réservés</p></div>`;
  }
  /* Mots surlignés de chaque lumière (couleur de la tranche d'âge) */
  const HLC = { t: '#faee9a', p: '#fcd3a2', e: '#b4dff0', a: '#cdc4ea' };
  const MOTS_LUM = { t: ['Une lumière toute petite et fragile'], p: ['Une lumière qui grandit'], e: ['Une lumière qui part explorer'], a: ['Une lumière qui brille loin et trouve sa direction'] };
  const surligne = (html, mots) => mots.reduce((h, m) => h.replace(esc(m), x => '<mark class="lum-hl">' + x + '</mark>'), html);
  function lierLumieres() {
    const r = $app.querySelector('.lum-rail'), pts = $app.querySelectorAll('.lum-pts i'), cs = $app.querySelectorAll('.lum-carte'); if (!r || !cs.length) return;
    r.addEventListener('scroll', () => { let k = 0, best = 1e9; cs.forEach((c, i) => { const d = Math.abs(c.offsetLeft - r.offsetLeft - r.scrollLeft); if (d < best) { best = d; k = i; } }); pts.forEach((x, i) => x.classList.toggle('on', i === k)); }, { passive: true });
  }
  const vueLumieres = () => {
    const T = { t: 'Une lumière toute petite et fragile. Je m\'approche pour la voir.', p: 'Une lumière qui grandit mais qui a besoin d\'être tenue. On la porte ensemble.', e: 'Une lumière qui part explorer, et se retourne pour vérifier que je suis là.', a: 'Une lumière qui brille loin et trouve sa direction. Je reste le port où revenir.' };
    const cartes = AGES.map(([k, t]) => `<div class="lum-carte" style="--c:${BANDC[k]};--hl:${HLC[k]}"><div class="lum-age">${esc(t.split(' · ')[1])}</div><div class="lum-corps"><div class="lum-ico">${icoAge(k, 84)}</div><b>${esc(t.split(' · ')[0])}</b>${T[k].split(/(?<=\.)\s+/).map((ph, n) => `<p class="${n ? 'lum-l2' : 'lum-l1'}">${surligne(esc(ph), MOTS_LUM[k])}</p>`).join('')}</div></div>`).join('');
    return `<section class="vue lumieres-page"><a class="retour" href="#/aide">← Comment ça marche</a>
      <h1><span class="surligne" style="--hl:var(--vert)">Pourquoi ces lumières ?</span></h1>
      <p class="lum-intro">Chaque enfant porte une lumière, qui change avec l'âge. Aucune n'est plus belle que l'autre.</p>
      <div class="lum-rail" tabindex="0" aria-label="Les quatre lumières, faites défiler vers la droite">${cartes}</div>
      <div class="lum-pts" aria-hidden="true">${AGES.map((_, i) => `<i${i === 0 ? ' class="on"' : ''}></i>`).join('')}</div>
      <p class="aide-glisse" aria-hidden="true">Faites glisser ›</p>
      <p class="lum-fin"><span class="lum-fin-fort"><b style="--k:#e0b000">Ensemble,</b> <b style="--k:#f08c2e">elles font</b> <b style="--k:#2fa6cf">briller</b> <b style="--k:#8b73c9">la famille.</b></span></p>
      <p class="lum-sign">Rindra Tsiory · © BRILLE, tous droits réservés</p>
    </section>`;
  };
  const vueFamille = () => `<section class="vue page-famille"><a class="retour" href="#/fleur">← Notre fleur</a>
      <h1><span class="surligne" style="--hl:var(--vert)">Ma famille</span></h1>${carteFamille(true)}</section>`;
  const PERIODES_AIDE = [['🌱', 'Pour commencer'], ['☀️', 'Chaque jour'], ['📅', 'Chaque semaine'], ['🏆', 'Au fil du mois']];
  const ETAPES_AIDE = [
    ['<img src="fleur-aide.png" alt="" width="110" height="112">', 'Je choisis mon pétale', '', 0],
    ['✨', 'Chaque jour, un petit défi à&nbsp;relever&nbsp;!', '', 1],
    ['🃏', '<span class="aide-nw">5 jours sur 7</span><span class="aide-br"> : </span>une carte à collectionner&nbsp;!', '', 1],
    ['📝', 'Chaque semaine,<span class="aide-br"> </span>on fait le bilan ensemble', '', 2],
    ['<img src="centre.png" alt="" width="96" height="96">', 'Chaque semaine,<span class="aide-br"> </span>on clique sur le cœur de la fleur', '', 2],
    ['🗺️', '5 cartes collectionnées,<span class="aide-br"> </span>un trésor s\'ouvre&nbsp;!', '', 3]
  ];
  function lierAide() {
    const r = $app.querySelector('.aide-rail'), pas = $app.querySelectorAll('.aide-pas'), ong = $app.querySelectorAll('.aide-ong'); if (!r || !pas.length) return;
    const premier = [0, 1, 3, 5];
    const pos = i => pas[i].offsetLeft - r.offsetLeft;
    const maj = () => {
      let k = 0, best = 1e9; pas.forEach((p, i) => { const d = Math.abs(pos(i) - r.scrollLeft); if (d < best) { best = d; k = i; } });
      const per = ETAPES_AIDE[k][3];
      ong.forEach((o, n) => { o.classList.toggle('on', n === per); o.setAttribute('aria-selected', n === per ? 'true' : 'false'); o.querySelectorAll('.aide-pt').forEach((d, j) => d.classList.toggle('f', n === per && premier[n] + j === k)); });
    };
    r.style.position = 'relative';
    r.addEventListener('scroll', maj, { passive: true });
    ong.forEach((o, n) => o.addEventListener('click', () => r.scrollTo({ left: pos(premier[n]), behavior: 'smooth' })));
    maj();
  }
  function vueAide() {
    const frise = ETAPES_AIDE.map((e, i) => `<div class="aide-pas p${e[3]}"><svg class="aide-cadre" aria-hidden="true"><rect/></svg><div class="aide-bande"><span>${PERIODES_AIDE[e[3]][0]} ${PERIODES_AIDE[e[3]][1]}</span><span>${i + 1}/${ETAPES_AIDE.length}</span></div><div class="aide-carte"><div class="aide-visuel" aria-hidden="true">${e[0]}</div><b class="aide-t${i}">${e[1]}</b></div></div>`).join('');
    return `<section class="vue aide-page">
      <a class="retour" href="#/fleur">← Notre fleur</a>
      <h1><span class="surligne" style="--hl:var(--vert)">Comment ça marche</span></h1>
      <div class="aide-onglets" role="tablist">${PERIODES_AIDE.map((p, n) => { const k = ETAPES_AIDE.filter(e => e[3] === n).length; return `<button type="button" role="tab" class="aide-ong${n === 0 ? ' on' : ''}" aria-selected="${n === 0}"><span>${p[0]} ${p[1].replace('Pour commencer', 'Début').replace('Chaque jour', 'Jour').replace('Chaque semaine', 'Semaine').replace('Au fil du mois', 'Mois')}</span><span class="aide-pts2" aria-hidden="true">${k > 1 ? Array.from({ length: k }, () => '<i class="aide-pt"></i>').join('') : ''}</span></button>`; }).join('')}</div>
      <div class="aide-rail" tabindex="0" aria-label="Les étapes, faites défiler vers la droite">${frise}</div>
      <p class="aide-glisse" aria-hidden="true">Faites glisser ›</p>
      <details class="aide-bon"><summary>💡 Bon à savoir</summary><p>• Un jour oublié ? Rien n'est perdu : on le rattrape depuis « Ma semaine ».</p><a class="btn discret petit-btn aide-prive" href="#/plus/donnees">🔒 Mes données et ma vie privée</a></details>
      ${dejaInstallee() ? '' : `<details class="carte"><summary>Installer Étincelle sur mon téléphone</summary>
        <p>Pour la retrouver comme une application, sans passer par un magasin d'applications :</p>
        <button class="btn plein" id="btn-install" type="button" ${invitationInstall ? '' : 'hidden'}>Installer Étincelle</button>
        <p class="petit"><b>iPhone</b> (Safari) : touchez le bouton Partager, puis « Sur l'écran d'accueil ».<br><b>Android</b> (Chrome) : touchez le menu ⋮, puis « Installer l'application » ou « Ajouter à l'écran d'accueil ».</p>
        <p class="petit">Si l'application vous redemande votre code après l'installation, saisissez-le simplement une fois de plus.</p>
      </details>`}

      <div class="plus-liens" style="margin-top:12px">${rangLien('#/lumieres', '💡', 'Pourquoi ces lumières ?', 'Lucioles, lanternes, éclaireurs, phares')}</div>
    </section>`;
  }
  const rangLien = (href, ico, t, s, cls) => `<a class="rang-lien${cls ? ' ' + cls : ''}" href="${href}"><i aria-hidden="true">${ico}</i><span><b>${t}</b>${s ? `<small>${s}</small>` : ''}</span><em aria-hidden="true">›</em></a>`;
  const MOTS_PARENT = {
    emotions: "Vos émotions comptent aussi : la joie, la fatigue, même l'agacement ! Les accueillir avec douceur, c'est le plus beau cadeau pour votre enfant. En vous regardant faire, il apprend à apprivoiser les siennes.",
    apprentissages: "Votre regard donne des ailes ! Chaque effort, chaque question, chaque petit progrès mérite un sourire. C'est la joie de découvrir qui donne envie d'apprendre.",
    liens: "Un fou rire, un câlin, quelques minutes rien qu'à deux : ce sont ces petits moments qui tissent les plus beaux liens. Des mots doux, une vraie écoute, et votre enfant sent combien il compte.",
    droits: "Un cadre joyeux, c'est possible ! Des règles claires, dites avec le sourire, et une vraie place pour la parole de votre enfant : il se sent en sécurité et il grandit en confiance.",
    equilibre: "Prendre soin de vous, c'est aussi prendre soin de votre enfant ! Une pause, un bon sommeil, un moment qui vous fait du bien : votre énergie est contagieuse, et vos sourires aussi.",
    briller: "Vous avez de vraies forces, et de belles réussites, même petites ! Prenez le temps de les fêter : cette confiance rayonne, et votre enfant la reçoit comme un cadeau.",
    organisation: "Quelques repères simples, et la vie à la maison devient plus légère ! Chacun trouve sa place, votre enfant gagne en autonomie, et vous n'avez plus à tout porter seul. Place à la bonne humeur !"
  };
  function motParentHtml(t) {
    const m = String(t).match(/^(.+?[!?.])\s+([\s\S]+)$/);
    if (!m) return `<p class="mp-accroche">${esc(t)}</p>`;
    const reste = m[2].split(/(?<=[!?.])\s+/).map((x, i) => `<p class="mp-ligne"><i>${['🌱', '✨', '🌈', '💫'][i % 4]}</i><span>${esc(x)}</span></p>`).join('');
    return `<p class="mp-accroche">${esc(m[1])}</p>${reste}`;
  }
  const titreBilan = () => { const n = nomDeFamille(); return n ? 'Bilan de la famille ' + esc(n.replace(/^Famille /, '')) : 'Notre bilan'; };
  function vueMaFleur() {
    const A = petaleActif();
    const lignes = D.petales.map(p => `<li><a class="ligne-petale${p.ouvert ? '' : ' ferme'}" href="#/petale/${p.id}" style="background:${p.couleur}">
        <span class="pastille"><img src="p-${p.id}.png" alt="" width="42" height="42"></span>
        <span class="txt"><strong>${esc(p.titre)}</strong><small>${esc(p.ouvert ? p.sousTitre : '🔒 Se découvre en atelier')}</small></span>
      </a></li>`).join('');
    const choix = petalesChoisissables();
    const cour = (A && A.p.parcours) ? A.p : D.petales.find(p => p.ouvert && p.parcours);
    return `<section class="vue ma-fleur">
      <h1><span class="surligne" style="--hl:var(--vert)">Notre fleur</span></h1>
      <div class="fleur-carte"><div class="fleur-bloc">${fleurSVG()}</div></div>
      ${choix.length ? '<p class="petit fleur-aide" style="text-align:center;margin:-4px 0 14px">Touchez un pétale pour le découvrir ou le choisir 🌸</p>' : ''}
      ${choix.length && !A ? `<details class="carte choix-petale" open><summary><span>Choisir notre pétale</span></summary><div class="choix-grille">${boutonsPetales(A ? A.p.id : '')}</div></details>` : ''}
      <details class="carte sept-petales"><summary><i aria-hidden="true">🌸</i><b>Les sept pétales</b><em aria-hidden="true">›</em></summary><ul class="liste-petales">${lignes}</ul></details>
      ${rangLien('#/aide', '💬', 'Comment ça marche', 'Les étapes, simplement', 'aide-lien')}
      ${rangLien('#/famille', '👨‍👩‍👧', 'Ma famille', 'Les prénoms et les âges', 'aide-lien')}
    </section>`;
  }
  function lierMaFleur() {
    $app.querySelectorAll('.choix-p').forEach(b => b.addEventListener('click', () => {
      const S = charger(), id = b.dataset.petale;
      if (!(S.actif && S.actif.id === id)) choisirPetale(id);
      location.hash = '#/';
    }));
  }

  function vueAccueil() {
    const defi = defiCourant();
    const lignes = D.petales.map(p => {
      const b = p.ouvert ? bilanFamille(p.id) : null;
      const titre = p.titre, ss = p.ouvert ? p.sousTitre : '🔒 Se découvre en atelier';
      return `<li><a class="ligne-petale${p.ouvert ? '' : ' ferme'}" href="#/petale/${p.id}" style="background:${p.couleur}">
        <span class="pastille"><img src="p-${p.id}.png" alt="" width="42" height="42"></span>
        <span class="txt"><strong>${esc(titre)}</strong><small>${esc(ss)}</small></span>
        ${b ? `<span class="score" aria-label="Dernier bilan ${b.s} sur 5">${b.s}</span>` : ''}
      </a></li>`;
    }).join('');
    const pDefi = defi ? petale(defi.petale) : null;
    return `<section class="vue">
      <aside class="aventure-banniere" aria-label="Bienvenue">
        ${etoileDeco('#f49f4c', 'g')}${etoileDeco('#a8dbeb', 'd')}
        <h2 class="av-titre"><span class="av-brille av-bienvenue" aria-label="Bienvenue">${[...'Bienvenue'].map((l, i) => `<b aria-hidden="true" style="--c:${['#f49f4c', '#a4c2e7', '#f5abaf', '#cbe1b6', '#b8aed7', '#a8dbeb'][i % 6]};--i:${i}">${l}</b>`).join('')}</span></h2>
        <div class="av-bas av-bas-col">
          <img class="av-logo" src="logo-etincelle.png" alt="" width="320" height="320">
          <p class="av-lien">Le lien d'abord,<br>l'épanouissement ensuite.</p>
        </div>
      </aside>
      ${rappelCopie()}

      <div class="grille">
      <div class="col-gauche">
      ${carteFamille()}
      <div class="fleur-carte">
        <div class="fleur-bloc">${fleurSVG()}</div>
        <p class="legende">${txtLegende()}</p>
        <p class="legende ensemble">🌸 Une seule fleur pour toute la famille : parents et enfants la font grandir ensemble, c'est comme ça que le lien se crée.</p>
      </div>
      </div>

      <div class="col-droite">

      <h2 class="titre-section"><span class="surligne" style="--hl:var(--vert)">Les sept pétales</span></h2>
      <ul class="liste-petales">${lignes}</ul>
      <p class="petit">Les pétales en couleur sont ceux que vous avez vécus en atelier. Les autres s'ouvrent au fil des ateliers : chez BRILLE, le lien se crée d'abord ensemble, avant de se prolonger à la maison.</p>
      </div>
      </div>
    </section>`;
  }
  function lierAccueil() {
    lierFamille();
  }

  const nomEnfant = (i, k) => famille().enfants[i] || (k === 1 ? 'Mon enfant' : 'Enfant ' + (i + 1));
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('#bilan [data-go]'); if (!b) return;
    const n = b.getAttribute('data-go'), bil = b.closest('#bilan');
    bil.querySelectorAll('.bil-etape').forEach(x => { x.hidden = x.getAttribute('data-e') !== n; });
    bil.querySelectorAll('.bil-pill').forEach(x => x.classList.toggle('on', x.getAttribute('data-go') === n));
    const t = bil.querySelector('.bil-pas'); if (t && t.scrollIntoView) t.scrollIntoView({ block: 'nearest' });
  });
  const MOTS_BILAN = ['présent·e', 'calme', 'accueilli mes émotions', 'émotions de parent', 'voix douce', 'présence complète', 'sans écran', 'laissé mon enfant explorer', 'curiosité', 'sans mettre la pression', 'sans chercher à ce qu\'il réussisse', 'écouter et de parler', 'écoutant', 'cadre clair', 'cadre simple', 'forces', 'réussites', 'fêté', 'repères du quotidien', 'organisation familiale', 'autonomie', 'sans le sermonner', 'échanger', 'sans m\'énerver ni le juger', 'soin de mon énergie', 'énergie', 'projets',
    'rassuré par nos repères', 'apaisé', 'regard', 'petit exploit', 'sûr de ce qui venait après', 'bien dormi', 'jouer dehors', 'choses nouvelles', 'mettre des mots', 'dire ce que je ressentais', 'écouté·e', 'fier·ère', 'm\'organiser', 'règles de la maison', 'mon avis a compté', 'aidé·e à me calmer', 'joué avec moi', 'envie d\'apprendre', 'ce que j\'apprends', 'ce que j\'avais le droit', 'bien dans mon corps', 'plutôt bien', 'ce qu\'on allait faire', 'aidé à ranger', 'exploré, touché, répété', 'quelque chose de nouveau'];
  function phraseBilan(t) {
    t = String(t || '');
    const choix = [];
    for (const m of MOTS_BILAN) {
      if (choix.length >= 3) break;
      const d = t.indexOf(m); if (d < 0) continue;
      if (choix.some(c => d < c.f && d + m.length > c.d)) continue;
      choix.push({ d, f: d + m.length });
    }
    choix.sort((a, b) => a.d - b.d);
    let out = '', pos = 0;
    for (const c of choix) { out += esc(t.slice(pos, c.d)) + '<mark class="bq-mot">' + esc(t.slice(c.d, c.f)) + '</mark>'; pos = c.f; }
    out += esc(t.slice(pos));
    return `<div class="bq"><p class="bq-c">${out}</p></div>`;
  }
  function bilanBloc(qui, p, actuel) {
    const parent = qui === 'parent', k0 = Math.min(MAX_ENFANTS, (actuel && actuel.k) || Math.max(1, famille().enfants.length));
    const echelleDe = note => VISAGES.map((v, k) => [v, k]).filter(([, k]) => k % 2 === 0).map(([v, k]) => `<button type="button" data-note="${k + 1}" aria-pressed="${(note ? (note <= 2 ? 1 : note === 3 ? 3 : 5) : 0) === k + 1}" aria-label="${v.t}">${visage(k)}<span>${v.t}</span></button>`).join('');
    const s2 = (actuel && actuel.s2) || 0;                 // bilan du parent 2 déjà enregistré cette semaine
    return `<div class="bloc-bilan" data-qui="${qui}">
      <span class="etiquette"${parent ? ' id="etiq-parent"' : ''}>${parent ? (s2 ? 'Nous, parents' : 'Moi, parent') : (famille().enfants.length > 1 ? 'Mes enfants' : 'Mon enfant')}</span>
      ${parent ? '' : '<p class="petit" style="margin:0 0 6px">Un visage par enfant.</p>'}
      ${phraseBilan(parent ? p.question : p.questionEnfant)}
      ${parent ? `<p class="parent-lib" id="lib-p1"${s2 ? '' : ' hidden'}><b>Parent 1</b></p>
        <div class="echelle" role="group" aria-label="Mon bilan sur 5" data-qui="parent">${echelleDe(actuel && actuel.s)}</div>
        <div id="bloc-p2"${s2 ? '' : ' hidden'}><p class="parent-lib"><b>Parent 2</b></p>
          <div class="echelle" role="group" aria-label="Bilan du parent 2 sur 5" data-qui="parent2">${echelleDe(s2)}</div>
          <button type="button" class="lien" id="p2-retirer">Retirer le parent 2</button></div>
        <button type="button" class="btn discret petit-btn" id="p2-ajouter"${s2 ? ' hidden' : ''}>＋ Ajouter un second parent</button>` : '<div class="rangs" id="rangs"></div>'}
      ${parent ? '' : `<div class="nb-enfants"><label for="nb-enfants">Combien d'enfants ?</label>
        <div class="stepper"><button type="button" id="nb-moins" aria-label="Un enfant de moins">−</button><input id="nb-enfants" type="number" inputmode="numeric" min="1" max="${MAX_ENFANTS}" value="${k0}"><button type="button" id="nb-plus" aria-label="Un enfant de plus">+</button></div></div>`}
    </div>`;
  }
  function graphique(id, qui, titre) {
    const recents = bilansDe(id, qui).slice(-8);
    if (!recents.length) return '';
    return `<h3 style="margin-top:6px">${titre}</h3><div class="histo-wrap"><div class="historique" aria-label="${titre}">${recents.map(b => `<div class="barre" style="height:${scoreDe(b) * 17}px" title="${dateCourte(b.d)} : ${scoreDe(b)}/5"><span>${dateCourte(b.d)}</span></div>`).join('')}</div></div>`;
  }

  /* Évolution : une courbe par personne (parent, puis chaque enfant), avec les visages choisis */
  function courbesEvolution(id) {
    const P = bilansDe(id, 'parent'), E = bilansDe(id, 'enfant');
    const ws = [...new Set([...P, ...E].map(b => b.w))].sort().slice(-8);
    if (!ws.length) return '';
    const bw = (l, w) => l.find(b => b.w === w) || null;
    const dates = ws.map(w => { const b = bw(P, w) || bw(E, w); return b && b.d ? dateCourte(b.d) : ''; });
    const lignes = [];
    const p1 = ws.map(w => (bw(P, w) || {}).s || 0), p2 = ws.map(w => (bw(P, w) || {}).s2 || 0);
    const deuxParents = p2.some(x => x);
    if (p1.some(x => x)) lignes.push([deuxParents ? 'Parent 1' : 'Moi, parent', p1]);
    if (deuxParents) lignes.push(['Parent 2', p2]);
    const kmax = Math.max(0, ...E.map(b => b.k || (b.v || []).length));
    for (let i = 0; i < kmax; i++) { const v = ws.map(w => { const b = bw(E, w); return (b && b.v && b.v[i]) || 0; }); if (v.some(x => x)) lignes.push([nomEnfant(i, kmax), v]); }
    if (!lignes.length) return '';
    const W = 300, H = 74, n = ws.length, X = k => n === 1 ? W / 2 : 20 + k * (W - 40) / (n - 1), Y = v => H - 14 - (v - 1) * (H - 30) / 4;
    const blocs = lignes.map(([nom, v]) => {
      const segs = []; let cur = []; v.forEach((x, k) => { if (x) cur.push(X(k) + ',' + Y(x)); else { if (cur.length) segs.push(cur); cur = []; } }); if (cur.length) segs.push(cur);
      const traits = segs.filter(sg => sg.length > 1).map(sg => `<polyline points="${sg.join(' ')}" fill="none" stroke="var(--puce, #9fc07f)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
      const fa = v.map((x, k) => x ? visage(x - 1).replace('<svg ', `<svg x="${X(k) - 13}" y="${Y(x) - 13}" width="26" height="26" `) : '').join('');
      return `<div class="evo-l"><b>${esc(nom)}</b><svg viewBox="0 0 ${W} ${H + 14}" role="img" aria-label="Évolution de ${esc(nom)}">${traits}${fa}${dates.map((d, k) => `<text x="${X(k)}" y="${H + 8}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#8a8590">${d}</text>`).join('')}</svg></div>`;
    }).join('');
    return `<h3 style="margin-top:14px">Notre évolution</h3><div class="evo">${blocs}</div>`;
  }

  function vuePetaleFerme(p) {
    const c = D.config.contact || {};
    return `<section class="vue" style="--puce:${p.couleur}">
      <a class="retour" href="#/">← La fleur</a>
      <div class="hero-petale" style="--puce:${p.couleur}">
        <div class="icone"><img src="p-${p.id}.png" alt=""></div>
        <h1>${esc(p.titre)}</h1>
        <p class="ss">${esc(p.sousTitre)}</p>
      </div>
      <div class="carte">
        <span class="etiquette">🔒 À découvrir en atelier</span>
        <h2>Ce pétale se vit d'abord ensemble</h2>
        <p>Chez BRILLE, le lien passe avant tout. Ce pétale se découvre en atelier, avec d'autres parents et avec votre enfant : c'est là qu'il prend tout son sens. Étincelle vous aidera ensuite à le prolonger à la maison.</p>
        <p>Vous l'avez déjà vécu en atelier et il n'est pas encore ouvert ? Écrivez-moi, je l'ajouterai à votre accès.</p>
        <a class="btn plein" href="mailto:${esc(c.email || '')}?subject=${encodeURIComponent('Étincelle : ouvrir un pétale')}">Écrire à BRILLE</a>
        ${achatActif() ? `<p style="margin-top:18px">Vous n'avez pas suivi d'atelier ? Vous pouvez ouvrir ce pétale ou la fleur complète.</p><a class="btn discret plein" href="#/acces">Voir les accès</a>` : ''}
      </div>
    </section>`;
  }

  let secDemandee = '';
  function vuePetale(id) {
    const p = petale(id);
    if (!p) return vueIntrouvable();
    if (!p.ouvert) return vuePetaleFerme(p);
    const ouverts = D.petales.filter(x => x.ouvert);
    const i = ouverts.indexOf(p), suivant = ouverts[(i + 1) % ouverts.length];
    const sem = debutSemaine();
    const actP = bilansDe(id, 'parent').find(b => b.w === sem), actE = bilansDe(id, 'enfant').find(b => b.w === sem);
    const e = p.ensemble;
    const fait = !!charger().ensembleFaits[id];
    const notesTous = (() => { const m = new Map(); [...bilansDe(id, 'parent'), ...bilansDe(id, 'enfant')].forEach(b => { if (b.n && b.d && !m.has(b.d + '|' + b.n)) m.set(b.d + '|' + b.n, b); }); return [...m.values()].sort((a, b) => b.d.localeCompare(a.d)); })();
    const notes = notesTous.map(b => `<li><time>${dateCourte(b.d)}</time>${esc(b.n)}</li>`).join('');
    return `<section class="vue${secDemandee === 'bilan' ? ' solo-bilan' : secDemandee === 'parcours' ? ' solo-parcours' : ''}" style="--puce:${p.couleur}">
      ${secDemandee === 'bilan' ? '<a class="retour" href="#/semaine">← Aujourd\'hui</a>' : secDemandee === 'parcours' ? '<a class="retour" href="#/plus">← Plus</a>' : '<a class="retour" href="#/fleur">← Notre fleur</a>'}
      <div class="grille2"><div>
      ${(() => { const ok = petalesChoisissables().some(x => x.id === p.id), act = petaleActif() && petaleActif().p.id === p.id; return `<div class="hero-petale${ok ? ' hero-go' : ''}" style="--puce:${p.couleur}"${ok ? ` data-vivre="${esc(p.id)}" role="button" tabindex="0" aria-label="${act ? 'Voir le défi du jour' : 'Choisir ce pétale et voir ses défis'}"` : ''}>
        <div class="icone"><img src="p-${p.id}.png" alt=""></div>
        <h1>${esc(p.titre)}</h1>
        <p class="ss">${esc(p.sousTitre)}</p>
        ${ok ? `<span class="hero-lien">${act ? 'Voir le défi du jour' : 'Voir ses défis'} ›</span>` : ''}
      </div>`; })()}

      ${e && secDemandee === 'ensemble' ? `<details class="carte ensemble teinte" data-sec="ensemble"${ouv(id, 'ensemble')} style="background:${p.couleur}">
        <summary>À faire ensemble</summary>
        <h2>${esc(e.titre)}</h2>
        <div class="meta"><span>⏱ ${esc(e.duree)}</span><span>Il vous faut : ${esc(e.materiel)}</span></div>
        <ol class="etapes">${e.etapes.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
        <div class="parler"><b>Pour en parler ensuite</b><ul>${e.enParler.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
        <label class="coche"><input type="checkbox" id="fait" ${fait ? 'checked' : ''}> Nous l'avons fait ensemble</label>
      </details>` : ''}

      ${secDemandee !== 'parcours' ? '' : p.parcours ? `<details class="carte parcours parcours-c" data-sec="parcours"${secDemandee === 'parcours' ? ' open' : ouv(id, 'parcours')} style="--puce:${p.couleur}"><summary>Parcours d'un mois</summary><div id="parcours">${parcoursHtml(p)}</div></details>` : (D.essai ? `<div class="carte"><span class="etiquette">🔒 Parcours d'un mois</span><p style="margin:0">Le parcours d'un mois (4 semaines, une mission par semaine) est réservé aux familles qui ont un accès complet à ce pétale.</p></div>` : '')}


      </div><div>
      ${secDemandee !== 'bilan' ? '' : `<details class="carte" id="bilan" data-sec="bilan"${ouv(id, 'bilan')}>
        <summary>${titreBilan()}</summary>
        <div class="bil-pas" role="group" aria-label="Étapes du bilan"><button type="button" class="bil-pill on" data-go="1">1 · Les visages</button><span aria-hidden="true">›</span><button type="button" class="bil-pill" data-go="2">2 · Un mot</button><span aria-hidden="true">›</span><button type="button" class="bil-pill" data-go="3">3 · Nos mots</button></div>
        <div class="bil-etape" data-e="1">
          ${bilanBloc('parent', p, actP)}
          ${bilanBloc('enfant', p, actE)}
          <button type="button" class="btn bil-suiv" data-go="2">Suivant : un petit mot ›</button>
        </div>
        <div class="bil-etape" data-e="2" hidden>
        <label for="note" class="aide">Un mot pour nous, si vous en avez envie (facultatif, il reste sur votre appareil)</label>
        <div class="note-zone"><textarea id="note" maxlength="300" placeholder="Ce qui a aidé, ce qui a été difficile…">${esc(actP?.n || actE?.n || '')}</textarea><button type="button" id="micro" class="micro" hidden aria-pressed="false" aria-label="Dicter mon mot avec le micro" title="Dicter avec le micro">🎤</button></div>
        <button class="btn plein" id="enregistrer" type="button" style="margin-top:14px">Enregistrer notre bilan</button>
        <div class="bilan-imprimer">
          <button class="btn" id="imprimer-bilan" type="button">🖨️ Semaine</button>
          <button class="btn" id="imprimer-mois" type="button">🗓️ Mois</button>
        </div>
        <p class="bilan-imprimer-titre" style="margin:6px 0 0">Imprimer le bilan</p>
        <p class="petit" style="margin:8px 0 0">Un bilan par semaine, à garder : chaque semaine peut être différente. Imprimez-le ou enregistrez-le en PDF pour l'archiver.</p>
        <p class="ok" id="retour-ok" role="status"></p>
        ${courbesEvolution(id)}
        <button type="button" class="btn bil-suiv" data-go="3">Suivant : nos comptes rendus ›</button>
          <button type="button" class="bil-retour" data-go="1">‹ Revenir aux visages</button>
        </div>
        <div class="bil-etape" data-e="3" hidden>
          <h3 style="margin:6px 0 4px">Nos comptes rendus</h3>
          <p class="petit" style="margin:0 0 8px">${notesTous.length ? 'Tous vos mots, semaine après semaine' + (notesTous.length > 1 ? ' (' + notesTous.length + ')' : '') + '.' : 'Vos mots s\'afficheront ici, semaine après semaine.'}</p>
          ${notes ? `<ul class="liste-notes liste-notes-tous">${notes}</ul>` : ''}
          <button type="button" class="bil-retour" data-go="2">‹ Revenir au mot</button>
        </div>
      </details>`}

      <details class="carte mot-parent" data-sec="intro"${ouv(id, 'intro')} style="--puce:${esc(p.couleur)}"><summary>💌 Un mot pour vous, parent</summary><div class="mp-bulle">${motParentHtml(MOTS_PARENT[p.id] || p.intro)}</div></details>
      </div></div>
    </section>`;
  }

  /* ---------- Petites pratiques : tuiles à icône + phrase en bulle ----------
     Contenu attendu dans petales.json (fichier privé), pour chaque pétale :
       "pratiquesCourtes": [ { "i": "regles", "t": "2 règles, pas plus" }, ... ]   (3 tuiles, 2 à 4 mots chacune)
     Icônes disponibles : regles, avis, coeur, ecoute, temps, soleil, etoile, maison, sourire, idee, calendrier, souffle, main.
     Sans "pratiquesCourtes", l'ancienne liste de pratiques s'affiche comme avant. */
  const sectionsOuvertes = new Set();
  const ouv = (id, k) => sectionsOuvertes.has(id + ':' + k) ? ' open' : '';
  const ICONES = {
    regles: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17"/>',
    avis: '<path d="M4 5h16v10H12l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
    coeur: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    ecoute: '<path d="M7 9a5 5 0 0 1 10 0c0 3-2 4-3 6a3 3 0 0 1-6 0"/><path d="M12 9a1.5 1.5 0 0 1 1.5 1.5"/>',
    temps: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
    soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
    etoile: '<path d="M12 4l2.5 5 5.5.8-4 3.9.9 5.5L12 16.5 7.1 19.2 8 13.7 4 9.8 9.5 9z"/>',
    maison: '<path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/><path d="M10 19v-5h4v5"/>',
    sourire: '<circle cx="12" cy="12" r="8"/><path d="M9 10h.01M15 10h.01"/><path d="M8.5 14a4.5 4.5 0 0 0 7 0"/>',
    idee: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    calendrier: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    souffle: '<path d="M4 9h9a2.5 2.5 0 1 0-2.5-2.5"/><path d="M4 14h12a2.5 2.5 0 1 1-2.5 2.5"/>',
    main: '<path d="M8 12V6a1.5 1.5 0 0 1 3 0v5m0-2V4.5a1.5 1.5 0 0 1 3 0V11m0-4.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a5 5 0 0 1-4-2l-2-3a1.5 1.5 0 0 1 2.5-1.5L8 14"/>'
  };
  const icone = (n, px) => `<svg width="${px || 22}" height="${px || 22}" viewBox="0 0 24 24" fill="none" stroke="#1d3557" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[n] || ICONES.etoile}</svg>`;
  function blocPratiques(p) {
    const fond = 'color-mix(in srgb, var(--puce, #f49f4c) 24%, #fff)';
    const court = Array.isArray(p.pratiquesCourtes) && p.pratiquesCourtes.length;
    if (!court) return `<details class="carte" data-sec="pratiques"${ouv(p.id, 'pratiques')}><summary>Petites pratiques à essayer</summary><ul class="pratiques">${p.pratiques.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>
      <details class="carte" data-sec="phrase"${ouv(p.id, 'phrase')}><summary>Une phrase à essayer</summary><p class="phrase">${esc(p.phrase)}</p>${p.note ? `<div class="note-soutien">${esc(p.note)}</div>` : ''}</details>`;
    const tuiles = p.pratiquesCourtes.slice(0, 3).map(x => `<div style="background:${fond};border-radius:16px;padding:14px 8px;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;color:#1d3557">
        <span style="width:40px;height:40px;border-radius:50%;background:var(--puce, #f49f4c);display:flex;align-items:center;justify-content:center">${icone(x.i)}</span>
        <b style="font-size:.86rem;line-height:1.3;font-weight:500">${esc(x.t)}</b></div>`).join('');
    return `<div class="carte"><h2>À essayer</h2>
        <div style="display:grid;grid-template-columns:repeat(${Math.min(3, p.pratiquesCourtes.length)},minmax(0,1fr));gap:8px">${tuiles}</div>
        <div style="background:var(--puce, #f49f4c);border-radius:16px;padding:16px;margin-top:12px;color:#1d3557">
          <p style="margin:0;font-size:1.1rem;line-height:1.4;font-weight:500;font-style:normal">${esc(p.phrase)}</p></div>
        ${p.note ? `<div class="note-soutien" style="margin-top:12px">${esc(p.note)}</div>` : ''}</div>`;
  }

  /* ---------- Parcours d'un mois (4 semaines, suivi dans le téléphone) ---------- */
  const JOUR = 86400000;
  const parcoursDe = id => { const S = charger(); S.parcours = S.parcours || {}; return S.parcours[id] || (S.parcours[id] = { debut: '', sem: {}, garde: '', fini: '', nb: 0 }); };
  /* L'aventure BRILLE : un pétale par mois, dans cet ordre. Pour changer l'ordre, modifiez cette liste. */
  const ORDRE = ['organisation', 'emotions', 'apprentissages', 'liens', 'droits', 'equilibre', 'briller'];
  const parcoursFini = id => { const pc = (charger().parcours || {})[id]; return !!(pc && (pc.nb > 0 || pc.fini || Object.keys(pc.sem || {}).length === 4)); };
  const petalesAventure = () => ORDRE.map(i => petale(i)).filter(q => q && q.ouvert && q.parcours);   // ceux que la famille peut vivre
  function precedentAVivre(id) {                         // le pétale à terminer avant celui-ci (jamais pour l'accès conceptrice)
    return null;                                       // pas de verrou entre pétales : chaque famille choisit son ordre
  }
  const semCourante = pc => { for (let n = 1; n <= 4; n++) if (!pc.sem[n]) return n; return 4; };
  // Petit mot affiché quand une semaine du parcours est vécue (aussi lu par jeu.js)
  const MOTS_SEMAINE = ['🌱 La graine est plantée : premier pas fait ensemble.', '🌿 La tige pousse : votre fleur prend racine.', '🌷 Le bourgeon se prépare : toute la famille a trouvé son rythme.', '🌸 La fleur s\'ouvre : bravo, ce mois, vous l\'avez vécu ensemble !'];
  window.BRILLE_MOTS_SEM = MOTS_SEMAINE;
  /* Introduction courte du parcours : l'essentiel, avec les mots-clés surlignés ([[ ]]) */
  const INTRO_PC = {
    emotions: ['Un mois pour [[aider]] votre enfant à [[reconnaître]] ses émotions et à [[s\'apaiser]].', ['🗣️ Nommer', '🤗 Câliner', '🌬️ Respirer']],
    organisation: ['Un mois pour [[construire]] une organisation qui vous ressemble : [[plus d\'autonomie]] pour lui, [[moins de charge]] pour vous.'],
    apprentissages: ['Un mois pour [[nourrir]] l\'envie d\'apprendre, par la [[curiosité]], pas par la pression.'],
    liens: ['Un mois pour [[renforcer le lien]] par l\'[[écoute]] et la [[parole]].'],
    droits: ['Un mois pour poser un [[cadre clair]] qui [[rassure]] et laisse sa place à la [[parole de l\'enfant]].'],
    equilibre: ['Un mois pour prendre soin de votre [[énergie]] : [[recharger]], [[alléger]], à votre rythme.'],
    briller: ['Un mois pour [[célébrer]] vos [[forces]] et vos [[réussites]], même petites.']
  };
  const introPc = (id, texte) => {
    const c = INTRO_PC[id]; if (!c) return `<p class="pc-intro">${esc(texte)}</p>`;
    const t = esc(c[0]).replace(/\[\[(.+?)\]\]/g, '<mark class="pc-hl">$1</mark>');
    return `<p class="pc-intro">${t}</p>${c[1] ? `<div class="pc-mots">${c[1].map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}`;
  };
  function parcoursHtml(p) {
    const pr = p.parcours, pc = parcoursDe(p.id), faites = Object.keys(pc.sem).length, cur = semCourante(pc);
    const garde = pr.garde || {};
    const barre = `<div class="pc-pas-rang" role="group" aria-label="${faites} semaine(s) sur 4 vécue(s)">${[1, 2, 3, 4].map(n => { const fait = pc.sem[n], ouv = n === 1 || !!pc.sem[n - 1]; return `<button type="button" class="pc-pas${fait ? ' fait' : ''}${n === cur ? ' sel' : ''}${ouv ? '' : ' verrou'}" data-n="${n}" ${ouv ? '' : 'disabled'} aria-label="Semaine ${n}"><i>${fait ? '✓' : ouv ? n : '🔒'}</i><small>Sem. ${n}</small></button>`; }).join('')}</div>`;
    const entete = `<span class="etiquette">Parcours d'un mois</span><h2>${esc(pr.titre)}</h2>${introPc(p.id, pr.intro)}`;
    const aventure = petalesAventure(), rang = aventure.findIndex(q => q.id === p.id) + 1, nbf = aventure.filter(q => parcoursFini(q.id)).length;
    const cadre = '';
    if (!pc.debut) {
      const avant = precedentAVivre(p.id);
      if (avant) return `${entete}${cadre}<div class="pc-verrou-petale"><span class="pc-num" aria-hidden="true">🔒</span><p>Ce parcours s'ouvre quand vous aurez terminé le mois précédent de votre aventure : <b>« ${esc(avant.parcours.titre)} »</b> (pétale « ${esc(avant.titre)} »).</p></div><a class="btn plein" href="#/petale/${esc(avant.id)}">Aller au mois en cours</a>`;
      return `${entete}${cadre}<p class="petit">4 semaines à vivre en famille, une mission par semaine. Une semaine s'ouvre quand la précédente a été vécue : prenez le temps qu'il faut, sans pression.</p><button type="button" class="btn plein" id="pc-debut">Commencer notre mois</button>`;
    }
    const sem = pr.semaines.map((w, i) => {
      const n = i + 1, fait = pc.sem[n], ouverte = n === 1 || !!pc.sem[n - 1];
      if (!ouverte) return `<div class="pc-sem verrou"><div class="pc-lock"><span class="pc-num" aria-hidden="true">🔒</span><span><b>Semaine ${n}</b> · ${esc(w.titre)}<br><small>Se débloque quand la semaine ${n - 1} est vécue ensemble</small></span></div></div>`;
      return `<details class="pc-sem${fait ? ' fait' : ''}${n === cur ? ' sel' : ''}" data-n="${n}" open>
        <summary><span class="pc-num">${fait ? '✓' : n}</span><span><b>Semaine ${n}</b> · ${esc(w.titre)}${n === cur && !fait ? ' <em>(cette semaine)</em>' : ''}${fait ? `<br><small class="pc-mot-sem">${esc(MOTS_SEMAINE[i] || '')}</small>` : ''}</span></summary>
        <p class="pc-mission">${esc(w.mission)}</p>
        <div class="pc-rang"><button type="button" class="pc-faitbtn${fait ? ' fait' : ''}" data-n="${n}" aria-pressed="${fait ? 'true' : 'false'}"${pc.sem[n + 1] ? ' disabled' : ''}>${fait ? '<span class="rond ok" aria-hidden="true">✓</span>' : '<span class="rond" aria-hidden="true"></span>'}Fait en famille</button>${w.facons ? '<button type="button" class="facons-btn pc-fb" aria-expanded="false" aria-label="À chacun sa façon" title="À chacun sa façon">▶</button>' : ''}${fait ? '' : `<button type="button" class="pc-lancer pc-de" data-n="${n}" aria-label="Lancer la mission (${w.etapes.length} étapes)" title="Lancer la mission">🎲</button>`}</div>
        ${w.facons ? `<div class="facons-panneau pc-panneau" hidden>${faconsHtml(w.facons, true)}</div>` : ''}
        <ol class="etapes" hidden>${w.etapes.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
        <label class="coche pc-cache"><input type="checkbox" class="pc-fait" data-n="${n}" ${fait ? 'checked' : ''} ${pc.sem[n + 1] ? 'disabled' : ''}> Nous l'avons vécue ensemble</label>
        <details class="parler pc-parler"><summary>▾ Pour en parler ensuite</summary><ul>${w.enParler.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>
      </details>`;
    }).join('');
    const fini = faites === 4;
    const souvenir = fini ? `<div class="pc-souvenir"><span class="etiquette">Notre carte souvenir 🏅</span>
      <div class="pc-med"><img src="p-${esc(p.id)}.png" alt=""><div><b>${esc(pr.titre)}</b><br>Vécu ensemble du ${dateCourte(pc.debut)} au ${dateCourte(pc.fini || pc.debut)}${pc.nb > 1 ? ` · parcours n°${pc.nb}` : ''}</div></div>
      ${nomsCarte(pc) ? `<p class="pc-noms">${esc(nomsCarte(pc))}</p>` : ''}
      <p class="pc-phrase"><b>${esc(carteMsg(p.id).phrase)}</b></p>
      <p>${esc(carteMsg(p.id).texte)}</p>
      <p class="petit">${esc(CARTE_PIED.phrase)}<br>— ${esc(CARTE_PIED.signature)}, BRILLE</p></div>
      <div class="pc-impr"><button type="button" class="btn plein" id="pc-carte">🖨️ Imprimer mon pétale à coller</button>
        <button type="button" class="btn" id="pc-affiche">🌸 Imprimer notre aventure familiale</button>
        ${parcoursTermines().length > 1 ? `<button type="button" class="btn" id="pc-tous">🖨️ Tous mes pétales gagnés (${parcoursTermines().length > 4 ? Math.ceil(parcoursTermines().length / 4) + ' feuilles' : '1 feuille'})</button>` : ''}
        <p class="petit">La fleur d'aventure (A4) s'imprime une seule fois. À chaque parcours terminé, imprimez votre pétale : découpez-le et collez-le à sa place.</p></div>
      <button type="button" class="btn gris" id="pc-reprendre">Recommencer un nouveau mois</button>` : '';
    const rituel = fini || pc.garde ? `<div class="pc-garde"><span class="etiquette">Ce que nous gardons</span><h3>${esc(garde.titre || 'Notre rituel')}</h3>
      <p>${esc(garde.idee || '')}</p>
      <label for="pc-garde" class="aide">${esc(garde.invite || 'Notre rituel')}</label>
      <textarea id="pc-garde" maxlength="300" placeholder="Écrivez-le avec votre enfant…">${esc(pc.garde)}</textarea>
      ${fini ? `<label for="pc-noms" class="aide">Le nom de famille et les prénoms des enfants, pour la carte souvenir</label><input type="text" id="pc-noms" maxlength="240" value="${esc(nomsCarte(pc))}" placeholder="Ex. Famille Martin : Léo et Inès">` : ''}
      <button type="button" class="btn" id="pc-enreg">Garder</button><p class="ok" id="pc-ok" role="status"></p></div>` : '';
    const dernier = Object.values(pc.sem).concat([pc.debut]).filter(Boolean).sort().pop();
    const ecart = dernier ? Math.round((new Date(iso(new Date()) + 'T00:00:00') - new Date(dernier + 'T00:00:00')) / JOUR) : 0;
    const reprise = '';
    return `${entete}${cadre}${barre}${reprise}<p class="petit">${faites} semaine${faites > 1 ? 's' : ''} sur 4 · commencé le ${dateCourte(pc.debut)}</p>${sem}${souvenir}${rituel}`;
  }
  function lierParcours(id) {
    const zone = $app.querySelector('#parcours'); if (!zone) return;
    const p = petale(id);
    const redessiner = () => { zone.innerHTML = parcoursHtml(p); lierParcours(id); };
    const b = zone.querySelector('#pc-debut');
    zone.querySelectorAll('.pc-pas:not([disabled])').forEach(x => x.addEventListener('click', () => { const n = x.dataset.n; zone.querySelectorAll('.pc-pas').forEach(y => y.classList.toggle('sel', y === x)); zone.querySelectorAll('.pc-sem').forEach(y => y.classList.toggle('sel', y.dataset.n === n)); }));
    if (b) b.addEventListener('click', () => { if (precedentAVivre(id)) return; const pc = parcoursDe(id); pc.debut = iso(new Date()); sauver(); redessiner(); });
    zone.querySelectorAll('.pc-faitbtn').forEach(x => x.addEventListener('click', () => { const c = zone.querySelector('.pc-fait[data-n="' + x.dataset.n + '"]'); if (c && !c.disabled) c.click(); }));
    zone.querySelectorAll('.pc-fb').forEach(x => x.addEventListener('click', () => { const pn = x.closest('.pc-sem').querySelector('.pc-panneau'); if (!pn) return; pn.hidden = !pn.hidden; x.setAttribute('aria-expanded', String(!pn.hidden)); }));
    zone.querySelectorAll('.pc-fait').forEach(c => c.addEventListener('change', () => {
      const pc = parcoursDe(id), n = c.dataset.n;
      if (c.checked) pc.sem[n] = iso(new Date()); else delete pc.sem[n];
      if (Object.keys(pc.sem).length === 4 && !pc.fini) { pc.fini = iso(new Date()); pc.nb = (pc.nb || 0) + 1; }
      else if (Object.keys(pc.sem).length < 4) pc.fini = '';
      sauver(); redessiner();
    }));
    const g = zone.querySelector('#pc-enreg');
    if (g) g.addEventListener('click', () => {
      const pc = parcoursDe(id);
      pc.garde = zone.querySelector('#pc-garde').value.trim().slice(0, 300);
      const nm = zone.querySelector('#pc-noms'); if (nm) { const v = nm.value.trim().slice(0, 240); pc.noms = v === nomsFamille() ? '' : v; }
      const ok = sauver();
      if (nm) { redessiner(); const o = zone.querySelector('#pc-ok'); if (o) o.textContent = ok ? 'Gardé sur votre appareil.' : 'Impossible d\'enregistrer sur cet appareil.'; }
      else zone.querySelector('#pc-ok').textContent = ok ? 'Rituel gardé sur votre appareil.' : 'Impossible d\'enregistrer sur cet appareil.';
    });
    const bc = zone.querySelector('#pc-carte'); if (bc) bc.addEventListener('click', () => ouvrirImpression('carte', id));
    const bt = zone.querySelector('#pc-tous'); if (bt) bt.addEventListener('click', () => ouvrirImpression('petales', id));
    const ba = zone.querySelector('#pc-affiche'); if (ba) ba.addEventListener('click', () => ouvrirImpression('affiche', id));
    const r = zone.querySelector('#pc-reprendre');
    if (r) r.addEventListener('click', () => {
      if (!confirm('Recommencer un nouveau mois ? Votre carte souvenir et votre rituel sont gardés.')) return;
      const pc = parcoursDe(id); pc.sem = {}; pc.fini = ''; pc.debut = iso(new Date()); sauver();
      document.dispatchEvent(new CustomEvent('brille:parcours-reset', { detail: { id } })); redessiner();
    });
  }

  /* ---------- Messages des cartes souvenirs (un par pétale et par tranche d'âge : t = moins de 3 ans, p = 3-5 ans, e = 6-12 ans, a = 13-18 ans, f = âges mélangés) ---------- */
  const CARTE_MSG = {
    "apprentissages": {
      "phrase": "En famille, apprendre a pris du sens.",
      "t": "En famille, vous avez regardé, touché, répété, et le monde est devenu un grand terrain de jeu. Parents, votre regard émerveillé est sa première leçon de curiosité.",
      "p": "En famille, apprendre est devenu un jeu qu'on partage : chaque « pourquoi ? » a trouvé une oreille. Parents, vous êtes les premiers guides de leur curiosité, et ce mois-ci vous l'avez nourrie.",
      "e": "En famille, vous avez cherché, essayé, compris ensemble : apprendre n'est pas qu'une affaire d'école. Parents, votre intérêt donne aux enfants l'envie d'aller plus loin.",
      "a": "En famille, vous avez parlé de ce qu'on apprend et de pourquoi ça compte. Parents, vous avez écouté plutôt que dicté : c'est ce qui donne du sens.",
      "f": "En famille, apprendre a pris du sens : chacun a cherché, essayé et partagé à sa façon. Parents, votre curiosité partagée est un moteur pour tous, des plus petits aux plus grands."
    },
    "droits": {
      "phrase": "Chacun a sa place chez vous.",
      "t": "En famille, vous avez posé quelques repères clairs avec douceur, et il a senti qu'il pouvait compter sur vous. Parents, un cadre tenu avec tendresse lui apprend qu'il est en sécurité.",
      "p": "Dans votre famille, chacun a sa place, même le plus petit, et il a été écouté. Parents, c'est vous qui lui apprenez qu'il compte, jour après jour.",
      "e": "En famille, vous avez découvert que chacun a des droits et sa part de responsabilités. Parents, vous êtes les premiers à les faire vivre : merci de montrer l'exemple.",
      "a": "Être écouté, respecté, avoir son mot à dire : en famille, vous l'avez mis en pratique. Parents, faire de la place à leur voix demande de l'écoute et de la confiance, et vous l'avez fait.",
      "f": "Dans votre famille, chacun a sa place, du plus petit au plus grand, et chacun a été écouté. Parents, vous leur montrez que chaque voix compte."
    },
    "liens": {
      "phrase": "Vous avez osé vous parler.",
      "t": "En famille, le lien s'est tissé dans les regards, les sourires et les câlins qui reviennent. Parents, votre présence sans écran est le plus beau cadeau qu'il puisse recevoir.",
      "p": "En famille, le lien s'est tissé dans les petits gestes : un regard, un câlin, un mot doux. Parents, vous êtes leur refuge, et vous avez pris le temps d'en profiter.",
      "e": "En famille, vous avez dit ce que vous pensiez et écouté vraiment. Parents, vous avez écouté avant de répondre : vos enfants s'en souviendront longtemps.",
      "a": "En famille, vous avez gardé la conversation ouverte, et ce n'est pas simple. Parents, vous avez tendu la main sans forcer : c'est précieux.",
      "f": "En famille, vous vous êtes parlé, écoutés, offert des mots et des gestes de lien. Parents, vous êtes le fil de ce lien, et ce mois-ci vous l'avez renforcé."
    },
    "organisation": {
      "phrase": "Vous avez trouvé votre rythme.",
      "t": "En famille, vos journées ont pris un rythme qui rassure, avec des gestes qui reviennent et un petit « je sais faire » à lui. Parents, votre régularité lui offre une base sûre pour grandir.",
      "p": "En famille, chacun a fait un pas de plus vers « je le fais tout seul ». Parents, vous êtes à côté, patients, prêts à aider sans faire à leur place : c'est ça, accompagner.",
      "e": "En famille, vous avez vu qu'on s'organise mieux à plusieurs. Parents, vous leur laissez la place de faire seuls, et ça construit leur confiance.",
      "a": "En famille, vous avez trouvé l'équilibre entre liberté et confiance. Parents, laisser grandir l'autonomie est un acte de confiance, et vous l'avez posé.",
      "f": "En famille, vous avez trouvé votre rythme, et chacun a fait un pas vers plus d'autonomie, à son âge. Parents, vous êtes là sans faire à leur place : c'est de la confiance."
    },
    "equilibre": {
      "phrase": "Vous avez pris soin de votre énergie.",
      "t": "En famille, le repos, les sorties et les câlins ont rechargé vos batteries à tous. Parents, prendre soin de vous, c'est aussi prendre soin de lui : un parent ressourcé, c'est une famille qui respire.",
      "p": "En famille, câlins, repos et jeux ont rechargé vos batteries. Parents, prendre soin de vous compte autant : un parent ressourcé, c'est une famille qui respire.",
      "e": "En famille, vous avez trouvé ce qui vous recharge : bouger, se reposer, s'amuser. Parents, vous vous êtes aussi accordé du temps, et c'est un cadeau pour toute la famille.",
      "a": "En famille, vous avez fait de la place au repos et à ce qui fait du bien. Parents, vous montrez qu'on a le droit de se ressourcer : ils s'en inspireront.",
      "f": "En famille, vous avez pris soin de votre énergie, chacun à sa manière. Parents, vous vous êtes aussi accordé du temps : un parent ressourcé, c'est une famille qui respire."
    },
    "emotions": {
      "phrase": "Vous avez apprivoisé vos émotions.",
      "t": "En famille, vous avez été présents pour chaque larme et chaque éclat de rire, même sans mots. Parents, vos bras et votre voix douce sont sa première façon d'apprendre à se calmer.",
      "p": "En famille, la colère, la joie et la peur ont trouvé des mots. Parents, c'est vous qui accueillez et rassurez : c'est ce dont un petit a le plus besoin.",
      "e": "En famille, vous avez appris qu'une émotion n'est ni bonne ni mauvaise : elle dit quelque chose. Parents, accueillir les vôtres comme les leurs, c'est le plus bel exemple.",
      "a": "En famille, vous avez fait de la place à toutes les émotions, sans jugement. Parents, vous avez écouté sans chercher à tout régler : c'est ce qui aide à grandir.",
      "f": "En famille, vous avez donné des mots aux émotions de chacun, du plus petit au plus grand. Parents, vous les avez accueillies sans jugement : c'est ce qui rassure."
    },
    "briller": {
      "phrase": "Votre lumière à chacun brille.",
      "t": "En famille, vous avez fêté chaque petit pas, chaque « tout seul » et chaque sourire fier. Parents, votre regard heureux est son premier miroir.",
      "p": "En famille, vous avez regardé ce qui fait briller vos petits. Parents, votre regard fier est leur premier miroir.",
      "e": "En famille, vous avez mis vos talents en lumière, les petits comme les grands. Parents, vous êtes le premier regard qui leur dit : « tu comptes, tu brilles ».",
      "a": "En famille, vous avez reconnu vos forces et ce qui vous rend uniques. Parents, voir briller vos enfants, c'est la preuve de tout ce que vous avez semé.",
      "f": "En famille, vous avez fait briller chacun à sa façon, du plus petit au plus grand. Parents, votre regard sur eux est leur premier miroir."
    }
  };
  const CARTE_PIED = {"phrase": "L'harmonie et l'épanouissement se vivent au quotidien. Merci d'avoir fait ce chemin ensemble.", "signature": "Rindra Tsiory"};
  const carteMsg = id => { const m = CARTE_MSG[id] || {}; const a = agesDistincts().length > 1 ? 'f' : ageFamille(); return { phrase: m.phrase || '', texte: m[a] || m.e || '' }; };

  /* « À chacun sa façon » : une ligne par tranche d'âge pour la mission de la semaine (champ facultatif `facons` des parcours) */
  const faconsHtml = (f, ouvert) => { if (!f) return ''; const pres = agesDistincts(), l = AGES.filter(([k]) => f[k] && (!pres.length || pres.includes(k))); const pa = f.pa ? `<li class="facon-parent"><span class="tag-parent">👤 Pour les parents</span>${esc(f.pa)}</li>` : ''; return `<details class="pc-facons"${ouvert ? ' open' : ''}><summary>À chacun sa façon</summary><ul>${pa}${l.map(([k, t]) => { const n = prenomsParAge(k); return `<li class="facon-age" style="--a:${BANDC[k]}"><span class="fa-ic">${icoAge(k, 30).replace('alt=""', 'alt="' + esc(t) + '" title="' + esc(t) + '"')}</span><span class="fa-tx"><b>${esc(n.length ? jointNoms(n) : t.split(' · ')[0])}</b>${esc(f[k])}${k === 't' || k === 'p' ? `<button type="button" class="facon-ecouter" data-lire="${esc((n.length ? jointNoms(n) + '. ' : '') + f[k])}" aria-label="Écouter ce texte${n.length ? ' pour ' + esc(jointNoms(n)) : ''}" title="Écouter">🔊</button>` : ''}</span></li>`; }).join('')}</ul></details>`; };

  /* ---------- Impression : carte souvenir et fleur à collectionner (A4) ---------- */
  const NS = 'http://www.w3.org/2000/svg';
  const MM = 190 / 1380;                                  // mm par unité de la fleur : sur l'affiche, la fleur fait 190 mm de large
  const _bb = {};
  function bboxPetale(id) {
    if (_bb[id]) return _bb[id];
    const sv = document.createElementNS(NS, 'svg'); sv.setAttribute('style', 'position:absolute;left:-9999px;width:0;height:0');
    const pa = document.createElementNS(NS, 'path'); pa.setAttribute('d', D.formes[id].d); sv.appendChild(pa); document.body.appendChild(sv);
    const b = pa.getBBox(); sv.remove(); return (_bb[id] = { x: b.x, y: b.y, w: b.width, h: b.height });
  }
  const coupe = (t, max = 15, nl = 3) => { const m = String(t || '').split(/\s+/).filter(Boolean), l = []; let c = ''; m.forEach(w => { if ((c + ' ' + w).trim().length > max && c) { l.push(c); c = w; } else c = (c + ' ' + w).trim(); }); if (c) l.push(c); return l.slice(0, nl); };
  function lignesNoms(t) {                                // les prénoms de toute la famille, sans jamais en couper : la taille s'adapte
    t = String(t || '').trim() || 'Notre famille';
    const NIV = [{ fs: 32, max: 13, nl: 2 }, { fs: 27, max: 14, nl: 3 }, { fs: 22, max: 15, nl: 5 }, { fs: 19, max: 16, nl: 7 }, { fs: 16, max: 18, nl: 9 }, { fs: 14, max: 20, nl: 12 }];
    for (let i = 0; i < NIV.length; i++) { const n = NIV[i], l = coupe(t, n.max, 99); if (l.length <= n.nl) return { l, fs: n.fs, niv: i }; }
    const n = NIV[NIV.length - 1]; return { l: coupe(t, n.max, 99), fs: n.fs, niv: NIV.length - 1 };
  }
  /* Le pétale à découper : l'icône et les prénoms sont placés À L'INTÉRIEUR du pétale (on teste la forme réelle, rien ne touche le contour) */
  const _tst = {};
  function testeurPetale(id) {                            // dit si un point est bien dans le pétale
    if (_tst[id]) return _tst[id];
    const sv = document.createElementNS(NS, 'svg'); sv.setAttribute('style', 'position:absolute;left:-9999px;width:0;height:0');
    const pa = document.createElementNS(NS, 'path'); pa.setAttribute('d', D.formes[id].d); sv.appendChild(pa); document.body.appendChild(sv);
    return (_tst[id] = (x, y) => { try { return pa.isPointInFill(new DOMPoint(x, y)); } catch { return true; } });
  }
  function lignesSticker(pc, max) {                       // « Famille Martin » sur sa ligne, puis les prénoms des enfants (tous, sans en couper)
    const man = ((pc && pc.noms) || '').trim();
    if (man) return coupe(man, max, 99);
    const fam = nomDeFamille(), enf = jointNoms(famille().enfants), l = [];
    if (fam) l.push(fam);
    if (enf) l.push(...coupe(enf, max, 99));
    return l.length ? l : ['Notre famille'];
  }
  function miseEnPageSticker(p, pc) {
    const f = D.formes[p.id], ic = f.icone, dedans = testeurPetale(p.id), M = 16;
    const tient = (cx, haut, w, h) => [[cx - w / 2, haut], [cx + w / 2, haut], [cx - w / 2, haut + h], [cx + w / 2, haut + h], [cx, haut], [cx, haut + h]].every(([a, b]) => dedans(a, b));
    const NIV = [{ fs: 30, max: 14 }, { fs: 26, max: 16 }, { fs: 22, max: 19 }, { fs: 19, max: 22 }, { fs: 16, max: 26 }, { fs: 14, max: 30 }, { fs: 12, max: 34 }];
    const ICO = [.7, .55, .42, .32];
    const essai = (n, k, dy) => {
      const L = lignesSticker(pc, n.max), iw = ic.w * k, ih = ic.h * k, lh = n.fs * 1.18, H = ih + 12 + L.length * lh, y0 = f.cy - H / 2 + dy;
      const base = y0 + ih + 12 - n.fs * 0.2;
      return { L, iw, ih, y0, lh, base, fs: n.fs, ok: tient(f.cx, y0, iw + 2 * M, ih) && L.every((t, i) => tient(f.cx, base + (i + 1) * lh - n.fs * 0.85, t.length * n.fs * 0.6 + 2 * M, n.fs * 1.05)) };
    };
    for (const n of NIV) for (const k of ICO) for (const dy of [0, -24, 24, -48, 48, -72, 72]) { const r = essai(n, k, dy); if (r.ok) return r; }
    return essai(NIV[NIV.length - 1], ICO[ICO.length - 1], 0);
  }
  function autocollant(p, pc) {                           // le pétale à découper, à l'échelle exacte de la fleur à collectionner
    const f = D.formes[p.id], b = bboxPetale(p.id), pad = 10, m = miseEnPageSticker(p, pc);
    return `<svg class="impr-colle" xmlns="${NS}" viewBox="${b.x - pad} ${b.y - pad} ${b.w + 2 * pad} ${b.h + 2 * pad}" style="width:${((b.w + 2 * pad) * MM).toFixed(1)}mm;height:${((b.h + 2 * pad) * MM).toFixed(1)}mm" role="img" aria-label="Pétale à découper">
      <path d="${f.d}" fill="${p.couleur}" stroke="#2E2A2A" stroke-width="5" stroke-linejoin="round"/>
      <image href="p-${esc(p.id)}.png" x="${f.cx - m.iw / 2}" y="${m.y0}" width="${m.iw}" height="${m.ih}"/>
      ${m.L.map((t, i) => `<text x="${f.cx}" y="${(m.base + (i + 1) * m.lh).toFixed(1)}" text-anchor="middle" font-family="Quicksand, sans-serif" font-size="${m.fs}" font-weight="700" fill="#2E2A2A">${esc(t)}</text>`).join('')}
    </svg>`;
  }
  function htmlCarte(p, pc) {                             // carte légère : le pétale à découper et à coller sur la fleur d'aventure
    const pr = p.parcours, noms = nomsCarte(pc) || 'Notre famille';
    return `<section class="impr-feuille cert cl" style="--pc:${p.couleur}">
      <div class="cert-cadre">
        <div class="cert-bandeau">${D.petales.map(x => `<i style="background:${x.couleur}"></i>`).join('')}</div>
        <img class="cl-logo" src="logo-brille.png" alt="BRILLE">
        <h1>${esc(carteMsg(p.id).phrase)}</h1>
        <p class="cl-sous">Un pétale de plus sur votre fleur d'aventure BRILLE</p>
        <div class="cl-colle">${autocollant(p, pc)}</div>
        <p class="cl-ciseaux">✂ Découpez le long du trait et collez-le sur l'emplacement « ${esc(p.titre)} » de votre fleur.</p>
        <p class="cl-recap"><b>${esc(noms)}</b> ont vécu ensemble, du ${dateCourte(pc.debut)} au ${dateCourte(pc.fini || pc.debut)}, le parcours <b>« ${esc(pr.titre)} »</b>.</p>
        <p class="cl-mot">${esc(carteMsg(p.id).texte)}</p>
        <p class="cl-signe">${esc(CARTE_PIED.phrase)}<br><b>${esc(CARTE_PIED.signature)}</b> · BRILLE · © BRILLE, tous droits réservés</p>
        <div class="cl-carnet"><b>Notre souvenir du mois</b>
          <span>Ce qui a changé chez nous : <i></i></span>
          <span>Ce que nous gardons${pc.garde ? ' : ' + esc(pc.garde) : ' : '} ${pc.garde ? '' : '<i></i>'}</span></div>
      </div></section>`;
  }
  const parcoursTermines = () => ORDRE.map(i => petale(i)).filter(q => q && q.parcours && Object.keys(parcoursDe(q.id).sem || {}).length === 4);
  function htmlPetales() {                                // tous les pétales gagnés, à l'échelle exacte de la fleur : 4 par feuille, sans rien couper
    const l = parcoursTermines(), pages = [];
    for (let i = 0; i < l.length; i += 4) pages.push(l.slice(i, i + 4));
    return pages.map((pg, n) => `<section class="impr-feuille pl"><h1>Mes pétales gagnés</h1>
      <p class="aff-sous">Découpez chaque pétale le long du trait et collez-le à sa place sur votre fleur d'aventure BRILLE.${pages.length > 1 ? ` (feuille ${n + 1} sur ${pages.length})` : ''}</p>
      <div class="pl-grille">${pg.map(q => `<figure>${autocollant(q, parcoursDe(q.id))}<figcaption>${esc(q.titre)}</figcaption></figure>`).join('')}</div>
      ${n === pages.length - 1 ? '<p class="aff-sous pl-pied">Un pétale à la fois, dans l\'ordre que vous choisissez : la fleur se complète à votre rythme.</p>' : ''}</section>`).join('');
  }
  function htmlAffiche() {
    const VB = '30 238 1380 1392';
    const places = D.petales.map(p => {
      const f = D.formes[p.id]; if (!f) return '';
      const l = coupe(p.titre, 18, 3);
      return `<g><path d="${f.d}" fill="${p.couleur}" fill-opacity=".22" stroke="#8d8795" stroke-width="5" stroke-dasharray="16 11" stroke-linejoin="round"/>
        ${l.map((t, i) => `<text x="${f.cx}" y="${f.cy - 10 + i * 38}" text-anchor="middle" font-family="Quicksand, sans-serif" font-size="30" font-weight="600" fill="#6f6767">${esc(t)}</text>`).join('')}</g>`;
    }).join('');
    const leg = ORDRE.map(i => D.petales.find(q => q.id === i)).filter(Boolean).map(p => `<li><i style="border-color:${p.couleur}"></i>${esc(p.titre)}</li>`).join('');
    return `<section class="impr-feuille aff">
      <h1>Notre aventure BRILLE</h1>
      <p class="aff-sous">7 pétales, un parcours d'un mois pour chacun, dans l'ordre que l'on choisit. À chaque mois terminé, on imprime son pétale et on le colle ici.</p>
      <svg viewBox="${VB}" style="width:190mm;height:${(1392 * MM).toFixed(1)}mm" role="img" aria-label="Fleur d'aventure à compléter">${places}<image href="centre.png" x="546" y="734" width="352" height="352"/></svg>
      <div class="aff-pied"><p class="aff-nom">Notre famille : <i>${esc(nomsFamille())}</i></p><p class="aff-sous">Quand la fleur est complète, elle brille ! Cochez chaque pétale collé :</p><ul class="aff-leg">${leg}</ul></div></section>`;
  }
  /* ---------- Bilan de la semaine, imprimable et archivable ---------- */
  const plusJours = (w, n) => { const [a, m, j] = w.split('-').map(Number), d = new Date(a, m - 1, j); d.setDate(d.getDate() + n); return iso(d); };
  function htmlEvolution(p, data) {
    const t = {};
    bilansDe(p.id, 'parent').forEach(b => { (t[b.w] = t[b.w] || {}).p = b; });
    bilansDe(p.id, 'enfant').forEach(b => { (t[b.w] = t[b.w] || {}).e = b; });
    const c = t[data.sem] = t[data.sem] || {};            // la semaine imprimée, même si elle n'est pas encore enregistrée
    if (data.parent || data.parent2) c.p = { s: data.parent || 0, s2: data.parent2 || 0 };
    const ve = (data.v || []).filter(Boolean);
    if (ve.length || data.enfant) c.e = { s: ve.length ? Math.round(ve.reduce((a, x) => a + x, 0) / ve.length) : data.enfant, k: data.k };
    const sems = Object.keys(t).filter(w => t[w].p || t[w].e).sort();
    if (sems.length < 2) return '';
    const vus = sems.slice(-12), W = 520, H = 190, x = i => 40 + i * (W - 70) / (vus.length - 1), y = s => 150 - (s - 1) * 32;
    const serie = (f, col, tirets, dy) => {
      const pts = vus.map((w, i) => { const s = f(t[w]); return s ? [x(i), y(s) + dy] : null; }).filter(Boolean);
      return (pts.length > 1 ? `<polyline points="${pts.map(q => q.join(',')).join(' ')}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"${tirets ? ' stroke-dasharray="6 5"' : ''}/>` : '') + pts.map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="5" fill="${col}"/>`).join('');
    };
    const pas = Math.ceil(vus.length / 6);
    const svg = `<svg class="evo-courbe" viewBox="0 0 ${W} ${H}" role="img" aria-label="Courbe de l'évolution">${[1, 2, 3, 4, 5].map(s => `<line x1="34" x2="${W - 20}" y1="${y(s)}" y2="${y(s)}" stroke="#e4dfe8"/><text x="18" y="${y(s) + 4}" font-size="12" text-anchor="middle" fill="#6f6767">${s}</text>`).join('')}${vus.map((w, i) => (vus.length - 1 - i) % pas ? '' : `<text x="${x(i)}" y="178" font-size="10.5" text-anchor="middle" fill="#6f6767">${dateLongue(w).slice(0, 5)}</text>`).join('')}${serie(o => o.p && scoreDe(o.p), '#2f7f9d', false, -2.5)}${serie(o => o.e && o.e.s, '#d0646c', true, 2.5)}</svg>`;
    const case_ = s => s ? `<span class="evo-case">${visage(s - 1)}${s} sur 5</span>` : '—';
    const motDe = w => (w === data.sem && data.note) || (t[w].p && t[w].p.n) || (t[w].e && t[w].e.n) || '';
    const poids = w => { const m = motDe(w); return 1 + (m ? 0.25 + 0.55 * Math.ceil(m.length / 85) : 0); };   // un commentaire prend de la place : pagination en conséquence
    const pages = [[]]; let pris = 0;
    sems.forEach(w => { const h = poids(w); if (pris + h > (pages.length > 1 ? 17 : 11) && pages[pages.length - 1].length) { pages.push([]); pris = 0; } pages[pages.length - 1].push(w); pris += h; });
    return pages.map((l, n) => `<section class="impr-feuille bil evo" style="--pc:${p.couleur}">
      <div class="bil-cadre">
        <p class="bil-sur">Notre évolution${n ? ' (suite)' : ''}</p>
        <h1>${esc(p.titre)}</h1>
        <p class="bil-famille"><b>Notre famille :</b> ${esc(nomsFamille())}</p>
        ${n ? '' : svg + '<p class="evo-leg"><span><i style="background:#2f7f9d"></i>Parent(s)</span><span><i style="background:#d0646c"></i>Enfant(s)</span></p>'}
        <div class="bil-histo"><b>${n ? 'Nos semaines, la suite' : 'Toutes nos semaines'}</b><table><thead><tr><th>Semaine du</th><th>Parent(s)</th><th>Enfant(s)</th></tr></thead><tbody>${l.map(w => `<tr${motDe(w) ? ' class="avec-mot"' : ''}><td>${dateLongue(w)}</td><td>${t[w].p ? case_(scoreDe(t[w].p)) : '—'}</td><td>${t[w].e ? case_(t[w].e.s) : '—'}</td></tr>${motDe(w) ? `<tr class="evo-mot"><td colspan="3"><b>Notre mot :</b> ${esc(motDe(w))}</td></tr>` : ''}`).join('')}</tbody></table></div>
        <p class="bil-pied">Chaque semaine peut être différente : ce qui compte, c'est le chemin parcouru ensemble. Avec deux parents ou plusieurs enfants, la note indiquée est la moyenne.<br>BRILLE · Étincelle · Rindra Tsiory · © BRILLE, tous droits réservés</p>
      </div></section>`).join('');
  }
  const NOMS_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const nomMois = m => NOMS_MOIS[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
  function moisDispo(p, data) {
    const l = new Set([data.sem.slice(0, 7)]);
    ['parent', 'enfant'].forEach(q => bilansDe(p.id, q).forEach(b => l.add(b.w.slice(0, 7))));
    return [...l].sort().reverse();
  }
  function htmlMois(p, data) {
    const m = data.mois || data.sem.slice(0, 7), [an, mo] = m.split('-').map(Number), lundis = [];
    for (let j = 1, fin = new Date(an, mo, 0).getDate(); j <= fin; j++) { const d = new Date(an, mo - 1, j); if (d.getDay() === 1) lundis.push(iso(d)); }
    const par = {}, enf = {};
    bilansDe(p.id, 'parent').forEach(b => { par[b.w] = b; if (b.w.slice(0, 7) === m && !lundis.includes(b.w)) lundis.push(b.w); });
    bilansDe(p.id, 'enfant').forEach(b => { enf[b.w] = b; if (b.w.slice(0, 7) === m && !lundis.includes(b.w)) lundis.push(b.w); });
    lundis.sort();
    const petit = (s, lib) => `<span class="mois-v">${s ? visage(s - 1) : '<i>—</i>'}<span>${esc(lib)}</span></span>`;
    const cases = lundis.map(w => {
      let a = par[w], e = enf[w], mot = (a && a.n) || (e && e.n) || '';
      if (w === data.sem) {                                 // la semaine en cours, même si elle n'est pas encore enregistrée
        if (data.parent || data.parent2) a = { s: data.parent || 0, s2: data.parent2 || 0 };
        if (data.enfant) e = { s: data.enfant, k: data.k, v: data.v };
        mot = data.note || mot;
      }
      const vis = [];
      if (a && a.s2) vis.push(petit(a.s, 'Parent 1'), petit(a.s2, 'Parent 2')); else vis.push(petit(a && a.s, 'Parent'));
      const v = ((e && e.v) || []).slice(0, e && e.k);
      if (e && v.length > 1) v.forEach((x, i) => vis.push(petit(x, nomEnfant(i, e.k))));
      else vis.push(petit(e && e.s, e && e.k > 1 ? e.k + ' enfants' : 'Enfant'));
      return `<div class="mois-case"><div class="mois-g"><b>Semaine du ${dateLongue(w).slice(0, 5)}</b><div class="mois-vs${vis.length > 12 ? ' tres' : vis.length > 4 ? ' serre' : ''}">${vis.join('')}</div></div>
        <div class="mois-d"><b>Notre mot</b>${mot ? `<p>${esc(mot)}</p>` : '<i></i><i></i><i></i>'}</div></div>`;
    }).join('');
    return `<section class="impr-feuille bil mois" style="--pc:${p.couleur}">
      <div class="bil-cadre">
        <div class="bil-tete"><img class="bil-logo" src="logo-brille.png" alt="BRILLE"><img class="bil-icone" src="p-${esc(p.id)}.png" alt=""></div>
        <p class="bil-sur">Notre mois de ${nomMois(m)}</p>
        <h1>${esc(p.titre)}</h1>
        <p class="bil-famille"><b>Notre famille :</b> ${esc(nomsFamille())}</p>
        <div class="mois-cases">${cases}</div>
        <p class="bil-pied">Chaque semaine peut être différente : ce qui compte, c'est le chemin parcouru ensemble.<br>BRILLE · Étincelle · Rindra Tsiory · © BRILLE, tous droits réservés</p>
      </div></section>`;
  }
  function htmlBilan(p, data) {
    const noms = nomsFamille(), sem = data.sem, k = Math.min(MAX_ENFANTS, Math.max(1, data.k || 1));
    const grand = k > 3, dense = grand;                    // familles nombreuses : les enfants passent sur toute la largeur, en grille
    const cols = k <= 5 ? k : k <= 10 ? 5 : k <= 15 ? 6 : 7, fs = k <= 5 ? 16 : k <= 10 ? 14 : k <= 15 ? 12 : 10;
    const gros = s => s ? `<div class="bil-visage">${visage(s - 1)}<b>${s} sur 5</b><span>${VISAGES[s - 1].t}</span></div>` : '<div class="bil-visage vide"><b>—</b><span>Pas de réponse cette semaine</span></div>';
    const vv = (data.v || []).slice(0, k);
    const rangsBil = vv.length > 1 ? `<div class="bil-rangs${grand ? ' dense' : ''}" style="--cols:${cols};--fs:${fs}mm">${vv.map((x, i) => `<div class="bil-rang">${x ? visage(x - 1) : '<div class="bil-rien">—</div>'}<b>${esc(nomEnfant(i, k))}</b><span>${x ? VISAGES[x - 1].t : 'Pas de réponse'}</span></div>`).join('')}</div>` : gros(data.enfant);
    const rangsParents = data.parent2 ? `<div class="bil-rangs par">${[['Parent 1', data.parent], ['Parent 2', data.parent2]].map(([n, x]) => `<div class="bil-rang">${x ? visage(x - 1) : '<div class="bil-rien">—</div>'}<b>${n}</b><span>${x ? VISAGES[x - 1].t : 'Pas de réponse'}</span></div>`).join('')}</div>` : gros(data.parent);
    const evolution = htmlEvolution(p, data);
    return `<section class="impr-feuille bil${dense ? ' dense' : ''}" style="--pc:${p.couleur}">
      <div class="bil-cadre">
        <div class="cert-bandeau">${D.petales.map(x => `<i style="background:${x.couleur}"></i>`).join('')}</div>
        <div class="bil-tete"><img class="bil-logo" src="logo-brille.png" alt="BRILLE"><img class="bil-icone" src="p-${esc(p.id)}.png" alt=""></div>
        <p class="bil-sur">Notre bilan de la semaine</p>
        <h1>${esc(p.titre)}</h1>
        <p class="bil-date">Semaine du ${dateLongue(sem)} au ${dateLongue(plusJours(sem, 6))}</p>
        <p class="bil-famille"><b>Notre famille :</b> ${esc(noms)}</p>
        <div class="bil-duo${grand ? ' large' : ''}">
          <div class="bil-bloc"><span class="bil-tag">${data.parent2 ? 'Les parents' : 'Moi, parent'}</span><p class="bil-q">${esc(p.question)}</p>${rangsParents}</div>
          <div class="bil-bloc"><span class="bil-tag">${k > 1 ? 'Mes enfants · ' + k + ' ont répondu' : 'Mon enfant'}</span><p class="bil-q">${esc(p.questionEnfant)}</p>${rangsBil}</div>
        </div>
        <div class="bil-note"><b>Un mot pour nous</b>${data.note ? `<p>${esc(data.note)}</p>` : ''}<i></i><i></i></div>
        <div class="bil-histo">${evolution ? '<p>Notre évolution semaine après semaine est à la page suivante.</p>' : '<b>Notre évolution</b><p>Premier bilan de ce pétale : bravo, c\'est le début de votre histoire !</p>'}</div>
        <p class="bil-pied">Un bilan par semaine, à garder : chaque semaine peut être différente.${k > 1 ? ' Plusieurs enfants : le faire en groupe, c\'est ça aussi, une famille épanouie ensemble.' : ''}<br>BRILLE · Étincelle · usage personnel</p>
      </div></section>${evolution}`;
  }
  function ouvrirImpression(type, id, data) {
    if (document.querySelector('.impr-ov')) return;
    const p = petale(id), pc = parcoursDe(id);
    const pg = document.createElement('style'); pg.id = 'impr-page'; pg.textContent = '@page { size: A4; margin: 0 }'; document.head.appendChild(pg);
    const ov = document.createElement('div'); ov.className = 'impr-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.innerHTML = `<div class="impr-bar">
        ${type === 'carte' ? `<label>Nom et prénoms de la famille sur la carte <input type="text" id="impr-noms" maxlength="240" value="${esc(nomsCarte(pc))}" placeholder="Ex. Famille Martin : Léo et Inès"></label>` : '<span></span>'}
        ${type === 'mois' ? `<label>Mois à imprimer <select id="impr-mois">${moisDispo(p, data).map(m => `<option value="${m}">${nomMois(m)}</option>`).join('')}</select></label>` : ''}
        <button type="button" class="btn plein" id="impr-go">🖨️ Imprimer</button><button type="button" class="btn gris" id="impr-x">Fermer</button></div>
      <p class="impr-aide">${type === 'bilan' || type === 'mois' ? 'Pour l\'archiver : dans la fenêtre d\'impression, choisissez « Enregistrer au format PDF », ou imprimez sur du papier A4 et rangez la feuille dans un classeur. ' : (type === 'stickers' ? 'Idéal sur du papier autocollant A4 ; sinon, du papier épais et un bâton de colle. Choisissez « Taille réelle » ou « 100 % » pour que les cartes rentrent dans les cases de la carte au trésor. ' : 'Imprimez sur du papier A4, de préférence épais. ')}Dans la fenêtre d'impression, choisissez « Marges : aucune » et cochez « Graphiques d'arrière-plan » pour garder les couleurs.</p>
      <div class="impr-feuilles"></div>`;
    document.body.appendChild(ov); document.body.classList.add('impr-on');
    const zone = ov.querySelector('.impr-feuilles');
    const ajuster = () => {                               // réduit le milieu de la carte si les textes sont longs, pour que tout tienne sur la page
      zone.querySelectorAll('.mois-case').forEach(c => {   // bilan du mois : rien ne doit être coupé, on réduit le texte ou les visages si besoin
        [[c.querySelector('.mois-d'), c.querySelector('.mois-d p')], [c.querySelector('.mois-g'), c.querySelector('.mois-vs')]].forEach(([boite, el]) => {
          if (!boite || !el) return;
          let z = 1; el.style.zoom = 1;
          while (boite.scrollHeight > boite.clientHeight + 1 && z > 0.45) { z -= 0.04; el.style.zoom = z.toFixed(2); }
        });
      });
      const cad = zone.querySelector('.cert-cadre'), mid = zone.querySelector('.cert-mid'); if (!cad || !mid) return;
      let k = 1; mid.style.zoom = 1;
      while (cad.scrollHeight > cad.clientHeight + 1 && k > 0.55) { k -= 0.03; mid.style.zoom = k.toFixed(2); }
    };
    const dessiner = () => { zone.innerHTML = type === 'carte' ? htmlCarte(p, pc) : type === 'petales' ? htmlPetales() : type === 'stickers' ? htmlStickers(data && data.petale) : type === 'tresor' ? htmlTresor(p) : type === 'tresor-cartes' ? tresorEcran(p, true) : type === 'bon' ? htmlBon(p) : type === 'bilan' ? htmlBilan(p, data) : type === 'mois' ? htmlMois(p, data) : htmlAffiche(); const z = Math.min(1, (innerWidth - 24) / 794); zone.style.setProperty('--z', z); ajuster(); };
    dessiner();
    if (document.fonts) document.fonts.ready.then(ajuster);
    const sm = ov.querySelector('#impr-mois');
    if (sm) { sm.value = data.sem.slice(0, 7); sm.addEventListener('change', () => { data.mois = sm.value; dessiner(); }); }
    const nm = ov.querySelector('#impr-noms');
    if (nm) nm.addEventListener('input', () => { const v = nm.value.trim().slice(0, 240); pc.noms = v === nomsFamille() ? '' : v; sauver(); dessiner(); });
    const fermer = () => { ov.remove(); pg.remove(); document.body.classList.remove('impr-on'); document.removeEventListener('keydown', cle); const t = $app.querySelector('#pc-noms'); if (t) t.value = nomsCarte(pc); };
    const cle = e => { if (e.key === 'Escape') fermer(); };
    document.addEventListener('keydown', cle);
    ov.querySelector('#impr-x').addEventListener('click', fermer);
    ov.querySelector('#impr-go').addEventListener('click', () => window.print());
  }

  function lierPetale(id) {
    $app.querySelectorAll('details[data-sec]').forEach(d => d.addEventListener('toggle', () => { const k = id + ':' + d.dataset.sec; if (d.open) sectionsOuvertes.add(k); else sectionsOuvertes.delete(k); }));
    const sem = debutSemaine();
    const choix = { parent: bilansDe(id, 'parent').find(b => b.w === sem)?.s || null, parent2: bilansDe(id, 'parent').find(b => b.w === sem)?.s2 || null, enfant: bilansDe(id, 'enfant').find(b => b.w === sem)?.s || null };
    $app.querySelectorAll('.echelle[data-qui]').forEach(ech => {
      const qui = ech.dataset.qui, boutons = [...ech.querySelectorAll('button')];
      boutons.forEach(b => b.addEventListener('click', () => {
        choix[qui] = Number(b.dataset.note);
        boutons.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      }));
    });
    /* Second parent : facultatif, la ligne s'ouvre ou se ferme */
    const montrerP2 = oui => {
      const b2 = $app.querySelector('#bloc-p2'), l1 = $app.querySelector('#lib-p1'), aj = $app.querySelector('#p2-ajouter'), et = $app.querySelector('#etiq-parent');
      if (!b2) return;
      b2.hidden = !oui; if (l1) l1.hidden = !oui; if (aj) aj.hidden = oui; if (et) et.textContent = oui ? 'Nous, parents' : 'Moi, parent';
      if (!oui) { choix.parent2 = null; b2.querySelectorAll('.echelle button').forEach(x => x.setAttribute('aria-pressed', 'false')); }
    };
    const ajP2 = $app.querySelector('#p2-ajouter'), retP2 = $app.querySelector('#p2-retirer');
    if (ajP2) ajP2.addEventListener('click', () => montrerP2(true));
    if (retP2) retP2.addEventListener('click', () => montrerP2(false));
    lierParcours(id);
    const c = $app.querySelector('#fait');
    if (c) c.addEventListener('change', () => { const S = charger(); if (c.checked) S.ensembleFaits[id] = iso(new Date()); else delete S.ensembleFaits[id]; sauver(); });
    if (!$app.querySelector('#enregistrer')) return;      // pétale fermé : rien à lier
    /* Dictée : le micro du téléphone remplit le petit mot (si l'appareil le permet) */
    const mic = $app.querySelector('#micro'), SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (mic && SR) {
      mic.hidden = false;
      let rec = null;
      mic.addEventListener('click', () => {
        if (rec) { rec.stop(); return; }
        const ta = $app.querySelector('#note'), ok = $app.querySelector('#retour-ok');
        let base = ta.value; if (base && !/\s$/.test(base)) base += ' ';
        try { rec = new SR(); } catch (x) { rec = null; return; }
        rec.lang = 'fr-FR'; rec.interimResults = true; rec.continuous = false;
        rec.onresult = ev => { let t = ''; for (const r of ev.results) t += r[0].transcript; ta.value = (base + t).slice(0, 300); };
        rec.onerror = ev => { if (ok) ok.textContent = (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') ? 'Le micro est bloqué : autorisez-le dans les réglages du navigateur.' : 'Je n\'ai pas bien entendu, vous pouvez réessayer.'; };
        rec.onend = () => { rec = null; mic.classList.remove('ecoute'); mic.setAttribute('aria-pressed', 'false'); };
        if (ok) ok.textContent = '';
        try { rec.start(); mic.classList.add('ecoute'); mic.setAttribute('aria-pressed', 'true'); } catch (x) { rec = null; }
      });
    }
    const nb = $app.querySelector('#nb-enfants');
    const lireNb = () => Math.min(MAX_ENFANTS, Math.max(1, parseInt(nb && nb.value, 10) || 1));
    const actE0 = bilansDe(id, 'enfant').find(b => b.w === sem);
    let vE = actE0 ? (actE0.v && actE0.v.length ? actE0.v.map(x => x || null) : Array(actE0.k || 1).fill(actE0.s)) : [];
    const moy = () => { const f = vE.filter(Boolean); return f.length ? Math.round(f.reduce((a, b) => a + b, 0) / f.length) : null; };
    const rangs = $app.querySelector('#rangs');
    function dessinerRangs() {
      if (!rangs) return;
      const k = lireNb(), v = []; for (let i = 0; i < k; i++) v.push(vE[i] || null); vE = v;
      rangs.innerHTML = vE.map((x, i) => `<div class="rang"><span class="rang-nom">${esc(nomEnfant(i, k))}</span><div class="echelle mini" role="group" aria-label="Ressenti : ${esc(nomEnfant(i, k))}">${VISAGES.map((vi, j) => [vi, j]).filter(([, j]) => j % 2 === 0).map(([vi, j]) => `<button type="button" data-i="${i}" data-note="${j + 1}" aria-pressed="${(x ? (x <= 2 ? 1 : x === 3 ? 3 : 5) : 0) === j + 1}" aria-label="${vi.t}" title="${vi.t}">${visage(j)}</button>`).join('')}</div></div>`).join('');
      rangs.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
        vE[+b.dataset.i] = Number(b.dataset.note);
        b.parentNode.querySelectorAll('button').forEach(y => y.setAttribute('aria-pressed', String(y === b)));
        choix.enfant = moy();
      }));
      choix.enfant = moy();
    }
    if (nb) {
      $app.querySelector('#nb-moins').addEventListener('click', () => { nb.value = Math.max(1, lireNb() - 1); dessinerRangs(); });
      $app.querySelector('#nb-plus').addEventListener('click', () => { nb.value = Math.min(MAX_ENFANTS, lireNb() + 1); dessinerRangs(); });
      nb.addEventListener('change', () => { nb.value = lireNb(); dessinerRangs(); });
      dessinerRangs();
    }
    $app.querySelector('#imprimer-bilan').addEventListener('click', () => {
      const ok = $app.querySelector('#retour-ok');
      if (!choix.parent && !choix.parent2 && !choix.enfant) { ok.style.color = '#a33'; ok.textContent = 'Choisissez au moins un visage, pour vous ou pour votre enfant, avant d\'imprimer.'; return; }
      ok.textContent = '';
      ouvrirImpression('bilan', id, { sem, parent: choix.parent, parent2: choix.parent2, enfant: choix.enfant, k: lireNb(), v: vE.slice(0, lireNb()), note: $app.querySelector('#note').value.trim() });
    });
    $app.querySelector('#imprimer-mois').addEventListener('click', () => {
      ouvrirImpression('mois', id, { sem, parent: choix.parent, parent2: choix.parent2, enfant: choix.enfant, k: lireNb(), v: vE.slice(0, lireNb()), note: $app.querySelector('#note').value.trim() });
    });
    $app.querySelector('#enregistrer').addEventListener('click', () => {
      const ok = $app.querySelector('#retour-ok');
      if (!choix.parent && !choix.parent2 && !choix.enfant) { ok.style.color = '#a33'; ok.textContent = 'Choisissez au moins un visage, pour vous ou pour votre enfant.'; return; }
      const S = charger(), note = $app.querySelector('#note').value.trim(), d = iso(new Date());
      ['parent', 'enfant'].forEach(qui => {
        if (qui === 'parent' ? !(choix.parent || choix.parent2) : !choix[qui]) return;
        const k = cle(qui);
        const liste = ((S[k] || {})[id] || []).filter(b => b.w !== sem);
        const entree = { w: sem, d, s: choix[qui] || 0 };
        if (qui === 'parent' && choix.parent2) entree.s2 = choix.parent2;
        if (qui === 'enfant') { entree.k = lireNb(); entree.v = vE.slice(0, entree.k).map(x => x || 0); }
        if (note && (qui === 'parent' || !(choix.parent || choix.parent2))) entree.n = note;
        liste.push(entree);
        S[k] = S[k] || {}; S[k][id] = liste.slice(-52);
      });
      const stocke = sauver();
      ok.style.color = '';
      ok.textContent = stocke ? 'Bilan enregistré sur votre appareil. Merci !' : 'Enregistré pour cette session seulement : votre navigateur bloque le stockage.';
      setTimeout(() => rendre(), 900);
    });
  }

  /* ----- Aujourd'hui : geste du jour, semaine, cartes ----- */
  const NOMS_JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  const SEUIL_CARTE = 5; // 5 jours sur 7 suffisent pour gagner la carte de la semaine
  const joursDepuisDebut = () => Math.round((jour(new Date()) - new Date(D.config.debutDefis + 'T00:00:00')) / 864e5);
  function indexDefi() {
    const n = D.defis.length; if (!n) return 0;
    const sem = Math.floor(joursDepuisDebut() / 7);
    return ((sem < 0 ? 0 : sem) % n);
  }
  const jourSemaine = () => { const j = joursDepuisDebut(); return j < 0 ? 0 : j % 7; };
  const defiCourant = () => D.defis[indexDefi()];
  const indexDemande = param => { const n = D.defis.length, base = indexDefi(); return param === undefined || param === '' ? base : Math.min(Math.max(Number(param) || 0, 0), n - 1); };
  const cleJour = (d, i) => `${d.id}@${i}`;
  const nbJoursFaits = d => { const F = charger().defisFaits || {}; let n = 0; for (let i = 0; i < 7; i++) if (F[cleJour(d, i)]) n++; return n; };
  /* Le lundi, c'est le défi de la semaine ; du mardi au dimanche, un petit geste du jour (d.jours). Sans gestes, le défi est repris. */
  function geste(d, i) {
    const g = i > 0 && d.jours && d.jours[i - 1];
    return g ? { titre: g.titre, consigne: g.consigne, duree: g.duree || '2 min', plus: '', facons: g.facons } : { titre: d.titre, consigne: d.consigne, duree: d.duree, plus: i === 0 ? d.plus : '' };
  }
  const messageSemaine = nb => nb >= SEUIL_CARTE
    ? '🃏 Bravo ! La carte de cette semaine est gagnée. Chaque jour de plus fait briller votre fleur.'
    : '';
  /* Pétale du moment : la famille choisit celui qu'elle vit ; « Aujourd'hui » suit alors ses défis, dans l'ordre. */
  const defisDe = p => (p.defis || []).slice().sort((a, b) => a.id.localeCompare(b.id));
  const petalesChoisissables = () => D.petales.filter(p => p.ouvert && (p.defis || []).length);
  /* Chaque pétale garde sa date de départ : on le quitte et on y revient sans perdre sa semaine.
     Les jours déjà cochés permettent aussi de retrouver le départ s'il a été écrasé. */
  function debutDe(id, repli) {
    const S = charger(), c = [], p = petale(id);
    if (S.debuts && S.debuts[id]) c.push(S.debuts[id]);
    if (repli) c.push(repli);
    if (p) {
      const F = S.defisFaits || {};
      defisDe(p).forEach((d, idx) => {
        for (let k = 0; k < 7; k++) {
          const v = F[cleJour(d, k)]; if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '')) continue;
          const t = new Date(v + 'T00:00:00'); t.setDate(t.getDate() - idx * 7 - k); c.push(iso(t));
        }
      });
    }
    return c.sort()[0] || iso(jour(new Date()));
  }
  function choisirPetale(id) {
    const S = charger(); S.debuts = S.debuts || {};
    if (S.actif && S.actif.id) S.debuts[S.actif.id] = debutDe(S.actif.id, S.actif.debut);
    S.actif = { id, debut: debutDe(id) }; S.debuts[id] = S.actif.debut; sauver();
  }
  function petaleActif() {
    const ouverts = petalesChoisissables(), a = charger().actif, choisi = a && ouverts.find(p => p.id === a.id);
    if (choisi) return { p: choisi, debut: debutDe(choisi.id, a.debut) };
    return ouverts.length === 1 ? { p: ouverts[0], debut: D.config.debutDefis } : null;
  }
  const dateJour = (debut, nj, k) => { const d = new Date(debut + 'T00:00:00'); d.setDate(d.getDate() + Math.floor(nj / 7) * 7 + k); return d; };
  const nomJourDe = (debut, nj, k) => NOMS_JOURS[(dateJour(debut, nj, k).getDay() + 6) % 7];
  function pucesSemaine(d, i, auj, debut, nj) {
    const F = charger().defisFaits || {};
    return NOMS_JOURS.map((_, k) => {
      const nom = nomJourDe(debut, nj, k), f = !!F[cleJour(d, k)], futur = k > auj, cls = 'jpuce' + (f ? ' fait' : '') + (k === i ? ' courant' : '') + (futur ? ' futur' : '');
      const lib = `<i aria-hidden="true">${f ? '✨' : (futur ? '·' : '○')}</i><small>${k === auj ? 'Auj.' : nom[0].toUpperCase()}</small>`;
      return futur ? `<span class="${cls}" aria-label="${nom}, à venir">${lib}</span>` : `<a class="${cls}" href="#/jour/${k}" aria-label="${nom}${f ? ', fait' : ''}">${lib}</a>`;
    }).join('');
  }
  const boutonsPetales = actifId => petalesChoisissables().map(p => `<button type="button" class="choix-p${p.id === actifId ? ' actif' : ''}" data-petale="${esc(p.id)}" style="background:${p.couleur}" aria-pressed="${p.id === actifId}"><img src="p-${esc(p.id)}.png" alt="" width="36" height="36"><span>${esc(p.titre)}</span></button>`).join('');
  function vueChoixPetale() {
    if (!petalesChoisissables().length) return vueIntrouvable();
    return `<section class="vue">
      <h1><span class="surligne" style="--hl:var(--vert)">Aujourd'hui</span></h1>
      <div class="carte"><h2 style="margin-top:0">Quel pétale vivez-vous en ce moment ?</h2>
        <p class="choix-intro">Choisissez-en un : le geste du jour suivra ce pétale, un défi par semaine. Vous pourrez en changer quand vous voulez.</p>
        <div class="choix-grille">${boutonsPetales('')}</div></div></section>`;
  }
  /* Coup de pouce : les idées et la phrase du pétale en cours, repliées en une ligne sur « Aujourd'hui » */
  const COINCE = {"organisation": {"t": "Je garde les mêmes gestes dans le même ordre et je les raconte : « D'abord le pyjama, après l'histoire. »", "p": "Je lui laisse choisir entre deux : « Tu mets d'abord tes chaussures ou ton manteau ? »", "e": "On fait ensemble sa liste en 3 étapes, et c'est lui qui coche. Au lieu de répéter, je demande : « Tu en es où de ta liste ? »", "a": "On fixe l'heure à laquelle ça doit être fait, et je lui laisse choisir comment : « Il faut partir à 8 h. Tu t'organises comment ? »"}, "emotions": {"t": "Il ne parle pas encore, alors je nomme pour lui : « Tu es en colère. » Je le prends contre moi et je respire lentement.", "p": "Il me montre un visage ou une couleur. Puis on souffle 3 bougies imaginaires ensemble.", "e": "On fait 3 grandes respirations. Ensuite je demande : « C'est plutôt de la colère, de la peur ou de la tristesse ? »", "a": "Je lui laisse du temps, puis : « Tu veux que je t'écoute ou que je t'aide ? » Ça passe souvent mieux en marchant ou en voiture."}, "apprentissages": {"t": "Je le laisse essayer, même si c'est long, et je dis ce que je vois : « Tu as réussi à mettre le cube ! »", "p": "On ajoute « pas encore » : « Tu ne sais pas encore le faire. On essaie ensemble ? »", "e": "Je lui propose d'être le prof : « Explique-moi, c'est moi l'élève. » On voit tout de suite où ça coince.", "a": "Je sépare la note de lui : « Cette note ne dit pas qui tu es. Qu'est-ce qui t'aiderait pour la prochaine ? »"}, "liens": {"t": "Je pose mon téléphone, je me mets au sol avec lui et je fais ce qu'il fait pendant quelques minutes.", "p": "On répare avec un geste : un câlin, un dessin. « On s'est fâchés, et je t'aime toujours. »", "e": "10 minutes rien que nous deux, sur ce qu'il a envie de faire. Je parle après, pas avant.", "a": "Je reformule sans corriger : « Si je comprends bien, tu trouves ça injuste. » Et si j'ai crié, je le reconnais."}, "droits": {"t": "Une limite courte, toujours la même, et une autre chose à faire : « On ne tape pas. Viens, on tape sur le tambour. »", "p": "J'accueille l'envie et je garde la règle : « Tu avais très envie de rester. C'est difficile. Et on part maintenant. »", "e": "J'explique pourquoi, puis je lui demande son avis. Si la règle est dépassée, on cherche ensemble la conséquence logique.", "a": "On négocie ce qui peut l'être et je nomme ce qui ne l'est pas : « L'heure, on en discute. Me prévenir, ça reste. »"}, "equilibre": {"t": "S'il pleure et que je sature, je le pose en sécurité dans son lit, je sors souffler 2 minutes et j'appelle quelqu'un si ça dure.", "p": "On se crée un temps calme côte à côte : lui ses livres, moi mon thé. « Là, on recharge nos piles. »", "e": "Je le dis avec des mots simples : « Je suis fatiguée, ce n'est pas à cause de toi. Donne-moi 15 minutes. »", "a": "Je lui demande un relais précis : « Ce soir je suis à plat. Tu t'occupes de la table ? » Sans lui faire porter mes soucis."}, "briller": {"t": "Je m'émerveille avec lui d'une toute petite chose qu'il a faite, avec mon visage autant qu'avec mes mots.", "p": "Au coucher : « Moi aujourd'hui, j'ai aimé quand tu… Et toi, c'était quoi ton moment préféré ? »", "e": "Je lui rappelle une fois où il y est arrivé : « Tu te souviens, le vélo ? Au début non plus, ça ne marchait pas. »", "a": "Je m'intéresse à ce qui le passionne, même si ce n'est pas mon monde : « Montre-moi, j'ai envie de comprendre. »"}};   // « Quand ça coince » : une idée par pétale et par âge (textes validés le 16 déc. 2026)
  function coupDePouce(p) {
    const A = COINCE[p.id], ages = A ? AGES.filter(([k]) => agesDistincts().includes(k)) : [];
    const court = Array.isArray(p.pratiquesCourtes) && p.pratiquesCourtes.length;
    const idees = ages.length
      ? ages.map(([k, t]) => { const n = prenomsParAge(k); return `<li class="cp-age" style="--a:${BANDC[k]}"><i aria-hidden="true">${icoAge(k, 34)}</i><span><b>${esc(n.length ? jointNoms(n) : t.split(' · ')[0])}</b>${esc(A[k])}</span></li>`; })
      : court
      ? p.pratiquesCourtes.slice(0, 3).map(x => `<li><i aria-hidden="true">${icone(x.i)}</i><span>${esc(x.t)}</span></li>`)
      : (p.pratiques || []).map(x => `<li><span>${esc(x)}</span></li>`);
    if (!idees.length && !p.phrase && !p.note) return '';
    return `<details class="coup-pouce" style="--puce:${esc(p.couleur)}">
      <summary><i aria-hidden="true">💡</i><span><b>Quand ça coince à la maison</b><small>${ages.length ? (ages.length > 1 ? 'Une idée par âge' : 'Une idée') : '3 idées'} et une phrase à lui dire</small></span><em aria-hidden="true">›</em></summary>
      ${idees.length ? `<ul>${idees.join('')}</ul>` : ''}
      ${p.phrase ? `<p class="cp-phrase">${esc(p.phrase)}</p>` : ''}
      ${p.note ? `<div class="note-soutien">${esc(p.note)}</div>` : ''}
    </details>`;
  }
  let courantJour = null;
  const texteCarte = (p, d) => { const nb = nbJoursFaits(d); return dessinCarte(p, d) + (nb >= SEUIL_CARTE ? ' Carte gagnée !' : ` Carte à gagner · ${nb} jour${nb > 1 ? 's' : ''} sur ${SEUIL_CARTE}`); };
  /* Carte à gagner : 5 petits ronds qui se remplissent, au lieu d'une pastille de texte */
  const carteDots = (p, d) => { const nb = nbJoursFaits(d), ok = nb >= SEUIL_CARTE; return `<span aria-hidden="true">${dessinCarte(p, d)}</span> ` + (ok ? '<b>Carte gagnée</b><span class="sr"> · voir mes cartes</span>' : `<span aria-hidden="true" class="pts">${[...Array(SEUIL_CARTE)].map((_, k) => `<i class="pt${k < nb ? ' plein' : ''}"></i>`).join('')}</span> <span class="lib" aria-hidden="true">carte à gagner</span><span class="sr">Carte à gagner : ${nb} jour${nb > 1 ? 's' : ''} sur ${SEUIL_CARTE} · voir mes cartes</span>`) + ' <span class="chev" aria-hidden="true">›</span>'; };
  function vueSemaine(param, jr) {
    const A = petaleActif(); if (!A) return vueChoixPetale();
    const { p, debut } = A, L = defisDe(p), n = L.length; if (!n) return vueIntrouvable();
    const nj = Math.max(0, Math.round((jour(new Date()) - new Date(debut + 'T00:00:00')) / 864e5));
    const base = Math.floor(nj / 7) % n, idx = (param === undefined || param === '') ? base : Math.min(Math.max(Number(param) || 0, 0), n - 1);
    const d = L[idx], couleur = p.couleur, ens = p.ensemble;
    const nbCartes = D.defis.filter(x => nbJoursFaits(x) >= SEUIL_CARTE).length;
    const choix = petalesChoisissables().length > 1 ? `<details class="choix-petale"><summary>Mon pétale du moment : <b>${esc(p.titre)}</b> · changer</summary><div class="choix-grille">${boutonsPetales(p.id)}</div></details>` : '';
    const lienCartes = `<a class="btn discret" href="#/cartes">🃏 Ma collection (${nbCartes})</a>`;
    const nav = `<div class="nav-defis">
        <a class="btn discret" href="#/semaine/${(idx - 1 + n) % n}">← Précédent</a>
        ${idx !== base ? '<a class="btn discret" href="#/semaine">Aujourd\'hui</a>' : ''}
        <a class="btn discret" href="#/semaine/${(idx + 1) % n}">Suivant →</a>
      </div>`;
    const bilan = ens ? `<a class="carte teinte" href="#/petale/${p.id}/bilan" style="display:block;text-decoration:none;background:${p.couleur}">
        <span class="etiquette">Bilan du pétale</span>
        <p style="margin:0">Le parent, puis chaque enfant. Touchez pour ouvrir directement le bilan.</p></a>` : '';
    if (idx !== base) { // aperçu d'une autre semaine du même pétale
      courantJour = null;
      const liste = (d.jours || []).length ? `<p class="plus"><b>Les gestes de la semaine :</b></p><ul class="gestes-liste"><li><b>Jour 1</b> : ${esc(d.titre)}</li>${d.jours.map((g, k) => `<li><b>Jour ${k + 2}</b> : ${esc(g.titre)}</li>`).join('')}</ul>` : '';
      return `<section class="vue">
      <h1><span class="surligne" style="--hl:var(--vert)">Aujourd'hui</span></h1>${choix}
      <div class="grille2"><div>
      <div class="defi" style="background:${couleur}">
        <span class="etiquette">Semaine ${idx + 1} sur ${n} · ${esc(p.titre)}</span>
        <h2>${esc(d.titre)}</h2>
        <p class="duree">⏱ ${esc(d.duree)}</p>
        ${objectifHtml(d)}
        <p style="margin:0">${esc(d.consigne)}</p>
        ${liste}
        ${faconsHtml(d.facons)}
      </div>
      </div><div>${nav}${bilan}${lienCartes}</div></div></section>`;
    }
    const auj = nj % 7, i = (jr !== undefined && jr >= 0 && jr <= auj) ? jr : auj;
    const g = geste(d, i), F = charger().defisFaits || {}, fait = !!F[cleJour(d, i)], nb = nbJoursFaits(d);
    courantJour = { d, i, auj, debut, nj };
    const etiquette = i === auj ? 'Le défi du jour' : 'À rattraper · ' + nomJourDe(debut, nj, i);
    const we = ens && [0, 6].includes(new Date().getDay());
    return `<section class="vue jour-simple" style="--puce:${esc(couleur)}">
      <aside class="bienvenue-simple" aria-label="Bienvenue">
        <h1><span class="av-brille av-bienvenue" aria-label="Bienvenue">${[...'Bienvenue'].map((l, i) => `<b aria-hidden="true" style="--c:${['#f49f4c', '#a4c2e7', '#f5abaf', '#cbe1b6', '#b8aed7', '#a8dbeb'][i % 6]};--i:${i}">${l}</b>`).join('')}</span></h1>
      </aside>
      <div class="defi defi-cadre" data-p="${esc(p.id)}">
        <p class="jour-petale haut"><img src="p-${esc(p.id)}.png" alt="" width="28" height="28"> ${esc(p.titre)} · ⏱ ${esc(g.duree)}</p>
        ${i === auj ? '' : `<span class="etiquette">${etiquette}</span>`}
        <h2>${esc(g.titre)}</h2>
        <p class="consigne">${esc(g.consigne)}</p>
        <div class="rang-c">
          <div class="rang-fait"><label class="coche"><input type="checkbox" id="fait" data-cle="${esc(cleJour(d, i))}" ${fait ? 'checked' : ''}> Fait en famille</label></div>
          ${(g.facons || d.facons) ? '<button type="button" class="facons-btn" aria-expanded="false" aria-label="À chacun sa façon" title="À chacun sa façon">▶</button>' : ''}
          ${OBJECTIFS[d.id] ? '<button type="button" class="pourquoi" aria-expanded="false" aria-label="Pourquoi ?" title="Pourquoi ?">🎯</button>' : ''}
        </div>
        <div class="facons-panneau" hidden>${faconsHtml(g.facons || d.facons, true)}</div>
        ${OBJECTIFS[d.id] ? `<p class="pourquoi-bulle" hidden><b>🎯 Pour quoi faire ?</b> ${esc(OBJECTIFS[d.id])}</p>` : ''}
        <a class="carte-a-gagner" href="#/cartes" aria-live="polite">${carteDots(p, d)}</a>
      </div>
      <div class="semaine-simple">
        <div class="jpuces" role="group" aria-label="Les 7 jours de la semaine">${pucesSemaine(d, i, auj, debut, nj)}</div>
        <p class="jmsg">${messageSemaine(nb)}</p>
      </div>
      <div class="bilan-jour">${rangLien(`#/petale/${p.id}/bilan`, '📝', titreBilan(), "Un visage, un mot, c'est tout", 'bilan-j')}</div>
      ${coupDePouce(p)}
      ${we ? rangLien(`#/petale/${p.id}/ensemble`, '🎈', 'Plus de temps ce week-end ?', esc(ens.titre)) : ''}
    </section>`;
  }
  /* « Pour quoi faire ? » : le but de chaque défi, en mots simples à redire à l'enfant */
  const OBJECTIFS = {
 "organisation-1": "Pour que le matin soit plus calme : quand tout est prêt, on part sans courir ni se disputer.",
 "organisation-2": "Pour rendre les moments qui coincent plus doux : une chanson, ça donne envie de s'y mettre.",
 "organisation-3": "Pour apprendre à se lancer tout seul : c'est le minuteur qui dit quand s'arrêter, plus besoin de gronder.",
 "organisation-4": "Pour retrouver ses affaires sans chercher ni s'énerver : une place pour chaque chose, et tout le monde est plus tranquille.",
 "organisation-5": "Pour voir tout ce qu'on sait déjà faire tout seul, et prendre confiance en soi.",
 "emotions-1": "Pour mettre des mots sur ce qu'on ressent : comme la météo, une émotion passe, et quand on la dit, elle pèse moins lourd.",
 "emotions-2": "Pour apprendre à se calmer : respirer doucement fait redescendre la colère, comme un ballon qui se dégonfle.",
 "emotions-3": "Pour dire ce qu'on ressent sans avoir besoin de grands mots : la couleur parle à notre place.",
 "emotions-4": "Pour apprendre à dire ce dont on a besoin quand ça ne va pas, et à respecter ce dont les autres ont besoin.",
 "emotions-5": "Pour découvrir qu'on peut se faire du bien tout seul avec la musique quand l'humeur change.",
 "apprentissages-1": "Pour montrer à l'enfant qu'il sait des choses et qu'il peut les transmettre : ça donne confiance et envie d'apprendre.",
 "apprentissages-2": "Pour découvrir de nouveaux mots en s'amusant et donner envie de comprendre le monde.",
 "apprentissages-3": "Pour apprendre en jouant, et voir que chacun sait des choses intéressantes.",
 "apprentissages-4": "Pour donner le goût de lire : chacun dans son livre, mais tous ensemble.",
 "apprentissages-5": "Pour comprendre qu'on a le droit de ne pas réussir tout de suite : « pas encore » veut dire qu'on va y arriver.",
 "liens-1": "Pour que l'enfant se sente important et écouté : dix minutes rien qu'à lui, c'est un vrai cadeau.",
 "liens-2": "Pour mieux se connaître en riant ensemble, et se découvrir des choses nouvelles les uns sur les autres.",
 "liens-3": "Pour être vraiment ensemble le temps d'un repas : on se regarde, on se parle, on s'écoute.",
 "liens-4": "Pour partager ses souvenirs et apprendre à s'écouter les uns les autres.",
 "liens-5": "Pour se faire confiance : quand on partage un petit secret, on se sent plus proches.",
 "droits-1": "Pour que l'enfant apprenne à choisir et sente que son avis compte.",
 "droits-2": "Pour apprendre que chacun a le droit de donner son idée, et qu'on décide mieux ensemble.",
 "droits-3": "Pour que chacun sache qu'il peut arrêter quand il n'a plus envie, et qu'on le respecte.",
 "droits-4": "Pour apprendre que son corps nous appartient et qu'on a le droit de dire non.",
 "droits-5": "Pour apprendre à dire merci et à remarquer ceux qui nous écoutent, parce qu'être écouté fait du bien.",
 "equilibre-1": "Pour apprendre à se reposer à sa façon quand on est fatigué ou énervé.",
 "equilibre-2": "Pour se changer les idées et faire du bien au corps et à la tête grâce à l'air frais.",
 "equilibre-3": "Pour se réveiller en douceur et écouter son corps.",
 "equilibre-4": "Pour regarder autour de soi, reposer ses yeux et profiter du temps ensemble.",
 "equilibre-5": "Pour mieux dormir et être en forme le lendemain.",
 "briller-1": "Pour voir ce qu'on a réussi dans la journée, même petit, et finir la journée avec de la fierté.",
 "briller-2": "Pour comprendre qu'essayer compte autant que réussir, et oser recommencer sans avoir peur de se tromper.",
 "briller-3": "Pour être fier de soi et partager sa joie avec ceux qu'on aime.",
 "briller-4": "Pour prendre confiance avant un moment difficile : le corps aide la tête à se sentir fort.",
 "briller-5": "Pour reconnaître ses qualités et savoir les nommer."
};
  const objectifHtml = d => OBJECTIFS[d.id] ? `<details class="pc-facons defi-objectif"><summary>🎯 Pour quoi faire ?</summary><p>${esc(OBJECTIFS[d.id])}</p></details>` : '';
  function lierSemaine() {
    $app.querySelectorAll('.choix-p').forEach(b => b.addEventListener('click', () => {
      const S = charger(), id = b.dataset.petale;
      if (!(S.actif && S.actif.id === id)) choisirPetale(id);
      rendre();
    }));
    const fb = $app.querySelector('.facons-btn'); if (fb) fb.addEventListener('click', () => { const pn = $app.querySelector('.facons-panneau'); if (!pn) return; pn.hidden = !pn.hidden; fb.setAttribute('aria-expanded', String(!pn.hidden)); });
    const bp = $app.querySelector('.pourquoi'); if (bp) bp.addEventListener('click', () => { const bu = $app.querySelector('.pourquoi-bulle'); if (!bu) return; bu.hidden = !bu.hidden; bp.setAttribute('aria-expanded', String(!bu.hidden)); });
    const c = $app.querySelector('#fait'); if (!c || !courantJour) return;
    const { d, i, auj, debut, nj } = courantJour;
    c.addEventListener('change', () => {
      const S = charger(), cle = cleJour(d, i); if (c.checked) S.defisFaits[cle] = iso(new Date()); else delete S.defisFaits[cle]; sauver();
      const bande = $app.querySelector('.jpuces'); if (bande) bande.innerHTML = pucesSemaine(d, i, auj, debut, nj);
      const m = $app.querySelector('.jmsg'); if (m) m.textContent = messageSemaine(nbJoursFaits(d));
      const g = $app.querySelector('.carte-a-gagner'), A = petaleActif(); if (g && A) g.innerHTML = carteDots(A.p, d);
    });
  }

  /* ----- Cartes étincelles : personnages (un par pétale) et stickers à imprimer ----- */
  const ENCRE = '#5b5460';
  const visageCarte = (cx, cy, s = 1) => `<g aria-hidden="true"><circle cx="${cx - 9 * s}" cy="${cy}" r="${3.4 * s}" fill="#3a3340"/><circle cx="${cx + 9 * s}" cy="${cy}" r="${3.4 * s}" fill="#3a3340"/><path d="M${cx - 7 * s} ${cy + 7 * s}Q${cx} ${cy + 15 * s} ${cx + 7 * s} ${cy + 7 * s}" fill="none" stroke="#3a3340" stroke-width="${2.4 * s}" stroke-linecap="round"/><ellipse cx="${cx - 16 * s}" cy="${cy + 6 * s}" rx="${4.5 * s}" ry="${3 * s}" fill="#f5abaf" opacity=".75"/><ellipse cx="${cx + 16 * s}" cy="${cy + 6 * s}" rx="${4.5 * s}" ry="${3 * s}" fill="#f5abaf" opacity=".75"/></g>`;
  /* Chaque personnage est dessiné dans un carré de 100 x 100, avec la couleur de son pétale. */
  function personnage(id, c) {
    const T = `stroke="${ENCRE}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"`;
    switch (id) {
      case 'emotions': // Nuagette : un nuage avec un petit soleil qui dépasse
        return `<g ${T}><circle cx="76" cy="26" r="12" fill="#f8c94a"/><path d="M76 8v-4M76 48v-4M58 26h-4M98 26h-4M63 13l-3-3M89 39l3 3M89 13l3-3" fill="none"/>
          <circle cx="32" cy="62" r="19" fill="${c}"/><circle cx="52" cy="50" r="23" fill="${c}"/><circle cx="72" cy="63" r="17" fill="${c}"/><rect x="18" y="58" width="68" height="24" rx="12" fill="${c}"/></g>
          <g fill="${c}"><circle cx="32" cy="62" r="17.5"/><circle cx="52" cy="50" r="21.5"/><circle cx="72" cy="63" r="15.5"/><rect x="19.5" y="59.5" width="65" height="21" rx="10.5"/></g>${visageCarte(52, 62)}`;
      case 'apprentissages': // Pousse : une petite boule avec une pousse sur la tête et des lunettes
        return `<g ${T}><path d="M50 32V20" fill="none"/><path d="M50 22C40 22 34 14 34 8c8 0 16 4 16 14z" fill="#8cc36b"/><path d="M50 22c10 0 16-8 16-14-8 0-16 4-16 14z" fill="#a6d68a"/>
          <circle cx="50" cy="62" r="29" fill="${c}"/><circle cx="40" cy="60" r="9" fill="#fff" fill-opacity=".6"/><circle cx="60" cy="60" r="9" fill="#fff" fill-opacity=".6"/><path d="M49 60h2" fill="none"/></g>
          <g aria-hidden="true"><circle cx="40" cy="60" r="3.3" fill="#3a3340"/><circle cx="60" cy="60" r="3.3" fill="#3a3340"/><path d="M43 72Q50 79 57 72" fill="none" stroke="#3a3340" stroke-width="2.4" stroke-linecap="round"/></g>`;
      case 'liens': // Câlinou : deux têtes rondes qui se rapprochent, un cœur au-dessus
        return `<g ${T}><path d="M50 30C50 30 38 22 38 14a6 6 0 0 1 12-1 6 6 0 0 1 12 1c0 8-12 16-12 16z" fill="#ef7f9c"/>
          <circle cx="33" cy="64" r="22" fill="${c}"/><circle cx="67" cy="64" r="22" fill="${c}"/></g>
          <g fill="${c}"><circle cx="33" cy="64" r="20.7"/><circle cx="67" cy="64" r="20.7"/></g>${visageCarte(30, 62, .72)}${visageCarte(70, 62, .72)}`;
      case 'droits': // Stoppi : une boule avec la main levée pour dire « stop » gentiment
        return `<g ${T}><circle cx="44" cy="64" r="28" fill="${c}"/>
          <rect x="68" y="14" width="20" height="26" rx="9" fill="#fff"/><rect x="68" y="6" width="5" height="16" rx="2.5" fill="#fff"/><rect x="74.5" y="3" width="5" height="18" rx="2.5" fill="#fff"/><rect x="81" y="6" width="5" height="16" rx="2.5" fill="#fff"/>
          <path d="M70 52C64 50 62 44 66 40" fill="none"/></g>${visageCarte(44, 62)}`;
      case 'equilibre': // Zenou : yeux fermés, une feuille sur la tête, des vagues douces
        return `<g ${T}><ellipse cx="50" cy="60" rx="31" ry="27" fill="${c}"/><path d="M50 33c-2-10 4-18 14-20 2 10-4 18-14 20z" fill="#8cc36b"/>
          <path d="M20 90q7-7 15 0t15 0 15 0 15 0" fill="none" stroke="#7fb8d6"/></g>
          <g aria-hidden="true" fill="none" stroke="#3a3340" stroke-width="2.4" stroke-linecap="round"><path d="M33 58q6 6 12 0M55 58q6 6 12 0M43 72Q50 79 57 72"/></g><ellipse cx="30" cy="68" rx="4.5" ry="3" fill="#f5abaf" opacity=".75"/><ellipse cx="70" cy="68" rx="4.5" ry="3" fill="#f5abaf" opacity=".75"/>`;
      case 'briller': { // Étoilou : une étoile avec un grand sourire
        const pts = []; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 21 : 44; pts.push((50 + r * Math.cos(a)).toFixed(1) + ',' + (54 + r * Math.sin(a)).toFixed(1)); }
        return `<g ${T}><polygon points="${pts.join(' ')}" fill="${c}"/></g>${visageCarte(50, 54, 1.05)}<g ${T} fill="#f8c94a"><path d="M10 14l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M90 78l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z"/></g>`; }
      default: // Rangi (organisation) : une boîte bien rangée avec une coche
        return `<g ${T}><rect x="20" y="36" width="60" height="46" rx="8" fill="${c}"/><rect x="15" y="24" width="70" height="16" rx="6" fill="#fff" fill-opacity=".85"/><path d="M42 24v16M58 24v16" fill="none" stroke="#f49f4c"/>
          <circle cx="82" cy="30" r="12" fill="#8cc36b"/><path d="M76 30l4 4 8-8" fill="none" stroke="#fff" stroke-width="3.4"/></g>${visageCarte(50, 62)}`;
    }
  }
  /* Une illustration par défi (dans l'ordre : -1 à -5), l'icône du pétale dans le coin. */
  const DESSINS_CARTES = {
    emotions: ['⛅', '🎈', '🎨', '🤗', '🎵'],
    organisation: ['🎒', '🎶', '⏱️', '👟', '👏'],
    apprentissages: ['🎓', '💬', '🤔', '📖', '💪'],
    liens: ['👑', '😂', '🍝', '📸', '🤫'],
    droits: ['⚖️', '🗳️', '✋', '🛡️', '👂'],
    equilibre: ['☕', '🌳', '🐱', '🚶', '🌙'],
    briller: ['🏆', '🚀', '🎤', '🦸', '⚡']
  };
  const dessinCarte = (p, x) => (DESSINS_CARTES[p.id] || [])[Number((/-(\d+)$/.exec(x.id) || [])[1]) - 1] || '🃏';
  /* Une carte étincelle = un sticker rectangulaire à découper (58 x 68 mm). Doré si les 7 jours ont été vécus. */
  function autocollantCarte(p, x, nb) {
    const or = nb >= 7, l = coupe(x.titre, 17, 4);
    while (l.length > 1 && /^[»!?.]+$/.test(l[l.length - 1])) l[l.length - 2] += ' ' + l.pop();
    const fs = l.length > 2 ? 14.5 : 17, ih = fs * 1.28, y0 = 177 - (l.length - 1) * ih / 2 + fs * 0.35;
    return `<svg viewBox="0 0 200 234" class="stk" role="img" aria-label="Carte ${esc(x.titre)}">
      <rect x="3" y="3" width="194" height="228" rx="26" fill="#fff" stroke="#8d8795" stroke-width="2.4" stroke-dasharray="9 7"/>
      <rect x="12" y="12" width="176" height="210" rx="20" fill="${p.couleur}" fill-opacity=".38"/>
      <circle cx="92" cy="84" r="54" fill="#fff" fill-opacity=".75"/>
      <text x="92" y="109" text-anchor="middle" font-size="72">${dessinCarte(p, x)}</text>
      <image href="p-${esc(p.id)}.png" x="142" y="97" width="42" height="42"/>
      <rect x="18" y="146" width="164" height="62" rx="18" fill="#fff"/>
      ${or ? '<text x="31" y="167" text-anchor="middle" font-size="17" fill="#e9b949">★</text>' : ''}
      ${l.slice(0, 3).map((t, i) => `<text x="100" y="${(y0 + i * ih).toFixed(1)}" text-anchor="middle" font-family="Quicksand, sans-serif" font-size="${fs}" font-weight="700" fill="#2E2A2A">${esc(t)}</text>`).join('')}
      <text x="100" y="222" text-anchor="middle" font-family="Quicksand, sans-serif" font-size="10.5" font-weight="600" fill="#6f6767">${or ? '7 jours sur 7 · © BRILLE' : 'Étincelle · © BRILLE'}</text>
    </svg>`;
  }
  const cartesGagnees = () => D.petales.filter(p => p.ouvert).flatMap(p => (p.defis || []).slice().sort((a, b) => a.id.localeCompare(b.id)).map(x => ({ p, x, nb: nbJoursFaits(x) }))).filter(o => o.nb >= SEUIL_CARTE);
  function htmlStickers(seul) {
    const l = cartesGagnees().filter(o => !seul || o.p.id === seul), pages = [];
    for (let i = 0; i < l.length; i += 9) pages.push(l.slice(i, i + 9));
    return pages.map((pg, n) => `<section class="impr-feuille stk-feuille"><h1>Mes cartes étincelles</h1>
      <p class="aff-sous">Découpez chaque carte le long du trait. Collez-la sur votre fleur d'aventure, dans un cahier ou sur le frigo.${pages.length > 1 ? ` (feuille ${n + 1} sur ${pages.length})` : ''}</p>
      <div class="stk-grille">${pg.map(o => autocollantCarte(o.p, o.x, o.nb)).join('')}</div>
      <p class="aff-sous stk-pied">${esc(nomsFamille() || 'Notre famille')} · © BRILLE, tous droits réservés</p></section>`).join('');
  }

  /* ----- Carte au trésor : une par pétale, 5 cases mystère, un coffre et un bon à remplir en famille ----- */
  const TRESORS = {
    emotions: ['une soirée cocon', 'une cabane de coussins, un plaid et un chocolat chaud'],
    organisation: ['une matinée sans se presser', 'un petit-déjeuner de fête préparé ensemble'],
    apprentissages: ['une sortie découverte choisie par l\'enfant', 'la bibliothèque, une ferme ou un musée'],
    liens: ['un rendez-vous en tête à tête', 'une heure rien que le parent et l\'enfant'],
    droits: ['la journée « c\'est moi qui décide »', 'l\'enfant choisit le menu, le jeu et le film'],
    equilibre: ['un pique-nique sans écran', 'dehors quand il fait beau, par terre dans le salon l\'hiver'],
    briller: ['une soirée spectacle', 'l\'enfant montre son talent, toute la famille applaudit']
  };
  const parchemin = (contenu, [fond, bord] = ['#f8ecd0', '#b98f58']) => `<section class="impr-feuille"><svg class="tresor-svg" viewBox="0 0 210 297" font-family="Quicksand, sans-serif" font-weight="700" fill="#5a3d24">
    <rect x="5" y="5" width="200" height="287" rx="10" fill="${fond}" stroke="${bord}" stroke-width="1.2"/>${contenu}
    <text x="105" y="288" text-anchor="middle" font-size="2.6" opacity=".75">© BRILLE, tous droits réservés · Rindra Tsiory</text></svg></section>`;
  const enTetePetale = p => { const l = coupe(p.titre, 34, 2); return `<image href="p-${esc(p.id)}.png" x="100.5" y="30" width="9" height="9"/>${l.map((t, i) => `<text x="105" y="${46 + i * 6}" text-anchor="middle" font-size="5.6">${esc(t)}</text>`).join('')}`; };
  const DECORS = {
    emotions: ['L\'île des émotions', ['🌈', '🎈', '🐚', '🌴']],
    organisation: ['Le village bien rangé', ['🏡', '⏰', '🌻', '🐓']],
    apprentissages: ['La forêt des savoirs', ['🦉', '🌲', '✏️', '🍄']],
    liens: ['La clairière des liens', ['🏕️', '🐝', '🌼', '🦊']],
    droits: ['Le royaume des droits', ['🏰', '👑', '🐉', '🛡️']],
    equilibre: ['La montagne du calme', ['🏔️', '🦋', '🌸', '🌙']],
    briller: ['La galaxie des étoiles', ['🚀', '🪐', '⭐', '🛸']]
  };
  const melange = (h, k, base) => '#' + [1, 3, 5].map(i => Math.round(parseInt(h.substr(i, 2), 16) * k + base * (1 - k)).toString(16).padStart(2, '0')).join('');
  function enTeteTresor(p, nom) {
    const F = charger().defisFaits || {}, L = defisDe(p);
    const dates = L.flatMap(x => [0, 1, 2, 3, 4, 5, 6].map(i => F[cleJour(x, i)])).filter(v => /^\d{4}-\d{2}-\d{2}$/.test(v)).sort();
    const fr = v => new Date(v + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ');
    let quand = 'Commencée le : ....................';
    if (dates.length) quand = L.length && L.every(x => nbJoursFaits(x) >= SEUIL_CARTE) ? `Du ${fr(dates[0])} au ${fr(dates[dates.length - 1])}` : `Commencée le ${fr(dates[0])}`;
    const n = nomsFamille(), qui = n || 'Famille : ....................', fs = Math.min(5.2, 175 / Math.max(1, qui.length * .55));
    return `<image href="p-${esc(p.id)}.png" x="14" y="13" width="14" height="14"/>
    <text x="105" y="29" text-anchor="middle" font-size="5.6">${esc(nom)}</text>
    <text x="105" y="38.5" text-anchor="middle" font-size="${fs.toFixed(1)}">${esc(qui)}</text>
    <text x="105" y="46" text-anchor="middle" font-size="4" font-weight="500">${quand}</text>`;
  }
  function htmlTresor(p) {
    const [nom, D4] = DECORS[p.id] || [p.titre, ['🧭', '⛵', '🐚', '🌴']];
    const c = /^#[0-9a-f]{6}$/i.test(p.couleur) ? p.couleur : '#f49f4c', trait = melange(c, .5, 0), q = p.id === 'liens' ? '#e3c93a' : c;
    const cases = [[18, 56], [134, 72], [20, 134], [134, 150], [24, 212]];
    return parchemin(`<text x="105" y="20" text-anchor="middle" font-size="11">Notre carte au trésor</text>${enTeteTresor(p, nom)}
    <path d="M76 90 C105 70 108 100 134 104 C170 135 115 140 78 162 C100 187 110 168 134 184 C125 228 105 228 82 244 C105 278 125 278 158 256" fill="none" stroke="${trait}" stroke-width="1.3" stroke-dasharray="3.5 3" stroke-linecap="round"/>
    ${cases.map(([x, y], n) => `<rect x="${x}" y="${y}" width="58" height="68" rx="8" fill="#fffaf0" stroke="${trait}" stroke-width=".8" stroke-dasharray="2.6 2"/>
      <text x="${x + 29}" y="${y + 43}" text-anchor="middle" font-size="32" fill="${q}">?</text>
      <text x="${x + 29}" y="${y + 58}" text-anchor="middle" font-size="3.6" opacity=".7">Colle ta carte ici</text>
      <circle cx="${x + 5}" cy="${y + 5}" r="7" fill="${esc(p.couleur)}" stroke="#fff" stroke-width="1"/><text x="${x + 5}" y="${y + 7.4}" text-anchor="middle" font-size="7">${n + 1}</text>`).join('')}
    <text x="172" y="264" text-anchor="middle" font-size="27">🎁</text>
    <text x="171" y="277" text-anchor="middle" font-size="4.6">Notre trésor nous attend…</text>
    <text x="105" y="62" text-anchor="middle" font-size="10">${D4[0]}</text><text x="102" y="203" font-size="10">${D4[3]}</text><text x="184" y="55" font-size="10">${D4[1]}</text><text x="86" y="128" font-size="8">${D4[2]}</text>`, [melange(c, .28, 255), trait]);
  }
  function htmlBon(p) {
    const T = TRESORS[p.id] || ['un moment en famille', 'à vous de l\'inventer'], idee = coupe(T[1], 46, 3);
    const champ = (y, t) => `<text x="28" y="${y}" font-size="6">${t}</text><line x1="28" x2="182" y1="${y + 16}" y2="${y + 16}" stroke="#a0784a" stroke-width=".5" stroke-dasharray="1.6 1.6"/>`;
    return parchemin(`<text x="105" y="24" text-anchor="middle" font-size="12">Notre trésor</text>${enTetePetale(p)}
    <text x="105" y="94" text-anchor="middle" font-size="34">🎁</text>
    <text x="105" y="116" text-anchor="middle" font-size="5.2">À nous de préparer notre moment :</text>
    <text x="105" y="128" text-anchor="middle" font-size="7" fill="#a0522d">${esc(T[0])}</text>
    ${idee.map((t, i) => `<text x="105" y="${141 + i * 6}" text-anchor="middle" font-size="4.6" font-weight="500">${esc(t)}</text>`).join('')}
    <text x="105" y="162" text-anchor="middle" font-size="4.2" font-weight="500" opacity=".8">… ou inventons le nôtre !</text>
    ${champ(184, 'Notre bon pour :')}${champ(216, 'On le vivra le :')}${champ(248, 'Qui prépare avec qui :')}`);
  }
  /* La même carte au trésor, à l'écran : les cartes gagnées s'y collent toutes seules */
  function tresorEcran(p, impression) {
    const pos = [[18, 56], [134, 72], [20, 134], [134, 150], [24, 212]], L = defisDe(p), A = petaleActif();
    let cours = -1;
    if (!impression && A && A.p.id === p.id && L.length) cours = Math.floor(Math.max(0, Math.round((jour(new Date()) - new Date(A.debut + 'T00:00:00')) / 864e5)) / 7) % L.length;
    const colle = L.slice(0, 5).map((x, n) => {
      const nb = nbJoursFaits(x), [a, b] = pos[n];
      if (nb >= SEUIL_CARTE) { const g = `<g class="tresor-colle" style="--i:${n}">${autocollantCarte(p, x, nb).replace('<svg ', `<svg x="${a}" y="${b}" width="58" height="68" `)}</g>`; return impression ? g : `<a href="#/passee/${esc(p.id)}/${n}" aria-label="Revoir la semaine : ${esc(x.titre)}">${g}</a>`; }
      return n === cours ? `<rect x="${a - 2}" y="${b - 2}" width="62" height="72" rx="10" fill="none" stroke="#e0707a" stroke-width="1.6"/><text x="${a + 29}" y="${b + 65}" text-anchor="middle" font-size="4" fill="#c2485a">Cette semaine</text>` : '';
    }).join('');
    return htmlTresor(p).replace('class="impr-feuille"', impression ? 'class="impr-feuille"' : 'class="tresor-ecran"').replaceAll('>Colle ta carte ici<', '><').replace('</svg></section>', colle + '</svg></section>');
  }
  function coffreTresor(p, ok, total) {
    const T = TRESORS[p.id] || ['un moment en famille', 'à vous de l\'inventer'];
    const carte = `<details class="coffre tresor-voir"><summary>🗺️ Voir notre carte au trésor</summary><div class="coffre-in">${tresorEcran(p)}
      ${ok ? `<button type="button" class="btn plein tresor-impr" data-type="tresor-cartes" data-id="${esc(p.id)}">🖨️ Imprimer avec nos cartes</button>` : ''}
      <button type="button" class="btn discret tresor-impr" data-type="tresor" data-id="${esc(p.id)}">✂️ Imprimer vierge, pour coller à la main</button></div></details>`;
    if (ok < total) return `<div class="coffre ferme">🔒 Notre trésor s'ouvrira dans ${total - ok} carte${total - ok > 1 ? 's' : ''}</div>${carte}`;
    return `<details class="coffre"><summary>🎁 Ouvrir notre trésor</summary><div class="coffre-in"><b>Bravo, vous avez ouvert votre trésor !</b>
      <p>À vous de préparer votre moment : <b>${esc(T[0])}</b>.</p><p>Une idée : ${esc(T[1])}. Ou inventez le vôtre.</p>
      <p>Vos 5 cartes sont découvertes : imprimez-les, découpez-les et collez-les sur votre carte au trésor.</p>
      <button type="button" class="btn plein tresor-impr" data-type="stickers" data-id="${esc(p.id)}" data-petale="1">🃏 Imprimer nos 5 cartes</button>
      <button type="button" class="btn plein tresor-impr" data-type="bon" data-id="${esc(p.id)}">🖨️ Imprimer notre bon</button></div></details>${carte}`;
  }

  /* ----- Ma collection de cartes ----- */
  function vueCartes() {
    const ouverts = D.petales.filter(p => p.ouvert && (p.defis || []).length); if (!ouverts.length) return vueIntrouvable();
    const total = ouverts.reduce((t, p) => t + p.defis.length, 0);
    const gagnees = ouverts.reduce((t, p) => t + p.defis.filter(x => nbJoursFaits(x) >= SEUIL_CARTE).length, 0);
    const actif = (petaleActif() || {}).p, idOuvert = actif ? actif.id : (ouverts.find(p => p.defis.some(x => nbJoursFaits(x) >= SEUIL_CARTE)) || ouverts[0]).id;
    const blocs = ouverts.map(p => {
      const liste = p.defis.slice().sort((a, b) => a.id.localeCompare(b.id)), ok = liste.filter(x => nbJoursFaits(x) >= SEUIL_CARTE).length;
      return `<details class="coll-petale" style="--c:${p.couleur}"${p.id === idOuvert ? ' open' : ''}><summary><h2><img src="p-${p.id}.png" alt="" width="32" height="32"> ${esc(p.titre)} <small>${ok}/${liste.length}</small></h2></summary>
        <div class="coll-cartes">${liste.map((x, n) => { const o = nbJoursFaits(x) >= SEUIL_CARTE; return o
          ? `<a class="coll-carte gagnee" href="#/passee/${esc(p.id)}/${n}"><span aria-hidden="true">${dessinCarte(p, x)}</span><b>${esc(x.titre)}</b><small class="revoir">Revoir</small></a>`
          : `<div class="coll-carte" aria-label="Carte à gagner"><span aria-hidden="true">🔒</span><b>?</b></div>`; }).join('')}</div>${coffreTresor(p, ok, liste.length)}</details>`;
    }).join('');
    return `<section class="vue">
      <h1><span class="surligne" style="--hl:var(--vert)">Ma collection</span></h1>
      <p class="petit" style="margin-top:0">${gagnees} carte${gagnees > 1 ? 's' : ''} sur ${total}. Une carte se gagne chaque semaine, dès ${SEUIL_CARTE} jours vécus en famille.</p>
      ${blocs}
      ${gagnees ? '<button type="button" class="btn plein" id="cartes-impr">🖨️ Imprimer mes cartes</button>' : ''}
      <a class="btn discret cartes-retour" href="#/">← Retour à aujourd'hui</a>
    </section>`;
  }
  /* ----- Une semaine passée : on y revient en touchant une carte gagnée ----- */
  function vuePassee(pid, idx) {
    const p = D.petales.find(q => q.id === pid && q.ouvert); if (!p) return vueIntrouvable();
    const L = defisDe(p), i0 = Math.min(Math.max(Number(idx) || 0, 0), L.length - 1), d = L[i0]; if (!d) return vueIntrouvable();
    const F = charger().defisFaits || {}, nb = nbJoursFaits(d), ok = nb >= SEUIL_CARTE;
    const dates = []; for (let k = 0; k < 7; k++) if (F[cleJour(d, k)]) dates.push(F[cleJour(d, k)]); dates.sort();
    const quand = dates.length ? (dates[0] === dates[dates.length - 1] ? `le ${dateCourte(dates[0])}` : `du ${dateCourte(dates[0])} au ${dateCourte(dates[dates.length - 1])}`) : '';
    const jours = [0, 1, 2, 3, 4, 5, 6].map(k => { const v = F[cleJour(d, k)]; return `<div class="pj${v ? ' fait' : ''}"><span aria-hidden="true">${v ? '✨' : '○'}</span><small>${v ? dateCourte(v) : 'Jour ' + (k + 1)}</small></div>`; }).join('');
    const gagnees = L.map((x, n) => ({ x, n })).filter(o => nbJoursFaits(o.x) >= SEUIL_CARTE);
    const prec = gagnees.filter(o => o.n < i0).pop(), suiv = gagnees.find(o => o.n > i0);
    return `<section class="vue jour-simple passee" style="--puce:${esc(p.couleur)}">
      <div class="defi defi-cadre" data-p="${esc(p.id)}">
        <p class="jour-petale haut"><img src="p-${esc(p.id)}.png" alt="" width="28" height="28"> ${esc(p.titre)}</p>
        <span class="etiquette">${ok ? '🃏 Carte gagnée' : 'Semaine non terminée'}${quand ? ' · ' + quand : ''}</span>
        <h2>${esc(d.titre)}</h2>
        <p class="consigne">${esc(d.consigne)}</p>
        <div class="passee-jours" role="group" aria-label="Les jours vécus">${jours}</div>
        <p class="passee-bilan">${nb} jour${nb > 1 ? 's' : ''} vécu${nb > 1 ? 's' : ''} sur 7 👏</p>
        <div class="rang-aide">${faconsHtml(d.facons)}${OBJECTIFS[d.id] ? '<button type="button" class="pourquoi" aria-expanded="false">🎯 Pourquoi ?</button>' : ''}</div>
        ${OBJECTIFS[d.id] ? `<p class="pourquoi-bulle" hidden><b>🎯 Pour quoi faire ?</b> ${esc(OBJECTIFS[d.id])}</p>` : ''}
        <div class="passee-nav">
          ${prec ? `<a class="btn discret" href="#/passee/${esc(p.id)}/${prec.n}">← Carte précédente</a>` : ''}
          <a class="btn discret" href="#/cartes">Ma collection</a>
          ${suiv ? `<a class="btn discret" href="#/passee/${esc(p.id)}/${suiv.n}">Carte suivante →</a>` : ''}
        </div>
      </div>
    </section>`;
  }
  function lierCartes() { $app.querySelectorAll('.tresor-impr').forEach(t => t.addEventListener('click', () => ouvrirImpression(t.dataset.type, t.dataset.id, t.dataset.petale ? { petale: t.dataset.id } : undefined))); const b = $app.querySelector('#cartes-impr'); if (b) b.addEventListener('click', () => { const o = D.petales.find(q => q.ouvert); if (o) ouvrirImpression('stickers', o.id); }); }

  /* ----- Plus ----- */
  let invitationInstall = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); invitationInstall = e; const b = document.getElementById('btn-install'); if (b) b.hidden = false; });
  // Le bouton « Installer Étincelle » : un seul écouteur pour toute la page, même si l'invitation arrive après l'affichage de « Plus ».
  document.addEventListener('click', async e => {
    const bt = e.target.closest && e.target.closest('#btn-install'); if (!bt) return;
    if (!invitationInstall) { bt.hidden = true; return; }
    try { invitationInstall.prompt(); await invitationInstall.userChoice; } catch { }
    invitationInstall = null; bt.hidden = true;
  });
  const dejaInstallee = () => { try { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; } catch { return false; } };
  /* ---------- Archives : tout ce qui concerne un pétale, rangé par date ---------- */
  const lireJeuArch = () => { try { return JSON.parse(localStorage.getItem('brille-etincelle-jeu') || 'null') || {}; } catch { return {}; } };
  const clePetale = (k, id) => k === id || String(k).indexOf(id + '@') === 0;
  const sousObjet = (o, id) => { const r = {}; Object.keys(o || {}).forEach(k => { if (clePetale(k, id)) r[k] = o[k]; }); return r; };
  function archivePetale(id) {
    const S = charger(), J = lireJeuArch();
    return {
      type: 'etincelle-archive-petale', v: 1, id, copie: iso(new Date()),
      bilans: (S.bilans || {})[id] || [], enfant: (S.enfant || {})[id] || [],
      defisFaits: sousObjet(S.defisFaits, id), ensembleFait: (S.ensembleFaits || {})[id] || '',
      parcours: (S.parcours || {})[id] || null, debut: (S.debuts || {})[id] || ((S.actif && S.actif.id === id) ? S.actif.debut : ''),
      jeu: { missions: (J.missions || {})[id] || '', cartes: (J.cartes || {})[id] || '', medailles: (J.medailles || {})[id] || '', parcoursFin: (J.parcoursFin || {})[id] || '', defis: sousObjet(J.defis, id) }
    };
  }
  const CLE_ARCH = 'brille-etincelle-archives';
  const lireArch = () => { try { return JSON.parse(localStorage.getItem(CLE_ARCH) || '{}') || {}; } catch { return {}; } };
  window.etincelleArchiver = id => { try { const o = lireArch(), a = archivePetale(id); a.auto = iso(new Date()); o[id] = a; localStorage.setItem(CLE_ARCH, JSON.stringify(o)); return true; } catch { return false; } };
  function lignesArchive(a) {
    const L = [];
    const mot = b => { if (b.n && b.d) L.push({ d: b.d, t: '✏️ ' + b.n, mot: 1 }); };
    const faces = l => l.filter(x => x >= 1 && x <= 5).map(x => `<i class="arch-vis-i" title="${esc(VISAGES[x - 1].t)}">${visage(x - 1)}</i>`).join('');
    const sem = new Map();
    (a.bilans || []).forEach(b => { const o = sem.get(b.w) || {}; o.p = b; sem.set(b.w, o); mot(b); });
    (a.enfant || []).forEach(b => { const o = sem.get(b.w) || {}; o.e = b; sem.set(b.w, o); mot(b); });
    sem.forEach(o => {
      const d = (o.p && o.p.d) || (o.e && o.e.d); if (!d) return;
      const fp = o.p ? faces([o.p.s, o.p.s2]) : '';
      const ve = o.e ? ((o.e.v || []).slice(0, o.e.k || (o.e.v || []).length)) : [];
      const fe = o.e ? faces(ve.some(x => x) ? ve : [o.e.s]) : '';
      if (fp || fe) L.push({ d, h: `<span class="arch-vis">${fp ? `<em>Parent</em>${fp}` : ''}${fe ? `<em>Enfants</em>${fe}` : ''}</span>` });
    });
    Object.keys(a.defisFaits || {}).forEach(k => { const d = a.defisFaits[k]; if (/^\d{4}-/.test(d)) L.push({ d, t: '✅ Défi fait' + (String(k).indexOf('@') > 0 ? ' (jour ' + (Number(String(k).split('@')[1]) + 1) + ')' : '') }); });
    if (a.ensembleFait && /^\d{4}-/.test(a.ensembleFait)) L.push({ d: a.ensembleFait, t: '👨‍👩‍👧 Moment ensemble vécu' });
    const j = a.jeu || {};
    if (/^\d{4}-/.test(j.cartes || '')) L.push({ d: j.cartes, t: '🃏 Carte collectionnée' });
    if (/^\d{4}-/.test(j.medailles || '')) L.push({ d: j.medailles, t: '🏅 Mois vécu ensemble' });
    const vus = new Set(); return L.filter(x => { const k = x.d + (x.t || x.h); if (vus.has(k)) return false; vus.add(k); return true; }).sort((x, y) => y.d.localeCompare(x.d));
  }
  const archiveVide = a => !lignesArchive(a).length && !a.debut;
  function vueArchives() {
    let ouvrir = ''; try { ouvrir = sessionStorage.getItem('etincelle-ouvrir-archives') || ''; } catch { }
    const blocs = D.petales.map(p => ({ p, a: archivePetale(p.id) })).filter(x => !archiveVide(x.a)).map(({ p, a }) => {
      const L = lignesArchive(a), ds = L.map(x => x.d).sort(), deb = a.debut || ds[0] || '', fin = ds[ds.length - 1] || '';
      const nb = (a.bilans || []).length + (a.enfant || []).length, nd = Object.keys(a.defisFaits || {}).length;
      const auto = (lireArch()[p.id] || {}).auto;
      return `<details class="arch-petale"${ouvrir && ouvrir.replace(/-\d+$/, '') === p.id ? ' open' : ''} style="--puce:${esc(p.couleur)}"><summary><img src="p-${p.id}.png" alt="" width="34" height="34"><span><b>${esc(p.titre)}</b><small>${deb ? 'Du ' + dateLongue(deb) : ''}${fin && fin !== deb ? ' au ' + dateLongue(fin) : ''} · ${nd} défi${nd > 1 ? 's' : ''} · ${nb} bilan${nb > 1 ? 's' : ''}</small></span></summary>
        ${auto ? `<p class="arch-auto">✅ Rangé automatiquement le ${dateLongue(auto)}</p>` : ''}<ul class="arch-liste">${L.map(x => `<li${x.mot ? ' class="arch-mot"' : ''}><time>${dateCourte(x.d)}</time><span>${x.h || esc(x.t)}</span></li>`).join('') || '<li><span>Pétale commencé.</span></li>'}</ul>
        <button type="button" class="btn discret plein arch-sauv" data-id="${esc(p.id)}">💾 Sauvegarder ce pétale</button></details>`;
    }).join('');
    return `<details class="carte carte-archives"${ouvrir ? ' open' : ''}><summary>📚 Mes archives</summary>
      <p class="petit">Tout ce que vous avez vécu sur un pétale, rangé par date. Sauvegardez-le : le fichier se retrouve même sur un nouveau téléphone.</p>
      ${blocs || '<p class="petit">Vos pétales vécus apparaîtront ici, au fil des défis et des bilans.</p>'}
      <label class="btn discret plein arch-imp">📂 Retrouver un pétale sauvegardé<input type="file" id="arch-importer" hidden></label>
      <p class="ok" id="arch-retour" role="status"></p></details>`;
  }
  function lierArchives() {
    try { sessionStorage.removeItem('etincelle-ouvrir-archives'); } catch { }
    const msg = t => { const r = $app.querySelector('#arch-retour'); if (r) r.textContent = t; };
    $app.querySelectorAll('.arch-sauv').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.id, p = petale(id), a = archivePetale(id);
      const blob = new Blob([JSON.stringify(a, null, 2)], { type: 'application/json' });
      const nom = `etincelle-petale-${id}-${iso(new Date())}.json`;
      const telecharger = () => { const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = nom; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(l.href), 2000); msg('« ' + (p ? p.titre : id) + ' » est sauvegardé : le fichier est dans les téléchargements. Gardez-le bien.'); };
      let f = null; try { f = new File([blob], nom, { type: 'application/json' }); } catch { }
      if (f && navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: 'Étincelle : ' + (p ? p.titre : id) }).then(() => msg('Sauvegarde envoyée. Gardez-la bien.')).catch(e => { if (!e || e.name !== 'AbortError') telecharger(); });
      else telecharger();
    }));
    const imp = $app.querySelector('#arch-importer'); if (!imp) return;
    imp.addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const a = JSON.parse(await f.text());
        if (!a || a.type !== 'etincelle-archive-petale' || !a.id) throw new Error('format');
        const S = charger(), id = a.id, fus = (x, y) => { const m = new Map(); [...(x || []), ...(y || [])].forEach(b => { if (b && b.w) m.set(b.w, b); }); return [...m.values()].sort((u, v) => u.w.localeCompare(v.w)); };
        S.bilans = S.bilans || {}; S.enfant = S.enfant || {}; S.defisFaits = S.defisFaits || {}; S.ensembleFaits = S.ensembleFaits || {}; S.parcours = S.parcours || {}; S.debuts = S.debuts || {};
        S.bilans[id] = fus(S.bilans[id], a.bilans); S.enfant[id] = fus(S.enfant[id], a.enfant);
        Object.assign(S.defisFaits, a.defisFaits || {}); if (a.ensembleFait) S.ensembleFaits[id] = a.ensembleFait;
        if (a.parcours && !S.parcours[id]) S.parcours[id] = a.parcours; if (a.debut && !S.debuts[id]) S.debuts[id] = a.debut;
        sauver();
        const J = lireJeuArch(), j = a.jeu || {}; ['missions', 'cartes', 'medailles', 'parcoursFin'].forEach(k => { if (j[k]) { J[k] = J[k] || {}; if (!J[k][id]) J[k][id] = j[k]; } });
        J.defis = Object.assign(J.defis || {}, j.defis || {});
        try { localStorage.setItem('brille-etincelle-jeu', JSON.stringify(J)); } catch { }
        msg('Pétale retrouvé. L\'application se recharge…'); setTimeout(() => location.reload(), 1200);
      } catch { msg('Ce fichier n\'est pas une sauvegarde de pétale Étincelle.'); }
    });
  }
  function vuePlus() {
    const c = D.config.contact || {};
    return `<section class="vue">
      <h1><span class="surligne" style="--hl:var(--vert)">Plus</span></h1>
      <div class="grille-cartes">
      ${D.admin ? vueIngenieure() : ''}
      <div class="plus-liens">
        ${(() => { const A = petaleActif(), cour = (A && A.p.parcours) ? A.p : D.petales.find(p => p.ouvert && p.parcours); return cour ? rangLien(`#/petale/${cour.id}/parcours`, '💪', 'Pour les plus courageuses', 'Un peu plus de temps ? Le parcours d\'un mois', 'courage') : ''; })()}
      </div>
      ${!D.admin && D.details && D.details.constellation ? '<div class="carte" style="background:#1f2a4d;color:#fff"><span class="etiquette">✨ Test en avant-première</span><h2 style="color:#fff">Constellation Étincelle</h2><p>Une aventure à vivre avec des foyers amis, saison après saison.</p><a class="btn plein" href="#/constellation">Ouvrir la Constellation</a></div>' : ''}
      ${D.essai && D.fin ? `<div class="carte"><span class="etiquette">Mon essai gratuit</span><p style="margin:0">Votre essai dure jusqu'au <b>${dateLongue(D.fin)}</b> (${joursRestants(D.fin) <= 1 ? 'dernier jour' : joursRestants(D.fin) + ' jours restants'}). Ce que vous notez reste sur votre appareil. Il vous a plu ? ${achatActif() ? 'Retrouvez les accès ci-dessous.' : `Écrivez à <a href="mailto:${esc((D.config.contact || {}).email || '')}">${esc((D.config.contact || {}).email || 'BRILLE')}</a> pour continuer.`}</p></div>` : ''}
      ${achatActif() ? `<details class="carte"><summary>Ouvrir d'autres pétales</summary>
        <p>Vous voulez prolonger d'autres thèmes à la maison ? Découvrez les accès disponibles.</p>
        <a class="btn plein" href="#/acces">Voir les accès</a>
      </details>` : ''}
      ${vueArchives()}
      <details class="carte carte-soutien"><summary>Besoin d'un soutien ?</summary>
        <p>Vous n'avez pas à tout porter seul·e. Un professionnel de la structure qui vous accueille (référent famille, animateur, enseignant) peut vous écouter et vous orienter. En cas de besoin immédiat :</p>
        <ul class="numeros">
          <li><span>Enfant en danger ou inquiétude pour un enfant</span><b>119</b></li>
          <li><span>Prévention du suicide, écoute 24h/24</span><b>3114</b></li>
          <li><span>Urgence médicale / urgence en Europe</span><b>15 · 112</b></li>
        </ul>
      </details>

      <details class="carte carte-reglages"><summary>Infos et réglages</summary>
      <details class="carte carte-donnees"><summary class="don-sum"><i class="don-pastille" aria-hidden="true">🔒</i><span>Mes données et ma vie privée<small>Sauvegarder, retrouver, effacer</small></span></summary>
        <p>Vos bilans et vos notes sont enregistrés <b>uniquement sur cet appareil</b> (ordinateur, tablette ou téléphone). Il n'y a ni compte, ni serveur : je ne les vois pas et ne peux pas les récupérer. Seuls un nom de famille et des prénoms sont demandés : n'ajoutez pas d'informations sensibles.</p>
        <div class="sauv"><p class="petit"><b>Nouveau téléphone ?</b> Pas besoin de code compliqué :</p>
        <p class="sauv-etape"><i>1</i><span>Sur l'ancien, touchez <b>Sauvegarder</b> et envoyez-vous le fichier (e-mail, WhatsApp…).</span></p>
        <p class="sauv-etape"><i>2</i><span>Sur le nouveau, ouvrez Étincelle et touchez <b>Retrouver</b>, puis choisissez ce fichier.</span></p></div>
        <button class="btn discret plein" id="exporter" type="button">💾 Sauvegarder mes données</button>
        <label class="btn discret plein" style="margin-top:12px">📂 Retrouver mes données<input type="file" id="importer" hidden></label>
        <button class="btn discret plein" id="raz-etincelles" type="button" style="margin-top:12px">Remettre mes étincelles à zéro ✨</button>
        <button class="btn alerte plein" id="effacer" type="button" style="margin-top:12px">Effacer toutes mes données</button>
        <button class="btn plein" id="verrouiller" type="button" style="margin-top:12px">Verrouiller l'application</button>
        <p class="petit">« Verrouiller » ne supprime pas vos bilans : il faudra simplement saisir de nouveau votre code famille.</p>
        <p class="ok" id="retour-donnees" role="status"></p>
      </details>
      ${!D.admin && !D.essai && D.fin ? `<div class="carte" style="box-shadow:none;border:2px solid #ece7ef"><span class="etiquette">Mon accès</span><p style="margin:0">Votre accès est valable jusqu'au <b>${dateLongue(D.fin)}</b>. Pour le renouveler, écrivez à <a href="mailto:${esc((D.config.contact || {}).email || '')}">${esc((D.config.contact || {}).email || 'BRILLE')}</a>.</p></div>` : ''}


      <details class="carte"><summary>À propos d'Étincelle</summary>
        <p>Étincelle est la suite à la maison des ateliers proposés par <b>BRILLE</b>. La qualité de vie de l'enfant (QVE) a d'abord été pensée pour l'enfant : c'est elle qui guide tout.</p>
        <p>Quand vous revenez de l'atelier Main tendue, Étincelle vous aide à continuer à la maison : faire, avec votre enfant, quelque chose en lien avec sa QVE, un moment en famille, à votre rythme.</p>
        <p>Étincelle est un outil pour toute la famille : parents et enfants, quel que soit leur nombre, font grandir la même fleur. Le plus important, c'est de vivre l'aventure ensemble : c'est comme ça que le lien se crée.</p>
        <p class="petit">Étincelle accompagne le bien-être familial. Elle ne remplace pas l'avis d'un médecin ou d'un professionnel de la santé ou du soutien psychologique.</p>
      </details>

      <details class="carte"><summary>Contacter BRILLE</summary>
        <p>${esc(c.nom || '')}</p>
        ${c.email ? `<p><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></p>` : ''}
        ${c.telephone ? `<p><a href="tel:${esc(String(c.telephone).replace(/\s/g, ''))}">${esc(c.telephone)}</a></p>` : ''}
      </details>
      </details>
      </div>
      <p class="pied">Conçue et développée par ${esc(c.nom || 'BRILLE')}<br>© BRILLE · Étincelle · Tous droits réservés<br>${liensLegaux()}</p>
    </section>`;
  }
  function vueIngenieure() {
    const sel = D.apercu || D.vitrine.map(v => v.id);
    return `<div class="carte teinte" style="background:var(--vert)" id="carte-ing">
      <span class="etiquette">Espace conceptrice</span>
      <a class="btn plein" href="#/gestion" style="margin-top:12px">Gérer les familles et les codes</a>
      ${D.details && D.details.constellation ? '<a class="btn plein" href="#/constellation" style="margin-top:10px;background:#1f2a4d;color:#fff">✨ Constellation Étincelle (version cachée)</a>' : ''}
      <details class="carte" data-b="apercu" ${dossiersOuverts.has('apercu') ? 'open' : ''} style="background:transparent;box-shadow:none;padding:0;margin:14px 0 0"><summary>Aperçu « comme une famille »</summary>
        <p>Vous voyez tous les pétales. Cochez ceux qu'une famille a vécus en atelier pour voir exactement son application :</p>
        <div class="apercu">${D.vitrine.map(v => `<label class="coche"><input type="checkbox" data-id="${v.id}" ${sel.includes(v.id) ? 'checked' : ''}> ${esc(v.titre)}</label>`).join('')}</div>
      </details>
    </div>`;
  }
  function vueConstellation() {
    if (!(D.details && D.details.constellation && D.details.constellation.html)) return vueIntrouvable();
    return `<section class="vue" style="max-width:none"><a class="retour" href="#/plus">← Plus</a><iframe id="cadre-const" title="Constellation Étincelle" allow="web-share" style="width:100%;border:0;display:block;min-height:700px;background:#fff"></iframe></section>`;
  }
  function lierConstellation() {
    const fr = $app.querySelector('#cadre-const'); if (!fr || !D.details.constellation) return;
    const base = new URL('./', location.href).href;
    const ctx = JSON.stringify({ admin: !!D.admin, persist: true }).replace(/</g, '\\u003c');
    fr.srcdoc = D.details.constellation.html.replace('/*BASE*/', base).replace('/*CTX*/', ctx);
    fr.addEventListener('load', () => {
      const ajuster = () => { try { fr.style.height = fr.contentDocument.documentElement.scrollHeight + 'px'; } catch { } };
      ajuster(); const iv = setInterval(() => { if (!document.body.contains(fr)) { clearInterval(iv); return; } ajuster(); }, 700);
    });
  }
  function lierPlus() {
    lierArchives();
    const ci = $app.querySelector('#carte-ing');
    const dap = $app.querySelector('details[data-b="apercu"]');
    if (dap) dap.addEventListener('toggle', () => { if (dap.open) dossiersOuverts.add('apercu'); else dossiersOuverts.delete('apercu'); });
    if (ci) ci.addEventListener('change', () => {
      const ids = [...ci.querySelectorAll('input:checked')].map(x => x.dataset.id);
      D.apercu = ids.length === D.vitrine.length ? null : ids; composer(ids.length ? ids : D.vitrine.map(v => v.id));
    });
    const bi = $app.querySelector('#btn-install');
    if (bi && invitationInstall) bi.hidden = false;
    const msg = t => { $app.querySelector('#retour-donnees').textContent = t; };
    $app.querySelector('#exporter').addEventListener('click', () => {
      charger().copie = iso(new Date()); sauver();
      let jeu = null; try { jeu = JSON.parse(localStorage.getItem('brille-etincelle-jeu') || 'null'); } catch { }
      const blob = new Blob([JSON.stringify(Object.assign({}, charger(), { jeu, archives: lireArch() }), null, 2)], { type: 'application/json' });
      const nom = `etincelle-mes-donnees-${iso(new Date())}.json`;
      const telecharger = () => {
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom;
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        msg('Sauvegarde faite : le fichier est dans les téléchargements de votre appareil. Gardez-le, il contient aussi vos étincelles.');
      };
      let fichier = null; try { fichier = new File([blob], nom, { type: 'application/json' }); } catch { }
      if (fichier && navigator.canShare && navigator.canShare({ files: [fichier] })) {
        navigator.share({ files: [fichier], title: 'Mes données Étincelle' }).then(() => msg('Sauvegarde envoyée. Gardez-la bien, elle contient aussi vos étincelles.')).catch(e => { if (!e || e.name !== 'AbortError') telecharger(); });
      } else telecharger();
    });
    $app.querySelector('#importer').addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const d = JSON.parse(await f.text());
        if (!d || typeof d !== 'object' || typeof d.bilans !== 'object') throw new Error('format');
        memoire = Object.assign(vide(), { debuts: (d.debuts && typeof d.debuts === 'object') ? d.debuts : {}, actif: (d.actif && typeof d.actif === 'object' && d.actif.id) ? d.actif : null, bilans: d.bilans || {}, enfant: d.enfant || {}, defisFaits: d.defisFaits || {}, ensembleFaits: d.ensembleFaits || {}, parcours: d.parcours || {}, mode: d.mode === 'enfant' ? 'enfant' : 'parent', famille: (d.famille && typeof d.famille === 'object') ? d.famille : { parents: '', enfants: [] }, copie: iso(new Date()) }); sauver();
        if (d.jeu && typeof d.jeu === 'object') { try { localStorage.setItem('brille-etincelle-jeu', JSON.stringify(d.jeu)); } catch { } }
        if (d.archives && typeof d.archives === 'object') { try { localStorage.setItem(CLE_ARCH, JSON.stringify(d.archives)); } catch { } }
        msg('Vos données ont été récupérées. L\'application se recharge…');
        setTimeout(() => location.reload(), 1200);
      } catch { msg('Ce fichier n\'est pas une copie valide d\'Étincelle.'); }
    });
    $app.querySelector('#verrouiller').addEventListener('click', verrouiller);
    $app.querySelector('#raz-etincelles').addEventListener('click', () => {
      if (!confirm('Remettre vos étincelles, niveaux et badges à zéro ? Vos bilans et vos notes sont gardés.')) return;
      if (window.BrilleJeu) window.BrilleJeu.remiseAZero();
      msg('Vos étincelles sont remises à zéro.');
    });
    $app.querySelector('#effacer').addEventListener('click', () => {
      if (!confirm('Effacer tous vos bilans, notes et défis ? Cette action est définitive.')) return;
      memoire = vide(); sauver(); if (window.BrilleJeu) window.BrilleJeu.remiseAZero(); msg('Toutes vos données ont été effacées.');
    });
  }


  /* ----- Gestion des familles (espace conceptrice) ----- */
  const CLE_CARNET = 'brille-carnet';
  const lireCarnet = () => { try { return JSON.parse(localStorage.getItem(CLE_CARNET) || 'null'); } catch { return null; } };
  const ecrireCarnet = c => { try { localStorage.setItem(CLE_CARNET, JSON.stringify(c)); } catch { } };
  const baseLien = () => location.origin + location.pathname;
  const lienFamille = f => `${baseLien()}#/c/${f.code}`;
  const telecharger = (nom, obj) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' })); a.download = nom; a.click(); };
  const chargerScript = src => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });

  /* Formule d'un code du stock : fleur12 (fleur entière 12 mois), fleur5 (accès 5 ans), petale (1 pétale, 12 mois). */
  const FORMULES = { fleur12: 'Fleur entière 12 mois', fleur5: 'Accès 5 ans', petale: '1 pétale (12 mois)' };
  const formuleDe = f => {
    if (f.formule) return f.formule;
    if (!f.fin || !f.ajout) return '';
    const j = (new Date(f.fin) - new Date(f.ajout)) / 864e5, n = (f.petales || []).length, tot = (D.vitrine || []).length || 7;
    if (n === 1 && j > 300 && j < 1500) return 'petale';          // 12 mois + marge : la fin peut être fixée longtemps après la création du code
    if (n >= tot) return j > 1500 ? 'fleur5' : (j > 300 ? 'fleur12' : '');
    return '';
  };
  const dossiersOuverts = new Set(['paiement', 'familles']);
  let dossierActif = '';
  const stockDe = (carnet, fm) => carnet.familles.filter(f => f.actif && f.vente && f.publie && !f.envoye && formuleDe(f) === fm);
  function vueGestion() {
    if (!D.admin) return vueIntrouvable();
    const carnet = lireCarnet();
    const cases = (cls, sel, extra = '') => D.vitrine.map(v => `<label class="chip"><input type="checkbox" class="${cls}" ${extra} data-id="${v.id}" ${sel && sel.includes(v.id) ? 'checked' : ''}> ${esc(v.titre)}</label>`).join('') + (D.details && D.details.constellation ? `<label class="chip" style="background:#1f2a4d;color:#fff"><input type="checkbox" class="${cls}" ${extra} data-id="constellation" ${sel && sel.includes('constellation') ? 'checked' : ''}> ✨ Constellation (test)</label>` : '');
    if (!carnet) return `<section class="vue"><a class="retour" href="#/plus">← Plus</a>
      <h1><span class="surligne" style="--hl:var(--vert)">Gérer les familles</span></h1>
      <div class="carte"><h2>Importer mon carnet</h2>
        <p>Le carnet est le fichier <b>carnet-familles.json</b> de votre dossier privé. Il contient les codes et les clés : il reste uniquement sur cet appareil, jamais en ligne.</p>
        <input type="file" id="f-carnet" accept=".json"><p class="erreur" id="st" role="status"></p></div></section>`;
    const plie = (cle, titre) => `<details class="carte" data-b="${cle}" ${dossiersOuverts.has(cle) ? 'open' : ''}><summary>${titre}</summary>`;
    const actives = carnet.familles.filter(f => f.actif);
    const stock = carnet.familles.filter(f => f.actif && f.vente && f.publie && !f.envoye).length;
    const aPublier = carnet.familles.filter(f => f.actif && f.vente && !f.publie).length;
    const ligneFam = (f, i, col) => f.actif ? `<div class="carte fam${f.admin ? ' fam-admin' : ''}${f.essai ? ' fam-essai' : ''}" data-i="${i}"${col ? ` style="background:${col}"` : ''}>
        ${f.admin ? '<span class="badge-admin">Mon accès conceptrice · protégé</span>' : ''}${f.essai ? '<span class="badge-admin" style="background:#f49f4c;color:#2b2b2b">🔒 Code d\'essai · protégé · à ne jamais envoyer à une famille</span>' : ''}
        <input type="text" class="nomf" value="${esc(f.nom)}" aria-label="Nom de la famille ou du groupe"${f.admin || f.essai ? ' disabled' : ''}>
        <p>Code : <code>${f.essai ? '••••-••••' : esc(f.code)}</code></p>
        ${f.essai ? '<p class="petit" style="margin:2px 0 10px">Ce code est utilisé automatiquement par l\'essai gratuit (après la vérification par e-mail). Ne le modifiez pas, ne le retirez pas.</p>' : ''}
        ${f.admin || f.essai ? '' : f.duree ? `<p class="petit" style="margin:2px 0 10px">⏳ Accès de ${f.duree === '5a' ? '5 ans' : '12 mois'} à partir de la première ouverture du code, à activer avant le <b>${f.limite ? dateLongue(f.limite) : '—'}</b>.</p>` : `<label class="petit" style="display:block">Fin d'accès ${f.fin && iso(new Date()) > f.fin ? '<b style="color:#a33">(terminée)</b>' : ''}
          <input type="date" class="finf" value="${esc(f.fin || '')}" style="padding:6px 10px;border:2px solid #e4dcec;border-radius:12px;font:inherit;margin-left:6px"></label>
        <p class="petit" style="margin:2px 0 10px">${f.fin ? '' : 'Sans limite de durée. '}Laissez vide pour un accès sans date de fin.</p>`}
        <p class="petit">Ajouté le ${esc(f.ajout || '')}${f.vente ? ' · ' + (f.envoye ? 'envoyé le ' + esc(f.envoye) + (f.acheteur ? ' à ' + esc(f.acheteur) : '') : (f.publie ? 'disponible pour la vente' : 'à publier')) : ''}</p>
        <div class="chips">${f.admin || f.essai ? cases('pf', f.petales).replace(/<input/g, '<input disabled') : cases('pf', f.petales)}</div>
        ${f.essai ? '' : `<div class="actions-fam">
          <button type="button" class="btn petit-btn" data-a="msg">Copier le message</button>
          <button type="button" class="btn petit-btn" data-a="msgachat">Message d'achat</button>
          ${f.vente ? `<button type="button" class="btn petit-btn gris" data-a="envoye">${f.envoye ? 'Remettre en stock' : 'Marquer comme envoyé'}</button>` : ''}
          <button type="button" class="btn petit-btn gris" data-a="lien">Copier le lien</button>
          <button type="button" class="btn petit-btn gris" data-a="qr">QR code</button>
          ${f.admin ? '' : '<button type="button" class="btn petit-btn alerte" data-a="retirer">Retirer</button>'}
        </div>`}</div>` : '';
    const categorie = f => {
      if (f.admin) return ['0', 'Mon accès conceptrice'];
      if (f.essai) return ['9', 'Codes d\'essai gratuit'];
      if (f.vente) {
        const fm = formuleDe(f);
        if (fm === 'fleur12') return ['1', 'Fleur entière · 12 mois', '#bdbdbd'];
        if (fm === 'fleur5') return ['2', 'Accès 5 ans', '#1a1a1a'];
        if (fm === 'petale' || (f.petales || []).length === 1) { const id = f.petales[0], k = (D.vitrine || []).findIndex(v => v.id === id); return ['3', 'Pétales individuels', '#fff8d6']; }
        return ['4', 'Autres codes de vente'];
      }
      return ['5', 'Ateliers, familles et groupes', '#e9e9e9'];
    };
    const dossiers = {};
    carnet.familles.forEach((f, i) => { if (!f.actif) return; const [k, t, col] = categorie(f); (dossiers[k] = dossiers[k] || { titre: t, col: col || '', items: [] }).items.push([f, i]); });
    const rangP = f => { const k = (D.vitrine || []).findIndex(v => v.id === f.petales[0]); return k < 0 ? 99 : k; };
    if (dossiers['3']) dossiers['3'].items.sort((x, y) => rangP(x[0]) - rangP(y[0]));
    const cles = Object.keys(dossiers).sort();
    if (dossierActif && !dossiers[dossierActif]) dossierActif = '';
    const resumeDe = d => { const vend = d.items.some(([f]) => f.vente), envoyes = d.items.filter(([f]) => f.envoye).length, dispo = d.items.length - envoyes; return vend ? `<b>${dispo}</b> dispo · ${envoyes} envoyé${envoyes > 1 ? 's' : ''}` : `<b>${d.items.length}</b> accès`; };
    const tuiles = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px">` + cles.map(k => { const d = dossiers[k]; return `<button type="button" class="tuile" data-k="${k}" aria-pressed="${dossierActif === k}" style="text-align:left;border:0;cursor:pointer;font:inherit;color:${d.col === '#1a1a1a' ? '#fff' : '#000'};padding:12px 14px;border-radius:16px;background:${d.col || '#fff'};box-shadow:0 2px 8px rgba(0,0,0,.08);${dossierActif === k ? 'outline:3px solid #f49f4c;outline-offset:2px' : ''}"><span style="display:block;font-weight:700;font-size:.92em">📁 ${esc(d.titre)}</span><span class="petit" style="display:block;margin-top:4px;color:inherit;opacity:.85">${resumeDe(d)}</span></button>`; }).join('') + `</div>`;
    const contenuDossier = dossierActif ? `<div id="contenu-dossier" style="margin-top:16px"><h3 style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 10px">📁 ${esc(dossiers[dossierActif].titre)} <button type="button" class="btn petit-btn gris" id="fermer-dossier">Fermer le dossier</button></h3><div class="grille-cartes">${dossiers[dossierActif].items.map(([f, i]) => ligneFam(f, i, dossierActif === '3' ? ((D.vitrine || []).find(v => v.id === f.petales[0]) || {}).couleur || '' : '')).join('')}</div></div>` : '<p class="petit" style="margin-top:12px">Touchez un dossier pour voir ses codes.</p>';
    return `<section class="vue"><a class="retour" href="#/plus">← Plus</a>
      <h1><span class="surligne" style="--hl:var(--vert)">Gérer les familles</span></h1>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:14px;align-items:start"><div style="display:flex;flex-direction:column;gap:14px">
      ${actives.some(f => f.vente) ? `<details class="carte teinte" data-b="paiement" ${dossiersOuverts.has('paiement') ? 'open' : ''} style="background:var(--vert)"><summary>Après un paiement</summary>
        <p class="petit">Codes disponibles pour la vente : <b>${stock}</b>${stock <= 3 ? '. Pensez à créer un nouveau lot.' : '.'}${aPublier ? ` ${aPublier} code(s) ne sont pas encore publiés : cliquez sur « Préparer les fichiers » puis déposez-les sur GitHub.` : ''}</p>
        <p class="petit">En stock : fleur entière 12 mois <b>${stockDe(carnet, 'fleur12').length}</b>.</p>
        <label for="formule" class="petit" style="display:block"><b>Formule achetée</b></label>
        <select id="formule" style="width:100%;padding:10px 14px;border:2px solid #e4dcec;border-radius:16px;font:inherit;background:#fff;margin:4px 0 8px">
          <option value="fleur12">Fleur entière 12 mois</option>
        </select>
        <select id="petale-choix" style="display:none;width:100%;padding:10px 14px;border:2px solid #e4dcec;border-radius:16px;font:inherit;background:#fff;margin:0 0 8px">
          <option value="">Quel pétale a été acheté ?</option>
          ${D.vitrine.map(v => `<option value="${v.id}">${esc(v.titre)}</option>`).join('')}
        </select>
        <input type="text" id="acheteur" placeholder="Nom ou e-mail de l'acheteur (pour vos notes)">
        <button type="button" class="btn plein" id="prochain">Copier le message du prochain code</button>
        <p class="petit">Le code est marqué « envoyé » et sa date de fin part d'aujourd'hui. Collez ensuite le message dans un e-mail adressé à l'acheteur.</p></details>` : ''}
      <div>${plie('ajout', 'Ajouter une famille ou un groupe')}
        <p class="petit">Un seul code pour tout un groupe d'atelier, c'est le plus simple. Cochez les pétales vécus en atelier. Pour la vente, créez un lot de codes « fleur complète » à l'avance : après chaque paiement, vous envoyez simplement un code du lot.</p>
        <input type="text" id="nouveau-nom" placeholder="Nom (ex. Atelier mars, famille Martin)">
        <label class="petit" for="nb-codes">Nombre de codes à créer (un lot de 20 est pratique pour les ventes)</label>
        <input type="number" id="nb-codes" min="1" max="50" value="1">
        <label for="duree" class="petit" style="display:block;margin-top:6px"><b>Durée de l'accès</b><br>Codes « pour la vente » (case ci-dessous) : la durée démarre à la <b>première ouverture du code</b> par la famille. Autres codes (partenaires, ateliers) : elle compte à partir d'aujourd'hui.</label>
        <select id="duree" style="width:100%;padding:10px 14px;border:2px solid #e4dcec;border-radius:16px;font:inherit;background:#fff;margin:4px 0 12px">
          <option value="">Sans limite (familles du centre social)</option>
          <option value="1m">1 mois (découverte pour une structure partenaire)</option>
          <option value="3m">3 mois (familles du centre, un pétale)</option>
          <option value="12m" selected>12 mois (fleur entière, un pétale)</option>
        </select>
        <label class="coche" style="margin:10px 0"><input type="checkbox" id="lot-vente"> Ces codes sont pour la vente (stock)</label>
        <div class="chips">${cases('ajout', [])}</div>
        <button type="button" class="btn plein" id="creer">Créer le code</button></details>
        <p class="erreur" id="st" role="status" style="margin:6px 0 0;min-height:0"></p></div>
      </div><div style="display:flex;flex-direction:column;gap:14px">
      ${plie('constellation', 'Ajouter la Constellation (version cachée)')}
        <p class="petit">Choisissez le fichier <b>constellation-PRIVE.json</b> (sur votre ordinateur, jamais sur GitHub). La Constellation est chiffrée avec les autres contenus : seuls votre code et les codes de test où vous cochez « ✨ Constellation » la voient. Vos codes ne changent pas.</p>
        <input type="file" id="f-constellation" accept=".json"><p class="erreur" id="st-constellation" role="status"></p></details>
      ${plie('parcours', 'Ajouter les parcours d\'un mois')}
        <p class="petit">Choisissez le fichier <b>parcours-mensuels-PRIVE.json</b> (sur votre ordinateur, jamais sur GitHub). Les parcours sont ajoutés aux pétales, puis chiffrés avec les autres contenus. Vos codes ne changent pas.</p>
        <input type="file" id="f-parcours" accept=".json"><p class="erreur" id="st-parcours" role="status"></p></details>
      ${plie('variantes', 'Ajouter les variantes d\'âge (moins de 3 ans, 3-5 ans, 13-18 ans)')}
        <p class="petit">Choisissez le fichier <b>variantes-ages-PRIVE.json</b> (sur votre ordinateur, jamais sur GitHub). Les variantes sont ajoutées aux pétales, puis chiffrées avec les autres contenus. Chargez-le <b>après</b> les parcours, les défis et les tuiles. Vos codes ne changent pas.</p>
        <input type="file" id="f-variantes" accept=".json"><p class="erreur" id="st-variantes" role="status"></p></details>
      ${plie('defis', 'Remplacer les défis de la semaine')}
        <p class="petit">Choisissez le fichier <b>defis.json</b> (sur votre ordinateur, jamais sur GitHub). Les défis remplacent les anciens dans chaque pétale, puis sont chiffrés avec les autres contenus. Vos codes ne changent pas.</p>
        <input type="file" id="f-defis" accept=".json"><p class="erreur" id="st-defis" role="status"></p></details>
      ${plie('pratiques', 'Ajouter les tuiles « À essayer »')}
        <p class="petit">Choisissez le fichier <b>pratiques-courtes-PRIVE.json</b> (sur votre ordinateur, jamais sur GitHub). Les tuiles courtes sont ajoutées à chaque pétale, puis chiffrées avec les autres contenus. Vos codes ne changent pas.</p>
        <input type="file" id="f-pratiques" accept=".json"><p class="erreur" id="st-pratiques" role="status"></p></details>
      ${essaiServeur() ? '' : `${plie('essai', 'Codes d\'essai gratuit')}
        <p class="petit">Une seule fois : crée 7 codes d'essai (un par pétale). Ensuite, les familles qui n'ont pas suivi d'atelier testent un pétale pendant ${essaiJours()} jours, tout seul, sans rien à faire de ton côté. Le bloc copié est à coller dans <b>config.json</b> (ligne <code>"codes"</code>), puis publie les fichiers.</p>
        <button type="button" class="btn plein" id="creer-essai">Créer les codes d'essai</button>
        <p class="erreur" id="st-essai" role="status"></p></details>`}
      ${plie('publier', 'Publier les changements')}
        <p>Après chaque ajout ou retrait, téléchargez les deux fichiers, puis déposez-les sur GitHub (Add file → Upload files → Commit changes). Les familles les prennent en compte dans les minutes qui suivent.</p>
        <button type="button" class="btn plein" id="fabriquer">Préparer les fichiers à publier</button>
        <button type="button" class="btn plein gris" id="sauver-carnet" style="margin-top:10px">Télécharger une copie de mon carnet</button>
        <label class="btn plein gris" style="margin-top:10px;display:block;text-align:center;cursor:pointer">Remplacer mon carnet par un fichier<input type="file" id="remplacer-carnet" accept="application/json,.json" hidden></label>
        <p class="petit">${actives.length} accès actif(s). Gardez la copie du carnet en lieu sûr : sans elle, vous ne pouvez plus gérer les codes.</p></details>
      </div></div>
      <div style="margin-top:14px">${plie('familles', 'Mes familles et groupes')}
      ${cles.length ? tuiles + contenuDossier : '<p>Aucune famille pour le moment.</p>'}</details></div>
    </section>`;
  }
  function lierGestion() {
    const st = m => { const e = $app.querySelector('#st'); if (e) { e.style.color = ''; e.textContent = m; } };
    const imp = $app.querySelector('#f-carnet');
    if (imp) { imp.addEventListener('change', () => { const r = new FileReader(); r.onload = () => { try { const c = JSON.parse(r.result); if (c.v !== 2 || !c.cles || !c.familles) throw 0; ecrireCarnet(c); rendre(); } catch { st('Ce fichier n\'est pas un carnet valide.'); } }; r.readAsText(imp.files[0]); }); return; }
    const carnet = lireCarnet(); if (!carnet) return;
    const msgFamille = f => `Bonjour, voici votre accès personnel pour prolonger à la maison ce que nous avons vécu ensemble à l'atelier. Touchez ce lien, l'application s'ouvre toute seule : ${lienFamille(f)}\n(Si on vous demande le code, saisissez-le : ${f.code}). À bientôt, Tsiory (BRILLE)`;
    const msgAchat = f => `Bonjour, merci pour votre achat d'un accès à Étincelle ! Touchez ce lien, l'application s'ouvre toute seule : ${lienFamille(f)}\n(Si on vous demande le code, saisissez-le : ${f.code}). Bon moment en famille, Tsiory (BRILLE)`;
    const copier = async (t, ok) => { try { await navigator.clipboard.writeText(t); st(ok); } catch { prompt('Copiez ce texte :', t); } };
    $app.querySelector('#creer').addEventListener('click', () => {
      const sel = [...$app.querySelectorAll('.ajout:checked')].map(x => x.dataset.id);
      if (!sel.length) { st('Cochez au moins un pétale vécu en atelier.'); return; }
      const n = Math.max(1, Math.min(50, parseInt($app.querySelector('#nb-codes').value, 10) || 1));
      const base = $app.querySelector('#nouveau-nom').value.trim() || 'Famille';
      const crees = []; for (let i = 0; i < n; i++) crees.push(Acces.ajouterFamille(carnet, n > 1 ? `${base} ${String(i + 1).padStart(2, '0')}` : base, sel));
      const dr = $app.querySelector('#duree').value;
      if (dr) { const d = new Date(); if (dr === '1m') d.setMonth(d.getMonth() + 1); else if (dr === '3m') d.setMonth(d.getMonth() + 3); else d.setFullYear(d.getFullYear() + (dr === '5a' ? 5 : 1)); crees.forEach(f => { f.fin = iso(d); }); }
      if ($app.querySelector('#lot-vente').checked) {
        const tot = (D.vitrine || []).length || 7;
        const fm = dr === '12m' && sel.length >= tot ? 'fleur12' : '';
        crees.forEach(f => { f.vente = true; if (fm) f.formule = fm; });
      }
      ecrireCarnet(carnet); rendre(); const e = $app.querySelector('#st'); if (e) { e.style.color = '#2f6b2f'; e.textContent = (n === 1 ? 'Code créé : ' + crees[0].code : n + ' codes créés') + '. Pensez à publier (bouton « Préparer les fichiers »).'; }
    });
    const cE = $app.querySelector('#creer-essai');
    if (cE) cE.addEventListener('click', async () => {
      const codes = {};
      (D.vitrine || []).forEach(v => {
        let f = carnet.familles.find(x => x.actif && x.essai === v.id);
        if (!f) { f = Acces.ajouterFamille(carnet, 'Essai · ' + titreEnfant(v.id), [v.id]); f.essai = v.id; f.fin = ''; }
        codes[v.id] = f.code;
      });
      ecrireCarnet(carnet);
      const bloc = JSON.stringify({ actif: true, jours: essaiJours(), codes }, null, 2);
      const e = $app.querySelector('#st-essai');
      try { await navigator.clipboard.writeText(bloc); if (e) { e.style.color = '#2f6b2f'; e.textContent = 'Les 7 codes sont créés et le bloc est copié. ' + (essaiServeur() ? 'Colle-le dans le script Google (liste CODES), puis « Préparer les fichiers » et publie.' : 'Colle-le dans config.json (ligne « codes »), puis « Préparer les fichiers » et publie.'); } }
      catch { prompt('Copiez ce bloc pour config.json :', bloc); }
    });
    const prochain = $app.querySelector('#prochain');
    const selForm = $app.querySelector('#formule');
    if (selForm) selForm.addEventListener('change', () => { $app.querySelector('#petale-choix').style.display = selForm.value === 'petale' ? 'block' : 'none'; });
    if (prochain) prochain.addEventListener('click', async () => {
      const fm = selForm.value, ach = ($app.querySelector('#acheteur').value || '').trim();
      const dureeAns = fm === 'fleur5' ? 5 : 1;
      const finDans = () => { const d = new Date(); d.setFullYear(d.getFullYear() + dureeAns); d.setDate(d.getDate() + 15); return iso(d); };   // date de fin fixée à l'envoi : durée + 15 jours de marge, quel que soit l'appareil
      let f, cree = false;
      if (fm === 'petale') {
        const pid = $app.querySelector('#petale-choix').value;
        if (!pid) { st('Choisissez le pétale acheté.'); return; }
        f = carnet.familles.find(x => x.actif && x.vente && x.publie && !x.envoye && formuleDe(x) === 'petale' && (x.petales || []).length === 1 && x.petales[0] === pid);
        if (!f) { f = Acces.ajouterFamille(carnet, ('1 pétale ' + ach).trim(), [pid]); f.vente = true; f.formule = 'petale'; cree = true; }
      } else {
        f = stockDe(carnet, fm)[0];
        if (!f) { st('Plus de code « ' + FORMULES[fm] + ' » en stock : créez un nouveau lot de cette formule (case « pour la vente »), puis publiez les fichiers.'); return; }
      }
      f.formule = formuleDe(f) || fm; delete f.duree; delete f.limite; f.fin = finDans(); f.envoye = iso(new Date()); if (ach) f.acheteur = ach; ecrireCarnet(carnet);
      await copier(msgAchat(f), '');
      rendre(); const e = $app.querySelector('#st'); if (e) { e.style.color = '#2f6b2f'; e.textContent = 'Message copié (code ' + f.code + ', ' + FORMULES[fm] + ', valable jusqu\'au ' + dateLongue(f.fin) + ', soit ' + (dureeAns === 5 ? '5 ans' : '12 mois') + ' + 15 jours de marge, quel que soit l\'appareil). ' + (cree ? 'Code créé à l\'instant : cliquez sur « Préparer les fichiers » et publiez sur GitHub AVANT d\'envoyer le message, sinon il ne fonctionnera pas.' : 'Pensez à republier (« Préparer les fichiers ») pour que ce code soit à jour.'); }
    });
    $app.querySelectorAll('details[data-b]').forEach(d => d.addEventListener('toggle', () => { if (d.open) dossiersOuverts.add(d.dataset.b); else dossiersOuverts.delete(d.dataset.b); }));
    $app.querySelectorAll('.tuile').forEach(t => t.addEventListener('click', () => { dossierActif = dossierActif === t.dataset.k ? '' : t.dataset.k; rendre(); const c = $app.querySelector('#contenu-dossier'); if (c) c.scrollIntoView({ block: 'nearest' }); }));
    const fermD = $app.querySelector('#fermer-dossier'); if (fermD) fermD.addEventListener('click', () => { dossierActif = ''; rendre(); });
    $app.querySelectorAll('.fam').forEach(bloc => {
      const f = carnet.familles[+bloc.dataset.i];
      const fi = bloc.querySelector('.finf');
      if (fi) fi.addEventListener('change', e => { f.fin = e.target.value || ''; ecrireCarnet(carnet); st('Date de fin modifiée. Pensez à publier (bouton « Préparer les fichiers »).'); });
      bloc.querySelector('.nomf').addEventListener('input', e => { if (f.admin || f.essai) return; f.nom = e.target.value; ecrireCarnet(carnet); });
      bloc.querySelectorAll('.pf').forEach(c => c.addEventListener('change', () => {
        if (f.admin) { c.checked = true; return; }
        if (f.essai) { c.checked = f.petales.includes(c.dataset.id); return; }
        if (c.checked) { if (!f.petales.includes(c.dataset.id)) f.petales.push(c.dataset.id); }
        else { f.petales = f.petales.filter(x => x !== c.dataset.id); Acces.renouvelerCles(carnet, [c.dataset.id]); }
        ecrireCarnet(carnet); st('Modifié. Pensez à publier (bouton « Préparer les fichiers »).');
      }));
      bloc.addEventListener('click', async e => {
        const a = e.target.dataset.a; if (!a) return;
        if (a === 'msg') copier(msgFamille(f), 'Message copié, prêt à coller dans un SMS ou WhatsApp.');
        if (a === 'msgachat') copier(msgAchat(f), 'Message d\'achat copié, prêt à coller dans un e-mail.');
        if (a === 'envoye') {
          if (f.envoye) { delete f.envoye; delete f.acheteur; }
          else {
            f.envoye = iso(new Date());
            if (f.vente) { f.formule = formuleDe(f) || f.formule; const d = new Date(); d.setFullYear(d.getFullYear() + (formuleDe(f) === 'fleur5' ? 5 : 1)); d.setDate(d.getDate() + 15); f.fin = iso(d); delete f.duree; delete f.limite; }   // même règle que « Prochain code » : fin fixée à l'envoi
          }
          ecrireCarnet(carnet); rendre();
          if (f.envoye && f.vente) st('Date de fin fixée au ' + dateLongue(f.fin) + '. Cliquez sur « Préparer les fichiers » et republiez avant d\'envoyer le message.');
        }
        if (a === 'lien') copier(lienFamille(f), 'Lien copié.');
        if (a === 'retirer') { if (f.admin) return; if (!confirm(`Retirer l'accès de « ${f.nom} » ? Les clés seront renouvelées : publiez ensuite les fichiers.`)) return; f.actif = false; Acces.renouvelerCles(carnet); ecrireCarnet(carnet); rendre(); }
        if (a === 'qr') {
          try { await chargerScript('qrcode.js'); } catch { st('Le QR code n\'a pas pu se charger (connexion ?).'); return; }
          const q = qrcode(0, 'M'); q.addData(lienFamille(f)); q.make();
          const fond = document.createElement('div'); fond.className = 'fenetre-qr';
          fond.innerHTML = `<div class="c"><h3>${esc(f.nom)}</h3>${q.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}<p>Scannez pour ouvrir Étincelle<br><code>${esc(f.code)}</code></p><button type="button" class="btn">Fermer</button></div>`;
          fond.addEventListener('click', ev => { if (ev.target === fond || ev.target.tagName === 'BUTTON') fond.remove(); });
          document.body.appendChild(fond);
        }
      });
    });
    $app.querySelector('#fabriquer').addEventListener('click', async () => {
      if (!actives_ok(carnet)) { st('Ajoutez au moins une famille avec un pétale.'); return; }
      const r = await Acces.fabriquer(carnet, { details: D.details });
      telecharger('acces.json', r.acces); setTimeout(() => telecharger('contenu.enc.json', r.contenuEnc), 500);
      carnet.familles.forEach(f => { if (f.actif && f.petales && f.petales.length) f.publie = true; }); ecrireCarnet(carnet);
      st('Deux fichiers téléchargés : déposez acces.json et contenu.enc.json sur GitHub (Add file, Upload files, Commit changes).');
    });
    const fc = $app.querySelector('#f-constellation');
    if (fc) fc.addEventListener('change', async e => {
      const f = e.target.files[0], m = $app.querySelector('#st-constellation'); if (!f) return;
      try {
        const d = JSON.parse(await f.text());
        if (!d.constellation || typeof d.constellation.html !== 'string' || d.constellation.html.length < 1000) throw new Error('vide');
        D.details.constellation = d.constellation;
        if (!carnet.cles.constellation) Acces.renouvelerCles(carnet, ['constellation']);
        carnet.familles.forEach(x => { if (x.admin && x.actif && !x.petales.includes('constellation')) x.petales.push('constellation'); });
        ecrireCarnet(carnet);
        m.style.color = ''; m.textContent = 'Constellation ajoutée. Cliquez maintenant sur « Préparer les fichiers à publier ».';
        const lien = $app.querySelector('#lien-constellation'); if (lien) lien.hidden = false;
      } catch { m.style.color = '#a33'; m.textContent = 'Ce fichier n\'est pas valide.'; }
    });
    const fp = $app.querySelector('#f-parcours');
    if (fp) fp.addEventListener('change', async e => {
      const f = e.target.files[0], m = $app.querySelector('#st-parcours'); if (!f) return;
      try {
        const d = JSON.parse(await f.text()); let n = 0;
        Object.keys(d).forEach(id => { if (D.details[id] && d[id] && Array.isArray(d[id].semaines) && d[id].semaines.length === 4) { D.details[id].parcours = d[id]; const x = D.petales.find(q => q.id === id); if (x) x.parcours = d[id]; n++; } });
        if (!n) throw new Error('vide');
        m.style.color = ''; m.textContent = n + ' parcours ajoutés. Cliquez maintenant sur « Préparer les fichiers à publier ».';
      } catch { m.style.color = '#a33'; m.textContent = 'Ce fichier n\'est pas valide.'; }
    });
    const fv = $app.querySelector('#f-variantes');
    if (fv) fv.addEventListener('change', async e => {
      const f = e.target.files[0], m = $app.querySelector('#st-variantes'); if (!f) return;
      try {
        const d = JSON.parse(await f.text()); let n = 0;
        const ids = Object.keys(D.details || {});
        ids.forEach(id => {
          const v = {};
          ['t', 'p', 'a'].forEach(b => {
            const o = {};
            const pet = d.petales && d.petales[id] && d.petales[id][b]; if (pet && typeof pet === 'object') Object.assign(o, pet);
            const pc = d.pratiquesCourtes && d.pratiquesCourtes[id] && d.pratiquesCourtes[id][b]; if (Array.isArray(pc) && pc.every(x => x && x.t)) o.pratiquesCourtes = pc;
            const par = d.parcours && d.parcours[id] && d.parcours[id][b]; if (par && Array.isArray(par.semaines) && par.semaines.length === 4) o.parcours = par;
            const df = {}; Object.keys(d.defis || {}).forEach(k => { if (k.split('-')[0] === id && d.defis[k][b] && d.defis[k][b].titre && d.defis[k][b].consigne) df[k] = d.defis[k][b]; });
            if (Object.keys(df).length) o.defis = df;
            if (Object.keys(o).length) v[b] = o;
          });
          if (Object.keys(v).length) { D.details[id].v = v; n++; }
        });
        if (!n) throw new Error('vide');
        composer(D.petales.filter(p => p.ouvert).map(p => p.id));
        m.style.color = ''; m.textContent = n + ' pétales avec variantes d\'âge. Cliquez maintenant sur « Préparer les fichiers à publier ».';
      } catch { m.style.color = '#a33'; m.textContent = 'Ce fichier n\'est pas valide.'; }
    });
    const fd = $app.querySelector('#f-defis');
    if (fd) fd.addEventListener('change', async e => {
      const f = e.target.files[0], m = $app.querySelector('#st-defis'); if (!f) return;
      try {
        const d = JSON.parse(await f.text()); if (!Array.isArray(d)) throw new Error('format');
        const par = {};
        d.forEach(x => { if (x && x.id && x.petale && x.titre && x.consigne && D.details[x.petale]) (par[x.petale] = par[x.petale] || []).push(x); });
        const ids = Object.keys(par); if (!ids.length) throw new Error('vide');
        ids.forEach(id => { D.details[id].defis = par[id]; const p = D.petales.find(q => q.id === id); if (p) p.defis = par[id]; });
        D.defis = D.petales.filter(p => p.ouvert).flatMap(p => p.defis || []).sort((a, b) => a.id.localeCompare(b.id));
        m.style.color = ''; m.textContent = ids.reduce((t, id) => t + par[id].length, 0) + ' défis ajoutés (' + ids.length + ' pétales). Cliquez maintenant sur « Préparer les fichiers à publier ».';
      } catch { m.style.color = '#a33'; m.textContent = 'Ce fichier n\'est pas valide.'; }
    });
    const fpr = $app.querySelector('#f-pratiques');
    if (fpr) fpr.addEventListener('change', async e => {
      const f = e.target.files[0], m = $app.querySelector('#st-pratiques'); if (!f) return;
      try {
        const d = JSON.parse(await f.text()); let n = 0;
        Object.keys(d).forEach(id => { if (D.details[id] && Array.isArray(d[id]) && d[id].length && d[id].every(x => x && x.t)) { D.details[id].pratiquesCourtes = d[id]; const x = D.petales.find(q => q.id === id); if (x) x.pratiquesCourtes = d[id]; n++; } });
        if (!n) throw new Error('vide');
        m.style.color = ''; m.textContent = n + ' pétales mis à jour. Cliquez maintenant sur « Préparer les fichiers à publier ».';
      } catch { m.style.color = '#a33'; m.textContent = 'Ce fichier n\'est pas valide.'; }
    });
    $app.querySelector('#sauver-carnet').addEventListener('click', () => telecharger('carnet-familles.json', carnet));
    const remC = $app.querySelector('#remplacer-carnet');
    if (remC) remC.addEventListener('change', () => {
      const fic = remC.files[0]; if (!fic) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const c = JSON.parse(r.result); if (c.v !== 2 || !c.cles || !c.familles) throw 0;
          if (!confirm('Remplacer le carnet de cet appareil (' + carnet.familles.filter(f => f.actif).length + ' accès) par ce fichier (' + c.familles.filter(f => f.actif).length + ' accès) ?')) { remC.value = ''; return; }
          ecrireCarnet(c); rendre();
        } catch { alert('Ce fichier n\'est pas un carnet valide.'); remC.value = ''; }
      };
      r.readAsText(fic);
    });
  }
  const actives_ok = c => c.familles.some(f => f.actif && f.petales.length);

  function vueIntrouvable() {
    return '<section class="vue"><h1>Page introuvable</h1><p>Cette page n\'existe pas.</p><a class="btn" href="#/">Retour à la fleur</a></section>';
  }

  /* ---------- Essai gratuit : questionnaire, bandeau, partage ---------- */
  const bandeauEssai = () => {
    if (!D.essai || D.admin || !D.fin) return '';
    const n = joursRestants(D.fin);
    return `<div class="essai-bandeau" role="status">🌱 Essai gratuit · ${n <= 1 ? 'dernier jour' : n + ' jours restants'}. <a href="#/plus">En savoir plus</a></div>`;
  };
  function ecranEssai(etape, scores) {
    etape = etape || 0; scores = scores || {};
    document.body.classList.add('verrouille');
    const Q = essaiCfg().questions || [], codes = essaiCodes(), srv = !!essaiServeur();
    const S = essaiEtat();
    const retour = `<button type="button" class="btn discret" id="es-retour" style="margin-top:12px">← Retour</button>`;
    const lierRetour = () => { const r = $app.querySelector('#es-retour'); if (r) r.addEventListener('click', () => etape > 0 ? ecranEssai(etape - 1, scores) : ecranCode()); };
    window.scrollTo(0, 0);
    if (etape < Q.length) {
      const q = Q[etape];
      $app.innerHTML = `<section class="vue acces"><div class="carte"><span class="etiquette">Essai gratuit · question ${etape + 1} sur ${Q.length}</span>
        <h1 class="essai-q">${esc(q.q)}</h1>
        <div class="essai-choix">${q.choix.map((c, i) => `<button type="button" class="btn essai-c" data-i="${i}">${esc(c.t)}</button>`).join('')}</div>
        <p class="petit">Rien n'est envoyé : vos réponses restent sur votre appareil.</p>${retour}</div></section>`;
      $app.querySelectorAll('.essai-c').forEach(b => b.addEventListener('click', () => {
        const c = q.choix[+b.dataset.i], sc = Object.assign({}, scores);
        if (c.petale) sc[c.petale] = (sc[c.petale] || 0) + (q.poids || 1);
        ecranEssai(etape + 1, sc);
      }));
      lierRetour(); return;
    }
    const dispo = essaiPetales();
    const reco = dispo.slice().sort((a, b) => (scores[b] || 0) - (scores[a] || 0))[0];
    const carteP = (id, grand) => {
      const v = (D.vitrine || []).find(x => x.id === id); if (!v) return '';
      const mien = S && S.R.p === id, bloc = !!(S && ((S.actif && !mien) || S.bloque));
      const lib = S && S.actif ? (mien ? `Reprendre (${joursRestants(S.fin)} j)` : 'Un essai est déjà en cours') : S && S.bloque ? `Possible le ${dateLongue(S.libre)}` : `Essayer ${essaiJours()} jours`;
      return `<div class="essai-p" style="--c:${esc(v.couleur)}"><img src="p-${esc(id)}.png" alt=""><div><b>${esc(v.miroir || v.titre)}</b><br><small>${esc(v.miroirSous || '')}</small></div>
        <button type="button" class="btn ${grand ? 'plein' : ''} essai-go" data-id="${esc(id)}" ${bloc ? 'disabled' : ''}>${lib}</button></div>`;
    };
    $app.innerHTML = `<section class="vue acces"><div class="carte"><span class="etiquette">Votre pétale conseillé</span>
      <h1 class="essai-q">On vous propose de commencer par là</h1>
      ${S && S.bloque ? `<p class="erreur" role="status" style="color:inherit">Votre essai s'est terminé le ${dateLongue(S.fin)}. Merci de l'avoir testé ! Un nouvel essai sera possible à partir du ${dateLongue(S.libre)}.</p>` : ''}
      ${carteP(reco, true)}
      <p class="petit">Votre essai de ${essaiJours()} jours démarre à la première ouverture. Pas de paiement, pas d'engagement : à la fin, il s'arrête tout seul. Un seul pétale à la fois, avec une pause ${essaiPause() >= 28 && essaiPause() <= 31 ? 'd\'un mois' : 'de ' + essaiPause() + ' jours'} avant l'essai suivant.</p>
      ${dispo.length > 1 ? `<details class="essai-autres"><summary>Choisir un autre pétale</summary>${dispo.filter(x => x !== reco).map(x => carteP(x, false)).join('')}</details>` : ''}
      <p class="erreur" id="es-err" role="alert"></p>${retour}</div></section>`;
    $app.querySelectorAll('.essai-go').forEach(b => b.addEventListener('click', async () => {
      if (srv) { ecranEmail(b.dataset.id); return; }
      const err = $app.querySelector('#es-err'); b.disabled = true;
      try { await deverrouiller(codes[b.dataset.id]); document.body.classList.remove('verrouille'); location.hash = '#/petale/' + b.dataset.id; premiere = true; rendre(); }
      catch (x) { if (err) err.textContent = messageAcces(x) || 'L\'essai n\'est pas disponible pour le moment.'; b.disabled = false; }
    }));
    lierRetour();
  }
  function ecranEmail(id, etape, email, info) {
    etape = etape || 1; email = email || '';
    document.body.classList.add('verrouille'); window.scrollTo(0, 0);
    const v = (D.vitrine || []).find(x => x.id === id) || {}, nom = v.miroir || v.titre || '';
    const retour = `<button type="button" class="btn discret" id="em-retour" style="margin-top:12px">← Retour</button>`;
    const err = m => { const e = $app.querySelector('#em-err'); if (e) e.textContent = m; };
    if (etape === 1) {
      $app.innerHTML = `<section class="vue acces"><div class="carte"><span class="etiquette">Essai gratuit · ${esc(nom)}</span>
        <h1 class="essai-q">Votre adresse e-mail</h1>
        <p>Je vous envoie un code à 6 chiffres pour démarrer votre essai de ${essaiJours()} jours. C'est ce qui garantit <b>un essai par famille</b>.</p>
        <input type="email" id="em-mail" autocomplete="email" inputmode="email" placeholder="prenom@exemple.fr" value="${esc(email)}" style="width:100%;font-size:1.05rem;padding:12px;border-radius:12px;border:1px solid #ccc">
        <label style="display:flex;gap:8px;align-items:flex-start;margin:12px 0;font-size:.9rem"><input type="checkbox" id="em-ok" style="margin-top:3px"><span>J'accepte que mon adresse serve uniquement à vérifier cet essai. Elle est conservée sous une forme chiffrée, illisible, et jamais utilisée pour m'écrire. <a href="legal.html#confidentialite" target="_blank" rel="noopener">En savoir plus</a></span></label>
        <p class="petit liens-legaux">${liensLegaux()}</p>
        <button type="button" class="btn plein" id="em-envoi">Recevoir mon code</button>
        <p class="erreur" id="em-err" role="alert"></p>${retour}</div></section>`;
      $app.querySelector('#em-envoi').addEventListener('click', async ev => {
        const m = $app.querySelector('#em-mail').value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m)) return err('Cette adresse e-mail ne semble pas valide.');
        if (!$app.querySelector('#em-ok').checked) return err('Merci de cocher la case pour continuer.');
        ev.target.disabled = true; err('');
        try { const r = await appelServeur({ action: 'demande', email: m, petale: id }); if (!r.ok) throw new Error('x'); ecranEmail(id, 2, m); }
        catch { err('Connexion impossible pour le moment. Vérifiez votre réseau et réessayez.'); ev.target.disabled = false; }
      });
    } else {
      $app.innerHTML = `<section class="vue acces"><div class="carte"><span class="etiquette">Essai gratuit · ${esc(nom)}</span>
        <h1 class="essai-q">Entrez votre code</h1>
        <p>Si l'adresse <b>${esc(email)}</b> est valable, un code à 6 chiffres vient d'être envoyé (pensez aux courriers indésirables). Il est valable 10 minutes.</p>
        ${info ? `<p class="petit">${esc(info)}</p>` : ''}
        <input type="text" id="em-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" style="width:100%;font-size:1.6rem;letter-spacing:.4em;text-align:center;padding:12px;border-radius:12px;border:1px solid #ccc">
        <button type="button" class="btn plein" id="em-verif" style="margin-top:12px">Démarrer mon essai</button>
        <p class="petit">Pas de code ? Si votre essai précédent date de moins d'un mois, aucun code n'est envoyé.</p>
        <p class="erreur" id="em-err" role="alert"></p>${retour}</div></section>`;
      $app.querySelector('#em-verif').addEventListener('click', async ev => {
        const c = $app.querySelector('#em-code').value.replace(/\D/g, '');
        if (c.length !== 6) return err('Le code contient 6 chiffres.');
        ev.target.disabled = true; err('');
        try {
          const r = await appelServeur({ action: 'verifier', email, code: c, petale: id });
          if (!r.ok) { err(r.raison === 'trop' ? 'Trop d\'essais. Demandez un nouveau code.' : r.raison === 'pause' ? 'Votre essai précédent est terminé. Un nouvel essai sera possible à partir du ' + dateLongue(r.libre) + '.' : 'Code incorrect ou expiré.'); ev.target.disabled = false; return; }
          ecrireEssai({ p: r.petale, d: r.debut });
          await deverrouiller(r.code); document.body.classList.remove('verrouille');
          location.hash = '#/petale/' + r.petale; premiere = true; rendre();
        } catch (x) { err(messageAcces(x) || 'Connexion impossible pour le moment. Réessayez.'); ev.target.disabled = false; }
      });
    }
    const rt = $app.querySelector('#em-retour'); if (rt) rt.addEventListener('click', () => etape === 2 ? ecranEmail(id, 1, email) : ecranEssai(99));
  }
  const lienApp = () => location.origin + location.pathname.replace(/index\.html$/, '');
  document.addEventListener('click', async e => {
    const b = e.target && e.target.closest && e.target.closest('[data-partager]'); if (!b) return;
    const id = b.dataset.partager, nomP = id ? titreEnfant(id) : '';
    const c = D.config.contact || {};
    const txt = `Je viens de vivre ${nomP ? '« ' + nomP + ' » ' : 'un atelier '}avec BRILLE et ça m'a fait du bien, à moi et à ma famille. ${essaiDispo() ? 'Tu peux tester gratuitement pendant une semaine : ' + lienApp() : 'Si ça te tente, écris à ' + (c.email || 'BRILLE') + '.'}`;
    try { if (navigator.share) { await navigator.share({ text: txt }); return; } } catch (x) { if (x && x.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(txt); b.textContent = '✅ Message copié, collez-le dans un SMS ou WhatsApp'; } catch { prompt('Copiez ce petit mot :', txt); }
  });
  (() => {
    const st = document.createElement('style');
    st.textContent = `.topbar .brand-nom{display:none!important}
.fam-essai{background:#fdd5a5!important;border:2px solid #f49f4c}.fam-essai code{background:#fff6e8}
.hero-accueil{display:block!important;position:relative;overflow:hidden}
.hero-accueil .logo-etincelle{position:static!important;float:right;width:min(42%,230px)!important;height:auto!important;margin:0 0 4px 14px!important;shape-outside:margin-box}
.hero-accueil h1{font-size:clamp(2.2rem,9vw,3.8rem);line-height:1.05;margin:.25em 0 .3em}
.hero-accueil p{text-align:justify;hyphens:auto;-webkit-hyphens:auto;max-width:none!important;padding-right:0!important;margin:0 0 .7em}
.hero-accueil .hero-essai{background:rgba(255,255,255,.55);border-radius:14px;padding:10px 14px;text-align:left}
.hero-accueil::after{content:'';display:block;clear:both}
@media(max-width:520px){.hero-accueil .logo-etincelle{width:min(38%,150px)!important}}
.essai-bandeau{background:#cbe1b6;color:#2b2b2b;text-align:center;padding:8px 14px;border-radius:14px;margin:0 0 12px;font-weight:600}.essai-bandeau a{color:inherit}
.essai-q{text-align:center;font-size:1.35rem;line-height:1.3;margin:8px 0 14px}.essai-choix{display:grid;gap:10px;margin-bottom:10px}.essai-c{text-align:center;justify-content:center;white-space:normal;height:auto;padding:12px 16px}
.essai-p{display:grid;grid-template-columns:48px 1fr;gap:6px 12px;align-items:center;background:var(--c,#f8f4b8);border-radius:18px;padding:12px;margin:8px 0}.essai-p img{width:48px;height:48px;object-fit:contain}.essai-p .btn{grid-column:1/-1}
.essai-autres{margin:10px 0}.reprise{background:#fdd5a5;color:#2b2b2b;border-radius:16px;padding:12px 14px;margin:10px 0}
.transmettre-idees{margin:6px 0 12px;padding-left:20px}.transmettre-idees li{margin:4px 0}
ul.puces-enfants{list-style:none;padding:0;margin:10px 0;display:grid;gap:12px}
ul.puces-enfants li{display:grid;grid-template-columns:1fr auto auto;align-items:center;gap:10px 8px;padding:12px 14px;border-radius:22px;background:#f3eef9}
ul.puces-enfants .nom-enf{font-weight:700;font-size:1.05rem;min-width:0;overflow-wrap:anywhere}
ul.puces-enfants .age-pick{grid-column:1/-1}
.age-cur{width:52px;height:52px;border:0;border-radius:16px;background:#fff;box-shadow:0 0 0 2px var(--c),0 4px 12px -3px var(--c);display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer}.age-cur img{width:40px;height:40px;display:block}
.age-pick{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.age-pick .ap{display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 2px 7px;border:0;border-radius:16px;background:color-mix(in srgb,var(--c) 30%,#fff);opacity:.72;font:inherit;color:#2a2a2a;cursor:pointer;min-width:0;transition:opacity .2s,box-shadow .2s}
.age-pick .ap img{width:38px;height:38px;display:block}
.age-pick .ap b{font-size:.74rem;line-height:1.15;font-weight:700}
.age-pick .ap small{font-size:.66rem;line-height:1.1;color:#5a5a5a;font-weight:600}
.age-pick .ap[aria-pressed="true"]{opacity:1;background:#fff;box-shadow:0 0 0 2px var(--c),0 4px 14px -2px var(--c)}
.fam-ajout{display:grid!important;gap:10px}.fam-ajout .btn{justify-self:start}
.sr{position:absolute!important;opacity:0;pointer-events:none;width:1px;height:1px;overflow:hidden}`;
    document.head.appendChild(st);
  })();

  /* ---------- Routeur ---------- */
  let premiere = true;
  function rendre() {
    if (!D.petales.length) { ecranCode(); return; }
    const [r, param, sec] = location.hash.replace(/^#\/?/, '').split('/');
    let html, tab, titre = 'Étincelle · BRILLE', apres = () => { };
    secDemandee = r === 'petale' ? (sec || '') : '';
    if (secDemandee === 'parcours' || secDemandee === 'ensemble') sectionsOuvertes.add(param + ':' + secDemandee);
    if ((!r && departAProposer()) || r === 'demarrer') { html = vueDemarrer(); tab = 'semaine'; apres = lierDemarrer; }
    else if (!r && petalesChoisissables().length && charger().actif && petaleActif()) { html = vueSemaine(); tab = 'semaine'; apres = lierSemaine; }
    else if (!r || r === 'fleur') { html = vueMaFleur(); if (param === 'choix') html = html.replace('<details class="carte choix-petale">', '<details class="carte choix-petale" open>'); tab = 'fleur'; apres = lierMaFleur; titre = 'Notre fleur · Étincelle'; }
    else if (r === 'famille') { html = vueFamille(); tab = 'fleur'; apres = () => { lierFamille(); $app.addEventListener('toggle', e => { if (e.target && e.target.id === 'carte-famille' && !e.target.open && location.hash.startsWith('#/famille')) location.hash = '#/fleur'; }, true); }; titre = 'Ma famille · Étincelle'; }
    else if (r === 'lumieres') { html = vueLumieres(); tab = 'fleur'; apres = lierLumieres; titre = 'Pourquoi ces lumières · Étincelle'; }
    else if (r === 'petale') { html = vuePetale(param); tab = 'fleur'; apres = () => lierPetale(param); titre = `${petale(param)?.titre || 'Pétale'} · Étincelle`; }
    else if (r === 'semaine' || r === 'defi') { html = vueSemaine(param); tab = 'semaine'; apres = lierSemaine; titre = 'Aujourd\'hui · Étincelle'; }
    else if (r === 'jour') { const jr = Number(param); html = vueSemaine('', Number.isInteger(jr) ? jr : undefined); tab = 'semaine'; apres = lierSemaine; titre = 'Aujourd\'hui · Étincelle'; }
    else if (r === 'passee') { html = vuePassee(param, sec); tab = 'semaine'; titre = 'Ma collection · Étincelle'; apres = () => { const bp = $app.querySelector('.pourquoi'); if (bp) bp.addEventListener('click', () => { const bu = $app.querySelector('.pourquoi-bulle'); if (!bu) return; bu.hidden = !bu.hidden; bp.setAttribute('aria-expanded', String(!bu.hidden)); }); }; }
    else if (r === 'cartes') { html = vueCartes(); tab = 'semaine'; apres = lierCartes; titre = 'Ma collection · Étincelle'; }
    else if (r === 'gestion') { html = vueGestion(); tab = 'plus'; apres = lierGestion; titre = 'Gérer les familles · Étincelle'; }
    else if (r === 'acces') { html = achatActif() ? htmlAchat('fleur') : vueIntrouvable(); tab = 'plus'; apres = () => { if (achatActif()) lierAchat('fleur'); }; titre = 'Obtenir un accès · Étincelle'; }
    else if (r === 'constellation') { html = vueConstellation(); tab = 'plus'; apres = lierConstellation; titre = 'Constellation · Étincelle'; }
    else if (r === 'aide') { html = vueAide(); tab = 'fleur'; apres = lierAide; titre = 'Comment ça marche · Étincelle'; }
    else if (r === 'plus') { html = vuePlus(); if (param === 'donnees') html = html.replace('<details class="carte carte-donnees">', '<details class="carte carte-donnees" id="donnees" open>'); tab = 'plus'; apres = param === 'donnees' ? (() => { lierPlus(); const d = document.getElementById('donnees'), sec = $app.querySelector('section.vue'); if (d && sec) { const lien = document.createElement('a'); lien.className = 'retour'; lien.href = '#/aide'; lien.textContent = '← Comment ça marche'; sec.replaceChildren(lien, d); sec.classList.add('solo-donnees'); } window.scrollTo(0, 0); }) : lierPlus; titre = 'Plus · Étincelle'; }
    else { html = vueIntrouvable(); tab = ''; }
    $app.innerHTML = bandeauEssai() + html;
    document.title = titre;
    document.querySelectorAll('.tabbar a').forEach(a => { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    apres();
    const cibleBilan = r === 'petale' && sec === 'bilan' ? $app.querySelector('#bilan') : null;
    if (cibleBilan) { cibleBilan.open = true; sectionsOuvertes.add(param + ':bilan'); cibleBilan.scrollIntoView({ block: 'start' }); }
    else if (!premiere) { window.scrollTo(0, 0); $app.focus({ preventScroll: true }); }
    premiere = false;
  }
  window.addEventListener('hashchange', rendre);
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-vivre]'); if (!b) return;
    const act = petaleActif(); if (!(act && act.p.id === b.dataset.vivre)) choisirPetale(b.dataset.vivre);
    location.hash = '#/';
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const h = e.target && e.target.classList && e.target.classList.contains('hero-go') ? e.target : null; if (!h) return;
    e.preventDefault(); h.click();
  });
  (() => {                                                // trois onglets : Aujourd'hui, Ma fleur, Plus
    const nav = document.querySelector('.tabbar'); if (!nav) return;
    const f = nav.querySelector('[data-tab=fleur]'), s = nav.querySelector('[data-tab=semaine]'); if (!f || !s) return;
    s.setAttribute('href', '#/'); f.setAttribute('href', '#/fleur'); f.querySelector('span').textContent = 'Notre fleur'; nav.prepend(s); nav.prepend(f);
    const b = document.querySelector('.topbar .brand'); if (b) b.setAttribute('aria-label', 'Étincelle, accueil');
  })();

  /* ---------- Démarrage ---------- */
  chargerDonnees().then(async () => {
    // Lien personnel : .../#/c/CODE ouvre l'application sans rien saisir (le code est ensuite retiré de l'adresse)
    const m = location.hash.match(/^#\/c\/([^/?]+)/i);
    if (m) {
      const lien = decodeURIComponent(m[1]);
      history.replaceState(null, '', location.pathname + location.search + '#/');
      try { await deverrouiller(lien); document.body.classList.remove('verrouille'); premiere = true; rendre(); return; }
      catch (x) { ecranCode(messageAcces(x) || 'Ce lien n\'est plus valide. Entrez votre code ou écrivez-moi.'); return; }
    }
    const code = codeMemorise();
    let raison = null;
    if (code) { try { await deverrouiller(code); document.body.classList.remove('verrouille'); rendre(); return; } catch (x) { raison = x; /* code retiré, changé ou expiré */ } }
    ecranCode(code ? (messageAcces(raison) || 'Votre accès n\'est plus valide. Entrez un nouveau code ou écrivez-moi.') : '');
  }).catch(() => {
    $app.innerHTML = '<section class="vue"><h1>Oups</h1><p>Impossible de charger le contenu. Vérifiez votre connexion et rechargez la page.</p></section>';
  });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
  }
})();
