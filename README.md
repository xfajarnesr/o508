# O508 · Web d'estudi d'Intervenció sociocomunitària

Web per estudiar els temes de l'adquisició de l'especialitat 508 (2027), al mòbil o a l'ordinador. Fa servir el mateix motor que la web OTEC.

**Web:** https://xfajarnesr.github.io/o508/

El repositori és públic: només hi va contingut redactat de nou. No s'hi puja mai el temari original rebut ni cap nom de persona.

## Què hi ha

- **Avui**: el tema que toca, què pots fer segons el temps que tens i la probabilitat si l'examen fos avui.
- **Temes**: els 69 temes oficials (30 triats en ordre de feina, 8 de reserva, tots fets, i la resta). Vistes: ordre, probabilitat, blocs, **facilitat** i **connexió amb el pràctic**.
- **Cada tema**: Guió, Dossier i Fitxa, amb cronòmetre d'assaig de 20 min i estrelles per apuntar el repàs.
- **Exàmens** (10 preguntes tancades per tema), **Preguntes** del tribunal, **Simulacre** de l'oral i **Cerca**.
- **Sigles i tècniques** (`sigles.md`): on s'explica cada truc per recordar i cada tècnica. S'hi entra des de Pràctic. Si un tema nou en porta cap, s'hi afegeix.
- **Pràctic**: fases de les 3 hores, les cinc famílies de supòsits amb els temes que hi ajuden i l'enllaç a la web de supòsits.

## Com s'afegeix un tema

1. Copia `guio.md`, `dossier.md`, `fitxa.md` i `img/` a `contingut/TemaNN/` (dues xifres). La primera línia del guió ha de ser `# Tema N · Títol`. Les marques de pàgina `@1@` no hi han de ser.
2. `python3 build.py` (cal pandoc) i `python3 comprova_examen.py --apartats N` per veure les àncores del dossier.
3. Escriu `contingut/TemaNN/examen.json` (24-30 preguntes; a `tria`, la primera opció és la correcta) i comprova'l amb `python3 comprova_examen.py N`.
4. Afegeix el tema a `valoracions.json`:
   - Cada nota és la **suma de tres parts** (nombres enters; `build.py` comprova que quadri). Fes servir tota l'escala, comparant amb els temes que ja hi ha.
   - `facil` (portar-lo a l'oral, amb material): `perfil` 0-4 (què en sap ja una orientadora), `fil` 0-3 (el títol s'explica com una sola història), `lleugeresa` 0-3 (3 = pocs autors, normes i llistes), `nota` i `per` (el perquè, en dues frases).
   - `practic` (el supòsit, sense material): `abast` 0-4 (en quants tipus de cas serveix), `pes` 0-4 (quina part de la resposta fa: 1 cita, 2 peça, 3 qüestió, 4 cas sencer), `propi` 0-2 (cap altre tema no ho dona; té mòdul 508 per a la SA), `nota`, `fam` (famílies A-E de `practic.json`, la principal primer) i `per`.
   Escriu «tema N» tal qual quan remetis a un altre tema: si ja és publicat, `build.py` hi posa l'enllaç sol. També enllaça els números del paràgraf «Enllaços amb altres temes».
5. Commit i push a `main`. GitHub Actions la publica en un parell de minuts.

`python3 comprova_examen.py` sense arguments diu què falta a cada tema publicat.

## Sincronització (opcional)

El progrés es desa al navegador de cada dispositiu. Per compartir-lo entre dispositius cal un full de Google amb el codi d'`apps-script/Codi.gs` (les instruccions són al principi del fitxer) i connectar-lo a **Temes → ⚙ Sincronització**. La clau no es desa al repositori.
