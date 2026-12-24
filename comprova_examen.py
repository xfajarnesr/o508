#!/usr/bin/env python3
"""Exàmens tancats: diu què falta i comprova els bancs contingut/TemaNN/examen.json.

  python3 comprova_examen.py              què falta a cada tema publicat
  python3 comprova_examen.py --apartats 2 àncores del dossier del tema 2 (cal haver fet build.py)
  python3 comprova_examen.py 2 4          comprova els bancs dels temes 2 i 4
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

ARREL = Path(__file__).parent
banc = lambda n: ARREL / "contingut" / f"Tema{n:02d}" / "examen.json"


def estat():
    """Temes publicats als quals encara falta l'examen o les valoracions."""
    val = json.loads((ARREL / "valoracions.json").read_text(encoding="utf-8"))
    for t in sorted(json.loads((ARREL / "temari.json").read_text(encoding="utf-8"))["temes"], key=lambda t: t["ordre"]):
        n = t["n"]
        if (ARREL / "contingut" / f"Tema{n:02d}").exists():
            falta = [nom for nom, ok in (("examen", banc(n).exists()), ("valoracions", str(n) in val)) if not ok]
            print(f"Tema {n:2}:", "complet" if not falta else "falta " + " i ".join(falta))


def apartats(n):
    t = (ARREL / "_site" / "tema" / f"{n:02d}" / "index.html").read_text(encoding="utf-8")
    tots = Counter(re.findall(r'\sid="([^"]+)"', t))
    dossier = t[t.index('<section id="dossier"'):].split("</section>")[0]
    for niv, hid, dins in re.findall(r'<h([23]) id="([^"]+)"[^>]*>(.*?)</h\1>', dossier, flags=re.S):
        nom = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", dins)).strip()
        print(("" if niv == "2" else "    ") + hid, "|", nom, "(REPETIDA: no la facis servir)" if tots[hid] > 1 else "")


def comprova(n):
    err, b = [], json.loads(banc(n).read_text(encoding="utf-8"))
    def mal(q, txt): err.append(f"  {q.get('id', '?')}: {txt}")
    for i, q in enumerate(b, 1):
        if q.get("id") != f"{n}.{i}": mal(q, f"l'id ha de ser {n}.{i}")
        for c in ("part", "q", "per", "on"):
            if not q.get(c): mal(q, f"falta «{c}»")
        textos = [q.get("q", ""), q.get("per", ""), *q.get("o", [])]
        if any(re.search(r"[$\\]|\*\*|<\w", x) for x in textos): mal(q, "només text pla: sense LaTeX, Markdown ni HTML")
        if len(q.get("per", "")) > 260: mal(q, "el perquè és massa llarg (màxim 260 caràcters)")
        o = q.get("o", [])
        if q.get("t") == "tria":
            if len(o) != 4 or len(set(o)) != 4: mal(q, "calen 4 opcions diferents"); continue
            if len(o[0]) > 1.25 * max(map(len, o[1:])) + 3: mal(q, "la bona és massa més llarga que les altres")
            if any(re.search(r"totes les anteriors|cap de les anteriors", x, re.I) for x in o): mal(q, "sense «totes/cap de les anteriors»")
        elif q.get("t") == "ordre":
            if not 3 <= len(o) <= 6 or len(set(o)) != len(o): mal(q, "calen de 3 a 6 elements diferents")
        elif q.get("t") == "num":
            if not all(isinstance(q.get(c), (int, float)) for c in ("r", "tol")) or not q.get("u"): mal(q, "calen r, tol i u")
            elif q["r"] < 0: mal(q, "la casella no accepta negatius")
        else: mal(q, "t ha de ser tria, ordre o num")
    tr = [q["o"] for q in b if q.get("t") == "tria" and len(q.get("o", [])) == 4]
    llarga = sum(len(o[0]) > max(map(len, o[1:])) for o in tr)
    curta = sum(len(o[0]) < min(map(len, o[1:])) for o in tr)
    parts, tipus = Counter(q.get("part") for q in b), Counter(q.get("t") for q in b)
    if not 24 <= len(b) <= 30: err.append(f"  hi ha {len(b)} preguntes: n'hi ha d'haver de 24 a 30")
    if not 5 <= len(parts) <= 7: err.append(f"  hi ha {len(parts)} parts: n'hi ha d'haver de 5 a 7")
    if min(parts.values()) < 2: err.append("  cada part ha de tenir 2 preguntes o més")
    if tipus["ordre"] < 2 or tipus["ordre"] + tipus["num"] < 6: err.append("  calen 6 preguntes sense opcions o més (ordre i num), amb 2 d'ordre com a mínim")
    if max(llarga, curta) > len(tr) / 4: err.append(f"  la bona és la més llarga en {llarga} i la més curta en {curta} de {len(tr)}: es pot endevinar")
    if len({q.get("q") for q in b}) != len(b): err.append("  hi ha enunciats repetits")
    print(f"Tema {n}: {len(b)} preguntes {dict(tipus)} · parts {dict(parts)} ·", "BÉ" if not err else "\n" + "\n".join(err))
    return not err


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a: estat()
    elif a[0] == "--apartats": apartats(int(a[1]))
    else: sys.exit(0 if all([comprova(int(n)) for n in a]) else 1)
