# Karakter: design references (Phase 37)

The design team's character renders, one folder per province, plus the art-style PDF. They are **references only**:
the 3D village character is built procedurally in code (`lib/character/`, `lib/jelajah/three/character/`), and the
images are never shipped, traced or used as textures. The "2D" images are the flat versions for the mini games (a later
phase). The profile/character page design is in `../profil-karakter/contoh-tampilan-dashboard-profile.pdf`.

| folder | files |
|---|---|
| `aceh/`, `sumatera-selatan/`, `jawa-tengah/`, `sulawesi-selatan/` | `laki-laki-3d.jpg`, `perempuan-3d.jpg` (the 3D look to follow), `laki-laki-2d.jpg`, `perempuan-2d.jpg` (flat, mini games later) |
| `rekomendasi-konsep-art-style-karakter.pdf` | 4 pages: title; "Art Style" (3D low poly for exploration, flat vector solid colour without outline for the mini games, "masih contoh"); the reason (a clean, fresh art-toy look with a confident expression, chosen to avoid a generic "AI-looking" 3D style); a comparison with a generic smiling 3D boy |

Kepulauan Riau has no design yet: its outfit in code is a **provisional** neutral everyday outfit (plain shirt and a
sarong in the site palette, `provisional: true` in the data).

## What every render shares (read from the images)

Chibi art-toy proportions: the head is about 40 % of the height (without headwear), wider than the shoulders; small
body, short limbs, small rounded hands with a thumb, the arms in a T-pose. Smooth matte vinyl surfaces (no facets, no
outlines). Face: thick black eyebrows angled down towards the nose, half-closed eyes (a heavy upper lid line, white
lower half with a large black iris looking to the side), a small triangular nose, a small sideways smirk, large rosy
cheeks; the female characters add eyelashes at the outer corners. Short black hair with a few thick pointed locks
(male), black hair with a bob, bun or sanggul (female, Aceh in a hijab). Slip-on slippers (black or brown) or sandals.
The skin in all renders is one light-medium warm tone (the user chooses one of five tones in the app).

## Each render (my reading, checked against the owner's)

| province | Laki-laki 3D | Perempuan 3D |
|---|---|---|
| Aceh | **Meukeutop**: a tall rounded crown woven in red, green and yellow stripes and checks, studded with round gold/pearl ornaments, a small gold crest on top, wrapped at the bottom by a wide black band with gold scrolls and a large round gold medallion with pearls at the front. Black knee-length top (stand collar, a column of gold buttons, two gold embroidered borders down the front, gold diamond motifs, gold cuffs), a short gold songket waist cloth over the hips, wide black trousers to the ankle, black slippers. | **Gold crown** of pointed leaf shapes (a fan) with gold tassel dangles at both temples and a row of small dangles along its band, over a **light gold hijab** that covers the hair and wraps the neck. Maroon long-sleeved top, open at the front with gold embroidered borders and cuffs, layered gold necklaces (crescents), a **gold songket skirt** with diamond motifs to below the knee over **maroon trousers** with gold hems, maroon sandals. |
| Sumatera Selatan | **Tanjak**: a tall pointed head cloth, red with a gold diamond grid and a gold band. A long red coat open at the front with gold trim, a red inner top with stand collar, a three-strand gold necklace, a gold belt buckle, a red/black/gold songket panel in front, red trousers with gold hems, black slippers. | **Aesan gede**: a gold crown plate with flower ornaments and a fan of gold flowers on stalks, black bob hair. A gold-yellow top (songket texture) with a red and gold collar cape, layered gold necklaces, a gold belt with an oval buckle, gold bangles, a **red and gold songket skirt** in horizontal zigzag bands to mid-calf, black slippers. |
| Jawa Tengah | **Blangkon/iket**: brown batik head cloth with a knot at the back and a pointed tip, spiky black hair. Black **beskap** (stand collar, gold piping and buttons), a brown belt with a gold buckle, a **keris** with a gold sheath at the belt, a **brown batik jarik** (parang: white S-shapes on brown) to the calf, black slippers. | Hair in a **sanggul** (a bun at the back) with gold ornaments standing on top and **jasmine strands** hanging beside the face. Black **kebaya** with gold trim, a gold pendant, a **gold belt** (slepe) at the waist, long sleeves with wide hanging drapes, **brown batik jarik** (parang), black slippers. (The owner reads a sash: in the 3D render the waist piece is a gold belt; the hanging drapes are the kebaya's sleeves.) |
| Sulawesi Selatan | Black **songkok** (a flat-topped cap) with two gold bands, a black jacket (stand collar with gold embroidery, gold buttons, gold cuff bands), a black and gold striped sash at the waist, a **lipa' sabbe** checked sarong in magenta-pink and green with thin gold lines to the knee, black trousers, brown slippers. (The owner reads red-green: the check is a strong magenta-pink.) | **Gold leaf tiara** (a gold band with a fan of leaf shapes), black hair, gold dangling earrings. A **turquoise baju bodo** (loose, long sleeves) with a vertical cluster of nine **gold discs** at the front, a magenta-pink and green **checked sarong** to mid-calf, brown sandals. |

The 2D versions show the same costumes flat (no shading, no outline); the Jawa Tengah 2D boy also stands in the
art-style PDF. They match the 3D renders except: the 2D Sumatera Selatan girl has small gold stud earrings; the 2D
Jawa Tengah girl's sleeve drapes hang on one side only.

## The character page design (profile PDF, 7 pages)

Page 1 title; page 2 the Jelajah map with "Profil" in the navbar; pages 3 to 6 the character page: two round avatars
"Laki-laki" / "Perempuan" top left (the selected one in colour on a terracotta disc, the other greyscale; both show the
head and shoulders in a plain white T-shirt, no costume), the "Warna Kulit" card top right (five round swatches on a
white rounded card with a soft shadow), the character in the centre on a soft radial cream glow with a soft oval
shadow under its feet, terracotta triangle arrows left and right of it, and the province name below in large capitals
in the logotype font ("JAWA TENGAH", "SUMATERA SELATAN") in a muted brown (not terracotta). Page 7: the five skin tones
#FFDDC8, #FFBD95, #EFAA80, #D18E66, #8B6046.
