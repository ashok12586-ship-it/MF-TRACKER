# MF Tracker

A web app for tracking Indian mutual fund investments. No server, build step or sign-up.

## Features
- Search schemes, see latest NAV, returns and a NAV chart
- Track investments: units, current value, gain and XIRR
- SIP calculator
- Portfolio stored in your browser, with JSON export and import

It does **not** buy or sell units. Transactions need a SEBI-regulated platform or registered intermediary.

## Put it on GitHub (website upload)
1. On github.com, create a new repository, for example `mf-tracker`. Public works with GitHub Pages on the free plan.
2. Choose **uploading an existing file** and drag in the contents of this folder (not the zip itself). Commit to `main`.
3. The `.github` folder is hidden on many computers and may be skipped. If so, choose **Add file > Create new file**,
   name it `.github/workflows/pages.yml`, paste in that file's contents and commit.
4. Open **Settings > Pages** and set **Source** to **GitHub Actions**.
5. Open the **Actions** tab, pick **Test and deploy**, and **Run workflow**.
6. Your app appears at `https://YOUR-USERNAME.github.io/mf-tracker/`.

## Or with git
    git init -b main
    git add .
    git commit -m "Initial version"
    git remote add origin https://github.com/YOUR-USERNAME/mf-tracker.git
    git push -u origin main

Then do steps 4 to 6.

## Run locally
    npm start      # then open http://localhost:8000
    npm test       # Node 20 or newer

Opening `index.html` directly from disk will not work, because browsers block module scripts there.

## Notes
- NAV data comes from the community service at `api.mfapi.in`. It may be delayed or unavailable.
- Estimated units use the first published NAV on or after your date. Actual allotment depends on cut-off time,
  stamp duty and charges, so enter units from your statement when you can.
- Redemptions, switches, dividends and tax are not tracked.
