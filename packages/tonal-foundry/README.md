# Tonal Foundry

Turn brand colors into 23-swatch color scales. Generate a palette in your
application or send the same input to the public HTTP API. Both return the
same hex and OKLCH values and a link to review the palette in
[Tonal Foundry](https://tonal.frankstall.one).

## Generate locally

Install the package with Node.js 20 or newer.

```sh
npm install tonal-foundry
```

```js
import { generatePalette } from 'tonal-foundry'

const palette = generatePalette({
  name: 'Coast',
  scales: [
    { name: 'ocean', anchor: '#2563eb', supporting: ['#67e8f9'] },
    { name: 'coral', anchor: '#f06449' },
  ],
})

const ocean = palette.scales[0]
console.log(ocean.swatches.find((swatch) => swatch.key === 'anchor'))
console.log(palette.previewUrl)
```

The function runs synchronously and makes no network requests. It also works
with CommonJS and browser bundlers. TypeScript users can import the types
`PaletteInput`, `ScaleInput`, `GeneratedPalette`, and `GeneratedSwatch`.

## Call the public API

Send JSON to `POST https://tonal.frankstall.one/api/v1/palettes`. No API key
or account is required. Browser clients can call it across origins.

```sh
curl -sS https://tonal.frankstall.one/api/v1/palettes \
  -H 'Content-Type: application/json' \
  -d '{
    "name": "Coast",
    "scales": [
      {"name": "ocean", "anchor": "#2563eb", "supporting": ["#67e8f9"]},
      {"name": "coral", "anchor": "#f06449"}
    ]
  }'
```

The hosted service accepts up to **five scales**, **five keys per scale**
(one anchor and four supporting keys), and **8,192 bytes** per request.
Allow up to ten requests per minute per IP. Use the package for larger
palettes, batch processing, offline work, and live color pickers.

## Choose keys

Supply a nonempty `scales` array. Each scale needs a unique `name` and an
`anchor`. Add an optional `supporting` array to guide the same scale through
other colors. Give independent colors their own scales. The palette name
defaults to `Shared Palette`. Names must be 1–64 characters after trimming.

Use opaque colors in one of these formats, up to 96 characters per key.

| Format     | Example                       | Range                                                |
| ---------- | ----------------------------- | ---------------------------------------------------- |
| Hex        | `#36f` or `#3366ff`           | Three or six hex digits                              |
| OKLCH      | `oklch(52.95% 0.1609 244.63)` | Lightness 0–1, chroma 0–0.4, hue −360 to 360 degrees |
| Display P3 | `color(display-p3 1 0.4 0)`   | Each channel 0–1                                     |

Use spaces between channels. Lightness, chroma, and P3 channels also accept
percentages. An achromatic OKLCH key can use `none` for hue.

## Read the result

The result contains `name`, `scales` in input order, and `previewUrl`. Each
scale has a `name` and 23 `swatches` ordered from light (`000`) to dark (`999`).
Keep weights as strings. Combine the scale name and weight for a primitive
like `ocean-550`.

The Coast example places the ocean anchor at this weight.

```json
{
  "weight": "550",
  "hex": "#2563eb",
  "oklch": "oklch(54.615% 0.21521 262.88)",
  "key": "anchor"
}
```

The engine places keys by CIE L* lightness, interpolates in OKLCH, and maps
out-of-gamut colors into sRGB. The hex and OKLCH strings describe the
resulting swatch. Wide-gamut keys can change during mapping. Only supplied
keys have a `key` field, either `anchor` or `supporting`. If two keys would
occupy one weight, choose colors with different lightness or separate them
into two scales.

Open `previewUrl` to check contrast, edit a copy, or export design tokens.
The URL contains the names and colors. Anyone with the URL can read them.
Very large local palettes may exceed browser URL limits. The HTTP service
does not save palettes. Keep sensitive colors local and avoid opening or
sharing their preview links.

## Handle errors

The local function throws `PaletteInputError` with `field` and `message`.
The API returns HTTP 200 on success. For example, an invalid anchor produces
HTTP 422 with this body.

```json
{
  "error": {
    "field": "scales[0].anchor",
    "message": "Use an opaque hex, OKLCH or Display P3 color within range."
  }
}
```

| HTTP status | Action                                            |
| ----------- | ------------------------------------------------- |
| 400         | Send valid UTF-8 JSON.                            |
| 413         | Reduce the request size.                          |
| 415         | Set `Content-Type` to `application/json`.         |
| 422         | Correct the indicated field or split the palette. |
| 429         | Wait a minute before retrying.                    |
| 503         | Use local generation or try again later.          |

Check the status before parsing the body. The hosting platform can return
plain text or HTML when it limits a request.

## License

The `tonal-foundry` npm package is available under the MIT license.
