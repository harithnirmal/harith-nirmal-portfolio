# Harith Nirmal — Creator & Photography Portfolio

A unified, multi-page portfolio website for **Harith Nirmal (HARI ART)** connecting his **Creator** portfolio, **Hari Art Photography**, and **View-Only Editorial Photography Albums** powered by Google Drive API v3.

## Structure

- **`index.html`** — Split-Screen Landing Hub (`CREATE` ↔ `CAPTURE`) with desktop flex-expansion hover choreography and grayscale-to-color portrait reveal.
- **`creative.html`** — **HARI ART Creator** featuring a smooth-hover 3-column hero reel, `01`-main brand group showcases, live search, and consultation inquiry flow.
- **`photography.html`** — **Hari Art Photography** featuring a full-screen hero slider, continuous auto-scrolling showcase reel, category filtering, full-screen lightbox, services, and photoshoot booking form.
- **`album.html`** + **`albums.json`** + **`js/album.js`** + **`css/album.css`** — **View-Only Editorial Photography Album** powered by Google Drive API v3 with adaptive cover-photo theme extraction, high-density pure-visual masonry grid (36 photos per batch), full-screen dark lightbox, and strict view-only image protection.

## Configuring Photography Albums (`albums.json`)

### Option A: Zero API Key via Google Apps Script (Recommended — Auto-Syncing)
No Google Cloud Console or billing required:

1. Share your Google Drive album folder as **Anyone with the link → Viewer**.
2. Open [script.google.com](https://script.google.com) and click **New project**.
3. Copy the code from `scripts/google-apps-script.gs` and paste it into the editor.
4. Click **Deploy → New deployment → Web app**:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
5. Click **Deploy**, authorize Drive access, and copy the Web App URL (ends with `/exec`).
6. Paste that URL into `"appsScriptUrl"` inside `albums.json`.

### Option B: Google Drive API v3 Key (Optional Alternative)
1. Enable **Google Drive API** in [Google Cloud Console](https://console.cloud.google.com/), create an API Key restricted to **Google Drive API** and HTTP referrer `https://harithnirmal.github.io/*`.
2. Paste the key into `"googleDriveApiKey"` inside `albums.json`.

### Album Fields (`albums.json`)
- `id` — URL slug (open specific albums via `album.html?album=<id>`).
- `title` / `subtitle` — Displayed centered over the hero gradient.
- `driveFolderId` — Google Drive folder ID.
- `coverImageId` / `closingImageId` — Optional Drive file IDs (auto-selected when omitted).
- `themeColor` — Optional hex color (e.g. `#111E17`). Leave empty (`""`) to automatically extract a deep, muted dominant color from the cover photo.

## Running Locally

Open via any local static server (e.g., VS Code Live Server or Python):

```bash
python -m http.server 8000
```

Then visit `http://localhost:8000` (or `http://localhost:8000/album.html`).

## Deploying on GitHub Pages

1. Push this repository to GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/ (root)`, and click **Save**.
4. Your live site will be available at `https://<your-username>.github.io/<repo-name>/`.
