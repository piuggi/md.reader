"""Generate md.reader app icon as PNG and macOS .icns"""

from PIL import Image, ImageDraw, ImageFont
import subprocess
import os
import shutil

SIZE = 1024
CORNER = 220

def rounded_rect_mask(size, radius):
    """Create a mask for rounded rectangle."""
    mask = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    return mask

def generate_icon(size=SIZE):
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Background — off-black (matches app bg #111110)
    bg_color = (28, 27, 25, 255)  # #1c1b19 — slightly lifted so document pops
    mask = rounded_rect_mask(size, CORNER)
    bg = Image.new('RGBA', (size, size), bg_color)
    img.paste(bg, mask=mask)
    draw = ImageDraw.Draw(img)

    # Document shape — cream/off-white (matches app fg #e8e4dc)
    doc_color = (232, 228, 220, 255)  # #e8e4dc
    doc_left = int(size * 0.24)
    doc_top = int(size * 0.14)
    doc_right = int(size * 0.76)
    doc_bottom = int(size * 0.86)
    fold_size = int(size * 0.12)

    # Document body (without corner fold)
    doc_points = [
        (doc_left, doc_top),
        (doc_right - fold_size, doc_top),
        (doc_right, doc_top + fold_size),
        (doc_right, doc_bottom),
        (doc_left, doc_bottom),
    ]
    draw.polygon(doc_points, fill=doc_color)

    # Fold triangle — slightly darker cream for depth
    fold_color = (210, 206, 198, 255)  # #d2cec6
    fold_points = [
        (doc_right - fold_size, doc_top),
        (doc_right, doc_top + fold_size),
        (doc_right - fold_size, doc_top + fold_size),
    ]
    draw.polygon(fold_points, fill=fold_color)

    # Document border — subtle edge on light paper
    border_color = (200, 196, 188, 255)  # #c8c4bc
    draw.line(doc_points + [doc_points[0]], fill=border_color, width=3)
    draw.line(fold_points, fill=border_color, width=2)

    # "md." text — off-black on cream paper
    text = "md."
    text_color = (28, 27, 25, 255)  # #1c1b19

    # Try to use Georgia or a serif font
    font = None
    font_size = int(size * 0.2)
    for font_name in [
        '/System/Library/Fonts/Supplemental/Georgia.ttf',
        '/System/Library/Fonts/Georgia.ttf',
        '/System/Library/Fonts/Supplemental/Times New Roman.ttf',
        '/System/Library/Fonts/Times.ttc',
    ]:
        if os.path.exists(font_name):
            try:
                font = ImageFont.truetype(font_name, font_size)
                break
            except Exception:
                continue
    if font is None:
        font = ImageFont.load_default()

    # Center the text in the document area
    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    tx = (doc_left + doc_right) / 2 - tw / 2
    ty = (doc_top + doc_bottom) / 2 - th / 2 + int(size * 0.02)
    draw.text((tx, ty), text, fill=text_color, font=font)

    # Subtle line accents below text — muted on cream
    line_color = (180, 176, 168, 255)  # #b4b0a8
    line_y1 = int(ty + th + size * 0.06)
    line_y2 = int(line_y1 + size * 0.03)
    line_left = int(doc_left + size * 0.06)
    line_right1 = int(doc_right - size * 0.06)
    line_right2 = int(doc_right - size * 0.15)
    draw.line([(line_left, line_y1), (line_right1, line_y1)], fill=line_color, width=3)
    draw.line([(line_left, line_y2), (line_right2, line_y2)], fill=line_color, width=3)

    return img

def create_icns(png_path, icns_path):
    """Convert PNG to .icns using macOS iconutil."""
    iconset_dir = icns_path.replace('.icns', '.iconset')
    os.makedirs(iconset_dir, exist_ok=True)

    img = Image.open(png_path)

    sizes = [16, 32, 64, 128, 256, 512, 1024]
    for s in sizes:
        resized = img.resize((s, s), Image.LANCZOS)
        resized.save(os.path.join(iconset_dir, f'icon_{s}x{s}.png'))
        if s <= 512:
            # @2x variant
            double = img.resize((s * 2, s * 2), Image.LANCZOS)
            double.save(os.path.join(iconset_dir, f'icon_{s}x{s}@2x.png'))

    # Rename to match iconutil expectations
    renames = {
        'icon_16x16.png': 'icon_16x16.png',
        'icon_16x16@2x.png': 'icon_16x16@2x.png',
        'icon_32x32.png': 'icon_32x32.png',
        'icon_32x32@2x.png': 'icon_32x32@2x.png',
        'icon_64x64.png': 'icon_32x32@2x.png',  # skip, already covered
        'icon_128x128.png': 'icon_128x128.png',
        'icon_128x128@2x.png': 'icon_128x128@2x.png',
        'icon_256x256.png': 'icon_256x256.png',
        'icon_256x256@2x.png': 'icon_256x256@2x.png',
        'icon_512x512.png': 'icon_512x512.png',
        'icon_512x512@2x.png': 'icon_512x512@2x.png',
        'icon_1024x1024.png': 'icon_512x512@2x.png',  # skip, covered
    }

    # Clean up non-standard sizes
    for f in os.listdir(iconset_dir):
        if f not in ['icon_16x16.png', 'icon_16x16@2x.png',
                     'icon_32x32.png', 'icon_32x32@2x.png',
                     'icon_128x128.png', 'icon_128x128@2x.png',
                     'icon_256x256.png', 'icon_256x256@2x.png',
                     'icon_512x512.png', 'icon_512x512@2x.png']:
            os.remove(os.path.join(iconset_dir, f))

    result = subprocess.run(['iconutil', '-c', 'icns', iconset_dir, '-o', icns_path],
                          capture_output=True, text=True)
    if result.returncode != 0:
        print(f'iconutil error: {result.stderr}')
        return False

    shutil.rmtree(iconset_dir)
    return True

if __name__ == '__main__':
    script_dir = os.path.dirname(os.path.abspath(__file__))
    project_dir = os.path.dirname(script_dir)

    # Generate 1024x1024 PNG
    icon = generate_icon(1024)
    png_path = os.path.join(project_dir, 'icon.png')
    icon.save(png_path, 'PNG')
    print(f'Generated {png_path} ({icon.size[0]}x{icon.size[1]})')

    # Generate .icns
    icns_path = os.path.join(project_dir, 'icon.icns')
    if create_icns(png_path, icns_path):
        print(f'Generated {icns_path}')
    else:
        print('Failed to generate .icns')
