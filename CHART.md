# Near Knit: a visitor in a woolly hat

This is an original two-colour stranded knitting **flat swatch**, inspired by one NASA close-approach record. It is a chart and working plan, not a sweater pattern or a garment-sizing calculation. The whimsical artwork does not encode a scientific image of the asteroid: NASA's estimated diameter and approach distance become deliberately stylized design parameters.

## Public interface

```js
import { createPattern } from './pattern.mjs';
const pattern = createPattern(selected, { width: 64, skill: 'intermediate' });
```

`selected` is the acquisition agent's normalized record: `{id, name, date, lunarDistance, diameterMeters: {min, max}}`. Date is an actual ISO `YYYY-MM-DD`; diameter bounds must be positive, ordered metres; lunar distance must be a nonnegative finite number. Invalid data fails explicitly. Nothing here contacts NASA, invents missing measurements, or claims to discover an astronomical event.

`width` is an integer from **40 to 120 stitches**. Forty stitches accommodates the 39-stitch date line. Every cell stays exactly one stitch by one chart row. The design has 55–62 rows depending on its asteroid size. Height is not a physical measurement: knit stitches generally are not square, so the swatch's proportions depend on actual blocked gauge.

The result contains:

- `matrix[y][x]`: a rectangular, render-independent array containing only `0` and `1`, top to bottom and left to right as seen from the right side. Use this for SVG, Canvas, a printed chart, or a terminal preview.
- `palette`: suggested midnight-blue ground and cream contrast colours with tokens, names, and hex values. Substitute two strongly contrasting yarns of compatible weight.
- `rows`: working order, bottom to top. Each row gives its chart index, knit/purl action, viewing side, working direction, stitch sequence in working order, horizontal floats, and catches.
- `catchPlan`: flattened catches with row number, `afterStitch`, `chartX`, and `carriedColor`. These are wrong-side yarn operations, **not additional coloured cells**.
- `mapping`: seed, diameter mean, asteroid radius, distance, wake count/length, crater offsets, date, and chosen float limit. These make the result inspectable and reproducible.
- `warnings`, `instructions`, and a small `approach` attribution reference. Source and acquisition receipts remain the acquisition agent's responsibility.

## Data becomes stitches

| Source or choice | Visible consequence | Rule |
| --- | --- | --- |
| Mean estimated diameter in metres | Larger central asteroid | `round(clamp(7 + 2 × log10(meanDiameter), 8, min(15, (width − 18) / 2)))` radius stitches |
| Lunar approach distance | Two to five flying wake streaks | `clamp(5 − floor(distance / 40), 2, 5)`. Bands start at 0, 40, 80 and 120 lunar distances. |
| Object ID and selected date | Stable rough outline and crater positions | FNV-style 32-bit hash followed by a fixed integer pseudo-random sequence |
| Selected date | Readable lower date band | Original 3×5 block numerals, full `YYYY-MM-DD` |
| Width | Motif size cap, wake length, ornament count | Narrow charts retain tiny stars; charts from 56 stitches gain large paired snowflakes; from 72 gain paired diamonds |
| Skill | Catch spacing and amount of yarn-management work | Maximum planned horizontal segment: beginner 3, intermediate 5, advanced 7 stitches |

Data variation is intentionally bounded to protect legibility; different measurements can round to the same radius or wake count. Different IDs also can share crater positions, although their seeds differ. This is a deterministic motif generator, not a unique identifier or a scaled orbit model.

Edition 1 used `clamp(5 − floor(log2(distance + 1)), 2, 5)`. All 30 winter records landed on two streaks. Edition 2 uses the four bands above and moves the streaks up four rows to keep the lower border clear. Use `createPattern(record, {width, skill, edition: 1})` to reproduce the original Sprite receipt. The colourwork planner and the right-side orientation are the same in both editions.

The composition puts a cratered, smiling asteroid at the centre, with a tilted Santa hat and a leftward trail. Paired snowflakes/stars and little fir trees provide the holiday framing. The hat and asteroid use negative sky-colour details, so the entire image stays within **two yarn colours**. The first compact terminal preview exposed an overly broad crown; the final crown tapers to a two-stitch tip before widening into its brim.

## Knitting and floats

Cast on the chart width in the ground colour. A separate garter border is optional and requires additional stitches and rows. Work stockinette flat, beginning with chart row 1 at the bottom right. Odd rows are right-side knit rows read right to left; even rows are wrong-side purl rows read left to right. The date appears correctly from the right side because the chart is always presented from that side.

On a row using both colours, each uninterrupted run of one token is treated as a float of the other colour, including edge runs. Runs exceeding the chosen limit receive catches so every planned segment meets the limit. Alternate rows offset the first catch by one stitch where possible; this reduces alignment but does not guarantee invisible catches. `afterStitch` counts stitches already worked in that row. `chartX` is the zero-based chart column of that last worked stitch. Catch the carried yarn on the wrong side of the fabric after that stitch. This side faces away on knit rows and towards you on purl rows. Keep the next visible stitch colour unchanged. Some knitters prefer a different catching technique on purl rows; practise both sides before knitting the full chart.

On a single-colour row the unused yarn is not carried horizontally, so the row has no horizontal float catches. Any unused yarn carried up the side must be secured loosely at row transitions; cut and rejoin it when needed rather than leaving long vertical floats. Ends, edge tension, and joining technique remain the knitter's responsibility.

**“Beginner” is a planning preference, not a safety or suitability certification.** A shorter catch interval means more catching operations; it does not make stranded purling easier. Floats can catch fingers or snag even with the plan. Spread stitches on the needle, keep the carried yarn loose, inspect catch show-through, and wash/block a sample. No garment fit, yarn quantity, finished dimensions, or guaranteed tension is promised.

## Counting and shape

Follow the yarn breaks each row at colour changes, planned catches and ten-stitch counting marks. Only a catch calls for the carried strand. Markers count from the working edge. The miniature always shows the front. The bookmark holds a row and group for one object, date, width and float plan. The colours can change without disturbing the count.

The gauge drawing converts a washed sample to chart dimensions. For a count over 10 cm, multiply the number of chart stitches by 10 and divide by stitches in the sample. Repeat with row counts for height. This excludes cast-on, bind-off and any border. The ordinary technical chart keeps square cells.

## Focused verification

Run `node --test tests/pattern.test.mjs`. The tests cover all 81 supported widths at all three skill settings, reproducibility, JSON serialization, exactly two matrix tokens, row reading directions, data-driven motif changes, invalid inputs, and catch spacing/colour consistency. A compact chart is printed for visual inspection. Tests validate the generated plan; they do not replace knitting and blocking a physical swatch.
