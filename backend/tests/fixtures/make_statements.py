"""Makes the made-up statements used by the tests. Run: python make_statements.py
Needs: pip install reportlab pypdf"""
import os, zipfile
from pypdf import PdfReader, PdfWriter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

os.chdir(os.path.dirname(os.path.abspath(__file__)))
style = getSampleStyleSheet()["Normal"]
style.fontSize, style.leading = 7, 8.5

SHOPS = ["SAMPLE KIRANA STORE/groceries", "SAMPLE FOOD DELIVERY/order payment for dinner",
         "SAMPLE PHARMACY/medicines", "SAMPLE METRO/travel card"]


def rows(count, opening=50000.0):
    balance, out = opening, []
    for i in range(count):
        credit = i % 9 == 4
        amount = 1000.5 if credit else 100.25 + i * 7
        balance = round(balance + (amount if credit else -amount), 2)
        text = "SALARY CREDIT SAMPLE COMPANY" if credit else f"UPI/DR/6177454{i:05}/{SHOPS[i % 4]}/UPI"
        money = f"{amount:,.2f}"
        out.append((i, text, f"REF{i:06}", "" if credit else money, money if credit else "", f"{balance:,.2f}"))
    return out


def build(name, header, body, widths, commands):
    wrap = lambda cell: Paragraph(cell, style)
    table = Table([[wrap(c) for c in header]] + body, colWidths=widths, repeatRows=1)
    table.setStyle(TableStyle([("FONTSIZE", (0, 0), (-1, -1), 7), *commands]))
    SimpleDocTemplate(name, pagesize=A4, leftMargin=30, rightMargin=30).build([
        Paragraph("ACCOUNT STATEMENT", style), Paragraph("Name: SAMPLE NAME, Date: 25/12/2026", style),
        Spacer(1, 12), table, Spacer(1, 12), Paragraph("This is a computer generated statement.", style)])


p = lambda text: Paragraph(text, style)
right = ("ALIGN", (-3, 1), (-1, -1), "RIGHT")

# No lines between the cells, text at the top of each row, two pages.
build("plain.pdf", ["Date", "Narration", "Chq./Ref.No.", "Value Dt", "Withdrawal Amt.", "Deposit Amt.", "Closing Balance"],
      [[f"{i % 28 + 1:02}/{i // 28 + 1:02}/26", p(t), r, f"{i % 28 + 1:02}/{i // 28 + 1:02}/26", d, c, b] for i, t, r, d, c, b in rows(70)],
      [48, 150, 60, 48, 70, 70, 75], [("VALIGN", (0, 0), (-1, -1), "TOP"), right])

# A grid with centred rows, month names and column names on two lines.
grid = [[f"{i % 28 + 1}-{'Jul' if i < 28 else 'Aug'}-26", f"{i % 28 + 1}-{'Jul' if i < 28 else 'Aug'}-26", p(t), r, d, c, b]
        for i, t, r, d, c, b in rows(40)]
