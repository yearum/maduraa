from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).with_name("database_schema.png")
WIDTH, HEIGHT = 2400, 1650
BG = "#f4f7fb"
INK = "#172033"
MUTED = "#526078"
BLUE = "#2563eb"
LINE = "#64748b"
CARD = "#ffffff"

TABLES = {
    "categories": [
        ("PK", "id", "uuid"),
        ("", "name", "text"),
        ("", "created_at", "timestamptz"),
    ],
    "products": [
        ("PK", "id", "uuid"),
        ("FK", "category_id", "uuid NULL"),
        ("", "name", "text"),
        ("", "purchase_price", "numeric(12,2) NULL"),
        ("", "selling_price", "numeric(12,2) NULL"),
        ("", "stock", "integer NULL"),
        ("", "unit", "varchar(20) NULL"),
        ("", "image_url", "text NULL"),
        ("", "created_at", "timestamptz NULL"),
        ("", "updated_at", "timestamptz"),
        ("", "category", "varchar(100)"),
        ("", "price", "numeric(10,2)"),
        ("", "description", "text NULL"),
        ("", "sku", "varchar(100) NULL"),
        ("", "is_active", "boolean"),
        ("", "min_stock", "integer"),
    ],
    "profiles": [
        ("PK", "id", "uuid"),
        ("", "created_at", "timestamptz NULL"),
        ("", "name", "varchar(255) NULL"),
        ("", "email", "varchar(255) NULL"),
        ("", "password", "varchar(255) NULL"),
        ("", "role", "varchar(50) NULL"),
        ("", "store_name", "varchar(100) NULL"),
        ("", "whatsapp_number", "varchar(20) NULL"),
    ],
    "revoked_tokens": [
        ("PK", "jti", "text"),
        ("", "expires_at", "timestamptz"),
    ],
    "transactions": [
        ("PK", "id", "uuid"),
        ("FK", "user_id", "uuid NULL"),
        ("", "total_amount", "numeric(12,2)"),
        ("", "payment_method", "varchar(50) NULL"),
        ("", "created_at", "timestamptz"),
    ],
    "transaction_items": [
        ("PK", "id", "uuid"),
        ("FK", "transaction_id", "uuid NULL"),
        ("FK", "product_id", "uuid NULL"),
        ("", "quantity", "integer"),
        ("", "price", "numeric(12,2)"),
        ("", "subtotal", "numeric(12,2)"),
    ],
}
BOXES = {
    "categories": (80, 100, 680),
    "products": (80, 450, 680),
    "revoked_tokens": (80, 1250, 680),
    "profiles": (1640, 100, 680),
    "transactions": (1640, 630, 680),
    "transaction_items": (1640, 1110, 680),
}
ROW = 34
TITLE_H = 58


def font(size, bold=False):
    path = "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf"
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default()


def main():
    image = Image.new("RGB", (WIDTH, HEIGHT), BG)
    draw = ImageDraw.Draw(image)
    draw.text((80, 28), "Maduraa | Skema Database Produksi", fill=INK, font=font(38, True))
    draw.text((80, 75), "6 tabel public • PK = primary key • FK = foreign key • kardinalitas memakai FK nullable", fill=MUTED, font=font(21))

    # FK connectors are drawn before cards so they stay behind table labels.
    links = [
        ((420, 100 + TITLE_H + 3 * ROW), (420, 450), "1 : 0..*", "category_id NULL; ON DELETE SET NULL"),
        ((1980, 100 + TITLE_H + 8 * ROW), (1980, 630), "1 : 0..*", "user_id NULL; ON DELETE SET NULL"),
        ((1980, 630 + TITLE_H + 5 * ROW), (1980, 1110), "1 : 0..*", "transaction_id NULL; ON DELETE CASCADE"),
        ((760, 790), (1640, 1240), "1 : 0..*", "product_id NULL; ON DELETE SET NULL"),
    ]
    for start, end, cardinality, label in links:
        draw.line((start, end), fill=LINE, width=5)
        dx, dy = end[0] - start[0], end[1] - start[1]
        if abs(dy) > abs(dx):
            sign = 1 if dy > 0 else -1
            tip = (end[0], end[1] - sign * 2)
            points = [tip, (tip[0] - 12, tip[1] - sign * 20), (tip[0] + 12, tip[1] - sign * 20)]
        else:
            sign = 1 if dx > 0 else -1
            tip = (end[0] - sign * 2, end[1])
            points = [tip, (tip[0] - sign * 20, tip[1] - 12), (tip[0] - sign * 20, tip[1] + 12)]
        draw.polygon(points, fill=LINE)
        midpoint = ((start[0] + end[0]) // 2, (start[1] + end[1]) // 2)
        draw.text((midpoint[0] + 12, midpoint[1] - 32), cardinality, fill=BLUE, font=font(18, True))
        draw.text((midpoint[0] + 12, midpoint[1] - 8), label, fill=MUTED, font=font(14))

    for name, (x, y, width) in BOXES.items():
        rows = TABLES[name]
        height = TITLE_H + ROW * len(rows) + 20
        draw.rounded_rectangle((x, y, x + width, y + height), radius=16, fill=CARD, outline="#cbd5e1", width=3)
        draw.rounded_rectangle((x, y, x + width, y + TITLE_H), radius=16, fill=BLUE)
        draw.rectangle((x, y + TITLE_H - 14, x + width, y + TITLE_H), fill=BLUE)
        draw.text((x + 22, y + 12), name, fill="#ffffff", font=font(25, True))
        for index, (key, column, datatype) in enumerate(rows):
            cy = y + TITLE_H + 6 + index * ROW
            if index % 2 == 0:
                draw.rectangle((x + 3, cy - 2, x + width - 3, cy + ROW - 2), fill="#f8fafc")
            badge = key or ""
            draw.text((x + 20, cy + 3), badge, fill=BLUE if key else MUTED, font=font(15, True))
            draw.text((x + 75, cy + 3), column, fill=INK, font=font(18, True if key else False))
            draw.text((x + 355, cy + 4), datatype, fill=MUTED, font=font(17))

    draw.text((80, HEIGHT - 48), "Relasi: parent 1 → child 0..*; setiap FK anak nullable sehingga child dapat terkait ke 0..1 parent. revoked_tokens tidak memiliki FK.", fill=MUTED, font=font(19))
    image.save(OUT, format="PNG", optimize=True)


if __name__ == "__main__":
    main()

