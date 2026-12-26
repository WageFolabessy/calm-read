# Calm Read

Calm Read is a Manifest V3 Microsoft Edge extension that replaces pure white (`#FFFFFF`) and pure black (`#000000`) website backgrounds with soft reading palettes.

The color palettes are tuned for matte (anti-glare) 100% sRGB IPS laptop panels such as the Acer Swift Go 14. On an IPS panel, pure black saves no power and makes gray backlight bleed (*IPS glow*) stand out in dim rooms, while pure white at high brightness hits a 21:1 contrast ratio that fatigues the eyes quickly.

## How it works

The extension uses a per-site allowlist. Calm Read leaves every website untouched until you enable it from the popup menu.

- No white flash during page navigation: enabled sites are registered with `chrome.scripting.registerContentScripts`, so theme CSS applies before the browser renders the DOM.
- Live updates without reloading: changing the palette, pausing globally, or removing a site updates all matching open tabs right away.
- Safe for media: images, photos, video, `<canvas>` elements, and SVG graphics are never inverted with `filter: invert()`.

## Four reading palettes

Every text, card, accent, and border combination is checked against WCAG 2.2 contrast formulas:

1. Warm Paper (Day, 12.8:1): book-cream background (`#F3ECE0`), warm charcoal ink (`#2B2620`), and pine green accent (`#1F5E5B`).
2. Cool Mist (Day, 12.4:1): light blue-gray background (`#EAEEF3`), dark slate text (`#222A36`), and ocean blue accent (`#1E568A`). Holds up in bright offices without looking washed out on matte coatings.
3. Dim Moss (Night, 10.9:1): moss-tinted charcoal background (`#1F2623`) and warm parchment text (`#DDD8CA`). Remains comfortable when Windows 11 Night Light is active.
4. Night Slate (Night, 11.8:1): dark blue-gray background (`#1D222D`), cool gray text (`#D8DEE9`), and muted blue accent (`#82B1E3`).

You can pick a fixed palette or turn on **Follow system Light/Dark mode** to switch between your chosen day and night presets automatically with the OS theme schedule.

## Soft vs strict mode

- Soft: styles the main background, common cards, body text, links, tables, and form inputs while leaving custom buttons, colored badges, and page accents intact. Recommended for daily browsing.
- Strict: also overrides `<div>` wrappers and utility classes that force pure white or pure black backgrounds, while keeping card surfaces distinct from the base background and preserving code colors inside `<pre>`.

## Installation in Microsoft Edge

1. Open `edge://extensions` in Microsoft Edge.
2. Enable **Developer mode** in the left sidebar.
3. Click **Load unpacked** and select this repository's root folder.
4. Open a supported `http://` or `https://` website, click the Calm Read toolbar icon, and select **Enable on this site**.

## Adding per-site CSS overrides

If a specific component needs a manual adjustment, edit `themes/custom-sites.css`. That file loads last. Wrap your selectors with the runtime guard below so overrides turn off automatically when the extension is paused:

```css
html:where(:not([data-calm-read-runtime]), [data-calm-read-runtime="on"]) .custom-component-class {
  background-color: var(--calm-read-bg-surface) !important;
  color: var(--calm-read-text-primary) !important;
  border-color: var(--calm-read-border) !important;
}
```
