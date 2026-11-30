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
- **Favorites**: saved in your browser (localStorage).
- **Find similar**: opens a shopping search for the same style, size and budget at real stores.

## Run it

The camera needs `https://` or `localhost`, so open it through a local server, not by double-clicking the file:

```bash
npm start            # = python3 -m http.server 8000
```

Then open http://localhost:8000. You need an internet connection the first time, because the face model loads from a CDN.

Tests (Node 20+):

```bash
npm test
```

## Project layout

| File | What it does |
|---|---|
| `index.html`, `css/styles.css` | UI |
| `js/app.js` | Camera/photo handling, scanning, rendering, UI wiring |
| `js/faceShape.js` | Landmark measurements → mm, face-shape classifier |
| `js/recommend.js` | Style guide per face shape, size fit, filtering and ranking |
| `js/frames.js` | Draws every frame style in mm (thumbnails and try-on) |
| `js/catalog.js` | Frame catalog (**sample data**) |
| `js/storage.js` | Favorites, preferences and profile persistence |

## Status / next steps

- **The catalog is placeholder data.** The next big step is real inventory. Retailer affiliate feeds (CJ, Rakuten, Impact, etc.) usually include price, image, and often lens/bridge/temple sizes.
- **Classifier thresholds need tuning.** The prototype ratios in `faceShape.js` are educated starting values. Collect scans from people with known face shapes and adjust them.
- Try-on uses drawn frames. With real products, overlay transparent front-view PNGs instead, scaled by the frame's real width.
- Possible later additions: accounts to sync favorites across devices, and side-by-side comparison of saved frames.
