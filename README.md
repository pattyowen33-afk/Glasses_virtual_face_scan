# FrameFinder: glasses virtual face scan

Scan your face, find out which glasses suit your face shape and size, filter by budget across brands, save favorites, and try frames on virtually.

Most virtual try-ons only cover one retailer's own frames. FrameFinder scans your face once, then ranks frames from any brand on two things:

1. **Style fit**: does this frame shape flatter your face shape (oval, round, square, heart, oblong, diamond)?
2. **Size fit**: is the frame about as wide as your face? This is measured in millimetres, so it carries over to any brand's `52-18-145` size markings.

## Features

- **Face scanner**: live camera or photo upload. Uses Google's MediaPipe Face Landmarker, which runs entirely in the browser, so no images are uploaded anywhere.
- **Real measurements**: face width and pupil distance in mm. Scale comes from the iris, which is about 11.7mm across in almost all adults, so you don't need a credit card or ruler.
- **Face shape**: a soft classification with a percentage for each shape. You can override it or enter values yourself.
- **Budget and filters**: max price slider, eyeglasses/sunglasses, material, sort, and an option to hide styles that don't suit you.
- **Virtual try-on**: any frame in the catalog is drawn at true scale on your face, live or on your photo. Step through frames with ‹ › and save a snapshot.
- **Shopping guide**: after a scan, shows the styles that suit you, styles to skip, the exact size numbers to look for on any listing (e.g. `52-18`), and one-tap searches at Google Shopping, Zenni, EyeBuyDirect, Warby Parker and GlassesUSA within your budget.
- **Add frames you find**: paste a product's title and details from any store, and the app fills in style, size, price, colour and link. The frame is then scored against your face and can be tried on. Saved in your browser.
- **Favorites**: saved in your browser (localStorage).
- **Find similar**: opens a shopping search for the same style, size and budget at real stores.

## Run it

The camera needs `https://` or `localhost`, so open it through a local server, not by double-clicking the file:

```bash
npm start            # = python3 -m http.server 8000
```

Then open http://localhost:8000. You need an internet connection the first time, because the face model loads from a CDN.

### Hosted version (phone)

`npm install && npm run build:artifact` packs the app into `dist/` as one self-contained page plus the scanner's files, for hosts that only allow a few CDNs, such as a claude.ai artifact. In that mode the live camera is replaced by **Take a selfie**, which uses the phone's camera app.

Tests (Node 20+):

```bash
npm test
```

## Loading real frames from retailer feeds (optional)

For personal use you don't need this: use the shopping guide and **＋ Add a frame**. Feeds are for turning this into a public site. The app shows built-in sample frames until a `data/catalog.json` exists. To build one, import one or more product feeds:

```bash
node scripts/import-feed.js path/or/url/to/feed.xml
node scripts/import-feed.js second-retailer.csv.gz --merge
```

Then reload the app. The catalog shows real prices, product photos and **View at store** links (your affiliate tracking links, if the feed has them). Run the import again whenever you want fresh prices, and commit `data/catalog.json` when you deploy.

### Where feeds come from

Eyewear retailers share their product catalogs through **affiliate networks**. You sign up as a publisher (free), apply to each retailer's program, and once approved you can download its product feed. You then earn a commission on sales you refer, which is also how this app can make money.

| Network | Where the feed is |
|---|---|
| CJ Affiliate | Links → Product Catalogs / Product Feed (FTP or download) |
| Impact | Content → Catalogs (CSV/XML, or API) |
| Awin | Toolbox → Create-a-Feed (CSV/XML) |
| Rakuten Advertising | Product Feeds / Links → Product Search (FTP) |
| ShareASale | Tools → Datafeed |

Most eyewear brands are on at least one of these. Search each network's advertiser directory for "eyewear", "glasses" or "optical". Only import feeds you're approved to use, and follow each program's rules about how prices and images are shown.

### What the importer handles

- **Formats:** Google Merchant Center XML/TSV (most networks can export this), network XML (e.g. CJ's `<product><buy-url>`), CSV/TSV/pipe files with any common column names, Shopify `products.json`, and `.gz` files. It auto-detects the format, reads local files or URLs, and `--merge` combines feeds.
- **Frame size** is pulled from titles, descriptions and columns: `52-18-145`, `52□18 145`, `52/18/145`, "Lens width: 52 mm", "Frame width 138 mm". Frames without a listed size are kept but marked "Seller doesn't list frame size" and ranked a little lower. Use `--require-size` to drop them.
- **Style** (cat-eye, aviator, round…) is inferred from the title, tags, category, then description. Phrases like "perfect for round faces" are ignored, so they aren't mistaken for the frame's shape. Products with no recognizable style are skipped and reported. Use `--default-style` to keep them.
- **Filtered out:** cases, cloths, cleaners, gift cards, contacts and other accessories, plus out-of-stock items.
- Sale prices show with the original price struck through.

Every run prints what was kept and why things were skipped. Add `--verbose` to list each skipped product. See all options with `node scripts/import-feed.js --help`.

Test fixtures in `test/fixtures/` show each supported format.

## Project layout

| File | What it does |
|---|---|
| `index.html`, `css/styles.css` | UI |
| `js/app.js` | Camera/photo handling, scanning, rendering, UI wiring |
| `js/faceShape.js` | Landmark measurements → mm, face-shape classifier |
| `js/recommend.js` | Style guide per face shape, size fit, filtering and ranking |
| `js/guide.js` | "What to look for" guide: ideal sizes and store searches |
| `js/frames.js` | Draws every frame style in mm (thumbnails and try-on) |
| `js/catalog.js` | Built-in sample catalog + loader for `data/catalog.json` |
| `js/feed/normalize.js` | Turns any feed's product into a frame: style, size, material, colour, price |
| `scripts/import-feed.js` | CLI that imports retailer feeds into `data/catalog.json` |
| `js/storage.js` | Favorites, preferences and profile persistence |

## Status / next steps

- **Get approved for affiliate programs and import real feeds** (see above). Until then, the app runs on sample data.
- **Classifier thresholds need tuning.** The prototype ratios in `faceShape.js` are educated starting values. Collect scans from people with known face shapes and adjust them.
- Try-on uses drawn frames. With real products, overlay transparent front-view PNGs instead, scaled by the frame's real width.
- Possible later additions: accounts to sync favorites across devices, and side-by-side comparison of saved frames.
