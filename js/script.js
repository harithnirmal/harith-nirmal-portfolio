tailwind.config = {
    darkMode: "class",
    theme: {
        extend: {
            colors: {
                "primary": "#ffffff",
                "secondary": "#a3a3a3",
                "accent": "#2563eb",
                "background-light": "#e5e5e5",
                "background-dark": "#050505",
                "card-dark": "#111111",
                "surface-dark": "#121212",
                "surface-light": "#ffffff",
                "neutral-800": "#262626",
                "border-dark": "#27272a",
                "border-light": "#e5e5e5",
            },
            fontFamily: {
                "display": ["Manrope", "sans-serif"],
                "serif": ["Playfair Display", "serif"],
            },
            borderRadius: { "DEFAULT": "0rem", "lg": "0rem", "xl": "0rem", "full": "9999px" },
        },
    },
};

const PORTFOLIO_PHOTOS = [
    { src: "assets/photography/featured/event/career-day-25.jpg", subtitle: "CAREER DAY '25", category: "Event" },
    { src: "assets/photography/featured/concert/HRI_4160.jpg", subtitle: "Live Music", category: "Concert" },
    { src: "assets/photography/featured/event/ieee-agm-25.jpg", subtitle: "IEEE AGM '25", category: "Event" },
    { src: "assets/photography/featured/engagements/DSC_1557-2.jpg", subtitle: "Love Story", category: "Engagements" },
    { src: "assets/photography/featured/concert/concert-1.jpg", subtitle: "Live Music", category: "Concert" },
    { src: "assets/photography/featured/event/meliora-25.jpg", subtitle: "Meliora '25", category: "Event" },
    { src: "assets/photography/featured/product-promotion/HRI_2447.jpg", subtitle: "Branding", category: "Product Promotion" },
    { src: "assets/photography/featured/model-shoots/HRI_2104.jpg", subtitle: "Portfolio", category: "Model Shoots" },
    { src: "assets/photography/featured/engagements/HRI_3640.jpg", subtitle: "Love Story", category: "Engagements" },
    { src: "assets/photography/featured/event/sereverra-25.jpg", subtitle: "SeReverra '25", category: "Event" },
    { src: "assets/photography/featured/concert/HRI_4072.jpg", subtitle: "Live Music", category: "Concert" },
    { src: "assets/photography/featured/product-promotion/HRI_2329.jpg", subtitle: "Branding", category: "Product Promotion" },
    { src: "assets/photography/featured/model-shoots/HRI_1897-Edit-2.jpg", subtitle: "Portfolio", category: "Model Shoots" },
    { src: "assets/photography/featured/concert/HRI_4286.jpg", subtitle: "Live Music", category: "Concert" },
    { src: "assets/photography/featured/product-promotion/HRI_2303.jpg", subtitle: "Branding", category: "Product Promotion" },
    { src: "assets/photography/featured/model-shoots/HRI_2076.jpg", subtitle: "Portfolio", category: "Model Shoots" }
];

