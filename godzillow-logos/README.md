# GodZillow logo options

Five original logo directions for GodZillow, the made-up home-listing marketplace used in the classroom demo. Every option shows a friendly cartoon kaiju hugging a house that is several stories tall. All files are hand-written SVG with no raster images, fonts or network resources. Each SVG has `role="img"`, `<title>` and `<desc>`. See `contact-sheet.html` / `contact-sheet.png` for all five options, and `final-preview.html` / `final-preview.png` for the chosen one.

## Final (chosen): variation 1, recolored to the reference UI palette

| File | Use |
| :--- | :--- |
| `logo-1-final.svg` | Primary lockup, designed for the dark app background #1c1c1a |
| `logo-1-final-light.svg` | Lockup for a light background (#ece7de) |
| `mark-1-final.svg` | Mark only, dark background (favicon, avatar; legible at 32 px) |
| `mark-1-final-light.svg` | Mark only, light background |

### Final palette

Only the six reference colors plus tints or shades of them. No blues, no greens.

| Role | Dark version (on #1c1c1a) | Light version (on #ece7de) |
| :--- | :--- | :--- |
| Background (not in the file, transparent) | #1c1c1a | #ece7de |
| Outlines and face details | #1c1c1a (merges with the page, so the fills carry the shapes) | #1c1c1a |
| Kaiju body, windows, heart | #df8340 orange | #df8340 orange |
| Kaiju feet, arm crease (orange shade) | #b4652e | #b4652e |
| Belly (orange 50/50 with cream) | #e6b58f | #e6b58f |
| Blush (orange 70/30 with cream) | #eba270 | #eba270 |
| Back plates | #ece7de cream | #a49d91 warm grey |
| House walls | #ece7de cream | #f7f4ef cream tint |
| Roof | #a49d91 warm grey | #5d5b58 mid grey |
| Chimney | #5d5b58 mid grey | #272523 raised surface |
| Door | #5d5b58 mid grey | #5d5b58 mid grey |
| Eye white | #f7f4ef cream tint | #f7f4ef cream tint |
| Wordmark "God" | #ece7de cream | #272523, no outline |
| Wordmark "Zillow" | #df8340 orange | #df8340 orange with a #1c1c1a outline |

## The five concepts

1. **Flat mascot** (`logo-1-flat-mascot.svg`, `mark-1.svg`) - the kaiju is seen side-on and hugs the house with one arm across its front, while its far hand wraps the back corner. Thick charcoal outlines, a heart-shaped puff from the chimney, wordmark below. Palette: green #5e9e45, shade #457a33, belly #e7e2a6, terracotta #c4644c / #9e4a37, cream #f6ead0, yellow #f3bd3c, charcoal #2b2a27, blush #f08a76.
2. **Badge / emblem** (`logo-2-badge.svg`, `mark-2.svg`) - the kaiju peeks over the roof and hugs the house from behind with both arms. The scene sits in a round terracotta sticker with "MONSTROUSLY GOOD HOMES" curving around the top and a green "GODZILLOW" ribbon. Palette: ring #b9573f, cream #f5ead2 / #f8efdc, green #6aa543 / #3f6f2a, ribbon #3a5f27 / #27411b, yellow #f0b840, roof #8f3f2e, ink #2d2a26.
3. **Minimal geometric** (`logo-3-geometric.svg`, `mark-3.svg`) - circles, triangles and rounded rectangles in a symmetrical hug, separated by mask gaps. Horizontal lockup with the line "HOMES WITH A BIG HUG". Palette: green #4f9a4a, terracotta #d0674d, roof #a64c38, cream #f6ecd6, yellow #f2b33d, ink #2b2a27.
4. **Line-art monoline** (`logo-4-line-art.svg`, `mark-4.svg`, plus one-color `logo-4-line-art-mono.svg`, `mark-4-mono.svg`) - drawn with a single stroke weight, outline only. Overlapping lines are hidden with SVG masks, so the gaps are true and do not depend on the background color. Palette: green #5d9a44, terracotta #c4644c; the one-color version uses #7a7f72.
5. **Retro sticker** (`logo-5-retro-sticker.svg`, `mark-5.svg`) - a grinning kaiju with a spiky tail holds a small tilted house against a sunburst. The die-cut sticker has an arched wordmark with a drop shadow. Palette: olive #7f9b38 / #5b7425, mustard #e9a73a, orange #d6603d, cream #f8e7c4, brown #3b2618, pink #ef8f7a, sun #f3c766.

Variations 2 to 5 were left as first drafts once variation 1 was chosen. Known rough edges: in variation 5 the top of the sticker border is clipped by the viewBox and the tagline tab is not aligned; in variation 4 the hands read slightly as "C" shapes.

## Text to paths

Every wordmark is converted to outlines with fontTools, so it renders the same everywhere and no font is loaded. Kerning is not applied; tracking was adjusted by hand. Fonts: DejaVu Sans Bold (1 and final), TeX Gyre Heros Condensed Bold (2), TeX Gyre Adventor Bold (3), TeX Gyre Pagella Bold/Regular (4), and TeX Gyre Bonum Bold (5). DejaVu fonts are under the Bitstream Vera license and TeX Gyre fonts under the GUST Font License; both allow outlines to be embedded.

## How the options avoid looking like existing brands

- **Not Zillow:** no blue or teal anywhere. No mark is a house with a letter Z, and no option uses a map pin or location-marker shape. Every wordmark is mixed case with a capital G and Z, two colors or a serif face, and never set as a single lowercase geometric word.
- **Not Toho's Godzilla:** the monster is a round, big-eyed, blushing cartoon. Its back plates are round gumdrop bumps (1, 2, 4) or simple triangles (3, 5), never the film's jagged maple-leaf dorsal fins. There is no atomic breath, no upright menacing silhouette, and nothing gets destroyed: in every option the kaiju is hugging the house.

## Recommendation

Variation 1, which the owner has now chosen. It has the most character and reads at once as a monster hugging a house. In the final palette, the orange body against the cream house still reads clearly at 32 px on both backgrounds. Variation 3 is the runner-up if a cleaner icon is ever needed for very small sizes.
