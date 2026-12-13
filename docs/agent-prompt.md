# Use Tonal Foundry with an AI agent

Give this prompt to an AI agent, fill in your brand colors, and the agent
generates your palette through the public API at
`POST https://tonal.frankstall.one/api/v1/palettes`. No API key or account is
required.

```text
Generate a color palette for me with Tonal Foundry's public API.

My brand colors:
- Palette name: [e.g. Coast]
- Scale 1: name [ocean], anchor [#2563eb], supporting [#67e8f9]
- Scale 2: name [coral], anchor [#f06449]
(Add or remove scales to match my brand. One scale per independent color.)

Send a POST request to https://tonal.frankstall.one/api/v1/palettes with
Content-Type: application/json and a body like:

{
  "name": "Coast",
  "scales": [
    { "name": "ocean", "anchor": "#2563eb", "supporting": ["#67e8f9"] },
    { "name": "coral", "anchor": "#f06449" }
  ]
}

Rules:
- No API key or account is needed.
- Each scale needs a unique name and one anchor color. The optional
  "supporting" array holds up to 4 extra colors that guide the same scale.
- Colors can be hex (#36f or #3366ff), OKLCH, or Display P3.
- The API accepts up to 5 scales and 5 keys per scale. If I gave you more,
  split the work into multiple requests.
- Check the HTTP status before parsing the body. On 422, read the error's
  "field" and "message", fix that input, and retry once. On 429, wait a
  minute before retrying.

The response contains "name", "scales", and "previewUrl". Each scale has 23
swatches ordered from light (weight "000") to dark (weight "999"), each with
"weight", "hex", and "oklch". Keep weights as strings. The swatch for each of
my colors carries a "key" field ("anchor" or "supporting").

Give me back:
1. A table for each scale: weight, hex, and OKLCH for all 23 swatches, with
   my anchor and supporting colors marked.
2. The same scales as CSS custom properties named --<scale>-<weight>
   (for example --ocean-550: #2563eb;).
3. The previewUrl, so I can review the palette, check contrast, and export
   design tokens in Tonal Foundry.
```
