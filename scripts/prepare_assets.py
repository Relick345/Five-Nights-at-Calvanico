import math
import os
import shutil
from PIL import Image, ImageDraw, ImageFilter, ImageOps

SRC_DIR = r"C:\Users\Riccardo\.gemini\antigravity\brain\5967a226-ab95-4737-91f6-80f1dbec05e4\.user_uploaded"
OUT_ROOT = r"C:\Users\Riccardo\.gemini\antigravity\scratch\five-nights-at-calvanico\public\assets"
FACES_DIR = os.path.join(OUT_ROOT, "faces")
POSTERS_DIR = os.path.join(OUT_ROOT, "posters")
VIDEOS_DIR = os.path.join(OUT_ROOT, "videos")

for d in (FACES_DIR, POSTERS_DIR, VIDEOS_DIR):
    os.makedirs(d, exist_ok=True)


def make_soft_ellipse_mask(size=(512, 512), rx_frac=0.40, ry_frac=0.45, feather=28):
    w, h = size
    mask = Image.new("L", (w, h), 0)
    draw = ImageDraw.Draw(mask)
    cx, cy = w / 2, h / 2
    rx, ry = w * rx_frac, h * ry_frac
    draw.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=255)
    return mask.filter(ImageFilter.GaussianBlur(radius=feather))


def save_face_rgba(img, out_path, rx_frac=0.39, ry_frac=0.45, feather=24):
    resized = img.convert("RGB").resize((512, 512), Image.Resampling.LANCZOS)
    rgba = resized.convert("RGBA")
    mask = make_soft_ellipse_mask((512, 512), rx_frac=rx_frac, ry_frac=ry_frac, feather=feather)
    rgba.putalpha(mask)
    rgba.save(out_path, "PNG")


def save_card_jpg(img, out_path, size=(384, 384)):
    card = ImageOps.fit(img.convert("RGB"), size, method=Image.Resampling.LANCZOS, centering=(0.5, 0.35))
    card.save(out_path, "JPEG", quality=92)


def prepare_videos():
    shutil.copy2(
        os.path.join(SRC_DIR, "media_1797437044303_86ea3f69.mp4"),
        os.path.join(VIDEOS_DIR, "loading_cinematic.mp4"),
    )
    shutil.copy2(
        os.path.join(SRC_DIR, "media_1797437044303_035ce0c1.mp4"),
        os.path.join(VIDEOS_DIR, "loading_vhs.mp4"),
    )


def prepare_posters():
    gtg = Image.open(os.path.join(SRC_DIR, "media_1797437045299_bf5a5b73.jpg")).convert("RGB")
    gtg.save(os.path.join(POSTERS_DIR, "poster_gtg_full.jpg"), "JPEG", quality=92)
    # Right-half front cover crop
    w, h = gtg.size
    gtg_cover = gtg.crop((530, 0, w, h))
    gtg_cover.save(os.path.join(POSTERS_DIR, "poster_gtg_cover.jpg"), "JPEG", quality=92)

    for src_name, dst_name in [
        ("media_1797437045424_985b4b02.jpg", "poster_fng_dark.jpg"),
        ("media_1797437045434_cd86efa3.jpg", "poster_fng_smile.jpg"),
        ("media_1797437045363_e0bc7b32.jpg", "poster_ziobenni_stage.jpg"),
        ("media_1797437045396_83a29457.jpg", "poster_votozero.jpg"),
    ]:
        im = Image.open(os.path.join(SRC_DIR, src_name)).convert("RGB")
        im.save(os.path.join(POSTERS_DIR, dst_name), "JPEG", quality=92)


