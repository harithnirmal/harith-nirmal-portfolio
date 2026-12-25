# Harith Nirmal — Creative Design & Photography Portfolio

A unified, multi-page portfolio website for **Harith Nirmal (HARI ART)** connecting his **Creative & Brand Design Studio** and **Hari Art Photography** through an interactive split-screen editorial landing hub.

## Structure

- **`index.html`** — Split-Screen Landing Hub (`CREATE` ↔ `CAPTURE`) with desktop flex-expansion hover choreography and grayscale-to-color portrait reveal.
- **`creative.html`** — **HARI ART** Brand Identity & Digital Creative Studio featuring interactive project case study modals, live search, saved favorites, creative disciplines, and consultation inquiry flow.
- **`photography.html`** — **Hari Art Photography** featuring a full-screen hero slider, continuous auto-scrolling showcase reel, category filtering (`Event`, `Concert`, `Engagements`, `Model Shoots`, `Product Promotion`), full-screen keyboard-accessible lightbox, services, and photoshoot booking form.

## Running Locally

Open `index.html` via any local static server (e.g., VS Code Live Server or Python):

```bash
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## Deploying on GitHub Pages

1. Push this repository to GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/ (root)`, and click **Save**.
4. Your live site will be available at `https://<your-username>.github.io/<repo-name>/`.
