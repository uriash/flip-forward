# Flip Forward

Two-sided cards. Everyone sees the front. The back opens once enough people have opened your forwarded link.
Expo (React Native) for iOS, Android and web, with Supabase behind it.

## Setup

1. Create a project at [supabase.com](https://supabase.com).
2. Create the database:
   ```sh
   supabase login
   supabase init
   supabase link --project-ref <your-project-ref>
   supabase db push
   ```
   Or paste `supabase/migrations/20261226000000_init.sql` into the dashboard's SQL editor and run it.
3. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key.
4. Run `npx expo start`, then scan the code with Expo Go, or press `i`, `a` or `w`.

## Make forwarded links work for other people

1. Run `npm run build:web`, then `npx eas-cli@latest deploy --prod`. Any static host that serves `index.html` for unknown paths also works.
2. Put the resulting address in `EXPO_PUBLIC_WEB_URL` in `.env.local`, then build and deploy again.
3. In Supabase, under Authentication > URL Configuration, set the Site URL to that address and add `<address>/**` to the redirect URLs.

Links open the web version. To open the installed app instead, the site must also serve
[`apple-app-site-association`](https://docs.expo.dev/linking/ios-universal-links/) and
[`assetlinks.json`](https://docs.expo.dev/linking/android-app-links/) from `public/.well-known/`.
They need your Apple team ID and Android signing key. The app side is already set up in `app.config.ts`.

## Push notifications

These need a development build, not Expo Go: `npx eas-cli@latest init`, `npx expo install expo-dev-client`,
then `npx eas-cli@latest build --profile development`. The Activity tab works without this.

## How a forward counts

- Each person gets one personal link per card. Someone must open it while signed in.
- The credit goes to the owner of the link they clicked.
- Each person counts only once per card. Clicking someone else's link to the same card later adds nothing.
- Your own opens and the creator's opens don't count.
- Unlocking is per person: your forwards unlock the card for you only.

These rules live in the migration file. The app can't read tables directly, so the back can't be fetched early.
The feed ranking is the `feed` function in the same file. Reports land in the `reports` table.

## Checks

`npm test` runs the migration in an in-memory Postgres and tests the rules. `npm run typecheck` checks types.
