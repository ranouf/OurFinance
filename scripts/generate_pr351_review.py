"""Create crisp, review-only mobile modal sketches for PR #351."""

from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "docs" / "design-proposals" / "pr351"
ROOT.mkdir(parents=True, exist_ok=True)

PURPLE = "#6455ec"
INK = "#26164f"
MUTED = "#74658f"
LAVENDER = "#ede8ff"
CORAL = "#ff796c"
GREEN = "#158a66"
RED = "#c74c58"


def rect(x, y, w, h, fill, r=0, stroke="none", sw=1):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>'


def line(x1, y1, x2, y2, color="#d5cff2", sw=1):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="{sw}"/>'


def txt(x, y, value, size=16, color=INK, weight=400, anchor="start"):
    return f'<text x="{x}" y="{y}" fill="{color}" font-family="Arial, sans-serif" font-size="{size}" font-weight="{weight}" text-anchor="{anchor}">{escape(value)}</text>'


def label(y, title, help_text=""):
    out = txt(34, y, title, 15, INK, 700)
    if help_text:
        out += txt(34, y + 21, help_text, 12, MUTED)
    return out


def field(y, title, value, height=48):
    return label(y, title) + rect(30, y + 12, 330, height, "#fff", 13, "#dcd5f3") + txt(44, y + 43, value, 15, INK, 600)


def button(y, text, color=PURPLE):
    return rect(30, y, 330, 47, color, 15) + txt(195, y + 30, text, 16, "white", 700, "middle")


def card(y, h=74, fill=LAVENDER):
    return rect(26, y, 338, h, fill, 22)


def sheet_head(title, subtitle, y=296):
    title_size = 20 if len(title) >= 18 else 23
    return (rect(175, y + 12, 40, 5, "#c9b9ff", 3)
            + txt(30, y + 60, title, title_size, INK, 800)
            + txt(30, y + 85, subtitle, 13, MUTED)
            + rect(328, y + 31, 38, 38, "#fff", 19, "#ddd4f7")
            + txt(347, y + 57, "×", 25, INK, 400, "middle"))


def nav():
    out = rect(16, 750, 358, 74, "#fff") + line(16, 750, 374, 750, "#ece8fa")
    for x, glyph, title in [(53, "⌂", "Accueil"), (120, "♧", "Groupes"), (271, "▤", "Dépenses"), (337, "▥", "Stats")]:
        out += txt(x, 786, glyph, 27, PURPLE, 700, "middle") + txt(x, 807, title, 10, MUTED, 600, "middle")
    return out + rect(172, 763, 46, 46, CORAL, 23) + txt(195, 796, "+", 35, "white", 400, "middle")


def shell(action, variant):
    out = rect(4, 4, 382, 836, "#321451", 44) + rect(12, 12, 366, 820, "#f7f5ff", 37)
    out += txt(30, 53, "ourfinance.", 21, INK, 800)
    out += rect(329, 29, 37, 37, CORAL, 19) + txt(347, 54, "C", 17, "white", 700, "middle")
    out += txt(30, 121, {"expense": "Les dépenses", "create": "Mes groupes", "join": "Mes groupes", "repay": "Soldes", "invite": "Mes groupes"}[action], 26, INK, 800)
    out += txt(30, 145, "Vos dépenses partagées", 13, MUTED)
    out += card(176, 77, "#e5dafe") + txt(45, 206, "Famille recette", 18, INK, 700)
    out += txt(45, 229, "2 membres · CAD", 12, MUTED)
    out += rect(16, 273, 358, 477, "#fff", 28)
    title = {"expense": "Ajouter une dépense", "create": "Créer un groupe", "join": "Rejoindre un groupe", "repay": "Rembourser une dette", "invite": "Inviter des membres"}[action]
    sub = {"expense": "Répartition précédente affichée", "create": "Un groupe pour partager les dépenses", "join": "Choisissez comment rejoindre", "repay": "Enregistrer un remboursement", "invite": "QR et code à usage unique"}[action]
    out += sheet_head(title, sub)
    return out


