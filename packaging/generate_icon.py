from pathlib import Path

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parent.parent
SIZES = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
CANVAS_SIZE = 1024
GREEN = "#167d65"
WHITE = "#ffffff"


def bezier_points(start, control1, control2, end, steps=48):
    points = []
    for step in range(steps + 1):
        t = step / steps
        inverse = 1 - t
        points.append((
            round(inverse**3 * start[0] + 3 * inverse**2 * t * control1[0]
                  + 3 * inverse * t**2 * control2[0] + t**3 * end[0]),
            round(inverse**3 * start[1] + 3 * inverse**2 * t * control1[1]
                  + 3 * inverse * t**2 * control2[1] + t**3 * end[1])
        ))
    return points


def create_icon():
    image = Image.new("RGBA", (CANVAS_SIZE, CANVAS_SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle(
        (0, 0, CANVAS_SIZE - 1, CANVAS_SIZE - 1),
        radius=360,
        fill=GREEN
    )

    segments = [
        ((512, 214), (394, 214), (320, 300), (320, 421)),
        ((320, 421), (320, 554), (512, 800), (512, 800)),
        ((512, 800), (512, 800), (704, 554), (704, 421)),
        ((704, 421), (704, 300), (630, 214), (512, 214))
    ]
    pin = []
    for segment in segments:
        points = bezier_points(*segment)
        pin.extend(points if not pin else points[1:])
    draw.line(pin, fill=WHITE, width=64, joint="curve")
    draw.ellipse((454, 363, 570, 479), fill=WHITE)
    return image.resize((256, 256), Image.Resampling.LANCZOS)


def main():
    image = create_icon()
    image.save(ROOT / "packaging" / "locationlab.ico", format="ICO", sizes=SIZES)
    image.save(ROOT / "ui" / "favicon.ico", format="ICO", sizes=SIZES)


if __name__ == "__main__":
    main()
