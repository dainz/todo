# Ongoing Todo

A mobile-friendly ongoing todo list with **Work**, **Personal**, and custom categories, synced in real time across phone and desktop via Google Sign-In.

- **Live app:** https://david-roesch-todo.cloud.run

## Project structure

- `src/App.tsx` — Main task list, categories, search, composer, and real-time sync
- `src/index.css` — Colors, typography, and mobile/desktop styles
- `src/components/TaskRow.tsx` — Individual task item UI
- `src/components/EditTaskModal.tsx` — Task editor sheet/modal
- `src/components/AddCategoryModal.tsx` — Custom category creator & manager
- `src/firebase.ts` — Firebase Auth & Firestore setup
- `src/types.ts` — Shared TypeScript types and validation limits
- `firestore.rules` — Firestore security rules (per-user ownership + schema validation)
- `firebase-blueprint.json` — Firestore data model blueprint
- `server.js` — Production Node.js/Express server for Cloud Run

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173` (or the port Vite prints) in your browser.

## Build & run production server locally

```bash
npm run build
npm start
```

## Deploy updates to Cloud Run

Make sure `gcloud` is signed in to the project configured in `.firebaserc` (`probable-result-55gvv`), then build and deploy:

```bash
npm install
npm run build
CLOUDSDK_CORE_INTERACTIVE_UX_STYLE=OFF gcloud alpha run deploy ongoing-todo \
  --project=probable-result-55gvv \
  --source . --no-build --base-image=nodejs22 --run-upload \
  --region=us-east1 --allow-unauthenticated \
  --max=1 --no-cpu-boost \
  --labels=managed-by=antigravity --quiet
```

If you edit `firestore.rules`, release the updated rules with:

```bash
gcloud alpha firebase security-rules release "cloud.firestore/ongoing-todo-db" \
  --source=firestore.rules --project=probable-result-55gvv --quiet
```