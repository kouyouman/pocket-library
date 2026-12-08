"""Synthetic original text only. Run with reportlab to regenerate the checked-in PDFs."""
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
ROOT = Path(__file__).parent
for vertical in [False, True]:
    pdfmetrics.registerFont(UnicodeCIDFont('HeiseiMin-W3', isVertical=vertical))
    c = canvas.Canvas(str(ROOT / ('novel-vertical.pdf' if vertical else 'novel-horizontal.pdf')), pagesize=(595, 842), invariant=True)
    c.setTitle('星を読む'); c.setAuthor('テスト作者')
    for number in range(1, 3):
        c.bookmarkPage(f'chapter-{number}')
        title = f'第{number}話 はじまり' if number == 1 else '第2話 つづき'
        c.addOutlineEntry(title, f'chapter-{number}')
        # Use the same writing direction for running headers and body.
        c.setFont('HeiseiMin-W3', 9)
        c.drawString(570 if vertical else 48, 800, '小説家になろう')
        c.setFont('HeiseiMin-W3', 16)
        c.drawString(520 if vertical else 48, 750, title)
        c.setFont('HeiseiMin-W3', 12)
        if vertical:
            c.drawString(480, 720, '　これは縦書きの本文です。宇宙を見上げました。')
            c.drawString(456, 720, '次の列も右から左へ正しい順番で読みます。')
            c.drawString(432, 720, '　新しい段落の文章です。星が見えます。')
        else:
            c.drawString(48, 710, '　これは横書きの本文です。宇宙を見上げました。')
            c.drawString(48, 690, '次の行も上から下へ正しい順番で読みます。')
            c.drawString(48, 650, '　新しい段落の文章です。星が見えます。')
        # Plain horizontal page number, including in vertical documents.
        c.setFont('Helvetica', 9); c.drawString(293, 20, str(number)); c.showPage()
    c.save()
c = canvas.Canvas(str(ROOT / 'image-only.pdf'), pagesize=(595, 842), invariant=True)
c.rect(50, 50, 300, 400, fill=1); c.save()

from reportlab.lib.pdfencrypt import StandardEncryption
for name, password, copy in [('password.pdf', 'reader', 1), ('copy-restricted.pdf', '', 0)]:
    c = canvas.Canvas(str(ROOT / name), invariant=True, encrypt=StandardEncryption(password, ownerPassword='owner', canCopy=copy))
    c.drawString(50, 700, 'Protected sample text'); c.save()

# Narou-style print layout: each upright glyph uses a horizontal font, placed vertically.
pdfmetrics.registerFont(UnicodeCIDFont('HeiseiMin-W3', isVertical=False))
c = canvas.Canvas(str(ROOT / 'novel-positioned-vertical.pdf'), pagesize=(842, 595), invariant=True)
c.setTitle('N1234A'); c.setAuthor('株式会社ヒナプロジェクト')
c.setFont('HeiseiMin-W3', 20); c.drawString(300, 340, '星を読む')
c.setFont('HeiseiMin-W3', 12); c.drawString(350, 250, 'テスト作者'); c.showPage()
for number, title in [(1, '１宇宙へ'), (2, '２地上へ')]:
    def column(text, x, y, size=14):
        c.setFont('HeiseiMin-W3', size)
        for character in text:
            c.drawString(x, y, character); y -= size
    column(title, 735, 480)
    column('これは縦書きの本文です。宇宙を見上げました。', 650, 480)
    column('次の列も右から左へ正しい順番で読みます。', 627, 480)
    c.setFont('Helvetica', 12); c.drawString(410, 56.7, str(number)); c.showPage()
c.save()
