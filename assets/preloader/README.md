# Casa Alma preloader

Files (all in /mnt/project-files/preloader/):
- preloader.css: overlay, rings, pulse keyframes, reduced-motion rules. Timing lives in CSS variables at the top (--ca-pre-pulse, --ca-pre-ring, --ca-pre-fade, --ca-pre-ease).
- preloader.js: about 40 lines. Hides the overlay on window `load`, keeps it up for at least `data-min-duration` ms (default 800), hard timeout at 8s, then sets `hidden`. Exposes window.CasaAlmaPreloader.show()/hide().
- preloader-snippet.html: the markup to paste (head links, overlay as first child of body, script).
- casa-alma-logo-round.webp (46 KB) and .png (200 KB fallback): logo with the white corners masked to transparent.
- index.html: the live test bench (not needed in the site).

Reduced motion: under prefers-reduced-motion all spinning and pulsing stops, the ring sits still, and the exit is a 250ms opacity fade.
No JS: a <noscript> style hides the overlay so the page is never stuck behind it.
