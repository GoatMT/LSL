# Setting up LSL Pulse accounts and notifications

Nothing on the live site changes until you do these steps. Part A is free and gets new accounts working. Part B needs Firebase's paid plan and adds old accounts, notifications and admin tools.

**Do Part A and upload the new website files on the same day.** The old website does not work with the new rules, and the new website does not work with the old rules.

## Before you start

1. Open [console.firebase.google.com](https://console.firebase.google.com) and choose the project **lsl-pulse1**.
2. Save a copy of your current rules: **Firestore Database > Rules**, copy everything into a text file on your computer. If something goes wrong, you can paste it back.

## Part A: accounts (free)

### 1. Turn on password sign-in

1. Go to **Authentication**. If you see **Get started**, press it.
2. Open **Sign-in method** and choose **Email/Password**.
3. Switch on the first option only, then **Save**.

People still sign in with just a username and password. The site turns the username into a made-up email address behind the scenes.

### 2. Make yourself the admin

1. In **Authentication > Users**, press **Add user**. Use your real email and a strong password that you use nowhere else.
2. Copy the **User UID** shown next to your new user.
3. Go to **Firestore Database > Data** and press **Start collection**.
4. Collection ID: `pulseAdmins`
5. Document ID: paste your User UID.
6. Add one field: name `name`, type `string`, value your name. Press **Save**.

Add another league admin the same way. To remove one, delete their document.

### 3. Publish the new rules

These rules also open the new **Official** side, so reporters cannot post until they are published.

1. Open `firestore.rules` from this folder in a text editor and copy everything.
2. Go to **Firestore Database > Rules**, delete what is there, paste, and press **Publish**.

If Firebase shows a red error, do not publish. Keep the old rules and get help with the message.

### 4. Upload the website

Upload this folder's files to GitHub the way you normally do. Then test on the live site:

- [ ] Create a new Pulse account.
- [ ] Write a post, like it, and comment on it.
- [ ] Delete the post.
- [ ] Open `admin.html` and sign in with your admin email.

### 5. Let MT post on the Official side

Only people you list here can publish official posts. Do this after step 4.

1. On the live site, open LSL Pulse and press **Sign up**. Usernames need at least 3 characters, so "MT" alone is too short. Use something like `GoatMT`, with a strong password you use nowhere else.
2. In Firebase, go to **Authentication > Users**. Find the made-up address that starts with that username, such as `goatmt@lsl-pulse1.firebaseapp.com`, and copy its **User UID**.
3. Go to **Firestore Database > Data** and press **Start collection**.
4. Collection ID: `pulseReporters`
5. Document ID: paste the User UID.
6. Add one field: name `name`, type `string`, value `MT`. Press **Save**.
7. Reload LSL Pulse. A box for official posts now shows at the top of **Official**. Posts say "Reported by MT".

Add another reporter the same way. To remove one, delete their document.

Until Part B is done, old PIN accounts cannot be upgraded, notifications do not arrive, and the account list on the admin page shows an error.

## Part B: old accounts, notifications and admin tools

This part runs small programs on Firebase's servers. Firebase only allows that on the **Blaze** plan, which needs a payment card. It has a free monthly allowance, but you can be charged if the site goes over it. Ask a parent or the league's owner before adding a card, and set a budget alert when Firebase offers it.

### 1. Switch the project to Blaze

In the Firebase console, press the plan name at the bottom left and choose **Blaze**.

### 2. Install the tools on your computer

Install Node.js from [nodejs.org](https://nodejs.org) if you do not have it. Open a terminal in this folder and run these one at a time:

```powershell
npm install -g firebase-tools
```

```powershell
firebase login
```

```powershell
npm install --prefix functions
```

### 3. Publish the server programs

```powershell
firebase deploy --only functions --project lsl-pulse1
```

The first time can take several minutes. It may ask about deleting `onNewsArticleMirrored`. That one is replaced by `checkLeagueNews`, so answer **Yes**. If it names any other function, answer **No** and get help first.

### 4. Test

- [ ] On Pulse, press **Log in**, then **I have a PIN**, and upgrade one old account. Its photo and posts should come back.
- [ ] Turn on notifications on a phone, then post from a different account.
- [ ] Publish an official post with the alert box ticked. Every device with alerts on should get it.
- [ ] Tap the notification. It should open LSL Pulse on your site, not an error page.
- [ ] Open `admin.html`. The list of accounts should appear.

**iPhone and iPad:** notifications only work after the person opens the site in Safari, presses Share, then **Add to Home Screen**, and opens LSL from that new icon.

## Common problems

| What you see | What to do |
| --- | --- |
| "Email sign-in is not switched on" | Part A, step 1. |
| Posting says you do not have permission | The new rules are not published. Part A, step 3. |
| The admin page shows the sign-in form again after you sign in | The `pulseAdmins` document ID is not exactly your User UID. |
| Someone forgot their password | Admin page, **Reset password**, then send them the new one. Needs Part B. |
| The official post box does not show | The `pulseReporters` document ID is not exactly the User UID, or the page needs a reload. |
| Publishing says Pulse did not allow that | The new rules are not published, or the `name` field is missing. |
| Notifications stay off | The person blocked them. They must allow notifications for the site in their browser settings. |

## Good to know

- The long codes in `js/pulse/firebaseConfig.js` are meant to be public. The rules are what protect the data.
- Never put a **service account key** (a downloaded `.json` file from Firebase) in this folder or on GitHub.
- PINs were weak, so old accounts choose a real password when they upgrade.
