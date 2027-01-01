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

### 5. Post on the Official side

GoatMT can post there without any extra setup, once the newest rules are published (step 3).

1. Open LSL Pulse and log in as `GoatMT`.
2. Under **Official**, fill in the headline and the text. Add a photo if you want.
3. Leave the alert box ticked to notify everyone who turned alerts on, then press **Publish**. The post says "Reported by GoatMT".

To let someone else post there too:

1. They press **Sign up** on LSL Pulse and make an account.
2. In Firebase, go to **Authentication > Users**. Find the made-up address that starts with their username and copy its **User UID**.
3. Go to **Firestore Database > Data** and open the collection `pulseReporters`, or press **Start collection** and name it that.
4. Document ID: paste the User UID.
5. Add one field: name `name`, type `string`, value the name to show after "Reported by". Press **Save**.
6. They reload LSL Pulse.

To remove someone, delete their document. An entry for GoatMT is optional: it only changes the name that is shown.

Until Part B is done, notifications do not arrive. Without Part C, old PIN accounts cannot be upgraded and the account tools on the admin page stay off. People with an old PIN account can make a new account instead.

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
3. A fun fact should arrive within a minute or two. Do step 5 to make it automatic.

Also check:

- [ ] Publish an official post with the alert box ticked. Devices with **Posts and news** on should get it, usually within 5 to 15 minutes.
- [ ] Tap the notification. It should open LSL Pulse on your site, not an error page.

**iPhone and iPad:** notifications only work after the person opens the site in Safari, presses Share, then **Add to Home Screen**, and opens LSL from that new icon.

### 5. Make it automatic

GitHub has its own timer, but it is often late and skips runs. Google's free timer starts the sender every 5 minutes instead. It needs no card. Upload the newest website files first.

**Make a GitHub token.** It lets the timer press **Run workflow** for you.

1. Open [GitHub's new token page](https://github.com/settings/personal-access-tokens/new).
2. Name: `LSL timer`. Expiration: **Custom**, about a year from now.
3. Repository access: **Only select repositories**, then choose **LSL**.
4. Permissions: add the repository permission **Actions** and set it to **Read and write**. Add nothing else.
5. Press **Generate token** and copy it. **It is a password:** never post it, photograph it or put it in the website's files.

**Start the timer.**

1. Open [script.google.com](https://script.google.com) and press **New project**.
2. Delete the code that is there. Open `scripts/google-timer.gs` in Notepad, copy everything, paste it and press **Save**.
3. Press the gear (**Project Settings**). Under **Script Properties**, press **Add script property**. Property: `GITHUB_TOKEN`. Value: paste the token. Press **Save script properties**.
4. Go back to the code (**Editor**). Choose **start** in the list at the top and press **Run**.
5. Google asks for permission. Choose your account. If it says it has not verified the app, press **Advanced**, then **Go to** your project. This is your own script. Press **Allow**.
6. The log should say "It works".

Check GitHub's **Actions > LSL notifications** after 10 minutes. New runs should be there.

To turn the timer off, choose **stop** and press **Run**. When the token expires, Google emails you that the script failed: make a new token and save it over the old one.

### 6. Send an emergency alert (GoatMT only)

This sends one notification to every device that has any alert on. It counts down to the next game, or to the new season while no game is on the schedule. It needs the newest rules (Part A, step 3).

1. Open `admin.html` on the live site, or press **More > Admin**.
2. Sign in with the username `GoatMT` and the password you use on LSL Pulse. You do not need an admin email or a `pulseAdmins` document for this.
3. Choose the countdown, read the preview, press **Send emergency alert** and confirm.
4. It usually goes out within 5 to 15 minutes. To send it now, press **Send it now on GitHub**, then **Run workflow**, untick the test box and press the green button.

The page shows when the alert was sent and to how many devices. A request that is not sent within 6 hours is dropped.

The button belongs to the login that made the GoatMT account. Nobody else sees it, and the rules refuse everyone else. Keep that password secret.

### What free means here

- Alerts are not exactly on time. With Google's timer (step 5), most facts come within a few minutes of :00, :15, :30 and :45. With only GitHub's timer, many are late or missed.
- GitHub turns the workflow off after 60 days with no changes to the project. Google's timer turns it back on by itself. Without that timer, open **Actions > LSL notifications** and press **Enable workflow**, or upload any change.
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
| "That login cannot use this page" | Sign in as GoatMT. For another admin, check that the `pulseAdmins` document ID is exactly their User UID. |
| The emergency alert says Firebase did not allow that | The new rules are not published. Part A, step 3. |
| Someone forgot their password | Admin page, **Reset password**, then send them the new one. Needs Part C. |
| The official post box does not show | Log in as GoatMT. For someone else, check that the `pulseReporters` document ID is exactly their User UID and that `name` is filled in, then reload. |
| Publishing says Pulse did not allow that | The new rules are not published, or the `name` field is missing. |
| Alerts only arrive when you press **Run workflow** | Set up the automatic timer. Part B, step 5. |
| The timer script shows an error | The message says what to fix. Then run **start** again. |
| No alerts arrive | On GitHub, open **Actions > LSL notifications** and open the newest run. A yellow warning says what is wrong. |
| The warning says a role is missing | Part B, step 2. Add both roles to `lsl-alerts` in Google Cloud under **IAM**. |
| The warning says Google did not accept the key | Make a new key (Part B, step 2.5) and save it over the old secret. |
| Someone else may have seen the key | In Google Cloud, open `lsl-alerts > Keys` and delete it. Then make a new one. |
| Notifications stay off | The person blocked them. They must allow notifications for the site in their browser settings. |

## Good to know

- The long codes in `js/pulse/firebaseConfig.js` are meant to be public. The rules are what protect the data.
- Never put a **service account key** (a downloaded `.json` file from Firebase) in this folder or in the project's files on GitHub. It only goes in GitHub's **Secrets** page (Part B, step 3). The GitHub token only goes in Google's **Script Properties** (Part B, step 5).
- PINs were weak, so old accounts choose a real password when they upgrade.

## Fun facts on the Official side

A new fun fact shows every 15 minutes, at :00, :15, :30 and :45. The card needs no Firebase setup. Facts come from the scores, awards and trades on file, so fixing a score also fixes the facts.

**Alerts:** people can turn on **Fun facts** in the alerts box. It starts off and is separate from **Posts and news**. It sends up to 96 a day, including at night. This needs Part B. The program is `scripts/send-alerts.mjs`, and it reads scores from the live website.

When 2027 results are ready, add `"2027"` to `SEASONS` at the top of `js/models/funFactData.js`. After changing anything about the facts, upload the website, including the `functions` folder, so alerts match the page.
