// O508 · lògica de la web (sense dependències)
(function () {
  const BASE = document.currentScript.src.replace(/static\/app\.js.*$/, "");
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  /* ---------- emmagatzematge: local + sincronització amb el full de Google ---------- */
  const LOCALS = ["sync", "cua", "intents", "vista"];          // claus que no es pugen com a «dades»
  const lsSet = (k, v) => { try { localStorage.setItem("o508:" + k, JSON.stringify(v)); } catch (e) {} };
  const llegeix = (k, d) => { try { const v = localStorage.getItem("o508:" + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const SYNC = () => llegeix("sync", null);
  function envia(p) {
    const cfg = SYNC();
    if (!cfg) return Promise.resolve(false);
    const cua = llegeix("cua", []);
    cua.push(p); lsSet("cua", cua);
    return buidaCua(false);
  }
  const esSeg = (k) => typeof k === "string" && /^(seg|ex):/.test(k);
  let enviant = false;
  // Envia la cua. Els repassos (seg:NN) i els exàmens (ex:NN) només s'envien després d'haver-los fusionat amb els del full.
  async function buidaCua(ambSeg) {
    const cfg = SYNC();
    if (!cfg || enviant) return false;
    enviant = true;
    const seguent = () => llegeix("cua", []).findIndex((p) => ambSeg || !esSeg(p.key));
    try {
      for (let i = seguent(); i >= 0; i = seguent()) {
        const p = llegeix("cua", [])[i];
        const cos = Object.assign({ clau: cfg.clau }, p);
        if (esSeg(p.key)) { cos.value = llegeix(p.key, []); cos.t = llegeix("_t:" + p.key, p.t); }
        const r = await fetch(cfg.url, { method: "POST", body: JSON.stringify(cos) });
        const j = await r.json();
        if (!j.ok) throw new Error(j.error || "error");
        const cua = llegeix("cua", []); cua.splice(i, 1); lsSet("cua", cua);
      }
      estatSync("ok");
      return true;
    } catch (e) { estatSync(e.message === "clau" ? "clau" : "pendent"); return false; }
    finally { enviant = false; }
  }
  const desa = (k, v) => {
    const t = Date.now();
    lsSet(k, v); lsSet("_t:" + k, t);
    if (LOCALS.includes(k) || !SYNC()) return;
    if (esSeg(k)) { lsSet("cua", [...llegeix("cua", []), { accio: "kv", key: k, t }]); sincronitza(); }
    else envia({ accio: "kv", key: k, value: v, t });
  };
  // Uneix dues llistes de repassos per id; si un s'ha canviat, guanya la versió més nova.
  function fusiona(a, b) {
    const m = new Map();
    [...(a || []), ...(b || [])].forEach((s) => { const v = m.get(s.id); if (!v || s.u > v.u) m.set(s.id, s); });
    return [...m.values()].sort((x, y) => (x.id < y.id ? -1 : 1));
  }
  const clausSeg = () => Object.keys(localStorage).filter((k) => esSeg(k.slice(5)) && k.startsWith("o508:")).map((k) => k.slice(5));
  async function sincronitza() {
    const cfg = SYNC();
    if (!cfg) return;
    estatSync("…");
    try {
      await buidaCua(false);
      const r = await fetch(cfg.url + "?clau=" + encodeURIComponent(cfg.clau));
      const j = await r.json();
      if (!j.ok) throw new Error(j.error);
      Object.entries(j.kv).forEach(([k, o]) => {
        if (esSeg(k)) return;
        const tl = llegeix("_t:" + k, 0);
        if (o.t > tl) { lsSet(k, o.v); lsSet("_t:" + k, o.t); }
        else if (tl > o.t) envia({ accio: "kv", key: k, value: llegeix(k, null), t: tl });
      });
      const cua = llegeix("cua", []).filter((p) => !esSeg(p.key));
      new Set([...clausSeg(), ...Object.keys(j.kv).filter(esSeg)]).forEach((k) => {
        const remot = fusiona((j.kv[k] || {}).v, []), junt = fusiona(llegeix(k, []), remot);
        lsSet(k, junt);
        if (JSON.stringify(junt) !== JSON.stringify(remot)) cua.push({ accio: "kv", key: k, t: Date.now() });
      });
      lsSet("cua", cua);
      lsSet("intents", j.intents);
      if (await buidaCua(true)) estatSync("ok");
    } catch (e) { estatSync(e.message === "clau" ? "clau" : "pendent"); }
  }
  let darrerEstat = "…";
  function estatSync(e) {
    darrerEstat = e;
    const el = document.getElementById("estat-sync");
    if (!el) return;
    const txt = { ok: "☁ Sincronitzat", "…": "☁ Sincronitzant…", pendent: "☁ Sense connexió (es guarda i s'enviarà)", clau: "⚠ Clau incorrecta" }[e] || "";
    el.textContent = txt; el.dataset.estat = e;
  }
  const diaISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const avui = () => diaISO(new Date());
  const dades = (nom) => fetch(BASE + "static/" + nom).then((r) => r.json());
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const urlTema = (n) => `${BASE}tema/${String(n).padStart(2, "0")}/index.html`;
  const dataCurta = (d) => d.slice(5).split("-").reverse().join("/");

  /* ---------- fórmules ---------- */
  function mates(el) {
    if (!window.katex) return setTimeout(() => mates(el), 80);
    $$("span.math:not([data-ok])", el || document).forEach((s) => {
      try { katex.render(s.textContent, s, { displayMode: s.classList.contains("display"), throwOnError: false }); } catch (e) {}
      s.dataset.ok = 1;
    });
  }
  window.addEventListener("load", () => mates());

  const fixaBarra = () => document.documentElement.style.setProperty("--hb", $(".barra").offsetHeight + "px");
  fixaBarra(); addEventListener("resize", fixaBarra);

  /* ---------- comú: botó amunt, barra de lectura, lightbox ---------- */
  const amunt = $("#amunt");
  const barraLect = $("#progres-lectura");
  addEventListener("scroll", () => {
    amunt.classList.toggle("visible", scrollY > 600);
    if (document.body.classList.contains("tema")) {
      const h = document.documentElement.scrollHeight - innerHeight;
      barraLect.style.width = (h > 0 ? (100 * scrollY) / h : 0) + "%";
    }
  }, { passive: true });
  amunt.onclick = () => scrollTo({ top: 0, behavior: "smooth" });

  const lb = $("#lightbox");
  const obre = (src) => { $("img", lb).src = src; lb.hidden = false; };
  lb.onclick = () => (lb.hidden = true);
  addEventListener("keydown", (e) => { if (e.key === "Escape") lb.hidden = true; });

  // Classifica les imatges: infografies (ampliables) o icones en línia
  function classificaImatges(arrel) {
    $$(".contingut img", arrel).forEach((img) => {
      if (img.closest(".cap-ic, .toc-ic")) return;
      const p = img.parentElement;
      const enLinia = img.closest("td, th, summary") ||
        (p && p.tagName === "P" && p.textContent.trim().length > 0) ||
        /height:\s*0\.\d+cm/.test(img.getAttribute("style") || "");
      img.classList.add(enLinia ? "icona" : "gran");
      if (!enLinia) { img.loading = "lazy"; img.onclick = () => obre(img.src); }
    });
  }

  /* ---------- seguiment: domini i repassos ---------- */
  // Cada tema té una llista a «seg:NN»: { id, d: data, q: [què], v: nivell 1-6, m: minuts, t: nota, u: modificat, x: esborrat }
  // («n» és el nivell antic, d'1 a 5: equival a n + 1.)
  const QUE = [["dossier", "📘", "Dossier"], ["guio", "🎤", "Guió"], ["preguntes", "❓", "Preguntes"], ["assaig", "🗣️", "Assaig en veu alta"]];
  const NIVELLS = ["Per elaborar", "Elaborat", "Em sona", "L'entenc llegint-lo", "L'explico amb el guió", "L'explico quasi sense mirar", "A punt per al tribunal"];
  const N_TEMES = 69;                                  // temari oficial de la 508
  const DIES = [4, 2, 2, 4, 8, 15, 25];               // dies fins al repàs següent, segons el nivell
  const NOM_CERCLE = { tria: "Triat", reserva: "Reserva", fora: "No triat" };
  // Facilitat i connexió amb el pràctic (valoracions de Claude, valoracions.json): nota = suma de tres parts, vegeu el README
  const num1 = (v) => String(v).replace(".", ",");
  const colorF = (v) => (v >= 8 ? 5 : v >= 6.5 ? 4 : v >= 5 ? 3 : v >= 4 ? 2 : 1);
  const xipVal = (x) => (x.facil ? `<span class="fac fa${colorF(x.facil.nota)}" title="${esc(x.facil.per)}">Facilitat ${num1(x.facil.nota)}</span>` : "") + (x.practic ? ` <span class="fac fa${colorF(x.practic.nota)}" title="${esc(x.practic.per)}">Pràctic ${num1(x.practic.nota)}</span>` : "");
  const clauSeg = (n) => "seg:" + String(n).padStart(2, "0");
  const nivellDe = (s) => s.v || (s.n ? s.n + 1 : 0);
  const sessions = (n) => llegeix(clauSeg(n), []).filter((s) => !s.x)
    .sort((a, b) => (a.d === b.d ? a.u - b.u : a.d < b.d ? -1 : 1));
  const dies = (a, b) => Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / 864e5);
  // Un tema elaborat és, com a mínim, de nivell 1: amb les 2 h de preparació ja es pot defensar.
  function resumTema(n, fet = true) {
    const l = sessions(n), valorades = l.filter(nivellDe);
    const dom = !fet ? 0 : valorades.length ? nivellDe(valorades[valorades.length - 1]) : 1;
    const ultima = l.length ? l[l.length - 1].d : null;
    return { n: l.length, dom, ultima, falten: ultima ? DIES[valorades.length ? dom : 0] - dies(ultima, avui()) : null,
      cops: Object.fromEntries(QUE.map(([k]) => [k, l.filter((s) => s.q.includes(k)).length])) };
  }
  const quan = (d) => { const x = dies(d, avui()); return x <= 0 ? "avui" : x === 1 ? "ahir" : `fa ${x} dies`; };
  const quanToca = (f) => (f < 0 ? `fa ${-f} ${f === -1 ? "dia" : "dies"} que tocava` : f === 0 ? "toca avui" : f === 1 ? "toca demà" : `toca d'aquí a ${f} dies`);
  const punts = (dom) => `<span class="est mini" role="img" aria-label="Nivell ${dom} de 6">${[1, 2, 3, 4, 5, 6].map((i) => `<i class="${i <= dom ? "ple" : ""}">★</i>`).join("")}</span>`;
  // Estrelles que es toquen: desen el nivell a l'instant
  const estrelles = (n, dom, q = "") => `<span class="est" role="group" aria-label="Nivell del tema ${n}">${[1, 2, 3, 4, 5, 6].map((i) =>
    `<button type="button" class="${i <= dom ? "ple" : ""}" data-est="${n}" data-v="${i}" data-q="${q}" aria-pressed="${i === dom}" title="${i} · ${NIVELLS[i]}" aria-label="${i}: ${NIVELLS[i]}">★</button>`).join("")}</span>`;
  // Probabilitat que, de 5 temes trets dels 69, n'hi hagi almenys un d'un grup de k
  const prob = (k) => { let c = 1; for (let i = 0; i < 5; i++) c *= Math.max(0, N_TEMES - k - i) / (N_TEMES - i); return 1 - c; };
  const pct = (p) => (p > .9995 && p < 1 ? "> 99,9" : p > .99 && p < 1 ? (100 * p).toFixed(1).replace(".", ",") : Math.round(100 * p)) + " %";
  // L'ordre propi es desa a «ordre»; si no n'hi ha, val el del full de control
  function enOrdre(temes) {
    const meu = llegeix("ordre", null) || [];
    const base = [...temes].sort((a, b) => a.ordre - b.ordre);
    const per = new Map(base.map((x) => [x.n, x]));
    return [...meu.filter((n) => per.has(n)).map((n) => per.get(n)), ...base.filter((x) => !meu.includes(x.n))];
  }
  // El que convé fer: repassos vençuts i després temes elaborats sense començar, pel teu ordre
  function quinToca(ordenats) {
    const R = new Map(ordenats.map((x) => [x.n, resumTema(x.n, x.fet)]));
    const fets = ordenats.filter((x) => x.fet);
    return [...fets.filter((x) => R.get(x.n).n && R.get(x.n).falten <= 0).sort((a, b) => R.get(a.n).falten - R.get(b.n).falten),
      ...fets.filter((x) => !R.get(x.n).n),
      ...fets.filter((x) => R.get(x.n).n && R.get(x.n).falten > 0).sort((a, b) => R.get(a.n).falten - R.get(b.n).falten)];
  }
  const escala = () => [0, 1, 2, 3, 4, 5, 6].map((i) => `<span><i class="q n${i}"></i>${i ? i + " · " : ""}${NIVELLS[i]}</span>`).join("");
  // Els repassos marcats amb el botó antic («Repassat avui») passen al format nou una sola vegada
  function migraRepassos() {
    Object.entries(llegeix("repassos", {})).forEach(([n, l]) => {
      const tinc = llegeix(clauSeg(n), []);
      const nous = l.map((d) => ({ id: "v-" + d, d, q: [], u: 1 })).filter((s) => !tinc.some((t) => t.id === s.id));
      if (nous.length) desa(clauSeg(n), fusiona(tinc, nous));
    });
  }
  const guardaSessio = (n, s) => {
    const l = llegeix(clauSeg(n), []), vell = l.find((x) => x.id === s.id);
    desa(clauSeg(n), fusiona(l, [Object.assign({}, s, { u: Math.max(Date.now(), vell ? vell.u + 1 : 0) })]));
  };
  const nouId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  let repinta = () => {};
  function avisa(text, desfes) {
    let t = $("#avis-toast");
    if (!t) { t = document.createElement("div"); t.id = "avis-toast"; t.setAttribute("role", "status"); document.body.append(t); }
    t.innerHTML = `<span>${esc(text)}</span>${desfes ? "<button>Desfés</button>" : ""}`;
    t.className = "visible"; clearTimeout(avisa.t); avisa.t = setTimeout(() => (t.className = ""), 6000);
    if (desfes) $("button", t).onclick = () => { desfes(); t.className = ""; repinta(); };
  }
  // Un toc a les estrelles: una sola anotació ràpida per tema i dia, que es va actualitzant
  function valora(n, v, q) {
    const ja = sessions(n).find((s) => s.r && s.d === avui());
    const s = ja ? Object.assign({}, ja, { v, q: [...new Set([...ja.q, ...(q ? [q] : [])])] }) : { id: nouId(), d: avui(), q: q ? [q] : [], v, r: 1 };
    guardaSessio(n, s);
    avisa(`Tema ${n}: ${v} · ${NIVELLS[v]}`, () => guardaSessio(n, ja || { id: s.id, d: s.d, q: [], x: 1 }));
    repinta();
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-est]");
    if (b) { e.preventDefault(); valora(+b.dataset.est, +b.dataset.v, b.dataset.q); }
  });

  function apunta(tema, titol, despres, ja = {}) {
    let dlg = $("#dlg-repas");
    if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "dlg-repas"; dlg.className = "dlg"; document.body.append(dlg); }
    const r = resumTema(tema);
    dlg.innerHTML = `<form method="dialog"><p class="t-tema">Tema ${tema}</p><h3>${esc(titol)}</h3>
      <fieldset><legend>Què has fet?</legend><div class="tria">${QUE.map(([k, e, nom]) =>
        `<label><input type="checkbox" name="q" value="${k}" ${(ja.q || []).includes(k) ? "checked" : ""}><span>${e} ${nom} <small>${r.cops[k] ? "×" + r.cops[k] : ""}</small></span></label>`).join("")}</div></fieldset>
      <fieldset><legend>Com el tens ara?</legend><div class="tria nivells">${[1, 2, 3, 4, 5, 6].map((i) =>
        `<label><input type="radio" name="n" value="${i}" ${i === r.dom ? "checked" : ""}><span><b>${i} ★</b> ${NIVELLS[i]}</span></label>`).join("")}</div></fieldset>
      <div class="fila-2"><label>Dia<input type="date" name="d" value="${avui()}" max="${avui()}" required></label>
        <label id="r-min" ${ja.m ? "" : "hidden"}>Minuts d'exposició<input type="number" name="m" min="1" max="60" inputmode="numeric" placeholder="màx. 20" value="${ja.m || ""}"></label></div>
      <label>Nota (opcional)<input type="text" name="t" maxlength="200" placeholder="Què se t'ha encallat?"></label>
      <p class="s-msg" id="r-msg" role="alert"></p>
      <div class="dlg-botons"><button class="btn gran" type="submit">Desa</button><button class="btn" type="button" id="r-tanca">Cancel·la</button></div></form>`;
    const f = $("form", dlg);
    f.onchange = () => { $("#r-msg", dlg).textContent = ""; $("#r-min", dlg).hidden = !$('[value="assaig"]', f).checked; };
    $("#r-tanca", dlg).onclick = () => dlg.close();
    f.onsubmit = (e) => {
      e.preventDefault();
      const v = new FormData(f), q = v.getAll("q"), n = +v.get("n") || 0;
      if (!q.length && !n) { $("#r-msg", dlg).textContent = "Marca què has fet o com el tens."; return; }
      const s = { id: nouId(), d: v.get("d") || avui(), q };
      if (n) s.v = n;
      if (q.includes("assaig") && +v.get("m")) s.m = +v.get("m");
      if (v.get("t").trim()) s.t = v.get("t").trim();
      guardaSessio(tema, s); dlg.close(); despres();
    };
    dlg.showModal();
  }

  function paginaSeguiment() {
    configuraSync();
    dades("temari.json").then((t) => {
      const titolDe = (n) => (t.temes.find((x) => x.n === n) || {}).titol || "";
      let vista = llegeix("vista", "ordre");
      if (!$(`[data-vista="${vista}"]`)) vista = "ordre";
      const pinta = () => {
        const ord = enOrdre(t.temes);
        const R = Object.fromEntries(ord.map((x) => [x.n, resumTema(x.n, x.fet)]));

        // gràfic: probabilitat acumulada seguint l'ordre
        $("#s-graf").innerHTML = `<div class="g-eix">${[100, 75, 50, 25].map((v) => `<span style="bottom:${v}%">${v} %</span>`).join("")}</div><div class="g-barres">${ord.map((x, i) =>
          `<button class="g-b" data-i="${i}" aria-label="${i + 1}. Tema ${x.n}: ${pct(prob(i + 1))}"><i class="n${R[x.n].dom}" style="height:${100 * prob(i + 1)}%"></i></button>`).join("")}</div><div class="g-nota" id="g-nota"></div>`;
        const nota = (i) => { const x = ord[i]; $$(".g-b").forEach((b, j) => b.classList.toggle("sel", j === i));
          $("#g-nota").innerHTML = `<b>${pct(prob(i + 1))}</b> amb els ${i + 1} primers · hi suma +${(100 * (prob(i + 1) - prob(i))).toFixed(1).replace(".", ",")} punts el <b>T${x.n}</b> ${esc(x.titol)}`; };
        $$(".g-b").forEach((b) => { b.onmouseenter = b.onfocus = b.onclick = () => nota(+b.dataset.i); });
        nota(Math.max(0, ord.filter((x) => x.fet).length - 1));
        $("#s-escala").innerHTML = escala();
        $("#s-prob").innerHTML = taulaProb(ord, R);

        // llista
        const f = $("#s-filtre").value;
        const passa = (x) => f === "tots" || (f === "fets" ? x.fet : f === "no" ? !x.fet : R[x.n].n && R[x.n].falten <= 0);
        $("#s-taula").innerHTML = ord.map((x, i) => {
          if (!passa(x)) return "";
          const r = R[x.n], etq = `<span class="cer c-${x.cercle}">${NOM_CERCLE[x.cercle]}</span>`;
          return `<li class="fila bloc-${x.bloc} ${x.fet ? "" : "pendent"}" data-n="${x.n}">
            <button class="nansa" aria-label="Mou el tema ${x.n}, ara a la posició ${i + 1}"><b>${i + 1}</b><span>⠿</span></button>
            <span class="tt-n">${x.n}</span>
            <${x.fet ? `a href="${urlTema(x.n)}"` : "span"} class="f-t">${esc(x.titol)}<small>${etq} ${xipVal(x)} ${xipEx(x.n)} ${!x.fet ? "per elaborar" : r.n ? `${quan(r.ultima)} · <span class="${r.falten <= 0 ? "ven" : ""}">${quanToca(r.falten)}</span>` : "sense començar"}</small></${x.fet ? "a" : "span"}>
            <span class="f-e">${x.fet ? estrelles(x.n, r.dom) : punts(0)}</span>
            <span class="f-pr" title="Probabilitat acumulada amb els ${i + 1} primers temes"><i style="width:${100 * prob(i + 1)}%"></i><b>${pct(prob(i + 1))}</b></span>
            ${x.fet ? `<button class="btn mes-b" data-ap="${x.n}" aria-label="Apunta un repàs del tema ${x.n}" title="Apunta un repàs">＋</button>` : `<span class="mes-b"></span>`}</li>`;
        }).join("") || `<li class="buit">Cap tema amb aquest filtre.</li>`;
        $("#s-reset").hidden = !llegeix("ordre", null);

        // vista per blocs
        const perBloc = {}; ord.forEach((x) => (perBloc[x.bloc] = perBloc[x.bloc] || []).push(x));
        $("#blocs").innerHTML = Object.keys(t.blocs).map((b) => {
          const ll = (perBloc[b] || []).filter(passa); if (!ll.length) return "";
          return `<section class="bloc bloc-${b}"><div class="bloc-cap"><span class="bloc-lletra">${b}</span><h2>${esc(t.blocs[b])}</h2>
            <span class="compte">${ll.filter((x) => x.fet).length}/${ll.length}</span></div><div class="graella">${ll.map((x) => targeta(x, R[x.n])).join("")}</div></section>`;
        }).join("");
        // vistes per valoració: facilitat i connexió amb el pràctic
        const buit = `<li class="buit">Encara no hi ha cap tema valorat amb aquest filtre. La nota es posa quan el tema està elaborat.</li>`;
        const altra = (x, camp) => (x[camp === "facil" ? "practic" : "facil"] || { nota: 0 }).nota;  // desempat: l'altra nota
        const llistaVal = (camp, extra) => ord.filter((x) => x[camp] && passa(x)).sort((a, b) => b[camp].nota - a[camp].nota || altra(b, camp) - altra(a, camp) || a.n - b.n).map((x) =>
          `<li class="fila-f bloc-${x.bloc}"><b class="fac fa${colorF(x[camp].nota)}">${num1(x[camp].nota)}</b><span class="tt-n">${x.n}</span>
            <${x.fet ? `a href="${urlTema(x.n)}"` : "span"} class="f-t">${esc(x.titol)}<small>${esc(x[camp].per)} ${extra(x[camp])}</small></${x.fet ? "a" : "span"}></li>`).join("") || buit;
        $("#s-facil").innerHTML = llistaVal("facil", (v) => `<em>Perfil ${v.perfil}/4 · Fil ${v.fil}/3 · Lleugeresa ${v.lleugeresa}/3</em>`);
        $("#s-practic").innerHTML = llistaVal("practic", (v) => `<em>Abast ${v.abast}/4 · Pes ${v.pes}/4 · Propi ${v.propi}/2 · Famílies ${v.fam.join("")}</em>`);
        $("#v-facil").hidden = vista !== "facil"; $("#v-practic").hidden = vista !== "practic";
        $("#v-ordre").hidden = vista !== "ordre"; $("#blocs").hidden = vista !== "blocs"; $("#v-prob").hidden = vista !== "prob"; $("#s-filtre").hidden = vista === "prob";
        $$("[data-vista]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.vista === vista));

        // diari
        const totes = t.temes.flatMap((x) => sessions(x.n).map((s) => Object.assign({ tema: x.n }, s)));
        $("#s-diari").innerHTML = totes.sort((a, b) => (a.d === b.d ? b.u - a.u : a.d < b.d ? 1 : -1)).slice(0, 15).map((s) => {
          const v = nivellDe(s), que = s.q.map((k) => (QUE.find((x) => x[0] === k) || [])[2]).filter(Boolean).join(", ") || (v ? "Valoració" : "Repàs");
          return `<li><span class="di-d">${dataCurta(s.d)}</span><span class="di-t"><b>T${s.tema}</b> ${esc(titolDe(s.tema))}
            <small>${que}${s.m ? ` · ${s.m} min` : ""}${v ? ` · nivell ${v}` : ""}${s.t ? ` · «${esc(s.t)}»` : ""}</small></span>
            <button class="btn" data-esb="${esc(s.id)}" data-tema="${s.tema}" aria-label="Esborra aquest repàs">✕</button></li>`;
        }).join("") || `<li class="buit">Encara no n'has apuntat cap.</li>`;
        $$("[data-ap]").forEach((b) => (b.onclick = () => apunta(+b.dataset.ap, titolDe(+b.dataset.ap), pinta)));
        $$("[data-esb]").forEach((b) => (b.onclick = () => {
          const n = b.dataset.tema, s = llegeix(clauSeg(n), []).find((x) => x.id === b.dataset.esb);
          if (!s) return;
          guardaSessio(n, { id: s.id, d: s.d, q: [], x: 1 }); pinta();
          avisa("Repàs esborrat", () => guardaSessio(n, s));
        }));
      };
      repinta = pinta;

      // ---- canviar l'ordre: arrossegant o triant la posició ----
      const mou = (n, pos) => {
        const l = enOrdre(t.temes).map((x) => x.n), abans = llegeix("ordre", null), de = l.indexOf(n);
        l.splice(de, 1); l.splice(Math.min(Math.max(pos, 1), l.length + 1) - 1, 0, n);
        if (l.indexOf(n) === de) return pinta();
        desa("ordre", l); pinta();
        avisa(`Tema ${n}: ara a la posició ${l.indexOf(n) + 1}`, () => desa("ordre", abans));
      };
      const triaPosicio = (n) => {
        let d = $("#dlg-pos");
        if (!d) { d = document.createElement("dialog"); d.id = "dlg-pos"; d.className = "dlg"; document.body.append(d); }
        const tot = t.temes.length, pos = enOrdre(t.temes).findIndex((x) => x.n === n) + 1;
        d.innerHTML = `<form><p class="t-tema">Tema ${n}</p><h3>${esc(titolDe(n))}</h3><label>Posició (1-${tot})<input type="number" name="p" min="1" max="${tot}" value="${pos}" inputmode="numeric" required></label>
          <div class="dlg-botons"><button class="btn gran">Mou-lo</button><button type="button" class="btn" data-p="1">⤒ El primer</button><button type="button" class="btn" data-p="${pos - 1}">↑ Un amunt</button><button type="button" class="btn" data-p="${pos + 1}">↓ Un avall</button><button type="button" class="btn" data-p="0">Cancel·la</button></div></form>`;
        $("form", d).onsubmit = (e) => { e.preventDefault(); d.close(); mou(n, +$("[name=p]", d).value); };
        $$("[data-p]", d).forEach((b) => (b.onclick = () => { d.close(); if (+b.dataset.p) mou(n, +b.dataset.p); }));
        d.showModal(); $("[name=p]", d).select();
      };
      const taula = $("#s-taula");
      taula.addEventListener("click", (e) => {
        const h = e.target.closest(".nansa");
        if (h && !h.dataset.arr) triaPosicio(+h.closest(".fila").dataset.n);
        if (h) delete h.dataset.arr;
      });
      taula.addEventListener("pointerdown", (e) => {
        const h = e.target.closest(".nansa");
        if (!h || e.button) return;
        const fila = h.closest(".fila"), y0 = e.clientY;
        let actiu = false, y = y0, bucle = 0;
        const posaFila = () => {
          const altres = $$(".fila", taula).filter((x) => x !== fila);
          const seg = altres.find((x) => { const q = x.getBoundingClientRect(); return y < q.top + q.height / 2; });
          if (seg ? fila.nextElementSibling !== seg : taula.lastElementChild !== fila) seg ? taula.insertBefore(fila, seg) : taula.append(fila);
        };
        const pas = () => {
          const v = y < 130 ? -(130 - y) / 6 : y > innerHeight - 110 ? (y - innerHeight + 110) / 6 : 0;
          if (v) { scrollBy(0, v); posaFila(); }
          bucle = requestAnimationFrame(pas);
        };
        const mourem = (ev) => {
          y = ev.clientY;
          if (!actiu && Math.abs(y - y0) > 5) { actiu = true; h.dataset.arr = 1; fila.classList.add("arrossega"); document.body.classList.add("arrossegant"); pas(); }
          if (actiu) posaFila();
        };
        const fi = (ev) => {
          removeEventListener("pointermove", mourem); removeEventListener("pointerup", fi); removeEventListener("pointercancel", fi);
          cancelAnimationFrame(bucle); document.body.classList.remove("arrossegant"); fila.classList.remove("arrossega");
          if (!actiu) return;
          setTimeout(() => delete h.dataset.arr, 0);
          if (ev.type === "pointercancel") return pinta();
          // amb un filtre posat, la posició es calcula respecte del veí visible
          const n = +fila.dataset.n, l = enOrdre(t.temes).map((x) => x.n).filter((x) => x !== n);
          const ant = fila.previousElementSibling, seg = fila.nextElementSibling;
          mou(n, ant ? l.indexOf(+ant.dataset.n) + 2 : seg ? l.indexOf(+seg.dataset.n) + 1 : 1);
        };
        addEventListener("pointermove", mourem); addEventListener("pointerup", fi); addEventListener("pointercancel", fi);
      });
      $("#s-reset").onclick = () => { const abans = llegeix("ordre", null); desa("ordre", null); pinta(); avisa("Ordre original recuperat", () => desa("ordre", abans)); };
      $("#s-filtre").onchange = pinta;
      $$("[data-vista]").forEach((b) => (b.onclick = () => { vista = b.dataset.vista; lsSet("vista", vista); pinta(); }));
      pinta();
    });
  }
  // Probabilitat de treure almenys un tema de cada nivell o millor
  function taulaProb(ord, R) {
    return [1, 2, 3, 4, 5, 6].map((v) => {
      const k = ord.filter((x) => R[x.n].dom >= v).length, p = prob(k);
      return `<div class="np"><span class="np-t">${v === 6 ? "Nivell 6" : `Nivell ${v} o més`} <small>${NIVELLS[v]} · ${k} ${k === 1 ? "tema" : "temes"}</small></span><span class="np-b"><i class="n${v}" style="width:${100 * p}%"></i></span><b>${pct(p)}</b></div>`;
    }).join("");
  }

  /* ---------- pàgina de tema ---------- */
  function paginaTema() {
    classificaImatges();
    const heroImg = $(".hero-img img");
    if (heroImg) heroImg.parentElement.onclick = () => obre(heroImg.src);

    let obs;
    const tabs = $$(".tab");
    const tema = +$("#marca-repas").dataset.tema;
    const mostra = (sec) => {
      if (!$("#" + sec)) sec = "guio";
      $$(".panell").forEach((p) => p.classList.toggle("actiu", p.id === sec));
      tabs.forEach((t) => t.classList.toggle("actiu", t.dataset.sec === sec));
      desa("ultim", { tema, sec, titol: $(".hero-tema h1").textContent, quan: Date.now() });
      espia();
    };
    const deHash = () => {
      const h = decodeURIComponent(location.hash.slice(1));
      if (!h) return mostra("guio");
      const el = document.getElementById(h);
      const panell = el && el.closest(".panell");
      mostra(panell ? panell.id : h);
      if (el && !el.classList.contains("panell")) {
        // les imatges de sobre carreguen tard i mourien l'apartat: es carreguen de seguida i s'hi torna
        const imgs = $$("img", panell).filter((im) => el.compareDocumentPosition(im) & 2);
        imgs.forEach((im) => (im.loading = "eager"));
        let tocat = false; ["wheel", "touchmove", "keydown"].forEach((v) => addEventListener(v, () => (tocat = true), { once: true, passive: true }));
        const hi = () => { if (!tocat) el.scrollIntoView(); };
        setTimeout(hi, 30); Promise.all(imgs.map((im) => im.decode().catch(() => 0))).then(hi);
        el.classList.add("aqui"); setTimeout(() => el.classList.remove("aqui"), 4000);
      }
      else if (scrollY > $(".hero-tema").offsetHeight) scrollTo(0, $(".hero-tema").offsetHeight);
    };
    addEventListener("hashchange", deHash);
    deHash();

    // índex lateral: marca l'apartat que s'està llegint
    function espia() {
      if (obs) obs.disconnect();
      const panell = $(".panell.actiu");
      if (!panell) return;
      const enll = $$(".toc a", panell);
      obs = new IntersectionObserver((ent) => {
        ent.forEach((e) => {
          if (e.isIntersecting) enll.forEach((a) => a.classList.toggle("viu", a.getAttribute("href") === "#" + e.target.id));
        });
      }, { rootMargin: "-130px 0px -65% 0px" });
      $$("h2.cap", panell).forEach((h) => obs.observe(h));
    }
    // al mòbil, l'índex es plega en triar un apartat
    $$(".toc a").forEach((a) => a.addEventListener("click", () => {
      if (innerWidth < 1060) a.closest("details").open = false;
    }));
    if (innerWidth < 1060) $$(".toc details").forEach((d) => (d.open = false));

    // repàs
    const btn = $("#marca-repas");
    const titol = $(".hero-tema h1").textContent;
    const pinta = () => {
      const r = resumTema(tema);
      $("#estat-tema").innerHTML = `${estrelles(tema, r.dom)} <span>${NIVELLS[r.dom]}${r.n ? ` · ${quanToca(r.falten)}` : ""}</span>`;
      $$(".acabat").forEach((a) => (a.innerHTML = `<p><b>${a.dataset.t}</b> Toca com tens el tema ara:</p>${estrelles(tema, r.dom, a.dataset.q)}<small>${r.dom} · ${NIVELLS[r.dom]}</small>`));
    };
    // al final de cada pestanya, un toc i queda apuntat
    [["guio", "guio", "Has acabat el guió?"], ["dossier", "dossier", "Has acabat el dossier?"], ["fitxa", "preguntes", "Has acabat les preguntes?"]].forEach(([id, q, txt]) => {
      const c = $("#" + id + " .contingut");
      if (c) c.insertAdjacentHTML("beforeend", `<div class="acabat" data-q="${q}" data-t="${txt}"></div>`);
    });
    if ($("#fes-examen")) {
      $("#fes-examen").insertAdjacentHTML("beforeend", xipEx(tema));
      ["guio", "dossier"].forEach((id) => $("#" + id + " .acabat").insertAdjacentHTML("afterend", `<p class="ex-crida"><a class="btn gran" href="${urlEx(tema)}">📝 Posa't a prova: 10 preguntes</a></p>`));
    }
    btn.onclick = () => apunta(tema, titol, pinta);
    repinta = pinta; pinta();

    // assaig en veu alta amb cronòmetre
    const cg = $("#guio .contingut");
    cg.insertAdjacentHTML("afterbegin", '<div class="assaig-crida"><span>🗣️ <b>Assaja\'l en veu alta.</b> Tens 20 minuts, com a l\'examen.</span><button class="btn gran" id="assaja">▶ Comença</button></div>');
    const barra = document.createElement("div"); barra.className = "assaig"; barra.hidden = true;
    barra.innerHTML = '<span class="as-t">0:00</span><span class="as-b"><i></i></span><button class="btn ok">Acaba</button><button class="btn" aria-label="Cancel·la l\'assaig">✕</button>';
    document.body.append(barra);
    let ini = 0, tic = null;
    const atura = () => { clearInterval(tic); barra.hidden = true; document.body.classList.remove("assajant"); };
    $("#assaja").onclick = () => {
      ini = Date.now(); barra.hidden = false; document.body.classList.add("assajant"); clearInterval(tic);
      const mou = () => { const s = Math.floor((Date.now() - ini) / 1000); $(".as-t", barra).textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
        $("i", barra).style.width = Math.min(100, s / 12) + "%"; barra.classList.toggle("passat", s >= 1200); };
      mou(); tic = setInterval(mou, 500);
    };
    $(".btn.ok", barra).onclick = () => { const m = Math.max(1, Math.round((Date.now() - ini) / 60000)); atura(); apunta(tema, titol, pinta, { q: ["assaig"], m }); };
    $(".btn:not(.ok)", barra).onclick = atura;

    // anterior / següent entre temes fets
    dades("temari.json").then((t) => {
      const fets = enOrdre(t.temes).filter((x) => x.fet);
      const i = fets.findIndex((x) => x.n === tema);
      const enll = (x, cls, txt) => `<a class="${cls}" href="${urlTema(x.n)}"><small>${txt}</small>${esc(x.titol)}</a>`;
      $(".peu-tema").innerHTML = (i > 0 ? enll(fets[i - 1], "ant", "← Tema " + fets[i - 1].n) : "") +
                                 (i < fets.length - 1 ? enll(fets[i + 1], "seg", "Tema " + fets[i + 1].n + " →") : "");
    });
  }

  /* ---------- inici ---------- */
  function paginaInici() {
    const ara = new Date();
    $("#a-data").textContent = ara.toLocaleDateString("ca", { weekday: "long", day: "numeric", month: "long" });
    dades("temari.json").then((t) => {
      let salta = 0;
      const pinta = () => {
        const ord = enOrdre(t.temes), R = Object.fromEntries(ord.map((x) => [x.n, resumTema(x.n, x.fet)]));
        const cua = quinToca(ord);
        if (!cua.length) return;
        const x = cua[salta % cua.length], r = R[x.n];
        const perque = !r.n ? "Encara no l'has començat" : r.falten <= 0 ? `${quanToca(r.falten)}` : `${quanToca(r.falten)}, però el pots avançar`;
        $("#a-tema").innerHTML = `<article class="ara bloc-${x.bloc}"><a class="ara-img" href="${urlTema(x.n)}" style="background-image:url('${BASE}${x.portada}')" aria-label="Obre el tema ${x.n}"></a>
          <div class="ara-c"><p class="ara-n">Tema ${x.n} · ${perque}</p><h2>${esc(x.titol)}</h2><p class="ara-e">${punts(r.dom)} ${NIVELLS[r.dom]}</p>
          <div class="ara-b"><a class="btn a-guio" href="${urlTema(x.n)}#guio">🎤 Guió</a><a class="btn a-dossier" href="${urlTema(x.n)}#dossier">📘 Dossier</a>${x.examen ? `<a class="btn a-ex" href="${urlEx(x.n)}">📝 Examen</a>` : ""}${x.preguntes ? `<a class="btn a-fitxa" href="preguntes.html?tema=${x.n}">❓ Preguntes</a>` : ""}</div>
          <button class="altre" id="altre">Un altre tema ↻</button></div></article>`;
        $("#altre").onclick = () => { salta++; pinta(); };

        // segons el temps: preguntes i dossier del tema d'ara; assaig, d'un tema que ja expliquis
        const perAssajar = cua.find((y) => R[y.n].dom >= 3) || x;
        const perPreg = cua.find((y) => y.preguntes && R[y.n].n) || cua.find((y) => y.preguntes);
        const ex = quinExamen(ord), e = ex && resumEx(ex.n);
        $("#a-temps").innerHTML = [
          ...(ex ? [["5 min", "📝", e ? (e.falten <= 0 ? "Examen que toca" : "Examen") : "Examen nou", ex, urlEx(ex.n), "ex"]] : []),
          ["10 min", "🃏", "10 preguntes", perPreg, `preguntes.html?tema=${perPreg.n}`, "fitxa"],
          ["25 min", "🗣️", "Assaig en veu alta", perAssajar, urlTema(perAssajar.n) + "#guio", "guio"],
          ["40 min", "📘", "Llegir el dossier", x, urlTema(x.n) + "#dossier", "dossier"],
          ["2 h 30", "🎲", "Simulacre sencer", null, "simulacre.html", "sim"],
        ].map(([m, e, q, y, u, c]) => `<a class="tm tm-${c}" href="${u}"><b>${m}</b><span class="tm-e">${e}</span><span class="tm-q">${q}<small>${y ? `T${y.n} · ${esc(y.titol)}` : "5 boles, com el dia de la prova"}</small></span></a>`).join("");

        $("#a-mapa").innerHTML = ord.filter((y) => y.fet || y.cercle !== "fora").map((y) => { const cos = `<b>${y.n}</b>${R[y.n].n && R[y.n].falten <= 0 ? '<em aria-label="toca repassar"></em>' : ""}`, tit = `Tema ${y.n} · ${esc(y.titol)} · ${NIVELLS[R[y.n].dom]}`;
          return y.fet ? `<a class="n${R[y.n].dom}" href="${urlTema(y.n)}" title="${tit}">${cos}</a>` : `<span class="n0" title="${tit}">${cos}</span>`; }).join("");
        $("#a-escala").innerHTML = escala() + '<span><i class="q pt"></i>Toca repassar</span>';
        const k = (v) => ord.filter((y) => R[y.n].dom >= v).length;
        $("#a-prob").innerHTML = [[1, "un tema elaborat"], [4, "un que ja expliques amb el guió"], [6, "un a punt per al tribunal"]].map(([v, q]) =>
          `<div class="pr"><b>${pct(prob(k(v)))}</b><span class="np-b"><i class="n${v}" style="width:${100 * prob(k(v))}%"></i></span><small>de treure almenys ${q} (en tens ${k(v)})</small></div>`).join("");
        const totes = t.temes.flatMap((y) => [...sessions(y.n), ...(y.examen ? intentsEx(y.n) : [])]);
        const llista = [...Array(14)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); return d; });
        const nd = (d) => totes.filter((s) => s.d === diaISO(d)).length, tot = llista.reduce((s, d) => s + nd(d), 0);
        $("#a-dies").innerHTML = `<div class="dies">${llista.map((d) => `<span class="${nd(d) ? "si" : ""} ${diaISO(d) === avui() ? "avui" : ""}" title="${dataCurta(diaISO(d))}: ${nd(d)}"><i>${nd(d) || ""}</i>${["dg", "dl", "dt", "dc", "dj", "dv", "ds"][d.getDay()]}</span>`).join("")}</div>
          <p class="peu-g">${tot ? `${tot} ${tot === 1 ? "repàs apuntat" : "repassos apuntats"}.` : "Encara cap. Al final de cada document hi ha les estrelles: un toc i queda apuntat."}</p>`;
      };
      repinta = pinta; pinta();
    });
  }
  function targeta(x, rep) {
    if (!x.fet) return `<div class="tt pendent"><span class="tt-n">${x.n}</span><span class="tt-t">${esc(x.titol)}</span></div>`;
    const repas = rep.n
      ? `<span class="chip ${rep.falten > 0 ? "ok" : "toca-ja"}">${punts(rep.dom)} ${rep.falten > 0 ? quan(rep.ultima) : "toca repassar"}</span>`
      : `<span class="chip">Sense repassar</span>`;
    return `<a class="tt" href="${urlTema(x.n)}">
      <div class="tt-img" style="background-image:url('${BASE}${x.portada}')"><span class="tt-n">${x.n}</span></div>
      <div class="tt-cos"><div class="tt-t">${esc(x.titol)}</div>
      <div class="tt-meta"><span class="chip">📘 ${x.minuts} min</span>${x.preguntes ? `<span class="chip">❓ ${x.preguntes}</span>` : ""}${xipVal(x)}${repas}</div></div></a>`;
  }

  /* ---------- simulacre ---------- */
  function paginaSimulacre() {
    let temari;
    dades("temari.json").then((t) => (temari = t));
    const hist = llegeix("simulacres", []);
    const pintaHist = () => ($("#historial").innerHTML = hist.slice(-15).reverse()
      .map((h) => `<li>${h.data}: ${h.bola.join(", ")}${h.triat ? ` → triat <b>${h.triat}</b>` : ""}</li>`).join("") || "<li>Encara cap.</li>");
    pintaHist();

    $("#tirar").onclick = () => {
      if (!temari) return;
      const bola = [];
      while (bola.length < 5) { const n = 1 + Math.floor(Math.random() * N_TEMES); if (!bola.includes(n)) bola.push(n); }
      bola.sort((a, b) => a - b);
      const info = (n) => temari.temes.find((x) => x.n === n);
      const entrada = { data: new Date().toLocaleString("ca"), bola, triat: null };
      hist.push(entrada); desa("simulacres", hist);
      $("#bola").innerHTML = bola.map((n, i) => {
        const x = info(n);
        const estat = x.fet ? `Nivell ${resumTema(n).dom} de 6` : x.cercle === "fora" ? "No triat" : "Per elaborar";
        return `<div class="bola-tema ${x ? "bloc-" + x.bloc : ""} ${x && x.fet ? "preparat" : ""}" style="animation-delay:${i * 90}ms">
          <span class="n">${n}</span><span class="tx">${x ? esc(x.titol) : "—"}</span>
          <span class="chip ${x && x.fet ? "ok" : ""}">${estat}</span>
          ${x && x.fet ? `<button class="btn" data-tria="${n}">Tria</button>` : ""}</div>`;
      }).join("");
      const preparats = bola.filter((n) => (info(n) || {}).fet).length;
      $("#bola").insertAdjacentHTML("beforeend", `<p class="seccio" style="text-transform:none;letter-spacing:0">${preparats} de 5 preparats</p>`);
      $$("[data-tria]").forEach((b) => (b.onclick = () => {
        entrada.triat = +b.dataset.tria; desa("simulacres", hist); pintaHist();
        $$(".bola-tema").forEach((el) => (el.style.opacity = el.contains(b) ? 1 : .45));
      }));
      $("#crono").hidden = false;
      pintaHist();
    };

    let fi = null, restant = 0, timer = null;
    const rel = $("#rellotge");
    const mostra = (ms) => {
      const s = Math.max(0, Math.round(ms / 1000));
      const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
      rel.textContent = (h ? h + ":" + String(m).padStart(2, "0") : String(m).padStart(2, "0")) + ":" + String(ss).padStart(2, "0");
      rel.classList.toggle("alerta", s <= 120);
    };
    const tic = () => {
      const r = fi - Date.now(); mostra(r);
      if (r <= 0) { clearInterval(timer); timer = null; if (navigator.vibrate) navigator.vibrate([300, 200, 300]); rel.textContent = "Temps!"; }
    };
    $$("#crono [data-min]").forEach((b) => (b.onclick = () => {
      clearInterval(timer); fi = Date.now() + b.dataset.min * 60000; timer = setInterval(tic, 250); tic();
      $("#pausa").textContent = "⏸ Pausa";
    }));
    $("#pausa").onclick = () => {
      if (timer) { clearInterval(timer); timer = null; restant = fi - Date.now(); $("#pausa").textContent = "▶ Continua"; }
      else if (restant > 0) { fi = Date.now() + restant; timer = setInterval(tic, 250); $("#pausa").textContent = "⏸ Pausa"; }
    };
    $("#reset").onclick = () => { clearInterval(timer); timer = null; restant = 0; rel.textContent = "--:--"; rel.classList.remove("alerta"); };
  }

  /* ---------- exàmens (preguntes tancades, contingut/TemaNN/examen.json) ---------- */
  // Cada intent es desa a «ex:NN»: { id, u, d: data, s: segons, n: nota sobre 10, r: [[pregunta, encert 0/1, resposta]] }
  const APROVAT = 8, PER_EXAMEN = 10;
  const clauEx = (n) => "ex:" + String(n).padStart(2, "0");
  const intentsEx = (n) => llegeix(clauEx(n), []).slice().sort((a, b) => a.u - b.u);
  // Quan torna a tocar: 2 dies si has suspès, 7 si has aprovat, 21 si n'has aprovat dos de seguits o més
  function resumEx(n) {
    const l = intentsEx(n); if (!l.length) return null;
    let seguits = 0; for (let i = l.length - 1; i >= 0 && l[i].n >= APROVAT; i--) seguits++;
    const u = l[l.length - 1];
    return { l, n: u.n, id: u.id, millor: Math.max(...l.map((x) => x.n)), falten: (seguits > 1 ? 21 : seguits ? 7 : 2) - dies(u.d, avui()) };
  }
  const urlEx = (n, id) => `${BASE}examens.html${n ? `?tema=${n}` : ""}${id ? `&intent=${encodeURIComponent(id)}` : ""}`;
  const xipEx = (n) => { const e = resumEx(n); return e ? `<span class="xex ${e.n >= APROVAT ? "si" : "no"}">Examen ${num1(e.n)}</span>` : ""; };
  // Quin examen convé: primer els vençuts, després els que no has fet mai
  function quinExamen(temes) {
    const c = temes.filter((x) => x.examen).map((x) => ({ x, e: resumEx(x.n) }));
    const p = c.filter((o) => o.e && o.e.falten <= 0).sort((a, b) => a.e.falten - b.e.falten)[0] || c.find((o) => !o.e) || c.sort((a, b) => a.e.falten - b.e.falten)[0];
    return p ? p.x : null;
  }

  function paginaExamens() {
    Promise.all([dades("temari.json"), dades("examens.json")]).then(([t, bancs]) => {
      const z = $("#ex-zona"), par = new URLSearchParams(location.search), n = +par.get("tema");
      const temes = enOrdre(t.temes).filter((x) => x.examen), x = temes.find((y) => y.n === n);
      const cap = (sobre, h1) => { $("#ex-sobre").textContent = sobre; $("#ex-h1").textContent = h1; };
      const taulaIntents = (m, l) => `<ol class="ex-hist">${l.slice().reverse().map((i) => {
        const f = [...new Set(i.r.filter((r) => !r[1]).map((r) => (bancs[m].find((q) => q.id === r[0]) || {}).part).filter(Boolean))];
        return `<li><a href="${urlEx(m, i.id)}"><b class="ex-nota ${i.n >= APROVAT ? "si" : "no"}">${num1(i.n)}</b><span>${dataCurta(i.d)} · ${Math.max(1, Math.round(i.s / 60))} min<small>${f.length ? "A repassar: " + esc(f.join(", ")) : "Tot bé"}</small></span></a></li>`; }).join("")}</ol>`;

      if (!x) {
        cap("Els punts clau de cada tema", "Exàmens");
        z.innerHTML = `<p class="peu-g">Deu preguntes sobre el que segur que has de dir a l'exposició. S'aprova amb un ${APROVAT}.</p>` + (temes.length ? "" : `<p class="caixa">Encara no hi ha cap examen. Aniran sortint aquí a mesura que els temes quedin tancats.</p>`) + temes.map((y) => {
          const e = resumEx(y.n);
          return `<section class="caixa ex-tema bloc-${y.bloc}"><div class="s-cap"><h2><span class="tt-n">${y.n}</span> ${esc(y.titol)}</h2><a class="btn gran" href="${urlEx(y.n)}">📝 ${e ? "Torna-hi" : "Fes l'examen"}</a></div>
            <p class="peu-g">${e ? `Última nota: ${num1(e.n)} · la millor: ${num1(e.millor)} · ${quanToca(e.falten)}` : "Encara no l'has fet"}</p>${e ? taulaIntents(y.n, e.l) : ""}</section>`; }).join("");
        return;
      }
      const banc = bancs[n], per = Object.fromEntries(banc.map((q) => [q.id, q]));
      cap(`Tema ${n}`, x.titol);
      const barreja = (l) => l.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
      const textNum = (q, v) => `${num1(v)} ${q.u}`;

      // --- correcció: es pinta a partir de l'intent desat, també des de l'historial ---
      const resultat = (it) => {
        const l = it.r.filter((r) => per[r[0]]), ok = l.filter((r) => r[1]), ko = l.filter((r) => !r[1]), ap = it.n >= APROVAT;
        const parts = [...new Set(banc.map((q) => q.part))].map((p) => { const a = l.filter((r) => per[r[0]].part === p); return a.length ? `<span class="${a.every((r) => r[1]) ? "si" : "no"}">${esc(p)} ${a.filter((r) => r[1]).length}/${a.length}</span>` : ""; }).join("");
        const bona = (q) => (q.t === "tria" ? esc(q.o[0]) : q.t === "ordre" ? q.o.map((o, i) => `${i + 1}. ${esc(o)}`).join("<br>") : esc(textNum(q, q.r)));
        const teva = (q, a) => (a === null || a === undefined ? "No ho sabies" : q.t === "tria" ? esc(q.o[a]) : q.t === "ordre" ? a.map((o, i) => `${i + 1}. ${esc(q.o[o])}`).join("<br>") : esc(textNum(q, a)));
        z.innerHTML = `<section class="caixa ex-res ${ap ? "si" : "no"}"><b class="ex-gran">${num1(it.n)}</b><div><h2>${ap ? (it.n === 10 ? "Perfecte" : "Aprovat") : "Encara no"}</h2>
            <p>${ok.length} de ${l.length} · ${dataCurta(it.d)} · ${ap ? "" : `cal un ${APROVAT} · `}${quanToca(resumEx(n).falten)}</p><div class="ex-parts">${parts}</div></div></section>
          ${ko.length ? `<h2 class="seccio">Els teus errors, i on repassar-los</h2>` : ""}${ko.map(([id, , a]) => { const q = per[id]; return `<article class="caixa ex-err">
            <h3>${esc(q.q)}</h3><div class="ex-comp"><div class="no"><small>La teva</small>${teva(q, a)}</div><div class="si"><small>La bona</small>${bona(q)}</div></div>
            <p>${esc(q.per)}</p><a class="btn a-doss" href="${urlTema(n)}#${encodeURIComponent(q.on)}">📘 Al dossier: ${esc(q.lloc)}</a></article>`; }).join("")}
          ${ok.length ? `<details class="caixa ex-ok"><summary>Les ${ok.length} que sabies</summary>${ok.map(([id]) => `<p><b>${esc(per[id].q)}</b><br>${per[id].t === "ordre" ? per[id].o.map(esc).join(" → ") : bona(per[id])}</p>`).join("")}</details>` : ""}
          <div class="t-botons"><a class="btn gran" href="${urlEx(n)}">↻ Un altre examen</a><a class="btn" href="${urlTema(n)}">Ves al tema</a><a class="btn" href="${urlEx()}">Tots els exàmens</a></div>`;
        scrollTo(0, 0);
      };
      const demanat = par.get("intent") && intentsEx(n).find((i) => i.id === par.get("intent"));
      if (demanat) return resultat(demanat);

      // --- tria: una de cada part i la resta a l'atzar; pesen més les fallades i les que no han sortit mai ---
      const tria = () => {
        const ult = {}; intentsEx(n).forEach((i) => i.r.forEach((r) => (ult[r[0]] = r[1])));
        const pes = (q) => (ult[q.id] === undefined ? 3 : ult[q.id] ? 1 : 4);
        const ord = banc.map((q) => [Math.pow(Math.random(), 1 / pes(q)), q]).sort((a, b) => b[0] - a[0]).map((v) => v[1]);
        const una = ord.filter((q, i) => ord.findIndex((y) => y.part === q.part) === i);
        return barreja([...una, ...ord.filter((q) => !una.includes(q))].slice(0, PER_EXAMEN));
      };
      const e = resumEx(n);
      z.innerHTML = `<section class="caixa ex-ini"><h2>${PER_EXAMEN} preguntes, uns 5 minuts</h2><p>Són els punts que segur que has de dir a l'exposició. No sabràs si encertes fins al final. S'aprova amb un <b>${APROVAT}</b>. Si no en saps una, digues-ho: compta com a error, però així et surt a la llista de repàs.</p>
        <button class="btn gran" id="ex-va">📝 Comença</button></section>${e ? `<h2 class="seccio">El teu registre</h2>${taulaIntents(n, e.l)}` : ""}`;
      $("#ex-va").onclick = () => {
        const qs = tria().map((q) => ({ q, ops: q.o ? (() => { let o; do o = barreja(q.o.map((_, i) => i)); while (q.t === "ordre" && o.every((v, i) => v === i)); return o; })() : null, a: undefined }));
        const ini = Date.now(); let i = 0, acabat = false;
        addEventListener("beforeunload", (ev) => { if (!acabat && qs.some((s) => s.a !== undefined)) ev.preventDefault(); });
        const encert = ({ q, a }) => a !== null && (q.t === "tria" ? a === 0 : q.t === "ordre" ? a.every((v, k) => v === k) : Math.abs(a - q.r) <= q.tol + 1e-9);
        const acaba = () => {
          acabat = true;
          const r = qs.map((s) => [s.q.id, encert(s) ? 1 : 0, s.a]), ara = Date.now();
          const it = { id: nouId(), u: ara, d: avui(), s: Math.round((ara - ini) / 1000), n: Math.round((100 * r.filter((v) => v[1]).length) / r.length) / 10, r };
          desa(clauEx(n), fusiona(llegeix(clauEx(n), []), [it]));
          history.replaceState(null, "", urlEx(n, it.id)); resultat(it);
        };
        const mostra = () => {
          const s = qs[i], q = s.q, sel = q.t === "ordre" ? (s.a || []).slice() : null;
          z.innerHTML = `<div class="ronda">${qs.map((_, k) => `<i class="${k < i ? "fet" : k === i ? "ara" : ""}"></i>`).join("")}</div>
            <form class="targeta ex-q"><div class="t-tema">${i + 1} de ${qs.length}</div><h2 class="t-preg">${esc(q.q)}</h2><div id="ex-r"></div>
            <div class="t-botons">${i ? '<button type="button" class="btn" id="ex-enrere">←</button>' : ""}<button type="button" class="btn" id="ex-nose">No ho sé</button><button class="btn gran" id="ex-seg">${i === qs.length - 1 ? "Acaba i corregeix" : "Següent"}</button></div></form>`;
          const zr = $("#ex-r"), seg = $("#ex-seg");
          if (q.t === "tria") {
            zr.innerHTML = s.ops.map((o) => `<label class="ex-op"><input type="radio" name="o" value="${o}" ${s.a === o ? "checked" : ""}><span>${esc(q.o[o])}</span></label>`).join("");
            seg.disabled = !$("input:checked", zr); zr.onchange = () => (seg.disabled = false);
          } else if (q.t === "num") {
            zr.innerHTML = `<label class="ex-num"><input type="text" inputmode="decimal" autocomplete="off" aria-label="Resposta" value="${typeof s.a === "number" ? num1(s.a) : ""}"><span>${esc(q.u)}</span></label>`;
            const el = $("input", zr), val = () => (/^\s*\d+([.,]\d+)?\s*$/.test(el.value) ? parseFloat(el.value.replace(",", ".")) : null);
            seg.disabled = val() === null; el.oninput = () => (seg.disabled = val() === null); el.focus({ preventScroll: true }); zr.val = val;
          } else {
            const p = () => {
              zr.innerHTML = '<p class="peu-g">Toca\'ls en ordre. Si t\'equivoques, torna a tocar-lo per treure\'l.</p>' + s.ops.map((o) => `<button type="button" class="ex-op ${sel.includes(o) ? "triat" : ""}" data-o="${o}"><b>${sel.includes(o) ? sel.indexOf(o) + 1 : ""}</b><span>${esc(q.o[o])}</span></button>`).join("");
              seg.disabled = sel.length < q.o.length;
              $$("[data-o]", zr).forEach((b) => (b.onclick = () => { const o = +b.dataset.o, k = sel.indexOf(o); if (k >= 0) sel.splice(k, 1); else sel.push(o); p(); $(`[data-o="${o}"]`, zr).focus(); }));
            }; p();
          }
          const segueix = (a) => { s.a = a; if (i === qs.length - 1) return acaba(); i++; mostra(); scrollTo(0, 0); };
          $("form", z).onsubmit = (ev) => { ev.preventDefault(); if (!seg.disabled) segueix(q.t === "tria" ? +$("input:checked", zr).value : q.t === "num" ? zr.val() : sel); };
          $("#ex-nose").onclick = () => segueix(null);
          if (i) $("#ex-enrere").onclick = () => { i--; mostra(); };
        };
        mostra();
      };
    });
  }

  /* ---------- preguntes (targetes) ---------- */
  function paginaPreguntes() {
    dades("preguntes.json").then((totes) => {
      const res = llegeix("respostes", {});
      const sel = $("#f-tema");
      [...new Set(totes.map((p) => p.tema))].forEach((n) => {
        const p = totes.find((x) => x.tema === n);
        sel.insertAdjacentHTML("beforeend", `<option value="${n}">Tema ${n} · ${esc(p.titolTema)}</option>`);
      });
      const demanat = new URLSearchParams(location.search).get("tema");
      if (demanat && $(`option[value="${+demanat}"]`, sel)) sel.value = +demanat;
      let actual = null;
      const candidates = () => totes.filter((p) =>
        (!sel.value || p.tema === +sel.value) &&
        (!$("#f-fallades").checked || !res[p.id] || res[p.id].ultim === "ko"));
      let ronda = [], pos = 0, encerts = 0;
      const pesDe = (p) => (!res[p.id] ? 3 : res[p.id].ultim === "ko" ? 4 : 1);
      function novaRonda() {
        const c = candidates();
        $("#p-estat").textContent = `${c.length} preguntes · ${c.filter((p) => res[p.id] && res[p.id].ultim === "ok").length} dominades`;
        // tria ponderada sense repetició: primer les fallades i les noves
        ronda = c.map((p) => [Math.pow(Math.random(), 1 / pesDe(p)), p]).sort((a, b) => b[0] - a[0]).slice(0, 10).map((x) => x[1]);
        pos = encerts = 0; mostraP();
      }
      function mostraP() {
        $("#p-ronda").innerHTML = ronda.map((_, i) => `<i class="${i < pos ? "fet" : i === pos ? "ara" : ""}"></i>`).join("");
        $("#t-resp").hidden = true; $("#bé").hidden = $("#malament").hidden = true; $("#mostra").hidden = false;
        if (pos >= ronda.length) return final();
        actual = ronda[pos];
        $("#t-tema").textContent = `${pos + 1} de ${ronda.length} · Tema ${actual.tema}`;
        $("#t-preg").textContent = actual.pregunta;
        $("#t-resp").innerHTML = actual.resposta.replace(/src="img\//g, `src="${urlTema(actual.tema).replace("index.html", "")}img/`);
      }
      function final() {
        $("#mostra").hidden = true;
        if (!ronda.length) { $("#t-tema").textContent = ""; $("#t-preg").textContent = "No hi ha preguntes amb aquest filtre. 🎉"; return; }
        const n = +sel.value;
        $("#t-tema").textContent = "Ronda acabada"; $("#t-preg").textContent = `En sabies ${encerts} de ${ronda.length}`;
        const fi = () => {
          $("#t-resp").hidden = false;
          $("#t-resp").innerHTML = (n ? `<div class="acabat"><p>Toca com tens el tema ${n} ara:</p>${estrelles(n, resumTema(n).dom, "preguntes")}<small>${NIVELLS[resumTema(n).dom]}</small></div>` : "") +
            '<div class="t-botons"><button class="btn gran" id="altra">↻ Una altra ronda</button><a class="btn" href="index.html">Torna a Avui</a></div>';
          $("#altra").onclick = novaRonda;
        };
        repinta = () => { if (pos >= ronda.length) fi(); }; fi();
      }
      $("#mostra").onclick = () => {
        $("#t-resp").hidden = false; mates($("#t-resp")); classificaImatges($("#targeta"));
        $("#mostra").hidden = true; $("#bé").hidden = $("#malament").hidden = false;
      };
      const marca = (v) => {
        const r = res[actual.id] || { ok: 0, ko: 0 };
        r[v]++; r.ultim = v; res[actual.id] = r; desa("respostes", res); if (v === "ok") encerts++; pos++; mostraP();
      };
      $("#bé").onclick = () => marca("ok");
      $("#malament").onclick = () => marca("ko");
      sel.onchange = $("#f-fallades").onchange = novaRonda;
      novaRonda();
    });
  }

  /* ---------- cerca ---------- */
  function paginaCerca() {
    dades("cerca.json").then((idx) => {
      idx.forEach((b) => (b.n = norm(b.apartat + " " + b.text)));
      const q = $("#q");
      const busca = () => {
        const termes = norm(q.value).split(/\s+/).filter((x) => x.length > 1);
        if (!termes.length) return ($("#resultats").innerHTML = "");
        const hits = idx.filter((b) => termes.every((t) => b.n.includes(t))).slice(0, 60);
        $("#resultats").innerHTML = hits.map((b) => {
          const i = norm(b.text).indexOf(termes[0]);
          const tros = b.text.slice(Math.max(0, i - 90), i + 170);
          let tx = esc(tros);
          termes.forEach((t) => { tx = tx.replace(new RegExp("(" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "gi"), "<mark>$1</mark>"); });
          return `<li><a href="${urlTema(b.tema)}#${b.ancora}">${esc(b.apartat)}</a>
            <div class="on">Tema ${b.tema} · ${b.nomSeccio}</div><div class="tx">…${tx}…</div></li>`;
        }).join("") || "<li>Sense resultats.</li>";
      };
      q.addEventListener("input", busca);
      const inicial = new URLSearchParams(location.search).get("q");
      if (inicial) { q.value = inicial; busca(); }
    });
  }

  /* ---------- pràctic ---------- */
  function configuraSync() {
    const cfg = SYNC();
    if (cfg) estatSync(darrerEstat);
    if (!cfg) $("#estat-sync").textContent = "☁ Sense sincronitzar (només aquest dispositiu)";
    // configuració
    const dlg = $("#dlg-sync");
    $("#obre-sync").onclick = () => {
      const c = SYNC() || {};
      $("#s-url").value = c.url || ""; $("#s-clau").value = c.clau || ""; $("#s-msg").textContent = "";
      dlg.showModal();
    };
    $("#s-tanca").onclick = () => dlg.close();
    $("#s-treu").onclick = () => { localStorage.removeItem("o508:sync"); dlg.close(); location.reload(); };
    $("#s-desa").onclick = async () => {
      const url = $("#s-url").value.trim(), clau = $("#s-clau").value.trim();
      $("#s-msg").textContent = "Provant la connexió…";
      try {
        const j = await (await fetch(url + "?clau=" + encodeURIComponent(clau))).json();
        if (!j.ok) throw new Error(j.error === "clau" ? "La clau no coincideix amb la del codi." : j.error);
        lsSet("sync", { url, clau });
        // puja el que ja tinguis en aquest dispositiu
        ["repassos", "respostes", "simulacres", "ordre"].forEach((k) => {
          const v = llegeix(k, null);
          if (v !== null && !j.kv[k]) envia({ accio: "kv", key: k, value: v, t: llegeix("_t:" + k, Date.now()) });
        });
        $("#s-msg").textContent = "✓ Connectat. Sincronitzant…";
        await sincronitza(); migraRepassos(); setTimeout(() => location.reload(), 600);
      } catch (e) { $("#s-msg").textContent = "✗ No funciona: " + e.message; }
    };
    $("#exporta").onclick = () => {
      const o = {}; Object.keys(localStorage).filter((k) => k.startsWith("o508:") && !k.startsWith("o508:sync")).forEach((k) => (o[k] = localStorage.getItem(k)));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(o)], { type: "application/json" }));
      a.download = "o508-copia-" + avui() + ".json"; a.click();
    };
    $("#importa").onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      f.text().then((t) => { const o = JSON.parse(t); Object.entries(o).forEach(([k, v]) => localStorage.setItem(k, v)); location.reload(); });
    };

  }
  // Les cinc famílies d'àmbits del supòsit, amb els temes que hi connecten (surten sols quan es valoren)
  function paginaPractic() {
    configuraSync();
    Promise.all([dades("practic.json"), dades("temari.json")]).then(([p, t]) => {
      $("#p-fases").innerHTML = p.fases.map(([nom, m], i) => `<div class="fase f${i}" style="flex:${m}"><b>${m} min</b><span>${esc(nom)}</span></div>`).join("");
      $("#p-families").innerHTML = p.families.map(([k, nom, ambits, cicle]) => {
        const l = t.temes.filter((x) => x.practic && x.practic.fam.includes(k)).sort((a, b) => b.practic.nota - a.practic.nota);
        return `<section class="caixa fam"><h3><b>${k}</b> ${esc(nom)}</h3><ul>${ambits.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>
          <p class="peu-g">Cicle de la SA: ${esc(cicle)}</p>
          <div class="s-temes">${l.length ? l.map((x) => `<${x.fet ? `a href="${urlTema(x.n)}"` : "span"} class="chip ok" title="${esc(x.titol)}">T${x.n} · ${num1(x.practic.nota)}</${x.fet ? "a" : "span"}>`).join("") : "Encara cap tema valorat"}</div></section>`;
      }).join("");
    });
  }

  const c = document.body.classList;
  const inicia = () => {
    migraRepassos();
    if (c.contains("tema")) paginaTema();
    else if (c.contains("seguiment")) paginaSeguiment();
    else if (c.contains("inici")) paginaInici();
    else if (c.contains("simulacre")) paginaSimulacre();
    else if (c.contains("preguntes")) paginaPreguntes();
    else if (c.contains("examens")) paginaExamens();
    else if (c.contains("cerca")) paginaCerca();
    else if (c.contains("practic")) paginaPractic();
  };
  // primer sincronitza (màxim 3 s) i després pinta la pàgina amb les dades al dia
  if (SYNC()) Promise.race([sincronitza(), new Promise((r) => setTimeout(r, 3000))]).then(inicia);
  else inicia();
})();
