/**
 * Hari Art Photography — View-Only Sub-Path Photography Album System (/albums)
 *
 * - Mounted under /albums and /albums/:slug (supports custom domain root & subpath hosting)
 * - Manual expanding-card FLIP carousel (~750ms cubic-bezier(0.76, 0, 0.24, 1)), zero autoplay
 * - Featured (featured: true) vs. Private direct-link (featured: false) album views
 * - Adaptive muted dominant color extraction from cover photos (600ms color morph)
 * - Google Drive API v3 (and Apps Script fallback) with in-memory Map cache keyed by driveFolderId
 * - High-density pure-visual masonry grid (36 photos/batch + Load More) & dark view-only lightbox
 */
(function () {
    "use strict";

    const BATCH_SIZE = 36;
    const DEFAULT_THEME_HEX = "#12161C";
    const FLIP_DURATION_MS = 750;
    const FLIP_EASING = "cubic-bezier(0.76, 0, 0.24, 1)";
    const HERO_CYCLE_INTERVAL_MS = 4500;
    const ALBUMS_BASE = (window.__ALBUMS_BASE__ || "/albums").replace(/\/$/, "");

    // DOM References
    const brandHomeLink = document.getElementById("brand-home-link");
    const categoryTabsEl = document.getElementById("category-tabs");
    const footerHomeLink = document.getElementById("footer-home-link");
    const notFoundEl = document.getElementById("album-not-found");
    const returnToAlbumsBtn = document.getElementById("return-to-albums-btn");
    const albumShell = document.getElementById("album-shell");

    const albumHero = document.getElementById("album-hero");
    const heroCoverPrev = document.getElementById("hero-cover-prev");
    const heroCoverImg = document.getElementById("hero-cover-img");
    const heroCopy = document.getElementById("hero-copy");
    const heroMeta = document.getElementById("hero-meta");
    const heroTitle = document.getElementById("hero-title");
    const heroDescription = document.getElementById("hero-description");
    const viewAlbumBtn = document.getElementById("view-album-btn");
    const copyLinkBtn = document.getElementById("copy-link-btn");
    const copyToast = document.getElementById("copy-toast");

    const carouselWrap = document.getElementById("hero-carousel-wrap");
    const carouselTrack = document.getElementById("carousel-track");
    const carouselPrevBtn = document.getElementById("carousel-prev");
    const carouselNextBtn = document.getElementById("carousel-next");
    const carouselProgressFill = document.getElementById("carousel-progress-fill");
    const carouselCounter = document.getElementById("carousel-counter");

    const gridSection = document.getElementById("album-grid-section");
    const gridStatus = document.getElementById("grid-status");
    const gridStatusTitle = document.getElementById("grid-status-title");
    const gridStatusText = document.getElementById("grid-status-text");
    const masonryGrid = document.getElementById("masonry-grid");
    const loadMoreWrap = document.getElementById("load-more-wrap");
    const loadMoreBtn = document.getElementById("load-more-btn");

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

    // In-memory caches (keyed by driveFolderId & coverUrl)
    const driveCache = new Map();
    const themeCache = new Map();

    // App State
    let appConfig = null;
    let allAlbums = [];
    let allFeaturedAlbums = [];
    let featuredAlbums = [];
    let activeCategory = "All";
    let activeAlbum = null;
    let activeFeaturedIndex = 0;
    let isFlipping = false;
    let loadGeneration = 0;

    let heroCycleTimer = null;
    let heroSlideIndex = 0;

    let currentPhotos = [];
    let renderedCount = 0;
    let currentColumnCount = 0;
    let columnElements = [];
    let columnHeights = [];
    let lightboxIndex = 0;
    let toastTimer = null;

    /* =========================================================
       STRICT VIEW-ONLY PROTECTION
       ========================================================= */
    function initViewOnlyProtection() {
        document.addEventListener("contextmenu", (e) => e.preventDefault());
        document.addEventListener("dragstart", (e) => e.preventDefault());
        document.addEventListener("selectstart", (e) => e.preventDefault());
        document.addEventListener("keydown", (e) => {
            const key = e.key ? e.key.toLowerCase() : "";
            if ((e.ctrlKey || e.metaKey) && (key === "s" || key === "u")) {
                e.preventDefault();
            }
        });
    }

    /* =========================================================
       SUB-PATH ROUTING & HOME LINK RESOLUTION
       ========================================================= */
    function resolveMainPhotographyUrl() {
        // On custom domain (harithnirmalphotography.com/albums), root "/" is the main photography site.
        // On a GitHub Pages repo subpath (/harith-nirmal-portfolio/albums), photography.html is the main photography page.
        if (ALBUMS_BASE === "/albums") {
            return "/";
        }
        const prefix = ALBUMS_BASE.replace(/\/albums$/, "");
        return `${prefix}/photography.html`;
    }

    function getSlugFromLocation() {
        const path = location.pathname;
        const escaped = ALBUMS_BASE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const match = path.match(new RegExp(`^${escaped}/([^/?#]+)`));
        if (match && match[1] && match[1] !== "index.html") {
            return decodeURIComponent(match[1]);
        }
        // Optional query fallback (?slug=...)
        const params = new URLSearchParams(location.search);
        return params.get("slug") || params.get("album") || "";
    }

    function albumShareUrl(slug) {
        return `${window.location.origin}${ALBUMS_BASE}/${encodeURIComponent(slug)}`;
    }

    function syncBrowserUrl(slug, replace) {
        const nextPath = `${ALBUMS_BASE}/${encodeURIComponent(slug)}`;
        if (location.pathname === nextPath) return;
        try {
            if (replace) {
                window.history.replaceState({ slug }, "", nextPath);
            } else {
                window.history.pushState({ slug }, "", nextPath);
            }
        } catch (_) {}
    }

    /* =========================================================
       GOOGLE DRIVE IMAGE URL HELPERS
       ========================================================= */
    function driveThumbUrl(photoOrId, width) {
        if (!photoOrId) return "";
        if (typeof photoOrId === "object") {
            if (photoOrId.customSrc) return photoOrId.customSrc;
            if (!photoOrId.id) return "";
            return `https://drive.google.com/thumbnail?id=${encodeURIComponent(photoOrId.id)}&sz=w${width}`;
        }
        return `https://drive.google.com/thumbnail?id=${encodeURIComponent(photoOrId)}&sz=w${width}`;
    }

    function getAlbumCoverUrl(album, width) {
        if (album.coverImageId) {
            return driveThumbUrl(album.coverImageId, width);
        }
        const cached = album.driveFolderId ? driveCache.get(album.driveFolderId) : null;
        if (cached && cached.length > 0) {
            return driveThumbUrl(cached[0], width);
        }
        return album.fallbackCover || "";
    }

    /* =========================================================
       ADAPTIVE MUTED DOMINANT COLOR THEME ENGINE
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
        h = (((h % 360) + 360) % 360) / 360;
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

    function toDeepMutedEditorialRgb(rawRgb) {
        const hsl = rgbToHsl(rawRgb.r, rawRgb.g, rawRgb.b);
        const targetSat = hsl.s < 0.08 ? Math.min(hsl.s, 0.06) : Math.max(0.16, Math.min(hsl.s * 0.62, 0.34));
        return hslToRgb(hsl.h, targetSat, 0.125);
    }

    function applyThemeRgb(rgb) {
        const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
        const root = document.documentElement;
        root.style.setProperty("--album-bg", hex);
        root.style.setProperty("--album-bg-rgb", `${rgb.r}, ${rgb.g}, ${rgb.b}`);
        const themeMeta = document.querySelector('meta[name="theme-color"]');
        if (themeMeta) themeMeta.setAttribute("content", hex);
    }

    function extractDominantThemeFromUrl(imgUrl) {
        if (!imgUrl) return Promise.resolve(null);
        if (themeCache.has(imgUrl)) return Promise.resolve(themeCache.get(imgUrl));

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

                    const buckets = new Map();
                    let fbR = 0;
                    let fbG = 0;
                    let fbB = 0;
                    let fbCount = 0;

                    for (let i = 0; i < data.length; i += 4) {
                        if (data[i + 3] < 200) continue;
                        const r = data[i];
                        const g = data[i + 1];
                        const b = data[i + 2];
                        fbR += r;
                        fbG += g;
                        fbB += b;
                        fbCount++;

                        const { s, l } = rgbToHsl(r, g, b);
                        if (l < 0.07 || l > 0.9) continue;

                        const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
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

                    const dominant =
                        best && best.w > 0
                            ? { r: best.r / best.w, g: best.g / best.w, b: best.b / best.w }
                            : fbCount > 0
                            ? { r: fbR / fbCount, g: fbG / fbCount, b: fbB / fbCount }
                            : null;

                    if (!dominant) {
                        resolve(null);
                        return;
                    }
                    const muted = toDeepMutedEditorialRgb(dominant);
                    themeCache.set(imgUrl, muted);
                    resolve(muted);
                } catch (_) {
                    resolve(null);
                }
            };

            probe.onerror = () => resolve(null);
            probe.src = imgUrl;
        });
    }

    async function applyAlbumTheme(album, sampleUrl) {
        const manualRgb = parseHexColor(album.themeColor);
        if (manualRgb) {
            applyThemeRgb(manualRgb);
            return;
        }
        const extracted = await extractDominantThemeFromUrl(sampleUrl);
        if (extracted) {
            applyThemeRgb(extracted);
        } else {
            const fallback = parseHexColor(DEFAULT_THEME_HEX);
            if (fallback) applyThemeRgb(fallback);
        }
    }

    /* =========================================================
       GOOGLE DRIVE API v3 + APPS SCRIPT FETCHER (WITH MAP CACHE)
       ========================================================= */
    async function fetchDriveApiV3(folderId, apiKey) {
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
            if (pageToken) params.set("pageToken", pageToken);

            const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`);
            if (!res.ok) {
                throw new Error(`Drive API HTTP ${res.status}`);
            }
            const data = await res.json();
            if (Array.isArray(data.files)) {
                for (const f of data.files) {
                    files.push({
                        id: f.id,
                        width: Number(f.imageMediaMetadata?.width) || 0,
                        height: Number(f.imageMediaMetadata?.height) || 0,
                    });
                }
            }
            pageToken = data.nextPageToken || "";
        } while (pageToken);

        return files;
    }

    async function fetchAppsScript(scriptUrl, folderId) {
        const url = new URL(scriptUrl);
        if (folderId) url.searchParams.set("folderId", folderId);

        const res = await fetch(url.toString(), { method: "GET", redirect: "follow" });
        if (!res.ok) throw new Error(`Apps Script HTTP ${res.status}`);
        const data = await res.json();
        if (data && data.ok === false) throw new Error(data.error || "Apps Script error");

        const rawFiles = Array.isArray(data?.files) ? data.files : Array.isArray(data) ? data : [];
        return rawFiles
            .filter((f) => f && f.id)
            .map((f) => ({
                id: String(f.id),
                width: Number(f.width) || 0,
                height: Number(f.height) || 0,
            }));
    }

    async function loadAlbumPhotos(album) {
        const folderId = (album.driveFolderId || "").trim();
        if (Array.isArray(album.photos) && album.photos.length > 0 && !folderId) {
            return album.photos;
        }
        if (!folderId) return null;

        // Return cached Drive listing instantly from Map keyed by driveFolderId
        if (driveCache.has(folderId)) {
            return driveCache.get(folderId);
        }

        const apiKey = (album.googleDriveApiKey || appConfig?.googleDriveApiKey || "").trim();
        const appsScriptUrl = (album.appsScriptUrl || appConfig?.appsScriptUrl || "").trim();

        let photos = null;
        if (apiKey) {
            photos = await fetchDriveApiV3(folderId, apiKey);
        } else if (appsScriptUrl) {
            photos = await fetchAppsScript(appsScriptUrl, folderId);
        } else if (Array.isArray(album.photos) && album.photos.length > 0) {
            photos = album.photos;
        } else {
            return null;
        }

        driveCache.set(folderId, photos);
        return photos;
    }

    /* =========================================================
       PHOTOGRAPHY-TYPE CATEGORY TABS & FILTERING
       ========================================================= */
    function getCategories() {
        const configured =
            Array.isArray(appConfig?.categories) && appConfig.categories.length
                ? appConfig.categories
                : ["All", ...Array.from(new Set(allFeaturedAlbums.map((a) => a.category).filter(Boolean)))];

        return configured.filter((cat) => {
            if (!cat) return false;
            if (cat.toLowerCase() === "all") return true;
            return allFeaturedAlbums.some((a) => (a.category || "").toLowerCase() === cat.toLowerCase());
        });
    }

    function getFilteredFeaturedAlbums(category) {
        if (!category || category.toLowerCase() === "all") {
            return [...allFeaturedAlbums];
        }
        return allFeaturedAlbums.filter((a) => (a.category || "").toLowerCase() === category.toLowerCase());
    }

    function renderCategoryTabs() {
        if (!categoryTabsEl) return;
        const showTabs = Boolean(activeAlbum && activeAlbum.featured && notFoundEl.hidden);
        categoryTabsEl.hidden = !showTabs;
        if (!showTabs) return;

        const categories = getCategories();
        categoryTabsEl.innerHTML = "";

        categories.forEach((cat) => {
            const btn = document.createElement("button");
            btn.type = "button";
            const isActive = cat.toLowerCase() === activeCategory.toLowerCase();
            btn.className = "category-tab" + (isActive ? " is-active" : "");
            btn.textContent = cat;
            btn.setAttribute("data-category", cat);
            btn.setAttribute("aria-pressed", isActive ? "true" : "false");
            btn.addEventListener("click", () => selectCategory(cat));
            categoryTabsEl.appendChild(btn);
        });
    }

    async function selectCategory(category) {
        if (isFlipping) return;
        if (category.toLowerCase() === activeCategory.toLowerCase()) return;

        const nextList = getFilteredFeaturedAlbums(category);
        if (!nextList.length) return;

        activeCategory = category;
        featuredAlbums = nextList;
        renderCategoryTabs();

        const currentInNext = activeAlbum ? featuredAlbums.findIndex((a) => a.slug === activeAlbum.slug) : -1;
        if (currentInNext >= 0) {
            activeFeaturedIndex = currentInNext;
            renderCarousel();
            return;
        }

        const nextAlbum = featuredAlbums[0];
        heroCopy.classList.add("is-transitioning");
        gridSection.classList.add("is-fading");

        setTimeout(() => {
            heroCopy.classList.remove("is-transitioning");
        }, 180);

        await mountAlbum(nextAlbum, "push");
        gridSection.classList.remove("is-fading");
    }

    /* =========================================================
       HERO PRELOADING, CAROUSEL & ONE-BY-ONE HERO CYCLING
       ========================================================= */
    function preloadAdjacentCovers() {
        if (featuredAlbums.length <= 1) return;
        const nextIdx = (activeFeaturedIndex + 1) % featuredAlbums.length;
        const prevIdx = (activeFeaturedIndex - 1 + featuredAlbums.length) % featuredAlbums.length;

        [featuredAlbums[nextIdx], featuredAlbums[prevIdx]].forEach((alb) => {
            if (!alb) return;
            const url = getAlbumCoverUrl(alb, 1600);
            if (!url) return;
            const img = new Image();
            img.referrerPolicy = "no-referrer";
            img.src = url;
        });
    }

    function getUpcomingFeaturedAlbums() {
        if (featuredAlbums.length <= 1) return [];
        const upcoming = [];
        for (let offset = 1; offset < featuredAlbums.length; offset++) {
            const idx = (activeFeaturedIndex + offset) % featuredAlbums.length;
            upcoming.push({ album: featuredAlbums[idx], featuredIdx: idx });
        }
        return upcoming;
    }

    function renderCarousel() {
        const isFeaturedView = Boolean(activeAlbum && activeAlbum.featured && featuredAlbums.length > 0);
        const showCarousel = isFeaturedView && featuredAlbums.length > 1;
        albumHero.classList.toggle("is-private", !showCarousel);
        carouselWrap.hidden = !showCarousel;

        if (!showCarousel) return;

        const upcoming = getUpcomingFeaturedAlbums();
        carouselTrack.innerHTML = "";

        upcoming.forEach(({ album, featuredIdx }) => {
            const card = document.createElement("button");
            card.type = "button";
            card.className = "carousel-card";
            card.setAttribute("role", "listitem");
            card.setAttribute("data-slug", album.slug);
            card.setAttribute("aria-label", `Select ${album.title}`);

            const img = document.createElement("img");
            img.className = "carousel-card-img";
            img.src = getAlbumCoverUrl(album, 800);
            img.alt = "";
            img.draggable = false;
            img.referrerPolicy = "no-referrer";

            const shield = document.createElement("div");
            shield.className = "photo-shield";
            shield.setAttribute("aria-hidden", "true");

            const scrim = document.createElement("div");
            scrim.className = "carousel-card-scrim";
            scrim.setAttribute("aria-hidden", "true");

            const info = document.createElement("div");
            info.className = "carousel-card-info";

            const cat = document.createElement("span");
            cat.className = "carousel-card-cat";
            cat.textContent = album.category || "";

            const title = document.createElement("span");
            title.className = "carousel-card-title";
            title.textContent = album.title || "";

            info.appendChild(cat);
            info.appendChild(title);

            card.appendChild(img);
            card.appendChild(shield);
            card.appendChild(scrim);
            card.appendChild(info);

            card.addEventListener("click", () => {
                if (isFlipping) return;
                transitionToFeaturedAlbum(featuredIdx, card);
            });

            carouselTrack.appendChild(card);
        });

        const pct = ((activeFeaturedIndex + 1) / featuredAlbums.length) * 100;
        carouselProgressFill.style.width = `${pct}%`;
        carouselCounter.textContent = String(activeFeaturedIndex + 1).padStart(2, "0");

        preloadAdjacentCovers();
    }

    function updateHeroCopy(album) {
        const metaParts = [album.category, album.subtitle].filter(Boolean);
        heroMeta.textContent = metaParts.join(" • ");
        heroTitle.textContent = album.title || "HARI ART PHOTOGRAPHY";
        heroDescription.textContent = album.description || "";
        document.title = `${album.title} — Hari Art Photography`;
        const year = album.copyrightYear || "2026";
        copyrightEl.textContent = `© ${year} | Hari Art Photography. All Rights Reserved.`;
    }

    function setHeroBackdrop(url) {
        if (!url) {
            heroCoverImg.classList.remove("is-loaded");
            return;
        }
        if (heroCoverImg.getAttribute("src") === url && heroCoverImg.classList.contains("is-loaded")) {
            return;
        }
        if (heroCoverImg.src && heroCoverImg.classList.contains("is-loaded")) {
            heroCoverPrev.src = heroCoverImg.src;
            heroCoverPrev.classList.add("is-loaded");
        }
        heroCoverImg.style.transition = "none";
        heroCoverImg.classList.remove("is-loaded");
        void heroCoverImg.offsetWidth;
        heroCoverImg.style.transition = "";

        heroCoverImg.onload = () => {
            requestAnimationFrame(() => {
                heroCoverImg.classList.add("is-loaded");
            });
        };
        heroCoverImg.src = url;
    }

    function stopHeroCycle() {
        if (heroCycleTimer) {
            clearInterval(heroCycleTimer);
            heroCycleTimer = null;
        }
    }

    function preloadHeroSlide(photos, index) {
        if (!photos || !photos.length) return;
        const target = photos[((index % photos.length) + photos.length) % photos.length];
        const url = driveThumbUrl(target, 1600);
        if (!url) return;
        const img = new Image();
        img.referrerPolicy = "no-referrer";
        img.src = url;
    }

    function startHeroCycle(photos, expectedGeneration) {
        stopHeroCycle();
        if (!photos || photos.length <= 1) return;
        const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduceMotion) return;

        const coverId = activeAlbum?.coverImageId || "";
        const coverIdx = coverId ? photos.findIndex((p) => p && p.id === coverId) : 0;
        heroSlideIndex = coverIdx >= 0 ? coverIdx : -1;

        preloadHeroSlide(photos, heroSlideIndex + 1);

        heroCycleTimer = setInterval(() => {
            if (
                expectedGeneration !== loadGeneration ||
                isFlipping ||
                !lightbox.hidden ||
                document.hidden ||
                !notFoundEl.hidden ||
                !currentPhotos.length
            ) {
                return;
            }

            heroSlideIndex = (heroSlideIndex + 1) % photos.length;
            const nextUrl = driveThumbUrl(photos[heroSlideIndex], 1600);
            if (!nextUrl) return;

            const preloader = new Image();
            preloader.referrerPolicy = "no-referrer";
            preloader.onload = () => {
                if (expectedGeneration !== loadGeneration || isFlipping || !notFoundEl.hidden) return;
                setHeroBackdrop(nextUrl);
                preloadHeroSlide(photos, heroSlideIndex + 1);
            };
            preloader.src = nextUrl;
        }, HERO_CYCLE_INTERVAL_MS);
    }

    /* =========================================================
       SHARED-ELEMENT FLIP EXPANSION (~750ms)
       ========================================================= */
    function runCardFlipExpansion(sourceCardEl, coverUrl, onComplete) {
        const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (!sourceCardEl || !coverUrl || reduceMotion) {
            setHeroBackdrop(coverUrl);
            onComplete();
            return;
        }

        const rect = sourceCardEl.getBoundingClientRect();
        const heroRect = albumHero.getBoundingClientRect();

        // Hide the clicked card during FLIP so remaining cards slide forward cleanly
        sourceCardEl.style.opacity = "0";
        sourceCardEl.style.pointerEvents = "none";

        const clone = document.createElement("div");
        clone.className = "flip-expanding-card";
        clone.style.top = `${rect.top}px`;
        clone.style.left = `${rect.left}px`;
        clone.style.width = `${rect.width}px`;
        clone.style.height = `${rect.height}px`;
        clone.style.borderRadius = "14px";

        const img = document.createElement("img");
        img.src = coverUrl;
        img.alt = "";
        img.draggable = false;
        img.referrerPolicy = "no-referrer";
        clone.appendChild(img);
        document.body.appendChild(clone);

        // Slide remaining upcoming cards forward smoothly
        const allCards = Array.from(carouselTrack.querySelectorAll(".carousel-card"));
        const clickedIndex = allCards.indexOf(sourceCardEl);
        const shiftPx = rect.width + 16;
        allCards.forEach((c, idx) => {
            if (idx > clickedIndex) {
                c.style.transform = `translate3d(-${shiftPx}px, 0, 0)`;
            }
        });

        // Force layout before starting the 750ms FLIP expansion
        clone.getBoundingClientRect();

        const targetTop = Math.max(0, heroRect.top);
        const targetHeight = Math.max(window.innerHeight, heroRect.height);

        const anim = clone.animate(
            [
                {
                    top: `${rect.top}px`,
                    left: `${rect.left}px`,
                    width: `${rect.width}px`,
                    height: `${rect.height}px`,
                    borderRadius: "14px",
                },
                {
                    top: `${targetTop}px`,
                    left: "0px",
                    width: `${window.innerWidth}px`,
                    height: `${targetHeight}px`,
                    borderRadius: "0px",
                },
            ],
            {
                duration: FLIP_DURATION_MS,
                easing: FLIP_EASING,
                fill: "forwards",
            }
        );

        anim.onfinish = () => {
            heroCoverPrev.src = coverUrl;
            heroCoverPrev.classList.add("is-loaded");
            heroCoverImg.src = coverUrl;
            heroCoverImg.classList.add("is-loaded");
            clone.remove();
            onComplete();
        };
    }

    async function transitionToFeaturedAlbum(targetFeaturedIdx, clickedCardEl) {
        if (isFlipping || !featuredAlbums[targetFeaturedIdx]) return;
        isFlipping = true;
        stopHeroCycle();

        const targetAlbum = featuredAlbums[targetFeaturedIdx];
        const sourceCard =
            clickedCardEl || carouselTrack.querySelector(`.carousel-card[data-slug="${CSS.escape(targetAlbum.slug)}"]`);
        const nextCoverUrl = getAlbumCoverUrl(targetAlbum, 1600);
        const sampleThemeUrl = getAlbumCoverUrl(targetAlbum, 200);

        activeFeaturedIndex = targetFeaturedIdx;
        activeAlbum = targetAlbum;

        // Update browser URL silently via pushState
        syncBrowserUrl(targetAlbum.slug, false);

        // Animate hero copy & morph adaptive themeColor concurrently with FLIP
        heroCopy.classList.add("is-transitioning");
        gridSection.classList.add("is-fading");
        applyAlbumTheme(targetAlbum, sampleThemeUrl);

        setTimeout(() => {
            updateHeroCopy(targetAlbum);
            heroCopy.classList.remove("is-transitioning");
        }, 220);

        // Start fetching/rendering new grid in parallel
        const gridPromise = populateAlbumGallery(targetAlbum);

        runCardFlipExpansion(sourceCard, nextCoverUrl, () => {
            renderCarousel();
            isFlipping = false;
        });

        await gridPromise;
        gridSection.classList.remove("is-fading");
    }

    function stepFeatured(delta) {
        if (isFlipping || !activeAlbum || !activeAlbum.featured || featuredAlbums.length <= 1) return;
        const nextIdx = (activeFeaturedIndex + delta + featuredAlbums.length) % featuredAlbums.length;
        const targetSlug = featuredAlbums[nextIdx].slug;
        const cardEl = carouselTrack.querySelector(`.carousel-card[data-slug="${CSS.escape(targetSlug)}"]`);
        transitionToFeaturedAlbum(nextIdx, cardEl);
    }

    /* =========================================================
       SHORTEST-COLUMN PURE-VISUAL MASONRY GRID (36/BATCH)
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
            if (columnHeights[i] < columnHeights[minIdx]) minIdx = i;
        }
        return minIdx;
    }

    function createPhotoCard(photo, index, colIdx) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "photo-card is-loading";
        card.setAttribute("aria-label", `View photograph ${index + 1}`);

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

        const shield = document.createElement("div");
        shield.className = "photo-shield";
        shield.setAttribute("aria-hidden", "true");

        card.appendChild(img);
        card.appendChild(shield);
        card.addEventListener("click", () => openLightbox(index));

        return { card, ratioHeight: initialRatioHeight };
    }

    function renderNextBatch() {
        if (!currentPhotos.length) return;
        const nextEnd = Math.min(renderedCount + BATCH_SIZE, currentPhotos.length);
        for (let i = renderedCount; i < nextEnd; i++) {
            const colIdx = getShortestColumnIndex();
            const { card, ratioHeight } = createPhotoCard(currentPhotos[i], i, colIdx);
            columnElements[colIdx].appendChild(card);
            columnHeights[colIdx] += ratioHeight;
        }
        renderedCount = nextEnd;
        loadMoreWrap.hidden = renderedCount >= currentPhotos.length;
    }

    function rebuildGridForBreakpoint() {
        const nextCols = getColumnCount();
        if (nextCols === currentColumnCount || renderedCount === 0) return;
        const targetCount = renderedCount;
        renderedCount = 0;
        initColumns(nextCols);
        for (let i = 0; i < targetCount; i++) {
            const colIdx = getShortestColumnIndex();
            const { card, ratioHeight } = createPhotoCard(currentPhotos[i], i, colIdx);
            columnElements[colIdx].appendChild(card);
            columnHeights[colIdx] += ratioHeight;
        }
        renderedCount = targetCount;
    }

    function showGridStatus(title, html) {
        gridStatusTitle.textContent = title;
        gridStatusText.innerHTML = html;
        gridStatus.hidden = false;
    }

    function hideGridStatus() {
        gridStatus.hidden = true;
    }

    function pickWidePhoto(photos, excludeId, fromEnd) {
        if (!photos || !photos.length) return null;
        const list = fromEnd ? [...photos].reverse() : photos;
        const wide = list.find((p) => p.id !== excludeId && p.width > p.height);
        if (wide) return wide;
        return list.find((p) => p.id !== excludeId) || list[0];
    }

    function setClosingBanner(url) {
        if (!url) {
            closingSection.classList.add("is-compact");
            return;
        }
        closingSection.classList.remove("is-compact");
        closingImg.classList.remove("is-loaded");
        closingImg.onload = () => closingImg.classList.add("is-loaded");
        closingImg.src = url;
    }

    async function populateAlbumGallery(album) {
        const gen = ++loadGeneration;
        stopHeroCycle();
        currentPhotos = [];
        renderedCount = 0;
        masonryGrid.innerHTML = "";
        loadMoreWrap.hidden = true;

        if (!album.driveFolderId && !(Array.isArray(album.photos) && album.photos.length)) {
            showGridStatus(
                "Gallery Coming Soon",
                "Add a Google Drive folder ID for <span class=\"status-code\">" +
                    album.slug +
                    "</span> inside <span class=\"status-code\">albums/albums.json</span> to stream photographs automatically."
            );
            setClosingBanner(album.fallbackCover || "");
            return;
        }

        showGridStatus("Loading Photographs", "Preparing high-resolution frames...");

        let photos;
        try {
            photos = await loadAlbumPhotos(album);
        } catch (err) {
            if (gen !== loadGeneration) return;
            showGridStatus(
                "Unable to Load Album",
                "Check that this Google Drive folder is shared as <strong>Anyone with the link (Viewer)</strong> and that your Drive API key or Apps Script URL in <span class=\"status-code\">albums/albums.json</span> is active."
            );
            setClosingBanner(album.fallbackCover || "");
            return;
        }

        if (gen !== loadGeneration) return;

        if (!photos || !photos.length) {
            showGridStatus("No Photographs Found", "This album folder does not contain any publicly viewable images yet.");
            setClosingBanner(album.fallbackCover || "");
            return;
        }

        hideGridStatus();
        currentPhotos = photos;

        // If album had no explicit coverImageId, upgrade hero backdrop & adaptive color from first live Drive photo
        if (!album.coverImageId && photos[0]) {
            const firstCoverUrl = driveThumbUrl(photos[0], 1600);
            if (!isFlipping) {
                setHeroBackdrop(firstCoverUrl);
            }
            if (!album.themeColor) {
                applyAlbumTheme(album, driveThumbUrl(photos[0], 200));
            }
        }

        // Closing full-bleed wide highlight shot
        const closingPhoto = album.closingImageId
            ? { id: album.closingImageId }
            : pickWidePhoto(photos, album.coverImageId || photos[0]?.id || null, true);
        setClosingBanner(closingPhoto ? driveThumbUrl(closingPhoto, 1600) : album.fallbackCover || "");

        initColumns(getColumnCount());
        renderNextBatch();

        // Cycle the hero backdrop one-by-one through the selected album's photographs
        startHeroCycle(photos, gen);
    }

    /* =========================================================
       FULL-SCREEN DARK VIEW-ONLY LIGHTBOX
       ========================================================= */
    function preloadLightboxNeighbor(index) {
        if (!currentPhotos.length) return;
        const p = currentPhotos[(index + currentPhotos.length) % currentPhotos.length];
        if (!p) return;
        const img = new Image();
        img.referrerPolicy = "no-referrer";
        img.src = driveThumbUrl(p, 1400);
    }

    function updateLightboxImage() {
        const photo = currentPhotos[lightboxIndex];
        if (!photo) return;
        lightboxImg.classList.remove("is-loaded");
        lightboxSpinner.hidden = false;

        lightboxImg.onload = () => {
            lightboxSpinner.hidden = true;
            lightboxImg.classList.add("is-loaded");
        };
        lightboxImg.onerror = () => {
            lightboxSpinner.hidden = true;
        };
        lightboxImg.src = driveThumbUrl(photo, 1400);
        lightboxCounter.textContent = `${lightboxIndex + 1} / ${currentPhotos.length}`;

        preloadLightboxNeighbor(lightboxIndex + 1);
        preloadLightboxNeighbor(lightboxIndex - 1);
    }

    function openLightbox(index) {
        if (!currentPhotos.length) return;
        lightboxIndex = ((index % currentPhotos.length) + currentPhotos.length) % currentPhotos.length;
        lightbox.hidden = false;
        document.body.style.overflow = "hidden";
        updateLightboxImage();
    }

    function closeLightbox() {
        lightbox.hidden = true;
        document.body.style.overflow = "";
    }

    function stepLightbox(delta) {
        if (!currentPhotos.length) return;
        lightboxIndex = (lightboxIndex + delta + currentPhotos.length) % currentPhotos.length;
        updateLightboxImage();
    }

    /* =========================================================
       COPY SHARE LINK & TOAST
       ========================================================= */
    function showToast(message) {
        copyToast.textContent = message;
        copyToast.hidden = false;
        requestAnimationFrame(() => copyToast.classList.add("is-visible"));
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            copyToast.classList.remove("is-visible");
            setTimeout(() => {
                copyToast.hidden = true;
            }, 240);
        }, 2200);
    }

    async function copyActiveAlbumLink() {
        if (!activeAlbum) return;
        const shareUrl = albumShareUrl(activeAlbum.slug);
        try {
            await navigator.clipboard.writeText(shareUrl);
            showToast("Link copied");
        } catch (_) {
            const tmp = document.createElement("textarea");
            tmp.value = shareUrl;
            tmp.setAttribute("readonly", "");
            tmp.style.position = "fixed";
            tmp.style.opacity = "0";
            document.body.appendChild(tmp);
            tmp.select();
            try {
                document.execCommand("copy");
                showToast("Link copied");
            } catch (__) {
                showToast("Copy unavailable");
            }
            tmp.remove();
        }
    }

    /* =========================================================
       ROUTE RESOLUTION & INITIAL RENDER
       ========================================================= */
    async function mountAlbum(album, updateUrlMode) {
        stopHeroCycle();
        notFoundEl.hidden = true;
        albumShell.hidden = false;

        activeAlbum = album;
        if (album.featured) {
            let idx = featuredAlbums.findIndex((a) => a.slug === album.slug);
            if (idx < 0) {
                activeCategory = "All";
                featuredAlbums = [...allFeaturedAlbums];
                idx = featuredAlbums.findIndex((a) => a.slug === album.slug);
            }
            activeFeaturedIndex = idx >= 0 ? idx : 0;
        }

        if (updateUrlMode === "push") {
            syncBrowserUrl(album.slug, false);
        } else if (updateUrlMode === "replace") {
            syncBrowserUrl(album.slug, true);
        }

        updateHeroCopy(album);
        const initialCover = getAlbumCoverUrl(album, 1600);
        setHeroBackdrop(initialCover);
        applyAlbumTheme(album, getAlbumCoverUrl(album, 200));
        renderCategoryTabs();
        renderCarousel();
        await populateAlbumGallery(album);
    }

    function showNotFound() {
        stopHeroCycle();
        activeAlbum = null;
        albumShell.hidden = true;
        notFoundEl.hidden = false;
        renderCategoryTabs();
        document.title = "Album Not Found — Hari Art Photography";
    }

    async function resolveRoute(fromPopState) {
        const slug = getSlugFromLocation();
        if (!slug) {
            const firstFeatured = featuredAlbums[0] || allFeaturedAlbums[0] || allAlbums[0];
            if (firstFeatured) {
                await mountAlbum(firstFeatured, "none");
            } else {
                showNotFound();
            }
            return;
        }

        const matched = allAlbums.find((a) => a.slug === slug);
        if (!matched) {
            showNotFound();
            return;
        }

        await mountAlbum(matched, fromPopState ? "none" : "none");
    }

    /* =========================================================
       EVENT BINDINGS & BOOTSTRAP
       ========================================================= */
    function bindControls() {
        const mainSiteUrl = resolveMainPhotographyUrl();
        if (brandHomeLink) brandHomeLink.href = mainSiteUrl;
        if (footerHomeLink) footerHomeLink.href = mainSiteUrl;

        viewAlbumBtn?.addEventListener("click", () => {
            gridSection?.scrollIntoView({ behavior: "smooth" });
        });

        copyLinkBtn?.addEventListener("click", copyActiveAlbumLink);

        carouselPrevBtn?.addEventListener("click", () => stepFeatured(-1));
        carouselNextBtn?.addEventListener("click", () => stepFeatured(1));

        returnToAlbumsBtn?.addEventListener("click", () => {
            activeCategory = "All";
            featuredAlbums = [...allFeaturedAlbums];
            const firstFeatured = featuredAlbums[0] || allAlbums[0];
            try {
                window.history.pushState({}, "", `${ALBUMS_BASE}/`);
            } catch (_) {}
            if (firstFeatured) {
                mountAlbum(firstFeatured, "none");
            }
        });

        loadMoreBtn?.addEventListener("click", renderNextBatch);

        // Lightbox controls
        lightboxClose?.addEventListener("click", closeLightbox);
        lightboxPrev?.addEventListener("click", () => stepLightbox(-1));
        lightboxNext?.addEventListener("click", () => stepLightbox(1));
        lightbox?.addEventListener("click", (e) => {
            if (e.target === lightbox) closeLightbox();
        });

        // Keyboard navigation (Lightbox takes priority; otherwise manual hero carousel arrows)
        document.addEventListener("keydown", (e) => {
            if (!lightbox.hidden) {
                if (e.key === "Escape") closeLightbox();
                if (e.key === "ArrowLeft") stepLightbox(-1);
                if (e.key === "ArrowRight") stepLightbox(1);
                return;
            }
            if (!notFoundEl.hidden) return;
            if (e.key === "ArrowLeft") stepFeatured(-1);
            if (e.key === "ArrowRight") stepFeatured(1);
        });

        // Touch swipe on hero carousel (manual only)
        let heroTouchX = 0;
        let heroTouchY = 0;
        albumHero?.addEventListener(
            "touchstart",
            (e) => {
                heroTouchX = e.changedTouches[0].clientX;
                heroTouchY = e.changedTouches[0].clientY;
            },
            { passive: true }
        );
        albumHero?.addEventListener(
            "touchend",
            (e) => {
                const dx = e.changedTouches[0].clientX - heroTouchX;
                const dy = e.changedTouches[0].clientY - heroTouchY;
                if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
                    stepFeatured(dx < 0 ? 1 : -1);
                }
            },
            { passive: true }
        );

        // Touch swipe inside lightbox
        let lbTouchX = 0;
        let lbTouchY = 0;
        lightbox?.addEventListener(
            "touchstart",
            (e) => {
                lbTouchX = e.changedTouches[0].clientX;
                lbTouchY = e.changedTouches[0].clientY;
            },
            { passive: true }
        );
        lightbox?.addEventListener(
            "touchend",
            (e) => {
                const dx = e.changedTouches[0].clientX - lbTouchX;
                const dy = e.changedTouches[0].clientY - lbTouchY;
                if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
                    stepLightbox(dx < 0 ? 1 : -1);
                }
            },
            { passive: true }
        );

        // Browser Back / Forward support
        window.addEventListener("popstate", () => resolveRoute(true));

        // Responsive column rebuild
        let resizeTimer = null;
        window.addEventListener("resize", () => {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(rebuildGridForBreakpoint, 180);
        });
    }

    async function init() {
        initViewOnlyProtection();
        bindControls();

        try {
            const res = await fetch("albums.json", { cache: "no-store" });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            appConfig = await res.json();
        } catch (_) {
            showGridStatus(
                "Album Data Unavailable",
                "Could not load <span class=\"status-code\">albums/albums.json</span>."
            );
            return;
        }

        allAlbums = Array.isArray(appConfig.albums) ? appConfig.albums : [];
        allFeaturedAlbums = allAlbums.filter((a) => a.featured === true);
        featuredAlbums = [...allFeaturedAlbums];

        await resolveRoute(false);
    }

    document.addEventListener("DOMContentLoaded", init);
})();
