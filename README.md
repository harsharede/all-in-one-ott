# All-in-One OTT

A Stremio / Nuvio addon with every film and series streaming in India and abroad, in 11 Indian
languages (Telugu, Hindi, Tamil, Malayalam, Kannada, Bengali, Marathi, Gujarati, Punjabi, Odia,
Assamese) and English. Newest OTT arrivals first, with the streaming app stamped on each poster.

When installing you choose:

- **Country**: India, UK, US, Canada, UAE or Australia (which apps a title is on differs by country)
- **Languages**: one row per language, plus a combined "New on OTT" row
- **Movies and/or series**: series sort by their latest episode, so new seasons come back up
- **Apps**: only titles on the apps you subscribe to (or every app)
- **Stickers**: the app's logo on each poster
- **A row per app**: "New on Netflix", "New on Aha" and so on

Every row has a category filter (Action, Comedy, Thriller…), loads 100 at a time, and the addon
adds its own search.

Streaming data from JustWatch via TMDB. This product uses the TMDB API but is not endorsed or
certified by TMDB. Not affiliated with any streaming service; logos belong to their owners.

## How it works

- `scripts/build-data.mjs` runs daily (GitHub Action **Daily data**). It collects every title from
  TMDB, looks up details only for new titles, recent arrivals and anything not checked for two
  weeks, and publishes per-country data files to the `gh-pages` branch (GitHub Pages). That
  branch is replaced each day, so the repository doesn't grow.
- `api/index.js` is the addon server (Vercel). It reads the data from GitHub Pages, filters it by
  the choices encoded in the addon link, and draws sticker posters with `sharp`.
- `lib/page.js` is the install page.

## Run locally

```
npm install
echo YOUR_TMDB_KEY > .tmdb_key           # git-ignored
COUNTRIES=IN LANGS=te npm run data       # quick partial build into out/
npm run dev                              # http://localhost:7311
```

The Action needs the repository secret `TMDB_API_KEY`.
