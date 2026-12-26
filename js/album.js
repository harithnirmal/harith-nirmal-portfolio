/**
 * Hari Art Photography — View-Only Google Drive API v3 Album Engine
 *
 * Features:
 * - Reads album configuration from albums.json (supports ?album=<id> or default first album)
 * - Fetches image IDs & dimensions via Google Drive API v3 (paginated)
 * - Extracts a deep, muted dominant themeColor from the cover photo when not set manually
 * - Renders a tight, high-density pure-visual masonry grid (36 photos per batch + Load More)
 * - Full-screen dark view-only lightbox (w1400) with keyboard & touch swipe navigation
 * - Strict view-only protection: transparent overlays, disabled context menu / drag / selection
 */
(function () {
    "use strict";

    const BATCH_SIZE = 36;
    const DEFAULT_THEME_HEX = "#111E17";

    // DOM References
    const albumHeroEl = document.getElementById("album-hero");
    const heroImg = document.getElementById("album-hero-img");
    const albumTitleEl = document.getElementById("album-title");
    const albumSubtitleEl = document.getElementById("album-subtitle");
    const albumStoryEl = document.getElementById("album-story");
    const albumStoryBodyEl = document.getElementById("album-story-body");
    const albumStoryTagsEl = document.getElementById("album-story-tags");
    const masonryGrid = document.getElementById("masonry-grid");
    const statusBox = document.getElementById("album-status");
    const statusTitle = document.getElementById("album-status-title");
    const statusText = document.getElementById("album-status-text");
    const loadMoreWrap = document.getElementById("load-more-wrap");
    const loadMoreBtn = document.getElementById("load-more-btn");

    const bookingCtaSection = document.getElementById("album-booking-cta");
    const bookingEyebrowEl = document.getElementById("booking-eyebrow");
    const bookingHeadingEl = document.getElementById("booking-heading");
    const bookingTextEl = document.getElementById("booking-text");
    const bookingWhatsappBtn = document.getElementById("booking-whatsapp-btn");
    const bookingWhatsappLabel = document.getElementById("booking-whatsapp-label");
    const albumMoreWorkEl = document.getElementById("album-more-work");
    const bookingPortfolioBtn = document.getElementById("booking-portfolio-btn");
    const bookingPortfolioLabel = document.getElementById("booking-portfolio-label");

    const closingSection = document.getElementById("album-closing");
    const closingImg = document.getElementById("album-closing-img");
    const copyrightEl = document.getElementById("album-copyright");

    const lightbox = document.getElementById("album-lightbox");
    const lightboxImg = document.getElementById("lightbox-img");
    const lightboxSpinner = document.getElementById("lightbox-spinner");
    const lightboxCounter = document.getElementById("lightbox-counter");
    const lightboxClose = document.getElementById("lightbox-close");
    const lightboxPrev = document.getElementById("lightbox-prev");
    const lightboxNext = document.getElementById("lightbox-next");

    // Runtime State
    let allPhotos = [];
    let renderedCount = 0;
    let currentColumnCount = 0;
    let columnElements = [];
    let columnHeights = [];
    let lightboxIndex = 0;

    /* =========================================================
       VIEW-ONLY PROTECTION
       ========================================================= */
    function initViewOnlyProtection() {
        document.addEventListener("contextmenu", (e) => {
            e.preventDefault();
        });

        document.addEventListener("dragstart", (e) => {
            e.preventDefault();
        });

        document.addEventListener("selectstart", (e) => {
            e.preventDefault();
        });

        document.addEventListener("keydown", (e) => {
            const key = e.key ? e.key.toLowerCase() : "";
            if ((e.ctrlKey || e.metaKey) && (key === "s" || key === "u")) {
                e.preventDefault();
            }
        });
    }

    /* =========================================================
       GOOGLE DRIVE THUMBNAIL URL HELPERS
       ========================================================= */
    function driveThumbUrl(photoOrId, width) {
        if (typeof photoOrId === "object" && photoOrId !== null) {
            if (photoOrId.customSrc) {
                return photoOrId.customSrc;
            }
            return `https://drive.google.com/thumbnail?id=${encodeURIComponent(photoOrId.id)}&sz=w${width}`;
        }
        return `https://drive.google.com/thumbnail?id=${encodeURIComponent(photoOrId)}&sz=w${width}`;
    }

    /* =========================================================
       ADAPTIVE ALBUM COLOR THEME ENGINE
       ========================================================= */
    function parseHexColor(hex) {
        if (typeof hex !== "string") return null;
        const clean = hex.trim().replace(/^#/, "");
        if (/^[0-9a-fA-F]{3}$/.test(clean)) {
            return {
                r: parseInt(clean[0] + clean[0], 16),
                g: parseInt(clean[1] + clean[1], 16),
                b: parseInt(clean[2] + clean[2], 16),
            };
        }
        if (/^[0-9a-fA-F]{6}$/.test(clean)) {
            return {
                r: parseInt(clean.slice(0, 2), 16),
                g: parseInt(clean.slice(2, 4), 16),
                b: parseInt(clean.slice(4, 6), 16),
            };
        }
        return null;
    }

    function rgbToHex(r, g, b) {
        const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
        return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    }

    function rgbToHsl(r, g, b) {
        r /= 255;
        g /= 255;
        b /= 255;
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        let h = 0;
        let s = 0;
        const l = (max + min) / 2;

        if (max !== min) {
            const d = max - min;
            s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
            switch (max) {
                case r:
                    h = (g - b) / d + (g < b ? 6 : 0);
                    break;
                case g:
                    h = (b - r) / d + 2;
                    break;
                default:
                    h = (r - g) / d + 4;
                    break;
            }
            h /= 6;
        }
        return { h: h * 360, s, l };
    }

    function hslToRgb(h, s, l) {
        h = ((h % 360) + 360) % 360 / 360;
        if (s === 0) {
            const v = Math.round(l * 255);
            return { r: v, g: v, b: v };
        }
        const hue2rgb = (p, q, t) => {
            if (t < 0) t += 1;
            if (t > 1) t -= 1;
            if (t < 1 / 6) return p + (q - p) * 6 * t;
            if (t < 1 / 2) return q;
            if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
            return p;
        };
        const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const p = 2 * l - q;
        return {
            r: Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
            g: Math.round(hue2rgb(p, q, h) * 255),
            b: Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
        };
    }

    function applyThemeRgb(rgb) {
        const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
        const root = document.documentElement;
        root.style.setProperty("--album-bg", hex);
        root.style.setProperty("--album-bg-rgb", `${rgb.r}, ${rgb.g}, ${rgb.b}`);
        const themeMeta = document.querySelector('meta[name="theme-color"]');
        if (themeMeta) themeMeta.setAttribute("content", hex);
    }

    /**
     * Sculpt any raw RGB sample into a deep, muted editorial album backdrop
     * (deep slate navy, warm espresso, dark olive, muted plum, or matte charcoal).
     */
    function toDeepMutedEditorialRgb(rawRgb) {
        const hsl = rgbToHsl(rawRgb.r, rawRgb.g, rawRgb.b);
        // Preserve grayscale/monochrome photos as rich matte charcoal
        const targetSat = hsl.s < 0.08 ? Math.min(hsl.s, 0.06) : Math.max(0.16, Math.min(hsl.s * 0.62, 0.34));
        const targetLight = 0.13;
        return hslToRgb(hsl.h, targetSat, targetLight);
    }

    function extractDominantThemeFromUrl(imgUrl) {
        return new Promise((resolve) => {
            const probe = new Image();
            probe.crossOrigin = "anonymous";
            probe.referrerPolicy = "no-referrer";

            probe.onload = () => {
                try {
                    const size = 48;
                    const canvas = document.createElement("canvas");
                    canvas.width = size;
                    canvas.height = size;
                    const ctx = canvas.getContext("2d", { willReadFrequently: true });
                    if (!ctx) {
                        resolve(null);
                        return;
                    }
                    ctx.drawImage(probe, 0, 0, size, size);
                    const { data } = ctx.getImageData(0, 0, size, size);

                    // Quantized bucket voting weighted toward rich mid-tones
                    const buckets = new Map();
                    let fallbackR = 0;
                    let fallbackG = 0;
                    let fallbackB = 0;
                    let fallbackCount = 0;

                    for (let i = 0; i < data.length; i += 4) {
                        const a = data[i + 3];
                        if (a < 200) continue;
                        const r = data[i];
                        const g = data[i + 1];
                        const b = data[i + 2];

                        fallbackR += r;
                        fallbackG += g;
                        fallbackB += b;
                        fallbackCount++;

                        const { s, l } = rgbToHsl(r, g, b);
                        // Skip blown highlights or pure crushed blacks
                        if (l < 0.07 || l > 0.9) continue;

                        const br = r >> 4;
                        const bg = g >> 4;
                        const bb = b >> 4;
                        const key = (br << 8) | (bg << 4) | bb;
                        const weight = 1 + s * 2.2;

                        const entry = buckets.get(key) || { w: 0, r: 0, g: 0, b: 0 };
                        entry.w += weight;
                        entry.r += r * weight;
                        entry.g += g * weight;
                        entry.b += b * weight;
                        buckets.set(key, entry);
                    }

                    let best = null;
                    for (const entry of buckets.values()) {
                        if (!best || entry.w > best.w) best = entry;
                    }

                    let dominant;
                    if (best && best.w > 0) {
                        dominant = { r: best.r / best.w, g: best.g / best.w, b: best.b / best.w };
                    } else if (fallbackCount > 0) {
                        dominant = {
                            r: fallbackR / fallbackCount,
                            g: fallbackG / fallbackCount,
                            b: fallbackB / fallbackCount,
                        };
                    } else {
                        resolve(null);
                        return;
                    }

                    resolve(toDeepMutedEditorialRgb(dominant));
                } catch (_) {
                    // Cross-origin canvas read blocked; gracefully fall back to default theme
                    resolve(null);
                }
            };

            probe.onerror = () => resolve(null);
            probe.src = imgUrl;
        });
    }

    /* =========================================================
       GOOGLE APPS SCRIPT FETCHER (ZERO API KEY, AUTO-SYNCING)
       ========================================================= */
    async function fetchAppsScriptFolderImages(scriptUrl, folderId) {
        const url = new URL(scriptUrl);
        if (folderId) {
            url.searchParams.set("folderId", folderId);
        }

        // Keep as a simple GET with no custom headers so Apps Script 302 redirect works cleanly with CORS
        const res = await fetch(url.toString(), { method: "GET", redirect: "follow" });
        if (!res.ok) {
            throw new Error(`Apps Script responded with HTTP ${res.status}`);
        }

        const data = await res.json();
        if (data && data.ok === false) {
            throw new Error(data.error || "Apps Script returned an error");
        }

        const rawFiles = Array.isArray(data?.files) ? data.files : Array.isArray(data) ? data : [];
        return rawFiles
            .filter((f) => f && f.id)
            .map((f) => ({
                id: String(f.id),
                width: Number(f.width) || 0,
                height: Number(f.height) || 0,
            }));
    }

    /* =========================================================
       GOOGLE DRIVE API v3 FETCHER (PAGINATED)
       ========================================================= */
    async function fetchDriveFolderImages(folderId, apiKey) {
        const files = [];
        let pageToken = "";
        const query = `'${folderId}' in parents and mimeType contains 'image/' and trashed = false`;

        do {
            const params = new URLSearchParams({
                q: query,
                fields: "nextPageToken,files(id,name,mimeType,imageMediaMetadata(width,height))",
                orderBy: "name",
                pageSize: "100",
                supportsAllDrives: "true",
                includeItemsFromAllDrives: "true",
                key: apiKey,
            });
            if (pageToken) {
                params.set("pageToken", pageToken);
            }

            const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`);
            if (!res.ok) {
                let errMsg = `Google Drive API responded with HTTP ${res.status}`;
                try {
                    const errBody = await res.json();
                    if (errBody?.error?.message) errMsg = errBody.error.message;
                } catch (_) {}
                throw new Error(errMsg);
            }

            const data = await res.json();
            if (Array.isArray(data.files)) {
                for (const f of data.files) {
                    const w = Number(f.imageMediaMetadata?.width) || 0;
                    const h = Number(f.imageMediaMetadata?.height) || 0;
                    files.push({
                        id: f.id,
                        width: w,
                        height: h,
                    });
                }
            }
            pageToken = data.nextPageToken || "";
        } while (pageToken);

        return files;
    }

    /* =========================================================
       SHORTEST-COLUMN PURE-VISUAL MASONRY GRID
       ========================================================= */
    function getColumnCount() {
        const w = window.innerWidth;
        if (w >= 1120) return 4;
        if (w >= 640) return 3;
        return 2;
    }

    function initColumns(count) {
        currentColumnCount = count;
        columnElements = [];
        columnHeights = new Array(count).fill(0);
        masonryGrid.innerHTML = "";

        for (let i = 0; i < count; i++) {
            const col = document.createElement("div");
            col.className = "masonry-col";
            masonryGrid.appendChild(col);
            columnElements.push(col);
        }
    }

    function getShortestColumnIndex() {
        let minIdx = 0;
        for (let i = 1; i < columnHeights.length; i++) {
            if (columnHeights[i] < columnHeights[minIdx]) {
                minIdx = i;
            }
        }
        return minIdx;
    }

    function createPhotoCard(photo, index, colIdx) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "photo-card is-loading";
        card.setAttribute("aria-label", `View photograph ${index + 1}`);

        // Preserve natural aspect ratio (portrait/landscape mix) before image loads
        const aspect = photo.width > 0 && photo.height > 0 ? photo.width / photo.height : 0.8;
        const initialRatioHeight = 1 / aspect;
        card.style.aspectRatio = `${aspect}`;

        const img = document.createElement("img");
        img.className = "photo-card-img";
        img.src = driveThumbUrl(photo, 800);
        img.alt = "";
        img.loading = "lazy";
        img.decoding = "async";
        img.referrerPolicy = "no-referrer";
        img.draggable = false;

        img.addEventListener("load", () => {
            if (!(photo.width > 0 && photo.height > 0) && img.naturalWidth && img.naturalHeight) {
                photo.width = img.naturalWidth;
                photo.height = img.naturalHeight;
                const realAspect = img.naturalWidth / img.naturalHeight;
                card.style.aspectRatio = `${realAspect}`;
                if (typeof colIdx === "number" && columnHeights[colIdx] !== undefined) {
                    columnHeights[colIdx] += 1 / realAspect - initialRatioHeight;
                }
            }
            card.classList.remove("is-loading");
            img.classList.add("is-loaded");
        });

        img.addEventListener("error", () => {
            card.classList.remove("is-loading");
        });

        // Transparent protective overlay blocking casual save / long-press
        const shield = document.createElement("div");
        shield.className = "photo-shield";
        shield.setAttribute("aria-hidden", "true");

        card.appendChild(img);
        card.appendChild(shield);

        card.addEventListener("click", () => openLightbox(index));
        return { card, ratioHeight: initialRatioHeight };
    }

    function renderNextBatch() {
        if (!allPhotos.length) return;
        const nextEnd = Math.min(renderedCount + BATCH_SIZE, allPhotos.length);

        for (let i = renderedCount; i < nextEnd; i++) {
            const colIdx = getShortestColumnIndex();
            const { card, ratioHeight } = createPhotoCard(allPhotos[i], i, colIdx);
            columnElements[colIdx].appendChild(card);
            columnHeights[colIdx] += ratioHeight;
        }

        renderedCount = nextEnd;
        loadMoreWrap.hidden = renderedCount >= allPhotos.length;
    }

    function rebuildGridForBreakpoint() {
        const nextCols = getColumnCount();
        if (nextCols === currentColumnCount || renderedCount === 0) return;
        const targetCount = renderedCount;
        renderedCount = 0;
        initColumns(nextCols);

        for (let i = 0; i < targetCount; i++) {
            const colIdx = getShortestColumnIndex();
            const { card, ratioHeight } = createPhotoCard(allPhotos[i], i, colIdx);
            columnElements[colIdx].appendChild(card);
            columnHeights[colIdx] += ratioHeight;
        }
        renderedCount = targetCount;
    }

    /* =========================================================
       FULL-SCREEN DARK VIEW-ONLY LIGHTBOX
       ========================================================= */
    function preloadLightboxNeighbor(index) {
        if (!allPhotos.length) return;
        const photo = allPhotos[(index + allPhotos.length) % allPhotos.length];
        if (!photo) return;
        const img = new Image();
        img.referrerPolicy = "no-referrer";
        img.src = driveThumbUrl(photo, 1400);
    }

    function updateLightboxImage() {
        const photo = allPhotos[lightboxIndex];
        if (!photo) return;

        lightboxImg.classList.remove("is-loaded");
        lightboxSpinner.hidden = false;

        const targetUrl = driveThumbUrl(photo, 1400);
        lightboxImg.onload = () => {
            lightboxSpinner.hidden = true;
            lightboxImg.classList.add("is-loaded");
        };
        lightboxImg.onerror = () => {
            lightboxSpinner.hidden = true;
        };
        lightboxImg.src = targetUrl;
        lightboxCounter.textContent = `${lightboxIndex + 1} / ${allPhotos.length}`;

        preloadLightboxNeighbor(lightboxIndex + 1);
        preloadLightboxNeighbor(lightboxIndex - 1);
    }

    function openLightbox(index) {
        if (!allPhotos.length) return;
        lightboxIndex = ((index % allPhotos.length) + allPhotos.length) % allPhotos.length;
        lightbox.hidden = false;
        document.body.style.overflow = "hidden";
        updateLightboxImage();
    }

    function closeLightbox() {
        lightbox.hidden = true;
        document.body.style.overflow = "";
    }

    function stepLightbox(delta) {
        if (!allPhotos.length) return;
        lightboxIndex = (lightboxIndex + delta + allPhotos.length) % allPhotos.length;
        updateLightboxImage();
    }

    function initLightboxControls() {
        lightboxClose?.addEventListener("click", closeLightbox);
        lightboxPrev?.addEventListener("click", () => stepLightbox(-1));
        lightboxNext?.addEventListener("click", () => stepLightbox(1));

        lightbox?.addEventListener("click", (e) => {
            if (e.target === lightbox) closeLightbox();
        });

        document.addEventListener("keydown", (e) => {
            if (lightbox.hidden) return;
            if (e.key === "Escape") closeLightbox();
            if (e.key === "ArrowLeft") stepLightbox(-1);
            if (e.key === "ArrowRight") stepLightbox(1);
        });

        // Mobile touch swipe navigation
        let touchStartX = 0;
        let touchStartY = 0;
        lightbox?.addEventListener(
            "touchstart",
            (e) => {
                touchStartX = e.changedTouches[0].clientX;
                touchStartY = e.changedTouches[0].clientY;
            },
            { passive: true }
        );
        lightbox?.addEventListener(
            "touchend",
            (e) => {
                const dx = e.changedTouches[0].clientX - touchStartX;
                const dy = e.changedTouches[0].clientY - touchStartY;
                if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
                    stepLightbox(dx < 0 ? 1 : -1);
                }
            },
            { passive: true }
        );
    }

    /* =========================================================
       HERO & CLOSING BANNER HELPERS
       ========================================================= */
    function setBannerImage(imgEl, photoOrId, width) {
        if (!imgEl || !photoOrId) return "";
        const url = driveThumbUrl(photoOrId, width);
        imgEl.onload = () => imgEl.classList.add("is-loaded");
        imgEl.src = url;
        return url;
    }

    function pickBestWidePhoto(photos, excludeId, fromEnd) {
        if (!photos.length) return null;
        const ordered = fromEnd ? [...photos].reverse() : photos;
        const wide = ordered.find((p) => p.id !== excludeId && p.width > p.height);
        if (wide) return wide;
        const fallbackDifferent = ordered.find((p) => p.id !== excludeId);
        return fallbackDifferent || ordered[0];
    }

    function showStatus(title, htmlMessage) {
        statusTitle.textContent = title;
        statusText.innerHTML = htmlMessage;
        statusBox.hidden = false;
    }

    function hideStatus() {
        statusBox.hidden = true;
    }

    /* =========================================================
       MAIN INITIALIZATION
       ========================================================= */
    async function initAlbum() {
        initViewOnlyProtection();
        initLightboxControls();

        const defaultRgb = parseHexColor(DEFAULT_THEME_HEX);
        if (defaultRgb) applyThemeRgb(defaultRgb);

        // Load albums.json
        let config;
        try {
            const res = await fetch("albums.json", { cache: "no-store" });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            config = await res.json();
        } catch (err) {
            showStatus(
                "Album Configuration Missing",
                "Could not load <span class=\"album-status-code\">albums.json</span>. Make sure the site is served over HTTP/HTTPS."
            );
            return;
        }

        const albums = Array.isArray(config.albums) ? config.albums : [];
        if (!albums.length) {
            showStatus("No Albums Configured", "Add an album entry inside <span class=\"album-status-code\">albums.json</span>.");
            return;
        }

        const urlParams = new URLSearchParams(window.location.search);
        const requestedId = urlParams.get("album");
        const album = (requestedId && albums.find((a) => a.id === requestedId)) || albums[0];

        // Set page metadata & editorial hero typography
        const title = album.title || "HARI ART PHOTOGRAPHY";
        const subtitle = album.subtitle || "• CAPTURED BY HARITH NIRMAL •";
        const year = album.copyrightYear || String(new Date().getFullYear());
        const showHeroBanner = album.heroBanner !== false;

        document.title = `${title} — Hari Art Photography`;
        albumTitleEl.textContent = title;
        albumSubtitleEl.textContent = subtitle;
        copyrightEl.textContent = `© ${year} | Hari Art Photography. All Rights Reserved.`;

        if (!showHeroBanner) {
            albumHeroEl?.classList.add("is-minimal");
            closingSection?.classList.add("is-compact");
        }

        // Render editorial event story & tags if provided
        if (albumStoryEl && albumStoryBodyEl) {
            const paragraphs = Array.isArray(album.description)
                ? album.description
                : typeof album.description === "string" && album.description.trim()
                ? [album.description.trim()]
                : [];
            const tags = Array.isArray(album.tags) ? album.tags.filter(Boolean) : [];

            if (paragraphs.length > 0 || tags.length > 0) {
                albumStoryBodyEl.innerHTML = "";
                paragraphs.forEach((text) => {
                    const pEl = document.createElement("p");
                    pEl.textContent = text;
                    albumStoryBodyEl.appendChild(pEl);
                });
                if (albumStoryTagsEl && tags.length > 0) {
                    albumStoryTagsEl.textContent = tags.join("  ");
                    albumStoryTagsEl.hidden = false;
                }
                albumStoryEl.hidden = false;
            }
        }

        // Render optional client booking CTA (WhatsApp + Main Photography Site)
        if (album.bookingCta && bookingCtaSection) {
            const cta = album.bookingCta;
            if (bookingEyebrowEl) bookingEyebrowEl.textContent = cta.eyebrow || "BOOK YOUR SESSION";
            if (bookingHeadingEl) bookingHeadingEl.textContent = cta.heading || "Book Your Photoshoot";
            if (bookingTextEl) bookingTextEl.textContent = cta.text || "";

            const waNum = String(cta.whatsappNumber || "94750750252").replace(/[^\d]/g, "");
            const waMsg = cta.whatsappText || `Hi Harith! I viewed your ${title} showcase and would like to inquire about booking a shoot.`;
            if (bookingWhatsappBtn) {
                bookingWhatsappBtn.href = `https://wa.me/${waNum}?text=${encodeURIComponent(waMsg)}`;
            }
            if (bookingWhatsappLabel) {
                bookingWhatsappLabel.textContent = cta.whatsappLabel || "Book via WhatsApp";
            }
            if (bookingPortfolioBtn) {
                bookingPortfolioBtn.href = cta.portfolioHref || "photography.html";
            }
            if (bookingPortfolioLabel) {
                bookingPortfolioLabel.textContent = cta.portfolioLabel || "MORE WORK";
            }
            bookingCtaSection.hidden = false;
            if (albumMoreWorkEl) {
                albumMoreWorkEl.hidden = false;
            }
        }

        // Apply explicit themeColor immediately if configured
        const manualThemeRgb = parseHexColor(album.themeColor);
        if (manualThemeRgb) {
            applyThemeRgb(manualThemeRgb);
        }

        // If coverImageId is manually set, show hero immediately (when enabled) and extract adaptive theme if needed
        let activeCover = album.coverImageId ? { id: album.coverImageId } : null;
        if (activeCover) {
            if (showHeroBanner) {
                setBannerImage(heroImg, activeCover, 1600);
            }
            if (!manualThemeRgb) {
                extractDominantThemeFromUrl(driveThumbUrl(activeCover, 200)).then((extracted) => {
                    if (extracted) applyThemeRgb(extracted);
                });
            }
        }

        // Fetch Google Drive folder photos via Apps Script (zero API key), Drive API v3, or pre-configured photos
        const appsScriptUrl = (album.appsScriptUrl || config.appsScriptUrl || "").trim();
        const apiKey = (album.googleDriveApiKey || config.googleDriveApiKey || "").trim();

        if (appsScriptUrl) {
            showStatus("Loading Gallery", "Preparing high-resolution album frames...");
            try {
                allPhotos = await fetchAppsScriptFolderImages(appsScriptUrl, (album.driveFolderId || "").trim());
            } catch (err) {
                closingSection.classList.add("is-compact");
                showStatus(
                    "Unable to Load Album",
                    "Ensure your Google Apps Script Web App is deployed with <strong>Who has access: Anyone</strong>, the folder is shared as <strong>Anyone with the link (Viewer)</strong>, and <span class=\"album-status-code\">appsScriptUrl</span> in <span class=\"album-status-code\">albums.json</span> ends with <span class=\"album-status-code\">/exec</span>."
                );
                return;
            }
        } else if (apiKey) {
            if (!album.driveFolderId) {
                closingSection.classList.add("is-compact");
                showStatus(
                    "Missing Drive Folder ID",
                    "Set <span class=\"album-status-code\">driveFolderId</span> for this album inside <span class=\"album-status-code\">albums.json</span>."
                );
                return;
            }
            showStatus("Loading Gallery", "Preparing high-resolution album frames...");
            try {
                allPhotos = await fetchDriveFolderImages(album.driveFolderId.trim(), apiKey);
            } catch (err) {
                closingSection.classList.add("is-compact");
                showStatus(
                    "Unable to Load Album",
                    "Ensure the Google Drive folder is shared as <strong>Anyone with the link (Viewer)</strong> and that your Google Drive API v3 key in <span class=\"album-status-code\">albums.json</span> is active."
                );
                return;
            }
        } else if (Array.isArray(album.photos) && album.photos.length > 0) {
            allPhotos = album.photos;
        } else {
            closingSection.classList.add("is-compact");
            showStatus(
                "Connect Google Drive Folder",
                "Deploy <span class=\"album-status-code\">scripts/google-apps-script.gs</span> as a Web App at <strong>script.google.com</strong> (no API key needed) and paste its <span class=\"album-status-code\">/exec</span> URL into <span class=\"album-status-code\">appsScriptUrl</span> inside <span class=\"album-status-code\">albums.json</span>."
            );
            return;
        }

        if (!allPhotos.length) {
            closingSection.classList.add("is-compact");
            showStatus("No Photographs Found", "This Google Drive folder does not contain any publicly viewable images yet.");
            return;
        }

        hideStatus();

        // Auto-select cover image for hero banner (when enabled) and adaptive theme extraction
        if (!activeCover) {
            activeCover = pickBestWidePhoto(allPhotos, null, false);
            if (activeCover) {
                if (showHeroBanner) {
                    setBannerImage(heroImg, activeCover, 1600);
                }
                if (!manualThemeRgb) {
                    const extracted = await extractDominantThemeFromUrl(driveThumbUrl(activeCover, 200));
                    if (extracted) applyThemeRgb(extracted);
                }
            }
        }

        // Select closing banner highlight photo only when hero/closing banners are enabled
        if (showHeroBanner) {
            const closingPhoto = album.closingImageId
                ? { id: album.closingImageId }
                : pickBestWidePhoto(allPhotos, activeCover?.id || null, true);

            if (closingPhoto) {
                setBannerImage(closingImg, closingPhoto, 1600);
            } else {
                closingSection.classList.add("is-compact");
            }
        }

        // Render initial 36-photo batch in shortest-column masonry grid
        initColumns(getColumnCount());
        renderNextBatch();

        loadMoreBtn?.addEventListener("click", renderNextBatch);

        let resizeTimer = null;
        window.addEventListener("resize", () => {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(rebuildGridForBreakpoint, 180);
        });
    }

    document.addEventListener("DOMContentLoaded", initAlbum);
})();
