# Local deployment: nikhil0207/delivery-lab-sandbox

How to install, build and run this repository on your own computer. Written by Delivery Lab on 2026-12-09 for commit `58dedcbf8018` from the repository's files and the commands its run used. Steps marked *Tested* ran in Delivery Lab's sandbox (Linux); the others were written from the code and not run, so check them the first time. Each run updates this file.

## 1. Install the prerequisites

- **Git**, to get the code ([git-scm.com](https://git-scm.com/downloads)).
- **Node.js >=22** (from package.json engines), from [nodejs.org](https://nodejs.org/). npm comes with it.

Not tested: written from the repository's files.

## 2. Get the code

First time:

```
git clone https://github.com/nikhil0207/delivery-lab-sandbox.git
cd delivery-lab-sandbox
```

Before the pull request is merged, try this run's change on its branch:

```
git fetch origin
git checkout delivery/c5f293fa-35d5236f/integration
```

After it is merged, use the base branch:

```
git checkout main
git pull origin main
```

This guide was written for commit `58dedcbf8018`.

## 3. Configure

No settings file was found in the repository; nothing to configure before the first run.

## 4. Install the dependencies

```
npm ci
```

Tested: Delivery Lab ran this in its sandbox on this commit.

## 5. Build and run the tests

```
npm run check && node --test
```

Tested: Delivery Lab ran this in its sandbox on this commit. It passed.

## 6. Start it locally

```
npm test
```

From the repository's Start command in Delivery Lab.

Not tested: written from the repository's files.

## 7. Check that it works

Check the parts of the application this run changed.

Then run the tests again after any change you make.

Not tested: written from the repository's files.

## What changed in the latest run

Run `35d5236f` on 2026-12-09: **Scientific Calculator**.

- Add a reference-compatible scientific mode

Files changed (6):

- `docs/behavior.md`
- `index.html`
- `src/app.mjs`
- `src/calculator.mjs`
- `styles.css`
- `tests/calculator.test.mjs`
