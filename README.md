# IG Followers Tracker

(First released as Mutuals, which is why the repository, web address and database still use that name.)

A mobile-first web app that shows who unfollowed you on Instagram and helps you unfollow them back, one profile at a time.

It works from the data export Instagram gives you. It never asks for a password, cookie or session token, never contacts Instagram, and never clicks anything there for you. There is no server: everything is stored in your browser, and the production build includes a policy that blocks the page from sending requests anywhere.

## Set up

You need [Node.js](https://nodejs.org) 22.12 or newer.

```sh
npm install
npm run dev
```

Open the address it prints. To try it on a phone on the same Wi-Fi, run `npm run dev -- --host` and open the "Network" address.

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app with live reload |
| `npm test` | Runs the unit tests |
| `npm run typecheck` | Checks the types |
| `npm run build` | Builds the site into `dist/` |
| `npm run preview` | Serves the built site locally |

Every push to `main` is tested and published to <https://typicalanuri.github.io/mutuals/> by GitHub Actions (repository **Settings > Pages**, source **GitHub Actions**).

`dist/` is a plain static site, so any static host can serve it, from any folder. Your browser keeps a separate history for each address, so pick one address and stay with it.

## Use it

1. In Instagram's [Accounts Center](https://accountscenter.instagram.com/info_and_permissions/), choose **Export your information**, then **Create export**. Export to your device, with only **Followers and following**, date range **All time**, format **JSON**. Instagram's default range, Last year, leaves out older followers.
2. Give IG Followers Tracker the ZIP, or `following.json` together with every `followers_1.json`, `followers_2.json` and so on.
3. Check your username and the export date.
4. Repeat with a new export later, using **New file** at the top of your lists. Your history is kept unless you choose **Start over**. IG Followers Tracker compares the two to find who left.

**Keep your export files.** Browsers can clear saved data. Safari can do so after about a week without a visit; adding the site to your Home Screen makes that less likely. Adding the files again, in any order, rebuilds the history. Keep choices and unfollow progress are not in the files, so those would be lost.

## How it works out who left

- Someone left if they were a follower in one export and not in the next. Exports hold no unfollow dates, so the app shows "Left between [date] and [date]".
- They stay listed after later imports, with their original dates, until they follow you again.
- A renamed or deleted account can look like an unfollow. If a new follower has exactly the same follow time as someone who vanished, the app says they may have changed their name. That is a guess.
- **Done** records your word that you unfollowed someone. If an export from a later day still lists them, they come back.
- **Keep** lasts until that person follows you again and leaves again.
- If many of the people you follow were followed long before the first follower in the file, the followers list was cut off by the date range. The app says so, and doesn't use that export to decide who left or who doesn't follow back.
- The app also warns you when a large share of followers is missing, which usually means the export wasn't "All time".

## Code

- `src/lib/parse.ts`, `zip.ts`: read the export
- `src/lib/history.ts`: compare exports and build the lists
- `src/lib/session.ts`: the guided unfollow round
- `src/lib/db.ts`: IndexedDB storage
- `src/screens/`, `src/ui/`: the interface
- `tests/`: unit tests, using made-up exports

IG Followers Tracker is independent and not affiliated with Instagram or Meta.
