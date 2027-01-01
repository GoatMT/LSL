# Setting up LSL Pulse accounts and notifications

Nothing on the live site changes until you do these steps. Part A gets new accounts working. Part B turns on notifications. **Both are free and need no payment card.** Part C is optional: it needs Firebase's paid plan and adds old accounts and admin tools.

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

Until Part B is done, notifications do not arrive. Without Part C, old PIN accounts cannot be upgraded and the account list on the admin page shows an error. People with an old PIN account can make a new account instead.

## Part B: notifications (free)

GitHub runs a small program every few minutes. It sends new fun facts, official posts, community posts and League News to the devices that asked for them. GitHub's timer is free for public projects like this one, and Firebase sends the messages for free.

### 1. Upload the files

Upload this folder to GitHub the way you normally do. Check that these are there:

- `.github/workflows/notifications.yml` (the folder name starts with a dot)
- `scripts/send-alerts.mjs`
- the `functions` folder

If `.github` is missing, open the project on GitHub, press **Add file > Create new file**, type `.github/workflows/notifications.yml` as the name, paste in the file's text and press **Commit changes**.

### 2. Make a key that can only send alerts

1. Open [Google Cloud service accounts](https://console.cloud.google.com/iam-admin/serviceaccounts?project=lsl-pulse1) with the same Google account you use for Firebase. Choose **lsl-pulse1** if it asks. You do not need to add a card or start a free trial.
2. Press **Create service account**. Name it `lsl-alerts` and press **Create and continue**.
3. Add the role **Firebase Cloud Messaging API Admin**.
4. Press **Add another role** and add **Cloud Datastore User**. Press **Continue**, then **Done**.
5. Press the new account in the list, open **Keys**, then **Add key > Create new key > JSON > Create**. A file downloads.

**This file is a password.** Never upload it, post it or send it to anyone. It only goes in the next step.

### 3. Give the key to GitHub

1. Open the downloaded file in Notepad and copy everything, from `{` to `}`.
2. On GitHub, open the LSL project, then **Settings > Secrets and variables > Actions**.
3. Press **New repository secret**. Name: `FIREBASE_SERVICE_ACCOUNT`. Paste the text under **Secret** and press **Add secret**.
4. Delete the downloaded file and empty the Recycle Bin.

GitHub hides secrets, also in a public project.

### 4. Test

1. On the live site, open LSL Pulse, open the alerts box, turn on **Fun facts** and allow notifications.
2. On GitHub, open **Actions > LSL notifications > Run workflow**, leave the test box ticked and press the green button.
3. A fun fact should arrive within a minute or two. After that it runs by itself.

Also check:

- [ ] Publish an official post with the alert box ticked. Devices with **Posts and news** on should get it, usually within 5 to 15 minutes.
- [ ] Tap the notification. It should open LSL Pulse on your site, not an error page.

**iPhone and iPad:** notifications only work after the person opens the site in Safari, presses Share, then **Add to Home Screen**, and opens LSL from that new icon.

### What free means here

- Alerts are not exactly on time. GitHub starts late when it is busy, and now and then it skips a run. Most facts come a few minutes after :00, :15, :30 and :45, and some may be missed.
- GitHub turns the timer off after 60 days with no changes to the project. If that happens, open **Actions > LSL notifications** and press **Enable workflow**, or upload any change.
- Firebase's free plan allows 50,000 reads a day. One fact every 15 minutes uses 96 a day for each device, so about 400 devices fit.

## Part C: old accounts and admin tools (optional, paid plan)

You do not need this for notifications. It runs small programs on Firebase's servers. Firebase only allows that on the **Blaze** plan, which needs a payment card. It has a free monthly allowance, but you can be charged if the site goes over it. Ask a parent or the league's owner before adding a card, and set a budget alert when Firebase offers it.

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
firebase deploy --only functions:claimPulseAccount,functions:pulseAdmin --project lsl-pulse1
```

The first time can take several minutes. This command leaves out the alert programs on purpose, because GitHub already sends the alerts.

### 4. Test

- [ ] On Pulse, press **Log in**, then **I have a PIN**, and upgrade one old account. Its photo and posts should come back.
- [ ] Open `admin.html`. The list of accounts should appear.

## Common problems

| What you see | What to do |
| --- | --- |
| "Email sign-in is not switched on" | Part A, step 1. |
| Posting says you do not have permission | The new rules are not published. Part A, step 3. |
| The admin page shows the sign-in form again after you sign in | The `pulseAdmins` document ID is not exactly your User UID. |
| Someone forgot their password | Admin page, **Reset password**, then send them the new one. Needs Part C. |
| The official post box does not show | The `pulseReporters` document ID is not exactly the User UID, or the page needs a reload. |
| Publishing says Pulse did not allow that | The new rules are not published, or the `name` field is missing. |
| No alerts arrive | On GitHub, open **Actions > LSL notifications** and open the newest run. A yellow warning says what is wrong. |
| The warning says a role is missing | Part B, step 2. Add both roles to `lsl-alerts` in Google Cloud under **IAM**. |
| The warning says Google did not accept the key | Make a new key (Part B, step 2.5) and save it over the old secret. |
| Someone else may have seen the key | In Google Cloud, open `lsl-alerts > Keys` and delete it. Then make a new one. |
| Notifications stay off | The person blocked them. They must allow notifications for the site in their browser settings. |

## Good to know

- The long codes in `js/pulse/firebaseConfig.js` are meant to be public. The rules are what protect the data.
- Never put a **service account key** (a downloaded `.json` file from Firebase) in this folder or in the project's files on GitHub. It only goes in GitHub's **Secrets** page (Part B, step 3).
- PINs were weak, so old accounts choose a real password when they upgrade.

## Fun facts on the Official side

A new fun fact shows every 15 minutes, at :00, :15, :30 and :45. The card needs no Firebase setup. Facts come from the scores, awards and trades on file, so fixing a score also fixes the facts.

**Alerts:** people can turn on **Fun facts** in the alerts box. It starts off and is separate from **Posts and news**. It sends up to 96 a day, including at night. This needs Part B. The program is `scripts/send-alerts.mjs`, and it reads scores from the live website.

When 2027 results are ready, add `"2027"` to `SEASONS` at the top of `js/models/funFactData.js`. After changing anything about the facts, upload the website, including the `functions` folder, so alerts match the page.