def expense(v):
    out = ""
    if v == "A":
        out += field(410, "Montant", "100,00 $ CAD")
        out += card(482, 137) + txt(45, 508, "Dernière répartition · 60 / 40", 16, INK, 700)
        out += txt(45, 540, "Vous avez payé 60,00 $", 15, RED, 700)
        out += txt(45, 570, "Vous allez recevoir 40,00 $", 15, GREEN, 700)
        out += txt(45, 600, "Changer la répartition  →", 14, PURPLE, 700)
        out += field(645, "Catégorie et couleur", "Restaurant   ● Violet", 42)
    elif v == "B":
        out += card(402, 112) + txt(44, 435, "100,00 $", 32, INK, 800)
        out += txt(44, 462, "Dernière répartition · 60 / 40", 14, MUTED)
        out += txt(44, 493, "Payé 60 $", 15, RED, 700) + txt(210, 493, "À recevoir 40 $", 15, GREEN, 700)
        out += field(542, "Catégorie", "Restaurant") + field(625, "Couleur", "● Violet")
        out += txt(45, 724, "Changer la répartition  →", 15, PURPLE, 700)
    elif v == "C":
        out += field(407, "Description", "Repas du groupe")
        out += field(492, "Montant", "100,00 $ CAD")
        out += card(566, 116, "#f6f3ff")
        out += txt(45, 592, "Répartition précédente · 60 / 40", 15, INK, 700)
        out += txt(45, 625, "− 60 $ payés", 16, RED, 700) + txt(205, 625, "+ 40 $ à recevoir", 16, GREEN, 700)
        out += txt(45, 661, "Modifier  →", 14, PURPLE, 700)
        out += txt(45, 715, "Restaurant     ● Violet", 14, INK, 600)
    else:
        out += field(407, "Montant", "100,00 $ CAD")
        out += field(492, "Catégorie", "Restaurant")
        out += field(577, "Couleur", "● Violet")
        out += line(30, 669, 360, 669)
        out += txt(30, 691, "60 / 40  ·  dernière répartition", 14, MUTED)
        out += txt(30, 719, "Payé 60 $", 12, RED, 700) + txt(141, 719, "À recevoir 40 $", 12, GREEN, 700)
        out += txt(282, 719, "Changer →", 11, PURPLE, 700)
    return out


def create(v):
    out = ""
    if v == "A":
        out += field(410, "Nom du groupe", "Colocation") + field(495, "Devise", "CAD  ⌄")
        out += field(580, "Description · facultative", "Dépenses communes")
        out += button(690, "Créer le groupe")
    elif v == "B":
        out += card(402, 82) + txt(45, 435, "01  Nom du groupe", 16, PURPLE, 700)
        out += txt(45, 464, "Colocation", 21, INK, 700)
        out += card(496, 82, "#f6f3ff") + txt(45, 529, "02  Devise", 16, PURPLE, 700)
        out += txt(45, 558, "CAD  ⌄", 20, INK, 700)
        out += txt(32, 617, "Icône et couleur · facultatives", 15, MUTED)
        out += rect(30, 635, 330, 42, "#fff", 12, "#ded7f5")
        out += button(690, "Créer le groupe")
    elif v == "C":
        out += txt(30, 424, "À quoi servira ce groupe ?", 18, INK, 700)
        out += card(445, 57) + txt(46, 480, "⌂  Maison et colocation", 16, INK, 600)
        out += card(512, 57, "#f7f4ff") + txt(46, 547, "✈  Voyage et loisirs", 16, INK, 600)
        out += field(594, "Nom du groupe", "Colocation", 44)
        out += button(690, "Continuer")
    else:
        out += card(403, 95, "#f3edff") + txt(45, 439, "Colocation", 24, INK, 800)
        out += txt(45, 467, "5 membres pourront partager leurs frais", 12, MUTED)
        out += field(527, "Nom du groupe", "Colocation", 43)
        out += field(604, "Devise", "CAD  ⌄", 43)
        out += button(690, "Créer le groupe")
    return out


def join(v):
    out = ""
    if v == "A":
        out += card(410, 135) + txt(48, 455, "▦  Scanner un QR", 20, INK, 700)
        out += txt(48, 484, "Ouvrir l’appareil photo", 14, MUTED)
        out += txt(48, 522, "Démarrer le scan  →", 15, PURPLE, 700)
        out += txt(195, 579, "OU", 15, MUTED, 700, "middle")
        out += field(612, "Code à six caractères", "A 3 F 9 1 B")
        out += button(690, "Rejoindre")
    elif v == "B":
        out += card(407, 57) + txt(112, 441, "Scanner le QR", 16, PURPLE, 700, "middle")
        out += txt(279, 441, "Saisir un code", 16, INK, 700, "middle")
        out += card(478, 157, "#f6f2ff") + txt(195, 543, "▦", 57, PURPLE, 700, "middle")
        out += txt(195, 586, "Placez le QR dans le cadre", 15, MUTED, 400, "middle")
        out += button(690, "Ouvrir la caméra")
    elif v == "C":
        out += card(408, 102) + txt(47, 452, "▦  Scanner le QR", 19, INK, 700)
        out += txt(47, 480, "Rejoindre avec l’appareil photo", 13, MUTED)
        out += card(523, 112, "#f7f4ff") + txt(47, 563, "⌗  Saisir le code", 19, INK, 700)
        out += txt(47, 592, "Six caractères en majuscules", 13, MUTED)
        out += button(690, "Continuer")
    else:
        out += card(407, 104) + txt(45, 449, "▦  Scanner un QR", 19, INK, 700)
        out += txt(45, 480, "Rejoindre un groupe en scannant son QR", 13, MUTED)
        out += txt(195, 537, "OU", 15, MUTED, 700, "middle")
        out += card(558, 168) + txt(45, 592, "Saisir un code", 19, INK, 700)
        out += txt(45, 616, "Entrez les six caractères", 13, MUTED)
        for i in range(6):
            out += rect(45 + i * 51, 638, 43, 45, "#fff", 10, "#c8b9ff")
        out += button(690, "Rejoindre")
    return out


