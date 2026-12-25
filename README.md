# Landscape Experts website

One-page website for Landscape Experts, a landscaping business in Hectorville, South Australia.
A 3D backyard builds itself as you scroll, and the quote form changes the yard as you tick services.

It is plain HTML, CSS and JavaScript. There is nothing to install or build.

## See it on your computer

Open `index.html` in a browser. You need to be online, because the font and the 3D library load from the internet.

## Files

| File | What it does |
| --- | --- |
| `index.html` | All the text, layout and colours |
| `page.js` | Scrolling, the "Watch it build" film, the quote form, small animations |
| `garden.js` | The 3D backyard |
| `garden-kit.js` | Plants, stone, timber and textures used by the 3D backyard |
| `crew.js` | The 3D man in the suit and Landscape Experts t-shirt: his clothes, colours and movements |
| `crew-model.js` | His 3D shape, packed small. Do not edit this one by hand |
| `logo.png`, `icon.png` | Business logo and browser tab icon |
| `garden-*.webp`, `idea-*.webp` | Pictures made from the 3D models |

## Before it goes live

- [ ] Add the contractor licence number to the footer. South Australia requires it on advertising, including websites.
- [ ] Remove the "Design concept" line in the footer.
- [ ] Check the wording, the services shown and the memberships with the owner.
- [ ] Add photos of real jobs.
- [ ] Ask the man the 3D figure is based on if he is happy to be shown on the website.

## Changing things later

- **The 3D man:** to take him off the site, open `page.js` and change `const CREW = true;` to `false`. His colours (hair, skin, suit) are in the `LOOK` list near the top of `crew.js`.
- **Google rating:** it is typed in, so update the number, the count and the date by hand. Search `index.html` for `Google reviews`.
- **Quote form:** it opens the visitor's own email app with the brief filled in. Nothing is stored or sent by the site itself.
- **Pictures of the gardens:** these are 3D models, not completed jobs. Keep the note that says so.
