#!/usr/bin/env python3
"""Genera la web estàtica de la 508 a _site/ a partir de contingut/TemaNN/*.md.

Ús:  python3 build.py        (cal tenir pandoc instal·lat)
"""
import html
import json
import re
import shutil
import subprocess
import unicodedata
from pathlib import Path

ARREL = Path(__file__).parent
CONTINGUT = ARREL / "contingut"
SORTIDA = ARREL / "_site"
SECCIONS = [("guio", "Guió", "🎤"), ("dossier", "Dossier", "📘"), ("fitxa", "Fitxa", "❓")]
PORTADES = ["mapa_tema.png", "mapa_D.png", "cop_ull.png", "mapa_vectors.png"]
KATEX = "static/katex/"
PARAULES_MINUT = 200
NAV = [("index.html", "🚀", "Avui", "inici"), ("seguiment.html", "📚", "Temes", "seguiment"),
       ("examens.html", "📝", "Exàmens", "examens"), ("preguntes.html", "🃏", "Preguntes", "preguntes"), ("simulacre.html", "🎲", "Simulacre", "simulacre"),
       ("practic.html", "🛠️", "Pràctic", "practic")]
SINCRO = """<div class="sync-barra"><span id="estat-sync" class="chip"></span><button class="btn clar" id="obre-sync">⚙ Sincronització</button></div>"""
DLG_SINCRO = """
<dialog id="dlg-sync" class="dlg">
  <h3>Sincronització amb el full de Google</h3>
  <p>Enganxa l'URL de l'aplicació web (acaba en <code>/exec</code>) i la clau que vas posar al codi. Ho has de fer un cop a cada dispositiu.</p>
  <label>URL<input id="s-url" type="url" placeholder="https://script.google.com/macros/s/…/exec"></label>
  <label>Clau<input id="s-clau" type="text" autocomplete="off"></label>
  <p id="s-msg" class="s-msg"></p>
  <div class="dlg-botons"><button class="btn gran" id="s-desa">Connecta</button><button class="btn" id="s-tanca">Tanca</button><button class="btn ko" id="s-treu">Desconnecta</button></div>
  <hr><p>Còpia de seguretat de les dades d'aquest dispositiu:</p>
  <div class="dlg-botons"><button class="btn" id="exporta">⬇ Exporta</button><label class="btn">⬆ Importa<input id="importa" type="file" accept=".json" hidden></label></div>
</dialog>
"""


def pandoc(md: str, desplaca: int = 1) -> str:
    r = subprocess.run(
        ["pandoc", "-f", "markdown", "-t", "html5", "--katex", f"--shift-heading-level-by={desplaca}"],
        input=md, capture_output=True, text=True, check=True,
    )
    return r.stdout


def neteja_md(md: str):
    """Treu el títol principal (el posa la pàgina) i retorna (subtítol, cos)."""
    linies = md.splitlines()
    if linies and linies[0].startswith("# "):
        linies = linies[1:]
    cos = "\n".join(linies).lstrip("\n")
    subtitol = ""
    m = re.match(r"\*([^*\n].*?)\*\s*\n", cos)
    if m:
        subtitol, cos = m.group(1), cos[m.end():]
    cos = re.sub(r"```\{=openxml\}.*?```", "", cos, flags=re.S)
    return subtitol, cos


def sense_pagines(cos: str) -> str:
    """Treu la columna «Pàg.» de les taules: només té sentit a la versió impresa."""
    def taula(m):
        t = m.group(0)
        if not re.search(r"<th[^>]*>\s*Pàg\.\s*</th>\s*</tr>", t):
            return t
        t = re.sub(r"<colgroup>.*?</colgroup>", "", t, flags=re.S)
        return re.sub(r"<t([hd])[^>]*>(?:(?!</?t[hd]).)*</t\1>\s*</tr>", "</tr>", t, flags=re.S)
    return re.sub(r"<table.*?</table>", taula, cos, flags=re.S)


def text_pla(fragment: str) -> str:
    t = re.sub(r"<[^>]+>", " ", fragment)
    return re.sub(r"\s+", " ", html.unescape(t)).strip()


