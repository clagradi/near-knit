# Near Knit

**[Make a swatch](https://clagradi.github.io/near-knit/)** · [Connected run](evidence/flight.json) · [Knitting method](CHART.md) · [CLI](RUN.md)

Five asteroids passed Earth on Christmas Day in the NASA feed we captured. I wanted to know which one would make a good gift for someone learning to knit. And what would happen if I needed a second gift.

Near Knit picks the closest visitor you haven't made, draws a hat on it, then works out a chart you can follow from the bottom up. Pick your width, choose how far to carry the yarn and step through the rows. The design includes the date. Size and distance shape the motif. The sweater is a preview of a **flat two-colour swatch**. You'll still need to check gauge and fit if you want to put it on a garment.

[![A postcard of (2019 YZ3) with its own knitted hat](assets/postcard.png)](https://clagradi.github.io/near-knit/)

## Try it in a minute

1. Keep 25 December, select **Learning** and set the width to 64. Open the chart and compare the direction and catch points on rows 1 and 2.
2. Opt in to local history, then choose **Made this. Find the next.** The first asteroid stays in your history. The agent explains why it passed over it.
3. Choose **Make a gift postcard**. Add a name or two, then download an 1800 × 1200 PNG of your own sweater. The names stay on this page and out of the filename.
4. Save the chart as SVG, download stitch instructions as JSON or print. Clear history to reset.

The web edition runs the actual selection and chart code in your browser. It uses [30 published observations](days.json) from five UTC dates, collected on 26 December 2026. You don't need an account. There are no tracking scripts. History stays on your device if you enable it.

## Where the Sprite comes in

The connected agent runs in a [Fly.io Sprite](https://fly.io/sprites/). It discovers the [NASA NeoWs](https://api.nasa.gov/#NeoWs) connector and requests one day through its gateway. The connector adds the credential. The agent checks the date, body, distances and dimensions, ranks candidates, excludes gifts you've already made, then plans a chart under the requested float limit. It can reuse a saved day or try nearby dates with permission. When support runs out it stops and explains why. Selection and stitch planning are deterministic.

The [Sprite receipt](evidence/flight.json) records **(2019 YZ3)** at **22.8487852319 lunar distances**. After excluding its ID the next selection was **3739257**. The second run reused the first observation set. [Proof tests](tests/proof.test.mjs) reproduce both choices using the separately published feed. NASA's records can be revised. This is craft data, unsuitable for assessing impact risk.

## Local setup

Node.js 22.18 or later. No runtime packages or secrets.

```sh
node serve.mjs
# Open http://127.0.0.1:4608/
```

```sh
node cli.mjs --published --date 2026-12-25 --skill beginner --width 64
npm test
# Browser checks only
npm ci
npx playwright install chromium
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

Built for Fly.io Hack-mas. Code and artwork were developed with Codex. The illustrations are programmatic SVG. Barlow Condensed and Public Sans are bundled under the licenses in `assets/`. The astronomical observations come from NASA/JPL. No NASA endorsement is implied.
