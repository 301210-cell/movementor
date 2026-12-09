# Switching on Google sign-in, sync and reminders

MoveMentor always saves on the device and works offline. Google sign-in, sync between devices
and phone reminders need a free online database (Supabase). The code is already in the app
(`src/sync/`, `supabase/`). It stays switched off until the steps below are done.

You create the accounts yourself. Claude cannot create accounts or type passwords for you.

## Part A: sign-in and sync (about 15 minutes)

1. **Create the database.** Go to supabase.com and sign in (for example with GitHub).
   Create a new project on the free plan. Pick any name, such as `movementor`, and a region near you.
   Keep **Data API** switched on if the form asks.
   Save the database password somewhere safe. The app does not need it.
2. **Make the tables.** In the project, open **SQL Editor**, then **New query**.
   Paste all of `supabase/schema.sql` and press **Run**. It should say "Success. No rows returned".
3. **Copy the callback address.** Open **Authentication**, then **Sign In / Providers**, then **Google**.
   Copy the **Callback URL**. It looks like `https://PROJECT_REF.supabase.co/auth/v1/callback`.
   Leave this page open.
4. **Make a Google sign-in client.** Go to console.cloud.google.com and create a project named MoveMentor.
   Then search the top bar for **Google Auth Platform** and open it.
   1. Press **Get started**. Name the app MoveMentor, pick your email, choose **External**, and finish.
   2. **Audience:** press **Publish app**. Basic sign-in needs no Google review.
      Or leave it in testing and add your own Gmail under **Test users**.
   3. **Data Access:** press **Add or remove scopes**. Tick `openid`, `.../auth/userinfo.email` and
      `.../auth/userinfo.profile`, then **Update** and **Save**.
   4. **Clients:** press **Create client** and choose **Web application**.
      - Under **Authorized JavaScript origins**, add `https://301210-cell.github.io` and `http://localhost:5174`.
      - Under **Authorized redirect URIs**, add the Callback URL from step 3.
   5. Press **Create**. Copy the **Client ID** and **Client secret** right away.
      Google may not show the secret again, so download the JSON too.
5. **Turn on Google in Supabase.** Back on the page from step 3, switch Google on.
   Paste the Client ID and Client secret, then press **Save**.
6. **Allow the app's address.** Open **Authentication**, then **URL Configuration**.
   - Set **Site URL** to `https://301210-cell.github.io/movementor/`.
   - Under **Redirect URLs**, add `https://301210-cell.github.io/movementor/` and `http://localhost:5174/`.
7. **Send Claude two values.** Press **Connect** at the top of the project, or open
   **Project Settings**, then **API Keys**. Copy:
   - the **Project URL** (`https://PROJECT_REF.supabase.co`)
   - the **Publishable key** (`sb_publishable_...`). An older project may show an **anon public** key instead. That works too.

   Both are public by design: the row-level security from step 2 protects your data.
   Never share the **Secret key** (`sb_secret_...`), the **service_role** key, the Google Client secret,
   or the database password.
   Claude puts the two values in `.env.production.local`, which git does not track, then rebuilds and redeploys:

   ```
   VITE_SUPABASE_URL=https://PROJECT_REF.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

After the redeploy, **Profile** shows **Sign in with Google**. Your games, ratings, Mistake Cards,
streak, XP, badges and settings then sync. The app syncs about 20 seconds after a change, when it
closes, and when you come back online. Each device keeps working offline.

## Part B: phone reminders (optional, about 10 more minutes)

Reminders come from the server, so they arrive when the app is closed. You get a daily nudge at
your chosen time and an 8 pm warning when your streak would end. You never get one on a day you
already trained.

1. **Make a push key pair.** Run `npx web-push generate-vapid-keys`. Claude can run this for you.
   - The **public** key goes in `.env.production.local` as `VITE_VAPID_PUBLIC_KEY=...`.
   - The **private** key goes into Supabase (next step) and nowhere else.
2. **Deploy the function.** Use either the dashboard or the CLI.
   - Dashboard: open **Edge Functions** and create a function named `remind`.
     Paste `supabase/functions/remind/index.ts` and turn off **Verify JWT**.
   - CLI: run `npx supabase login` yourself, then
     `npx supabase functions deploy remind --no-verify-jwt --project-ref PROJECT_REF`.
3. **Set the function's secrets.** Open **Edge Functions**, then **Secrets**:
   - `VAPID_PUBLIC_KEY`: the public key from step 1
   - `VAPID_PRIVATE_KEY`: the private key from step 1
   - `VAPID_SUBJECT`: `https://301210-cell.github.io/movementor/`
   - `CRON_SECRET`: any long random text
4. **Schedule it.** Open `supabase/cron.sql` and replace `PROJECT_REF` and `CRON_SECRET`.
   Run it in the SQL Editor. It calls the function every 15 minutes.
5. **Turn it on.** After the redeploy, sign in on your phone. Open **Settings**, then **Reminders**,
   and switch them on.
   - **iPhone:** add MoveMentor to the Home Screen first (Share, then Add to Home Screen), then open it from there.
     This needs iOS 16.4 or newer.
   - **Android:** it works straight from Chrome.

Note: Claude wrote the reminder function, but it has not run yet. It needs your
project first. Check it with **Edge Functions**, then `remind`, then **Logs**, after the first 8 pm.
