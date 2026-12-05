# Compare three free map tile providers for the store locator
Kind: research
Estimate: Light
Model: sonnet
After: nothing
Repos: nothing

## Goal
Pick the map tiles for the store locator page, so the website hand-off can use them without anyone deciding again. The project has no budget, so the tiles must be free for about 5,000 map views a month.

## Context
- The store locator shows 40 stores in Ontario on one interactive map. The store list is in `data/stores.csv` in this repo.
- The site is static HTML and JavaScript with Leaflet 1.9. No server, no build step.
- The owner said: "No sign-up that needs a credit card. Attribution in the corner is fine."
- Already ruled out: Google Maps (needs billing), Mapbox (needs a card on file).

## Deliverable
`handoffs/000-example/report.md`: a table of three providers (name, free limit per month, sign-up needed, attribution rule, terms link), then one recommendation in two or three sentences, then a ten-line Leaflet snippet that loads the recommended tiles.

## Done when
- [ ] The table has exactly three providers, and none of them needs a credit card
- [ ] Every free limit and attribution rule links to the provider's own terms page
- [ ] The snippet works when pasted into a blank HTML file with Leaflet 1.9 from a CDN

## Ground rules
Don't change anything outside `handoffs/000-example/`.