document.addEventListener('DOMContentLoaded', () => {
    // 1. Scroll Reveal
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('active');
            }
        });
    }, { root: null, rootMargin: '0px', threshold: 0.08 });

    document.querySelectorAll('.reveal').forEach(el => observer.observe(el));

    // 2. Navigation Highlighting
    const sections = document.querySelectorAll('section[id]');
    if (sections.length > 0) {
        const navLinks = document.querySelectorAll('.nav-link');
        const navObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const id = entry.target.getAttribute('id');
                    navLinks.forEach(link => {
                        link.classList.remove('active');
                        if (link.getAttribute('href').endsWith(`#${id}`)) {
                            link.classList.add('active');
                        }
                    });
                }
            });
        }, { rootMargin: '-45% 0px -45% 0px' });

        sections.forEach(section => navObserver.observe(section));
    }

    // 3. Hero Banner Slider
    const heroBg = document.getElementById('hero-bg');
    const heroIndicator = document.getElementById('hero-indicator');
    if (heroBg) {
        const heroImages = [
            "assets/photography/hero/hero-1.jpg",
            "assets/photography/hero/hero-2.jpg",
            "assets/photography/hero/hero-3.jpg"
        ];
        let currentImageIndex = 0;

        setInterval(() => {
            currentImageIndex = (currentImageIndex + 1) % heroImages.length;
            const nextImage = new Image();
            nextImage.src = heroImages[currentImageIndex];
            nextImage.onload = () => {
                heroBg.style.backgroundImage = `url("${heroImages[currentImageIndex]}")`;
                if (heroIndicator) {
                    heroIndicator.textContent = `0${currentImageIndex + 1} / 0${heroImages.length}`;
                }
            };
        }, 5000);
    }

    // 4. Mobile Menu Toggle
    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const mobileMenu = document.getElementById('mobile-menu');
    const mobileLinks = document.querySelectorAll('.mobile-link');

    if (mobileMenuBtn && mobileMenu) {
        mobileMenuBtn.addEventListener('click', () => {
            const isOpen = mobileMenu.getAttribute('data-open') === 'true';
            mobileMenu.setAttribute('data-open', String(!isOpen));
            mobileMenuBtn.classList.toggle('active');
            document.body.style.overflow = !isOpen ? 'hidden' : '';
        });

        mobileLinks.forEach(link => {
            link.addEventListener('click', () => {
                mobileMenu.setAttribute('data-open', 'false');
                mobileMenuBtn.classList.remove('active');
                document.body.style.overflow = '';
            });
        });
    }

    // 5. Render Portfolio Marquee + Filterable Grid + Lightbox
    const marqueeWrap = document.getElementById('portfolio-marquee-wrap');
    const marqueeTrack = document.getElementById('portfolio-marquee-track');
    const filteredGrid = document.getElementById('portfolio-filtered-grid');
    const filterButtons = document.querySelectorAll('.filter-btn');

    let activePhotos = PORTFOLIO_PHOTOS;
    let lightboxIndex = 0;

    function createPhotoCard(photo, idx, isMarquee) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = isMarquee
            ? 'text-left group relative w-[220px] sm:w-[280px] md:w-[400px] shrink-0 aspect-[3/4] overflow-hidden bg-black cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black'
            : 'text-left group relative w-full aspect-[3/4] overflow-hidden bg-black cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black';
        card.innerHTML = `
            <img src="${photo.src}" alt="${photo.subtitle} — ${photo.category}" loading="lazy"
                class="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
            <div class="absolute inset-0 flex flex-col justify-end p-4 sm:p-6 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity duration-300 bg-gradient-to-t from-black/80 via-black/15 to-transparent">
                <span class="text-white text-[10px] sm:text-xs font-bold tracking-widest uppercase mb-0.5 sm:mb-1">${photo.subtitle}</span>
                <h3 class="text-white text-base sm:text-2xl font-bold uppercase leading-none">${photo.category}</h3>
            </div>
        `;
        card.addEventListener('click', () => openLightbox(idx));
        return card;
    }

    if (marqueeTrack) {
        // Append twice for seamless infinite loop
        [...PORTFOLIO_PHOTOS, ...PORTFOLIO_PHOTOS].forEach((photo, i) => {
            marqueeTrack.appendChild(createPhotoCard(photo, i % PORTFOLIO_PHOTOS.length, true));
        });
    }

    filterButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const cat = btn.getAttribute('data-filter');
            filterButtons.forEach(b => {
                b.classList.remove('active', 'bg-black', 'text-white', 'border-black');
                b.classList.add('border-black/30', 'text-black');
            });
            btn.classList.add('active', 'bg-black', 'text-white', 'border-black');
            btn.classList.remove('border-black/30');

            if (cat === 'all') {
                activePhotos = PORTFOLIO_PHOTOS;
                if (marqueeWrap) marqueeWrap.hidden = false;
                if (filteredGrid) filteredGrid.hidden = true;
            } else {
                activePhotos = PORTFOLIO_PHOTOS.filter(p => p.category === cat);
                if (marqueeWrap) marqueeWrap.hidden = true;
                if (filteredGrid) {
                    filteredGrid.innerHTML = '';
                    activePhotos.forEach((photo, idx) => {
                        filteredGrid.appendChild(createPhotoCard(photo, idx, false));
                    });
                    filteredGrid.hidden = false;
                }
            }
        });
    });

    // Lightbox Controls
    const lightbox = document.getElementById('photo-lightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxSub = document.getElementById('lightbox-sub');
    const lightboxTitle = document.getElementById('lightbox-title');

    function updateLightbox() {
        const photo = activePhotos[lightboxIndex];
        if (!photo || !lightboxImg) return;
        lightboxImg.src = photo.src;
        lightboxImg.alt = `${photo.subtitle} — ${photo.category}`;
        if (lightboxSub) lightboxSub.textContent = photo.subtitle;
        if (lightboxTitle) lightboxTitle.textContent = photo.category;
    }

    function openLightbox(idx) {
        lightboxIndex = idx;
        updateLightbox();
        if (lightbox) {
            lightbox.hidden = false;
            document.body.style.overflow = 'hidden';
        }
    }

    function closeLightbox() {
        if (lightbox) {
            lightbox.hidden = true;
            document.body.style.overflow = '';
        }
    }

    document.getElementById('lightbox-close')?.addEventListener('click', closeLightbox);
    document.getElementById('lightbox-prev')?.addEventListener('click', () => {
        lightboxIndex = (lightboxIndex - 1 + activePhotos.length) % activePhotos.length;
        updateLightbox();
    });
    document.getElementById('lightbox-next')?.addEventListener('click', () => {
        lightboxIndex = (lightboxIndex + 1) % activePhotos.length;
        updateLightbox();
    });
    lightbox?.addEventListener('click', (e) => {
        if (e.target === lightbox) closeLightbox();
    });

    // Touch swipe navigation inside Lightbox for mobile
    let lbTouchStartX = 0;
    lightbox?.addEventListener('touchstart', (e) => {
        lbTouchStartX = e.changedTouches[0].clientX;
    }, { passive: true });
    lightbox?.addEventListener('touchend', (e) => {
        const dx = e.changedTouches[0].clientX - lbTouchStartX;
        if (Math.abs(dx) > 40) {
            lightboxIndex = (lightboxIndex + (dx < 0 ? 1 : -1) + activePhotos.length) % activePhotos.length;
            updateLightbox();
        }
    }, { passive: true });

    document.addEventListener('keydown', (e) => {
        if (!lightbox || lightbox.hidden) return;
        if (e.key === 'Escape') closeLightbox();
        if (e.key === 'ArrowLeft') {
            lightboxIndex = (lightboxIndex - 1 + activePhotos.length) % activePhotos.length;
            updateLightbox();
        }
        if (e.key === 'ArrowRight') {
            lightboxIndex = (lightboxIndex + 1) % activePhotos.length;
            updateLightbox();
        }
    });

    // 6. Service Buttons -> Scroll to Contact & Pre-select Service
    document.querySelectorAll('[data-book-service]').forEach(btn => {
        btn.addEventListener('click', () => {
            const service = btn.getAttribute('data-book-service');
            const select = document.getElementById('photo-service');
            if (select && service) {
                select.value = service;
            }
            document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
            setTimeout(() => document.getElementById('photo-name')?.focus(), 500);
        });
    });

    // 7. Contact Form Submission
    const contactForm = document.getElementById('photo-contact-form');
    const formStatus = document.getElementById('photo-form-status');
    if (contactForm && formStatus) {
        contactForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const name = document.getElementById('photo-name').value.trim();
            const email = document.getElementById('photo-email').value.trim();
            const phone = document.getElementById('photo-phone').value.trim();
            const service = document.getElementById('photo-service').value;

            const mailSubject = encodeURIComponent(`Photoshoot Inquiry: ${service} (${name})`);
            const mailBody = encodeURIComponent(`Name: ${name}\nEmail: ${email}\nPhone: ${phone || 'Not provided'}\nService: ${service}`);
            const waText = encodeURIComponent(`Hi Harith! I'm ${name} (${email}). I'd like to inquire about ${service}.`);

            formStatus.innerHTML = `Application prepared for <strong>${name}</strong> (${service}). <a class="underline font-bold" href="mailto:nirmalsandundeniya@gmail.com?subject=${mailSubject}&body=${mailBody}">Send via Email</a> or <a class="underline font-bold" target="_blank" rel="noopener noreferrer" href="https://wa.me/94750750252?text=${waText}">Message on WhatsApp</a>.`;
            formStatus.hidden = false;
            contactForm.reset();
        });
    }
});