head = ["Transaction Date", "Value Date", "Description/Narration", "Cheque/Reference No.", "Debit (INR)", "Credit (INR)", "Balance (INR)"]
look = [("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("GRID", (0, 0), (-1, -1), 0.4, colors.grey), right]
build("grid.pdf", head, grid, [52, 48, 105, 70, 60, 60, 70], look)
build("newest-first.pdf", head, grid[::-1], [52, 48, 105, 70, 60, 60, 70], look)

wrong = [list(row) for row in grid]
wrong[5][4], wrong[5][5] = wrong[5][5], wrong[5][4]
build("wrong-balance.pdf", head, wrong, [52, 48, 105, 70, 60, 60, 70], look)

# One amount column, like the PhonePe and BHIM apps.
from reportlab.lib.pagesizes import landscape
from reportlab.pdfgen import canvas

people = ["SAMPLE TEA STALL", "SAMPLE KIRANA STORE", "SAMPLE FRIEND"]
c = canvas.Canvas("phonepe.pdf", pagesize=A4)
c.setFont("Helvetica", 14); c.drawString(100, 807, "Transaction Statement for 0000000000")
for i in range(10):
    top = 720 - (i % 7) * 90 if i < 7 else 774 - (i - 7) * 90
    if i in (0, 7):
        if i == 7:
            c.setFont("Helvetica", 10); c.drawString(266, 77, "Page 1 of 2"); c.showPage()
        c.setFont("Helvetica", 12)
        for x, name in [(40, "Date"), (124, "Transaction Details"), (422, "Type"), (506, "Amount")]:
            c.drawString(x, top + 30, name)
    c.setFont("Helvetica", 10)
    credit = i == 4
    for x, dy, text in [(40, 0, f"Dec {24 - i:02}, 2026"), (40, 17, "10:15 am"), (424, 0, "CREDIT" if credit else "DEBIT"),
                        (509, 0, f"Rs.{1000 + i * 25:,}"), (125, 0, ("Received from " if credit else "Paid to ") + people[i % 3]),
                        (125, 17, f"Transaction ID T26122410150000000000{i:02}"), (125, 32, f"UTR No. 6353000000{i:02}"),
                        (125, 51, "Credited to" if credit else "Paid by"), (185, 52, "XXXXXX0000")]:
        c.drawString(x, top - dy, text)
c.save()

c = canvas.Canvas("bhim.pdf", pagesize=landscape(A4))
c.setFont("Helvetica", 12); c.drawString(369, 570, "Transaction History")
c.setFont("Helvetica", 6)
centres = [(32, "Date"), (65, "Time"), (111, "Bank Name"), (171, "Account Number"), (290, "Sender"), (476, "Receiver"),
           (621, "Payment ID/Reference Number"), (692, "Pay/Collect"), (739, "Amount (in Rs.)"), (780, "DR/CR"), (811, "Status")]
for x, name in centres:
    c.drawCentredString(x, 537, name)
for i in range(8):
    me, other = "sample.me@upi(SAMPLE NAME)", f"sample{i}@okbank({people[i % 3]})"
    credit = i % 4 == 1
    line = [f"{10 + i}/12/2026", "10:15:00", "Sample Bank", "XXXXXX0000", other if credit else me, me if credit else other,
            f"6344000000{i:02}", "PAY", f"{50 + i * 10}.50", "CR" if credit else "DR", "FAILURE" if i == 3 else "SUCCESS"]
    for (x, _), text in zip(centres, line):
        c.drawCentredString(x, 526 - i * 10.5, text)
c.save()

# Google Pay and Paytm. Drawn from general knowledge of these apps, not from a
# real file: no type column, and Paytm has a sign but no year.
def app_file(name, title, header, columns, line):
    c = canvas.Canvas(name, pagesize=A4)
    c.setFont("Helvetica", 12); c.drawString(40, 800, title[0]); c.drawString(40, 782, title[1])
    c.setFont("Helvetica", 10)
    for x, text in zip(columns, header):
        c.drawString(x, 740, text)
    c.setFont("Helvetica", 9)
    for i in range(8):
        for x, dy, text in line(i):
            c.drawString(x, 712 - i * 72 - dy, text)
    c.save()


def google_pay(i):
    credit = i == 3
    return [(40, 0, f"{20 - i:02} Dec, 2026"), (40, 13, "10:15 AM"),
            (150, 0, ("Received from " if credit else "Paid to ") + people[i % 3]),
            (150, 13, f"UPI Transaction ID: 6355000000{i:02}"),
            (150, 26, ("Paid to" if credit else "Paid by") + " Sample Bank 0000"), (500, 0, f"₹{1200 + i}".replace("₹", "Rs."))]


def paytm(i):
    credit = i == 3
    day = ["02 Jan", "31 Dec", "30 Dec", "29 Dec", "28 Dec", "27 Dec", "26 Dec", "25 Dec"][i]
    return [(40, 0, day), (40, 13, "10:15 AM"), (120, 0, ("Received from " if credit else "Paid to ") + people[i % 3]),
            (120, 13, f"UPI ID: sample{i}@paytm on"), (120, 26, f"UPI Ref No: 6356000000{i:02}"),
            (300, 0, "Tag:"), (300, 13, "# Food"), (400, 0, "Sample Bank - 00"),
            (500, 0, ("+ " if credit else "- ") + f"Rs.{80 + i}")]


app_file("google-pay.pdf", ["Transaction statement", "01 July 2026 - 24 December 2026"],
         ["Date & time", "Transaction details", "Amount"], [40, 150, 500], google_pay)
app_file("paytm.pdf", ["Paytm Statement for", "1 JUL'26 - 5 JAN'27"],
         ["Date & Time", "Transaction Details", "Notes & Tags", "Your Account", "Amount"], [40, 120, 300, 400, 500], paytm)

writer = PdfWriter(clone_from=PdfReader("grid.pdf"))
writer.encrypt("sample-123", algorithm="AES-256")
writer.write("password.pdf")

blank = PdfWriter()
blank.add_blank_page(300, 300)
blank.write("scan.pdf")

# The smallest possible Excel file: details above the table, numbers and a real date cell.
def cell(ref, value, kind=None):
    if value == "":
        return ""
    if isinstance(value, str):
        return f'<c r="{ref}" t="inlineStr"><is><t>{value}</t></is></c>'
    return f'<c r="{ref}"{" s=" + chr(34) + "1" + chr(34) if kind else ""}><v>{value}</v></c>'

sheet = [["ACCOUNT STATEMENT"], [], ["Txn Date", "Description", "Ref No./Cheque No.", "Debit", "Credit", "Balance"],
         [46204, "UPI/DR/617745400001/SAMPLE KIRANA STORE/groceries", "REF1", 1240.5, "", 8759.5],
         [46205, "SALARY CREDIT SAMPLE COMPANY", "REF2", "", 45000, 53759.5],
         ["03/07/2026", "UPI/DR/617745400002/SAMPLE TEA STALL/tea", "REF3", "20.00", "", "53,739.50"]]
xml = "".join(f'<row r="{r}">' + "".join(cell(f"{'ABCDEF'[c]}{r}", v, c == 0 and not isinstance(v, str)) for c, v in enumerate(row)) + "</row>"
              for r, row in enumerate(sheet, 1))
main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
pkg = "http://schemas.openxmlformats.org/package/2006"
part = "application/vnd.openxmlformats-officedocument.spreadsheetml"
with zipfile.ZipFile("excel.xlsx", "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("[Content_Types].xml", f'<Types xmlns="{pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="{part}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="{part}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="{part}.styles+xml"/></Types>')
    z.writestr("_rels/.rels", f'<Relationships xmlns="{pkg}/relationships"><Relationship Id="r1" Type="{rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>')
    z.writestr("xl/workbook.xml", f'<workbook xmlns="{main}" xmlns:r="{rel}"><sheets><sheet name="Statement" sheetId="1" r:id="r1"/></sheets></workbook>')
    z.writestr("xl/_rels/workbook.xml.rels", f'<Relationships xmlns="{pkg}/relationships"><Relationship Id="r1" Type="{rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Type="{rel}/styles" Target="styles.xml"/></Relationships>')
    z.writestr("xl/styles.xml", f'<styleSheet xmlns="{main}"><fonts count="1"><font/></fonts><fills count="1"><fill/></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf numFmtId="14" applyNumberFormat="1"/></cellXfs></styleSheet>')
    z.writestr("xl/worksheets/sheet1.xml", f'<worksheet xmlns="{main}"><sheetData>{xml}</sheetData></worksheet>')
