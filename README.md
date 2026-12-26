# Near Knit

**[Make a swatch](https://clagradi.github.io/near-knit/)** · [Watch the 77-second film](https://youtu.be/ozOtyTrEq20) · [Connected run](evidence/flight.json) · [Knitting method](CHART.md) · [CLI](RUN.md)

Five asteroids passed Earth on Christmas Day in the NASA feed we captured. I wanted to know which one would make a good gift for someone learning to knit. And what would happen if I needed a second gift.

Near Knit picks the closest visitor you haven't made, draws a hat on it, then works out a chart you can follow from the bottom up. Pick your width, choose how far to carry the yarn and step through the rows. The design includes the date. Size and distance shape the motif. The sweater is a preview of a **flat two-colour swatch**. You'll still need to check gauge and fit if you want to put it on a garment.

[![A postcard of (2019 YZ3) with its own knitted hat](assets/postcard.png)](https://clagradi.github.io/near-knit/)

## Try it in a minute

1. Open the yellow **flight log**. Compare (2019 YZ3) and (2016 AG9). The first gets five streaks, the second four. Close the log to keep the nearest one.
2. Select Pine, then **Make a gift postcard**. Download the 1800 × 1200 PNG. Scan the stamp or [try this card’s pattern](https://clagradi.github.io/near-knit/#knit=3959221,2026-12-25,64,intermediate,pine). The name is printed only on the card. The link carries the object, date, stitch count, float plan and colours.
3. Choose **Knit along** and enter row 24. Purl five, catch the ivory strand on the side facing you, then advance twice. With **Keep my place** selected, reload and pick up at stitch 11. You can step back across a turn.
4. Save or print the chart. The gauge panel estimates its dimensions from a washed sample. Once finished, enable made history and choose **Made this. Find the next.** Your row bookmark and made history are separate. Remove either whenever you like.

The web edition runs the actual selection and chart code in your browser. It uses [30 published observations](days.json) from five UTC dates, collected on 26 December 2026. You don't need an account. That gives 29 distinct visitors. On 1 January the feed lists [613397 (2006 FE)](https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=613397) twice with different IDs. We group matching provisional designations on the same day when distances agree within 0.001 lunar distances, preferring the numbered record. Either ID in your history prevents a duplicate. The raw observations remain unchanged.

Every selection and row calculation happens locally. There are no tracking scripts. Only an explicit opt-in writes a bookmark or made list to this browser. A shared card opens the sender’s chosen pattern even if the recipient already made it. No one else’s progress travels with it.

## Where the Sprite comes in

The connected agent runs in a [Fly.io Sprite](https://fly.io/sprites/). It discovers the [NASA NeoWs](https://api.nasa.gov/#NeoWs) connector and requests one day through its gateway. The connector adds the credential. The agent checks the date, body, distances and dimensions, ranks candidates, excludes gifts you've already made, then plans a chart under the requested float limit. It can reuse a saved day or try nearby dates with permission. When support runs out it stops and explains why. Selection and stitch planning are deterministic.

The [Sprite receipt](evidence/flight.json) records **(2019 YZ3)** at **22.8487852319 lunar distances**. After excluding its ID the next selection was **3739257**. The second run reused the first observation set. The archived run used the first edition of the chart. The [method](CHART.md) explains the revised distance bands. The proof test also reproduces the old stitch count and catch plan length. [Proof tests](tests/proof.test.mjs) reproduce both choices using the separately published feed. NASA's records can be revised. This is craft data, unsuitable for assessing impact risk.

## Local setup

Node.js 22.18 or later. No install or secrets needed for the workshop. The browser test suite uses the development dependencies.

```sh
node serve.mjs
# Open http://127.0.0.1:4608/
```

```sh
node cli.mjs --published --date 2026-12-25 --skill beginner --width 64
npm test
# Browser checks only
npm ci
npx playwright install chromium webkit
npm run test:web
```

## Reproduce the connected run

Use an existing Sprite with Node installed and permission to access the [custom API connector](https://docs.fly.io/sprites/api/connectors/create-a-custom-api-connector/). Set the API base to `https://api.nasa.gov`, query parameter `api_key`, and allow only `/neo/rest/v1/feed` for the Sprite name prefix. Set the credential in the connector. Never pass it to the agent. Our contest run used NASA's rate-limited public demo credential. Use your own Sprite and check your account's usage limits.

```sh
flyctl sprites exec -o personal -s near-knit --no-port-forward \
  --file agent.mjs:/tmp/agent.mjs --file nasa.mjs:/tmp/nasa.mjs \
  --file pattern.mjs:/tmp/pattern.mjs --file check-flight.mjs:/tmp/check-flight.mjs \
  -- node /tmp/check-flight.mjs 2026-12-25
```

`capture.mjs` collects the five date buckets for a new snapshot. The CLI flags for caching, opting in to history and handling failures are in [RUN.md](RUN.md).

Built for Fly.io Hack-mas. Code and artwork were developed with Codex. The illustrations are programmatic SVG. Barlow Condensed and Public Sans are bundled under the licenses in `assets/`. The local QR encoder is Kazuhiko Arase’s [qrcode-generator 2.0.4](https://www.npmjs.com/package/qrcode-generator/v/2.0.4), under the [MIT license](assets/qrcode-generator.LICENSE.txt). The astronomical observations come from NASA/JPL. No NASA endorsement is implied.