def slug(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def capitols(cos: str, prefix: str):
    """Converteix cada <h2> en una capçalera visual (icona + número + títol) i en fa l'índex."""
    toc = []

    def subst(m):
        contingut = m.group(2)
        mi = re.match(r"\s*(<img[^>]*>)?\s*(.*)$", contingut, flags=re.S)
        icona, resta = (mi.group(1) or ""), mi.group(2)
        icona = re.sub(r'\sstyle="[^"]*"', "", icona)
        imprescindible = "★" in resta
        resta = resta.replace("★", "").strip()
        mn = re.match(r"(\d+|[A-Z])\s*[·.]\s*(.*)$", resta, flags=re.S)
        numero, titol = (mn.group(1), mn.group(2)) if mn else ("", resta)
        titol_pla = text_pla(titol)
        hid = f"{prefix}-{slug(titol_pla)[:40] or len(toc)}"
        toc.append({"id": hid, "titol": titol_pla, "num": numero, "icona": icona, "clau": imprescindible})
        insignia = '<span class="insignia">★ Imprescindible</span>' if imprescindible else ""
        dins = icona or f"<b>{numero or '•'}</b>"
        txt_n = ("Apartat " + numero) if numero.isdigit() else (("Part " + numero) if numero else "")
        etiqueta = f'<span class="cap-n">{txt_n}</span>' if txt_n else ""
        return (f'<h2 id="{hid}" class="cap{" clau" if imprescindible else ""}">'
                f'<span class="cap-ic">{dins}</span>'
                f'<span class="cap-txt">{etiqueta}<span class="cap-t">{titol}</span>{insignia}</span></h2>')

    return re.sub(r"<h2([^>]*)>(.*?)</h2>", subst, cos, flags=re.S), toc


def separa_preguntes(cos_html: str):
    for p in re.split(r"(?=<h[23][\s>])", cos_html):
        yield p, re.match(r"<h3[^>]*>(.*?)</h3>(.*)", p, flags=re.S)


def preguntes_de_fitxa(cos_html: str, num: int, titol: str):
    out = []
    for _, m in separa_preguntes(cos_html):
        if not m:
            continue
        preg = re.sub(r"^\d+\s*·\s*", "", text_pla(m.group(1)))
        out.append({"id": f"{num}-{len(out) + 1}", "tema": num, "titolTema": titol,
                    "pregunta": preg, "resposta": m.group(2).strip()})
    return out


def fitxa_amb_desplegables(cos_html: str) -> str:
    res = []
    for p, m in separa_preguntes(cos_html):
        if not m:
            res.append(p)
            continue
        q = m.group(1)
        mn = re.match(r"\s*(\d+)\s*·\s*(.*)$", q, flags=re.S)
        num, q = (mn.group(1), mn.group(2)) if mn else ("?", q)
        enllac = ""
        ml = re.match(r"\s*\(Tema (\d+)\)\s*(.*)$", q, flags=re.S)
        if ml:
            enllac, q = f'<span class="enllac-tema">↔ Tema {ml.group(1)}</span>', ml.group(2)
        res.append(f'<details class="preg"><summary><span class="pn">{num}</span>'
                   f'<span class="pq">{enllac}{q}</span><span class="pf">▾</span></summary>'
                   f'<div class="resp">{m.group(2)}</div></details>')
    return "".join(res)


def llegeix_examen(fitxer: Path, html_tema: str):
    """Llegeix el banc de preguntes tancades i comprova que cada enllaç al dossier existeix."""
    banc = json.loads(fitxer.read_text(encoding="utf-8"))
    llocs = {}
    for nivell, hid, dins in re.findall(r'<h([23]) id="([^"]+)"[^>]*>(.*?)</h\1>', html_tema, flags=re.S):
        n = re.search(r'<span class="cap-n">Apartat (\d+)</span>', dins)
        t = re.search(r'<span class="cap-t">(.*?)</span>', dins, flags=re.S)
        nom = text_pla(t.group(1) if t else dins).replace("★", "").strip()
        if hid in llocs:
            llocs[hid] = None   # repetit: no serveix d'enllaç
        else:
            llocs[hid] = f"{n.group(1)} · {nom}" if n else nom
    for q in banc:
        assert llocs.get(q["on"]), f"{fitxer}: l'apartat «{q['on']}» de la pregunta {q['id']} no existeix o és repetit"
        q["lloc"] = llocs[q["on"]]
    assert len({q["id"] for q in banc}) == len(banc)
    return banc


def enllaca_temes(cos: str, num: int, publicats: set) -> str:
    """Converteix en enllaços les remissions a temes ja publicats («tema 62», i els números de «Enllaços amb altres temes»)."""
    def a(n, text):
        n = int(n)
        return f'<a class="ref-tema" href="../{n:02d}/#dossier">{text}</a>' if n in publicats and n != num else text

    def paragraf(m):
        fora, res = 0, []
        for tros in re.split(r"(<[^>]+>|[()]|\d+)", m.group(2)):
            fora += (tros == "(") - (tros == ")")
            res.append(a(tros, tros) if tros.isdigit() and not fora else tros)
        return m.group(1) + "".join(res) + "</p>"

    cos = re.sub(r"(<p><strong>Enllaços amb altres\s+temes:</strong>)(.*?)</p>", paragraf, cos, flags=re.S)
    dins, res = 0, []
    for tros in re.split(r"(<[^>]+>)", cos):
        if re.match(r"<(h\d|a|summary)[\s>]", tros):
            dins += 1
        elif re.match(r"</(h\d|a|summary)>", tros):
            dins -= 1
        elif not dins and not tros.startswith("<"):
            tros = re.sub(r"\b([Tt]ema\s+)(\d+)\b", lambda m: a(m.group(2), m.group(0)), tros)
        res.append(tros)
    return "".join(res)


def html_toc(toc, titol_seccio):
    if len(toc) < 2:
        return ""
    items = "".join(
        f'<li class="{"clau" if t["clau"] else ""}"><a href="#{t["id"]}">'
        f'<span class="toc-ic">{t["icona"] or ("<b>" + (t["num"] or "•") + "</b>")}</span>'
        f'<span class="toc-t">{html.escape(t["titol"])}</span></a></li>' for t in toc)
    return (f'<aside class="toc"><details open><summary>Apartats {titol_seccio}</summary>'
            f'<ol>{items}</ol></details></aside>')


def pagina(titol: str, cos: str, arrel: str, classe: str = "") -> str:
    return f"""<!DOCTYPE html>
<html lang="ca">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex, nofollow">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{html.escape(titol)} · O508</title>
<link rel="icon" href="{arrel}static/icona.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="{arrel}static/icona.svg">
<link rel="preload" href="{arrel}static/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{arrel}{KATEX}katex.min.css">
<link rel="stylesheet" href="{arrel}static/style.css">
<link rel="manifest" href="{arrel}manifest.webmanifest">
<meta name="theme-color" content="#2b1d3a">
</head>
<body class="{classe}">
<div class="progres-lectura" id="progres-lectura"></div>
<header class="barra">
  <a class="marca" href="{arrel}index.html"><span class="logo">🤝</span> O508</a>
  <nav class="nav-p" aria-label="Principal">{"".join(f'<a href="{arrel}{u}"{" aria-current=page" if c in classe.split() else ""}><span class="ni">{e}</span><span class="nt">{n}</span></a>' for u, e, n, c in NAV)}</nav>
  <a class="lupa" href="{arrel}cerca.html" aria-label="Cerca">🔍</a>
</header>
{cos}
<button class="amunt" id="amunt" aria-label="Torna a dalt">↑</button>
<div class="lightbox" id="lightbox" hidden><img alt=""></div>
<script defer src="{arrel}{KATEX}katex.min.js"></script>
<script defer src="{arrel}static/app.js"></script>
</body>
</html>
"""


def main():
    temari = json.loads((ARREL / "temari.json").read_text(encoding="utf-8"))
    blocs = temari["blocs"]
    if SORTIDA.exists():
        shutil.rmtree(SORTIDA)
    SORTIDA.mkdir()
    shutil.copytree(ARREL / "static", SORTIDA / "static")
    (SORTIDA / ".nojekyll").write_text("")

    valoracions = json.loads((ARREL / "valoracions.json").read_text(encoding="utf-8"))
    families = {f[0] for f in json.loads((ARREL / "practic.json").read_text(encoding="utf-8"))["families"]}
    for n, v in valoracions.items():
        assert set(v["practic"]["fam"]) <= families, f"valoracions.json, tema {n}: família desconeguda"
        for camp, parts in (("facil", {"perfil": 4, "fil": 3, "lleugeresa": 3}), ("practic", {"abast": 4, "pes": 4, "propi": 2})):
            x = v[camp]
            assert all(0 <= x[p] <= m for p, m in parts.items()) and x["nota"] == sum(x[p] for p in parts), f"valoracions.json, tema {n}: la nota de {camp} no és la suma de les parts"

    # Els 69 temes oficials: triats (30), reserva (8) i la resta, que va al final per número
    tots = [(t["n"], t["bloc"], t["titol"], t["ordre"], t["cercle"]) for t in temari["temes"]]
    bloc_de = {n: b for n, b, *_ in tots}

    fets = {}
    totes_preguntes, cerca, examens = [], [], {}

    publicats = {int(c.name[4:]) for c in CONTINGUT.glob("Tema*")}
    for carpeta in sorted(CONTINGUT.glob("Tema*")):
        num = int(carpeta.name[4:])
        primera = (carpeta / "guio.md").read_text(encoding="utf-8").splitlines()[0]
        titol = primera.split("·", 1)[1].strip() if "·" in primera else carpeta.name
        bloc = bloc_de[num]
        desti = SORTIDA / "tema" / f"{num:02d}"
        desti.mkdir(parents=True)
        if (carpeta / "img").exists():
            shutil.copytree(carpeta / "img", desti / "img")
        portada = next((p for p in PORTADES if (carpeta / "img" / p).exists()), "")

        panells, tabs = [], []
        stats = {"paraules": 0, "apartats": 0, "preguntes": 0}
        for clau, nom, emoji in SECCIONS:
            fitxer = carpeta / f"{clau}.md"
            if not fitxer.exists():
                continue
            subtitol, md = neteja_md(fitxer.read_text(encoding="utf-8"))
            cos = pandoc(md, 0 if clau == "fitxa" else 1)
            cos = sense_pagines(cos)
            cos, toc = capitols(cos, clau)
            cos = enllaca_temes(cos, num, publicats)
            if clau == "dossier":
                stats["paraules"] = len(text_pla(cos).split())
                stats["apartats"] = sum(1 for t in toc if t["num"].isdigit())
            if clau == "fitxa":
                preg = preguntes_de_fitxa(cos, num, titol)
                stats["preguntes"] = len(preg)
                totes_preguntes += preg
                cos = fitxa_amb_desplegables(cos)
            for tros in re.split(r"(?=<h2[\s>])", cos):
                mh = re.match(r'<h2 id="([^"]+)"[^>]*>(.*?)</h2>', tros, flags=re.S)
                apartat = nom
                if mh:
                    mt = re.search(r'<span class="cap-t">(.*?)</span>', mh.group(2), flags=re.S)
                    apartat = text_pla(mt.group(1) if mt else mh.group(2))
                cerca.append({"tema": num, "seccio": clau, "nomSeccio": nom,
                              "ancora": mh.group(1) if mh else clau, "apartat": apartat,
                              "text": text_pla(tros)[:6000]})
            sub = f'<p class="subtitol">{html.escape(subtitol)}</p>' if subtitol else ""
            panells.append(f'<section id="{clau}" class="panell s-{clau}">'
                           f'{html_toc(toc, {"guio": "del guió", "dossier": "del dossier", "fitxa": "de la fitxa"}[clau])}<article class="contingut">{sub}{cos}</article></section>')
            tabs.append(f'<a class="tab t-{clau}" href="#{clau}" data-sec="{clau}">'
                        f'<span class="tab-e">{emoji}</span>{nom}</a>')

        minuts = max(1, round(stats["paraules"] / PARAULES_MINUT))
        img_hero = (f'<figure class="hero-img"><img src="img/{portada}" alt="Mapa del tema {num}"></figure>'
                    if portada else "")
        xip_preg = f"<span>❓ {stats['preguntes']} preguntes</span>" if stats["preguntes"] else "<span>✂️ Sense fitxa</span>"
        val = valoracions.get(str(num), {})
        fa, pr = val.get("facil"), val.get("practic")
        xip_facil = (f'<span title="{html.escape(fa["per"])}">🧗 Facilitat {str(fa["nota"]).replace(".0", "").replace(".", ",")}/10</span>' if fa else "")
        xip_facil += (f'<span title="{html.escape(pr["per"])}">🔗 Pràctic {str(pr["nota"]).replace(".0", "").replace(".", ",")}/10</span>' if pr else "")
        banc = carpeta / "examen.json"
        boto_ex = ""
        if banc.exists():
            examens[num] = llegeix_examen(banc, "".join(panells))
            boto_ex = f'<a class="btn clar principal" id="fes-examen" href="../../examens.html?tema={num}">📝 Examen </a>'
        cos_pag = f"""
<header class="hero-tema">
  <div class="hero-in">
    <div class="hero-txt">
      <a class="pill" href="../../seguiment.html">{html.escape(blocs[bloc])}</a>
      <div class="hero-num">Tema {num}</div>
      <h1>{html.escape(titol)}</h1>
      <div class="stats">
        <span>📘 {minuts} min de dossier</span><span>📑 {stats['apartats']} apartats</span>{xip_preg}{xip_facil}
      </div>
      <div class="accions">
        {boto_ex}
        <button class="btn clar{"" if boto_ex else " principal"}" id="marca-repas" data-tema="{num}">＋ Apunta un repàs</button>
        <button class="btn clar" onclick="window.print()">🖨️ Imprimir</button>
      </div>
      <div class="estat-tema" id="estat-tema"></div>
    </div>
    {img_hero}
  </div>
</header>
<nav class="tabs"><div class="tabs-in">{''.join(tabs)}</div></nav>
<main class="tema-main">
{''.join(panells)}
<nav class="peu-tema" data-tema="{num}"></nav>
</main>
"""
        (desti / "index.html").write_text(pagina(f"Tema {num}", cos_pag, "../../", classe=f"tema bloc-{bloc}"),
                                          encoding="utf-8")
        fets[num] = {"titol": titol, "portada": f"tema/{num:02d}/img/{portada}" if portada else "",
                     "minuts": minuts, "preguntes": stats["preguntes"], "examen": len(examens.get(num, []))}

    dades = {"blocs": blocs,
             "temes": [dict({"n": n, "bloc": b, "titol": t, "fet": n in fets, "ordre": o, "cercle": c, **valoracions.get(str(n), {})},
                            **fets.get(n, {})) for n, b, t, o, c in tots]}
    (SORTIDA / "static" / "temari.json").write_text(json.dumps(dades, ensure_ascii=False), encoding="utf-8")
    (SORTIDA / "static" / "preguntes.json").write_text(json.dumps(totes_preguntes, ensure_ascii=False), encoding="utf-8")
    (SORTIDA / "static" / "examens.json").write_text(json.dumps(examens, ensure_ascii=False), encoding="utf-8")
    (SORTIDA / "static" / "cerca.json").write_text(json.dumps(cerca, ensure_ascii=False), encoding="utf-8")

    inici = """
<header class="hero-inici">
  <div class="hero-in">
    <p class="sobre" id="a-data"></p>
    <h1>Posa-m'hi</h1>
    <div id="a-tema"></div>
  </div>
</header>
<main>
<h2 class="seccio">Quant temps tens?</h2>
<div class="temps" id="a-temps"></div>
<div class="s-cap"><h2 class="seccio">Els teus temes, en ordre</h2><a class="enll" href="seguiment.html">Ordena'ls i valora'ls →</a></div>
<div class="mapa" id="a-mapa"></div>
<div class="escala" id="a-escala"></div>
<div class="duo">
  <section class="caixa"><h2 class="seccio">Si l'examen fos avui</h2><div id="a-prob"></div></section>
  <section class="caixa"><h2 class="seccio">Els últims 14 dies</h2><div id="a-dies"></div></section>
</div>
<section class="caixa"><div class="s-cap"><h2 class="seccio">I el pràctic</h2><a class="enll" href="practic.html">Tot el pràctic →</a></div><p class="peu-g">Proves reals, simulacres amb cronòmetre i corrector amb la rúbrica.</p></section>
</main>
"""
    (SORTIDA / "index.html").write_text(pagina("Avui", inici, "", classe="inici"), encoding="utf-8")

    simulacre = """
<header class="hero-pag"><div class="hero-in"><p class="sobre">Assaig de l'oral</p><h1>Simulacre d'examen</h1>
<p>Es treuen 5 temes dels 69. En tries un i et prepares amb paper: 2 h de preparació, 20 min d'exposició i fins a 10 min de preguntes.</p>
<button class="btn gran" id="tirar">🎲 Treure 5 temes</button></div></header>
<main>
<div id="bola"></div>
<div id="crono" class="crono" hidden>
  <div class="fases">
    <button class="btn" data-min="120">📝 Preparació · 2 h</button>
    <button class="btn" data-min="20">🎤 Exposició · 20 min</button>
    <button class="btn" data-min="10">❓ Preguntes · 10 min</button>
  </div>
  <div class="rellotge" id="rellotge">--:--</div>
  <div class="fases"><button class="btn" id="pausa">⏸ Pausa</button><button class="btn" id="reset">↺ Reinicia</button></div>
</div>
<h2 class="seccio">Historial</h2>
<ul id="historial" class="historial"></ul>
</main>
"""
    (SORTIDA / "simulacre.html").write_text(pagina("Simulacre", simulacre, "", classe="simulacre"), encoding="utf-8")

    preguntes = """
<header class="hero-pag verd"><div class="hero-in"><p class="sobre">Preguntes del tribunal</p><h1>Targetes de repàs</h1>
<div class="filtres">
  <select id="f-tema"><option value="">Tots els temes</option></select>
  <label><input type="checkbox" id="f-fallades"> Només les que he de repassar</label>
</div>
<p id="p-estat"></p></div></header>
<main>
<div class="ronda" id="p-ronda"></div>
<div class="targeta" id="targeta">
  <div class="t-tema" id="t-tema"></div>
  <div class="t-preg" id="t-preg"></div>
  <div class="t-resp contingut" id="t-resp" hidden></div>
  <div class="t-botons">
    <button class="btn gran" id="mostra">Mostra la resposta</button>
    <button class="btn ok" id="bé" hidden>✓ La sabia</button>
    <button class="btn ko" id="malament" hidden>✗ A repassar</button>
  </div>
</div>
</main>
"""
    (SORTIDA / "preguntes.html").write_text(pagina("Preguntes", preguntes, "", classe="preguntes"), encoding="utf-8")

    pag_ex = """
<header class="hero-pag lila"><div class="hero-in"><p class="sobre" id="ex-sobre"></p><h1 id="ex-h1">Exàmens</h1></div></header>
<main id="ex-zona"></main>
"""
    (SORTIDA / "examens.html").write_text(pagina("Exàmens", pag_ex, "", classe="examens"), encoding="utf-8")

    cerca_pag = """
<header class="hero-pag"><div class="hero-in"><p class="sobre">Tots els temes alhora</p><h1>Cerca</h1>
<input id="q" type="search" placeholder="CDIAP, Bronfenbrenner, Decret 150…" autofocus></div></header>
<main><ol id="resultats" class="resultats"></ol></main>
"""
    (SORTIDA / "cerca.html").write_text(pagina("Cerca", cerca_pag, "", classe="cerca"), encoding="utf-8")

    seguiment = """
<header class="hero-pag verd"><div class="hero-in"><p class="sobre">Ordre, domini i probabilitat</p><h1>Els meus temes</h1>
""" + SINCRO + """
</div></header>
<main>
<div class="s-cap"><div class="vistes" role="group" aria-label="Vista"><button class="btn" data-vista="ordre">☰ El meu ordre</button><button class="btn" data-vista="prob">📈 Probabilitat</button><button class="btn" data-vista="blocs">▦ Per blocs</button><button class="btn" data-vista="facil">🧗 Facilitat</button><button class="btn" data-vista="practic">🔗 Pràctic</button></div>
<select id="s-filtre" aria-label="Filtre"><option value="tots">Tots 69 temes</option><option value="fets">Només elaborats</option><option value="no">Per elaborar</option><option value="toca">Toca repassar</option></select></div>
<div id="v-ordre">
<p class="peu-g" id="s-ajuda">Arrossega <b>⠿</b> per canviar l'ordre, o toca'l per triar la posició. Toca les estrelles per dir com tens el tema.</p>
<ol id="s-taula" class="s-taula"></ol>
<button class="btn" id="s-reset" hidden>↺ Torna a l'ordre original</button>
</div>
<section class="caixa" id="v-prob" hidden><h2 class="seccio">Probabilitat que et surti almenys un tema</h2>
<p class="peu-g">Cada barra suma un tema, seguint el teu ordre: l'alçada és la probabilitat acumulada que, de les 5 boles, almenys una sigui d'un tema dels que portes fins allà.</p>
<div class="graf" id="s-graf"></div>
<div class="escala" id="s-escala"></div>
<div class="nivprob" id="s-prob"></div></section>
<div id="v-facil" hidden>
<p class="peu-g">Què costa portar el tema a l'oral, amb els papers al davant, <b>comparat amb els altres 37</b>. Surt de sumar tres coses. <b>Perfil</b> (0-4): què en sap ja una orientadora. <b>Fil</b> (0-3): si el títol s'explica com una sola història. <b>Lleugeresa</b> (0-3): com menys autors, normes i llistes, més punts. <b>7 o més</b>: comença per aquí · <b>5-6</b>: feina normal · <b>4 o menys</b>: demana més temps. És el criteri de Claude: si no hi estàs d'acord, mana la teva experiència.</p>
<ol id="s-facil" class="s-taula"></ol>
</div>
<div id="v-practic" hidden>
<p class="peu-g">Què et dona el tema el dia del supòsit, que es fa <b>sense papers</b>. Surt de sumar tres coses. <b>Abast</b> (0-4): en quants tipus de cas serveix. <b>Pes</b> (0-4): quina part de la resposta et fa. <b>Propi</b> (0-2): si no ho dona cap altre tema i si té mòdul de la 508 per a la SA. <b>8 o més</b>: imprescindible, de memòria · <b>6-7</b>: resol un tipus de cas · <b>4-5</b>: una tècnica o un col·lectiu · <b>3 o menys</b>: gairebé només per a l'oral. Les lletres són les <a href="practic.html">famílies de supòsits</a>.</p>
<ol id="s-practic" class="s-taula"></ol>
</div>
<div id="blocs" hidden></div>
<h2 class="seccio">Últims repassos</h2>
<ul id="s-diari" class="diari"></ul>
</main>
"""
    (SORTIDA / "seguiment.html").write_text(pagina("Temes", seguiment + DLG_SINCRO, "", classe="seguiment"), encoding="utf-8")

    shutil.copy(ARREL / "practic.json", SORTIDA / "static" / "practic.json")
    enllac = json.loads((ARREL / "practic.json").read_text(encoding="utf-8"))["suposits"]
    practic = """
<header class="hero-pag taronja"><div class="hero-in"><p class="sobre">Exercici pràctic · 3 h + lectura</p><h1>Part pràctica</h1>
<p>Un cas, una situació d'aprenentatge i una qüestió de diversitat. Els temes et donen els continguts, i aquí veus on encaixen.</p>
<a class="btn gran" href=\"""" + enllac + """\" target="_blank" rel="noopener">📂 Obre la web de supòsits ↗</a>
""" + SINCRO + """
</div></header>
<main>
<div class="avis">⚠ <b>Al pràctic no es pot consultar la normativa.</b> A la web de supòsits, algunes cites encara fan servir les UF del currículum antic: la referència vigent és codi de mòdul + RA + CA.</div>
<p><a class="btn gran" href="sigles.html">🧠 Sigles i tècniques: on és cadascuna</a></p>
<h2 class="seccio">Com es reparteixen les 3 hores</h2>
<div class="fases-p" id="p-fases"></div>
<h2 class="seccio">Què pot sortir, i quins temes hi ajuden</h2>
<div class="fams" id="p-families"></div>
</main>
"""
    subt, cos_s = neteja_md((ARREL / "sigles.md").read_text(encoding="utf-8"))
    cos_s = enllaca_temes(pandoc(cos_s), 0, publicats).replace('href="../', 'href="tema/')
    sigles = f"""
<header class="hero-pag taronja"><div class="hero-in"><p class="sobre">Per tenir a mà</p><h1>Sigles i tècniques</h1><p>{html.escape(subt)}</p></div></header>
<main><article class="contingut">{cos_s}</article></main>
"""
    (SORTIDA / "sigles.html").write_text(pagina("Sigles i tècniques", sigles, "", classe="sigles"), encoding="utf-8")

    (SORTIDA / "practic.html").write_text(pagina("Pràctic", practic + DLG_SINCRO, "", classe="practic"), encoding="utf-8")

    (SORTIDA / "manifest.webmanifest").write_text(json.dumps({
        "name": "O508 · Intervenció sociocomunitària", "short_name": "O508", "start_url": "./index.html",
        "display": "standalone", "background_color": "#f6f3f1", "theme_color": "#2b1d3a",
        "icons": [{"src": "static/icona.svg", "sizes": "any", "type": "image/svg+xml"}]
    }, ensure_ascii=False), encoding="utf-8")

    print(f"Fet: {len(fets)} temes, {len(totes_preguntes)} preguntes, {len(examens)} exàmens, {len(cerca)} blocs de cerca.")


if __name__ == "__main__":
    main()
