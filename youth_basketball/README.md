# Youth Basketball

One app for both teams in a 6th grade girls program. This first piece covers the
rosters, the two teams, and who can do what. It is built for an iPad first and
also works on an iPhone and in a desktop browser.

It is a static page on GitHub Pages, with sign-in and data in **Firebase**
(Authentication and Firestore, on the free Spark plan). There is no build step.

**Never put real names, stats or email addresses in this repository.** It is
public, and the players are children. Real data belongs in Firestore only.

## Roles

| | Admin | Coach | Player or parent |
|---|---|---|---|
| See both rosters | Yes | Yes | Yes |
| Add, edit, move and delete players | Yes | Yes | No |
| Rename teams, change team colors | Yes | No | No |
| Choose who has access, and their role | Yes | No | No |

[`firestore.rules`](firestore.rules) enforces this on Google's servers. The page
hides buttons people can't use, but that is only for tidiness.

Someone gets in when an admin has added their email under **Manage** and they have
signed up with, and verified, that same address. Removing them there ends their
access right away. Under **Manage**, the admin can also limit coaches and families
to their own team.

## Demo mode

Until `js/firebase-config.js` is filled in, the app runs with made-up players
saved only in the browser, and a "View as" menu for trying each role. After that,
add `?demo` to the address to get the demo back.

## Setup

1. In the [Firebase console](https://console.firebase.google.com/), create a
   project just for this app, on the Spark plan.
2. **Authentication → Sign-in method**: enable **Email/Password**.
3. **Authentication → Settings → Authorized domains**: add `wojodpw.github.io`.
4. **Firestore Database**: create a database in **production mode**.
5. **Firestore Database → Rules**: replace what's there with all of
   [`firestore.rules`](firestore.rules), then **Publish**. Do this again whenever
   that file changes.
6. **Firestore Database → Data**: add the first admin by hand. Start a collection
   named `access`. Use the admin's email, in lowercase, as the document ID, and
   add one string field, `role`, with the value `admin`.
7. **Project settings → Your apps**: add a web app and copy its config into
   `js/firebase-config.js`. That config is a public identifier, not a secret.
8. Open the app, create an account with the admin email, and follow the link in
   the verification email. The app then asks for the two team names.

## Data

```
access/{email}                    name, role: admin | coach | family, teamIds
settings/app                      teamVisibility: all | own
teams/{teamId}                    name, color, order
teams/{teamId}/players/{playerId} firstName, lastName, number, positions, active
```

- `number` is text, because 0 and 00 are different jerseys.
- A player keeps the same `playerId` when moved to the other team, so stats can
  point to it.
- Marking a player "Not playing right now" keeps their record. Deleting doesn't.

## Adding the next pieces

- Put a team's plays, games, stats and lessons under `teams/{teamId}/…`, and give
  each a rule built from `canSeeTeam()` and `isStaff()`. Anything without a rule
  is denied.
- Add the page to `PAGES` in `js/app.js`.
- Add the reads and writes to both `js/store-firebase.js` and `js/store-demo.js`,
  which share one interface.
- Changes made during a wifi drop show at once and sync later, as long as the app
  is already open. Opening it with no connection doesn't work yet.

## Running and testing

```bash
cd youth_basketball && python3 -m http.server 8080   # then open localhost:8080
cd youth_basketball/tests && npm install && npm test # access rules; needs Java 21+
```

To try real sign-in locally, run `npx firebase emulators:start --project
demo-youth-basketball` and open `localhost:8080/?emulator`.