def prepare_gaudieri():
    # Source: 563x1024, face sits on right half: forehead ~y=240, eyes ~y=420, nose ~x=505,y=535, mouth ~y=620, chin ~y=705
    src = Image.open(os.path.join(SRC_DIR, "media_1797437045415_c5eaa5da.jpg")).convert("RGB")
    w, h = src.size
    nose_x = 500
    top_y = 225
    crop_h = 500
    half_w = 250
    canvas = Image.new("RGB", (half_w * 2, crop_h))

    src_x0 = max(0, nose_x - half_w)
    src_x1 = min(w, nose_x + half_w)
    avail = src.crop((src_x0, top_y, src_x1, top_y + crop_h))
    canvas.paste(avail, (src_x0 - (nose_x - half_w), 0))

    left_strip = src.crop((nose_x - half_w, top_y, nose_x, top_y + crop_h))
    mirrored_right = ImageOps.mirror(left_strip)

    real_end = half_w + (w - nose_x)
    blend_start = half_w + 28
    c_px = canvas.load()
    m_px = mirrored_right.load()
    for y in range(crop_h):
        for x in range(blend_start, half_w * 2):
            mx = x - half_w
            mr, mg, mb = m_px[mx, y]
            if x >= real_end:
                c_px[x, y] = (mr, mg, mb)
            else:
                t = (x - blend_start) / max(1, (real_end - blend_start))
                t = 0.5 - 0.5 * math.cos(t * math.pi)
                cr, cg, cb = c_px[x, y]
                c_px[x, y] = (
                    int(cr * (1 - t) + mr * t),
                    int(cg * (1 - t) + mg * t),
                    int(cb * (1 - t) + mb * t),
                )

    save_face_rgba(canvas, os.path.join(FACES_DIR, "gaudieri_face.png"), rx_frac=0.38, ry_frac=0.45, feather=24)
    canvas.resize((384, 384), Image.Resampling.LANCZOS).save(os.path.join(FACES_DIR, "gaudieri_card.jpg"), "JPEG", quality=92)


def prepare_votozero():
    src = Image.open(os.path.join(SRC_DIR, "media_1797437045396_83a29457.jpg")).convert("RGB")
    face = src.crop((95, 195, 465, 595))
    save_face_rgba(face, os.path.join(FACES_DIR, "votozero_face.png"), rx_frac=0.39, ry_frac=0.44, feather=24)
    save_card_jpg(src.crop((40, 140, 520, 660)), os.path.join(FACES_DIR, "votozero_card.jpg"))


def prepare_ziobenni():
    src = Image.open(os.path.join(SRC_DIR, "media_1797437045386_ca89f3c6.jpg")).convert("RGB")
    face = src.crop((52, 52, 224, 248))
    save_face_rgba(face, os.path.join(FACES_DIR, "ziobenni_face.png"), rx_frac=0.38, ry_frac=0.44, feather=26)
    save_card_jpg(src.crop((10, 20, 268, 300)), os.path.join(FACES_DIR, "ziobenni_card.jpg"))


def prepare_neko():
    src = Image.open(os.path.join(SRC_DIR, "media_1797437045306_a9dbfc67.jpg")).convert("RGB")
    face = src.crop((225, 245, 799, 819))
    save_face_rgba(face, os.path.join(FACES_DIR, "neko_face.png"), rx_frac=0.38, ry_frac=0.44, feather=24)
    save_card_jpg(src, os.path.join(FACES_DIR, "neko_card.jpg"))


def prepare_diva():
    src_open = Image.open(os.path.join(SRC_DIR, "media_1797437045337_4b501e5d.jpg")).convert("RGB")
    src_closed = Image.open(os.path.join(SRC_DIR, "media_1797437045364_f0db97e5.jpg")).convert("RGB")
    box = (245, 150, 779, 684)
    save_face_rgba(src_open.crop(box), os.path.join(FACES_DIR, "diva_open_face.png"), rx_frac=0.38, ry_frac=0.44, feather=24)
    save_face_rgba(src_closed.crop(box), os.path.join(FACES_DIR, "diva_closed_face.png"), rx_frac=0.38, ry_frac=0.44, feather=24)
    save_card_jpg(src_open, os.path.join(FACES_DIR, "diva_card.jpg"))


if __name__ == "__main__":
    prepare_videos()
    prepare_posters()
    prepare_gaudieri()
    prepare_votozero()
    prepare_ziobenni()
    prepare_neko()
    prepare_diva()
    print("Assets prepared successfully.")
