# Dona, Motion Designer, portfolio

Personal portfolio for motion designer **Dona** ([vimeo.com/dona1728](https://vimeo.com/dona1728)).
Live site: https://ting1ee.github.io

## Built with

- Vanilla HTML, CSS, and JavaScript (no build step)
- [GSAP](https://gsap.com) (ScrollTrigger, SplitText) for the kinetic intro, pinned horizontal gallery, and scroll reveals
- [Three.js](https://threejs.org) for the GPU particle field in the hero
- Self-hosted [Clash Display](https://www.fontshare.com/fonts/clash-display) and [Satoshi](https://www.fontshare.com/fonts/satoshi) (Fontshare)
- Work thumbnails and the in-page video lightbox are served from Vimeo

Motion respects `prefers-reduced-motion`, and the layout is built mobile-first.

## Local development

The page uses ES modules, so open it through a local server (not `file://`):

```bash
python -m http.server 4173
# then open http://localhost:4173
```

## Structure

```
index.html        markup + work data
css/style.css     all styles, one dark theme
js/main.js        GSAP choreography + video lightbox
js/scene.js       Three.js hero particle field
fonts/            self-hosted woff2
```