def repay(v):
    out = ""
    if v == "A":
        out += field(410, "Remboursé à", "Choisir un membre  ⌄")
        out += field(495, "Montant", "40,00 $ CAD")
        out += field(580, "Date", "6 décembre 2026")
        out += button(690, "Enregistrer")
    elif v == "B":
        out += card(406, 94, "#e9f8ef") + txt(45, 440, "Dette à régler", 15, MUTED)
        out += txt(45, 474, "40,00 $ CAD", 27, GREEN, 800)
        out += field(530, "Remboursé à", "Choisir un membre  ⌄")
        out += field(613, "Date", "6 décembre 2026", 42)
        out += button(690, "Déclarer le remboursement")
    elif v == "C":
        out += card(405, 58) + txt(46, 441, "1   À qui ?", 17, INK, 700)
        out += card(475, 58, "#f5f2ff") + txt(46, 511, "2   Combien ?", 17, INK, 700)
        out += card(545, 58, "#f5f2ff") + txt(46, 581, "3   Quand ?", 17, INK, 700)
        out += txt(34, 644, "Aucun argent n’est transféré par l’app.", 13, MUTED)
        out += button(690, "Continuer")
    else:
        out += field(410, "Membre", "Alex  ⌄", 43)
        out += field(488, "Montant", "40,00 $ CAD", 43)
        out += card(562, 86, "#f4efff") + txt(45, 592, "Récapitulatif", 15, INK, 700)
        out += txt(45, 623, "Vous remboursez Alex de 40,00 $", 14, MUTED)
        out += txt(32, 676, "Date : aujourd’hui  ·  Modifier", 13, PURPLE, 700)
        out += button(690, "Enregistrer")
    return out


def invite(v):
    out = field(406, "Groupe", "Famille recette · CAD", 43)
    if v == "A":
        out += card(482, 166) + txt(195, 519, "Scanner ce QR", 17, INK, 700, "middle")
        out += rect(143, 531, 104, 104, "#fff", 12) + txt(195, 605, "▦", 65, INK, 700, "middle")
        out += txt(32, 682, "Code :  A3F91B", 17, INK, 800)
        out += button(690, "Partager")
    elif v == "B":
        out += card(482, 91) + txt(195, 521, "Code à partager", 14, MUTED, 700, "middle")
        out += txt(195, 556, "A3F91B", 29, INK, 800, "middle")
        out += card(584, 73, "#f7f4ff") + txt(195, 630, "▦  Montrer le QR", 18, PURPLE, 700, "middle")
        out += button(690, "Partager le lien")
    elif v == "C":
        out += card(482, 102, "#f8f3ff") + txt(45, 520, "Un lien prêt à partager", 17, INK, 700)
        out += txt(45, 550, "WhatsApp, texto, courriel…", 13, MUTED)
        out += card(598, 62) + txt(45, 635, "▦  QR       A3F91B", 17, INK, 700)
        out += button(690, "Ouvrir le partage mobile")
    else:
        out += card(482, 170) + rect(50, 500, 128, 128, "#fff", 12)
        out += txt(114, 592, "▦", 74, INK, 700, "middle")
        out += txt(193, 532, "Code", 14, MUTED)
        out += txt(193, 565, "A3F91B", 23, INK, 800)
        out += txt(193, 600, "Usage unique", 12, MUTED)
        out += button(690, "Partager")
    return out


def generate(action, variant):
    body = shell(action, variant) + {"expense": expense, "create": create, "join": join, "repay": repay, "invite": invite}[action](variant) + nav()
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="390" height="844" viewBox="0 0 390 844"><rect width="390" height="844" fill="#fff"/>{body}</svg>'
    (ROOT / f"{action}-{variant.lower()}.svg").write_text(svg, encoding="utf-8")


for action in ("expense", "create", "join", "repay", "invite"):
    for variant in "ABCD":
        generate(action, variant)


def split_screen():
    body = shell("expense", "A") + nav()
    body += rect(16, 273, 358, 477, "#fff", 28)
    body += rect(175, 285, 40, 5, "#c9b9ff", 3)
    body += txt(30, 335, "←  Changer la répartition", 21, INK, 800)
    body += txt(30, 365, "Dépense de 100,00 $ CAD", 14, MUTED)
    body += card(386, 59) + txt(45, 422, "Dernier choix · 60 / 40", 16, PURPLE, 700)
    body += card(458, 59, "#f8f5ff") + txt(45, 494, "À parts égales · 50 / 50", 16, INK, 700)
    body += card(530, 59, "#f8f5ff") + txt(45, 566, "Montants personnalisés", 16, INK, 700)
    body += txt(30, 626, "Aperçu du choix sélectionné", 15, MUTED)
    body += txt(30, 657, "Vous avez payé 60,00 $", 15, RED, 700)
    body += txt(30, 681, "Vous allez recevoir 40,00 $", 15, GREEN, 700)
    body += button(695, "Utiliser cette répartition")
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="390" height="844" viewBox="0 0 390 844"><rect width="390" height="844" fill="#fff"/>{body}</svg>'
    (ROOT / "expense-split.svg").write_text(svg, encoding="utf-8")


split_screen()
