# Year in Color

A private, offline-first iPhone web app for tracking the books, TV, movies and games you get through each year.

- **Year poster:** every day you log something lights up in that media's color.
- **Levels, XP, streaks, quests and badges:** progress earns XP; yearly goals are quests with pace tracking.
- **Keepsakes:** finishing something prints a ticket with your grade, genre and dates.
- **Pick for me:** suggests something from Up next by the time you have, your mood and the genres you rate highest.
- **Monthly recap:** last month in four quick slides at the start of each month, with how your quests are pacing.
- **Insights:** your yearly persona, genre mix, best-rated genres and habit quirks.

All data lives on the phone in IndexedDB. Nothing is sent anywhere except optional search lookups
(Open Library for books, TMDB for movies and TV, RAWG for games) when you add an item. Use
Settings → Save backup file now and then.

## Install on iPhone

Open the GitHub Pages URL in Safari, tap Share → **Add to Home Screen**.

## Develop

```sh
npm install
npm run dev
npm run build   # BASE=/repo-name/ for GitHub Pages; the workflow sets it
```

Stack: Vite, React, TypeScript, Dexie (IndexedDB), vite-plugin-pwa.
