import base64
import io
import math
import secrets

from PIL import Image, ImageDraw, ImageFont


def random_code(length):
    return "".join(secrets.choice("2346789ABCDEFGHJKMNPQRTUVWXYZ") for _ in range(length))


def to_png(answer, binary=False):
    rng = secrets.SystemRandom()
    width, height = 212, 68
    font = ImageFont.load_default(size=43)
    background = "#fff3ee"
    image = Image.new("RGB", (width, height), background)
    draw = ImageDraw.Draw(image)
    for _ in range(7):
        draw.line([(0, rng.randrange(height)), (width, rng.randrange(height))],
                  fill=rng.choice(["#f7bdc5", "#e7b9d7", "#e6c6a4"]), width=2)
    for i, char in enumerate(answer):
        glyph = Image.new("RGBA", (56, 64))
        ImageDraw.Draw(glyph).text((28, 30), char, font=font, anchor="mm",
                                   fill=rng.choice(["#99244a", "#534062", "#195569", "#853626"]))
        glyph = glyph.rotate(rng.randint(-20, 20), Image.Resampling.BICUBIC)
        x = round((i + .5) * width / len(answer)) - 28
        image.paste(glyph, (x, rng.randint(-2, 5)), glyph)
    phase = rng.random() * math.tau
    mesh = []
    for x in range(0, width, 4):
        a, b = (3.2 * math.sin(t / 17 + phase) for t in (x, x+4))
        mesh.append(((x, 0, x+4, height), (x, a, x, height+a, x+4, height+b, x+4, b)))
    image = image.transform(image.size, Image.Transform.MESH, mesh, Image.Resampling.BICUBIC,
                            fillcolor=background)
    draw = ImageDraw.Draw(image)
    for _ in range(160):
        draw.point((rng.randrange(width), rng.randrange(height)), fill="#cd6481")
    buf = io.BytesIO()
    image.save(buf, "PNG")
    if binary:
        return buf.getvalue()
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
