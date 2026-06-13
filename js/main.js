/* ============================================================
   Noa Reyes portfolio: GSAP choreography
   - Entrance + reveal work is gated only on prefers-reduced-motion
     (it is not breakpoint-dependent, so tablet rotation does not
     replay the intro).
   - The horizontal gallery pan is opt-in: JS adds .work--pan on
     desktop before building the pin. The CSS default is a stacked
     vertical layout, so no-JS, CDN-failure, and reduced-motion
     users always reach all five projects.
   - Any failure path degrades to fully visible content.
   ============================================================ */

(function () {
  "use strict";

  function revealAll() {
    document.querySelectorAll(".intro-hidden").forEach(function (el) {
      el.classList.remove("intro-hidden");
    });
  }

  if (!window.gsap || !window.ScrollTrigger || !window.SplitText) {
    revealAll();
    return;
  }

  gsap.registerPlugin(ScrollTrigger, SplitText);

  var introPlayed = false;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  function boot() {
    // Split lines only after fonts settle, but never hold the hero
    // hostage to slow font/CDN downloads.
    var fontsSettled = Promise.race([
      document.fonts.ready,
      new Promise(function (resolve) { setTimeout(resolve, 1500); }),
    ]);
    fontsSettled.then(start, start);
  }

  function start() {
    try {
      init();
    } catch (err) {
      revealAll();
    }
  }

  function init() {
    smoothAnchors();
    lightbox();

    // Nav gains a backdrop once the page scrolls. The end must be
    // unreachable: with end: "max" the class drops at the exact
    // bottom of the page, where the footer needs it most.
    ScrollTrigger.create({
      start: 40,
      end: 9e9,
      toggleClass: { targets: ".nav", className: "nav--solid" },
    });

    var mm = gsap.matchMedia();

    // ---- Hero entrance: motion preference only ----
    mm.add(
      {
        reduce: "(prefers-reduced-motion: reduce)",
        motionOk: "(prefers-reduced-motion: no-preference)",
      },
      function (ctx) {
        if (ctx.conditions.reduce) {
          revealAll();
          return;
        }
        if (!introPlayed) {
          introPlayed = true;
          heroIntro();
        } else {
          revealAll();
        }
      }
    );

    // ---- Gallery + magnetic: breakpoint and motion dependent ----
    // Registered before the manifesto/about/footer triggers so the
    // pin is created (and refreshed) in page order.
    mm.add(
      {
        desktop: "(min-width: 800px)",
        mobile: "(max-width: 799.98px)",
        reduce: "(prefers-reduced-motion: reduce)",
      },
      function (ctx) {
        var c = ctx.conditions;
        if (c.reduce) return; // stacked CSS default already shows everything

        var cleanups = [];

        if (c.desktop) {
          var workEl = document.querySelector(".work");
          workEl.classList.add("work--pan");
          cleanups.push(function () { workEl.classList.remove("work--pan"); });
          workHorizontal();
          cleanups.push(magnetic());
        } else {
          workVertical();
        }

        return function () {
          cleanups.forEach(function (fn) { fn(); });
        };
      }
    );

    // ---- Scroll reveals below the gallery: motion preference only ----
    mm.add("(prefers-reduced-motion: no-preference)", function () {
      var disconnectMore = moreReveal();
      manifestoScrub();
      aboutReveal();
      footerReveal();
      return function () {
        if (disconnectMore) disconnectMore();
      };
    });

    // Recompute trigger positions once layout and scroll restoration
    // have settled (reload mid-page or deep-link entry would otherwise
    // measure the pin before the .work--pan reflow lands). sort()
    // keeps refresh order tied to page order even after breakpoint
    // flips recreate the gallery triggers.
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        ScrollTrigger.sort();
        ScrollTrigger.refresh();
      });
    });
  }

  /* ---------- Smooth in-page anchors (JS, not CSS) ----------
     CSS scroll-behavior: smooth animates ScrollTrigger's internal
     scroll writes during refresh and corrupts measurements, so
     smoothness lives here and respects reduced motion. */
  function smoothAnchors() {
    document.querySelectorAll('a[href^="#"]').forEach(function (link) {
      link.addEventListener("click", function (e) {
        var target = document.querySelector(link.getAttribute("href"));
        if (!target) return;
        e.preventDefault();
        var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        target.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
        target.focus({ preventScroll: true }); // skip link must move focus
        history.pushState(null, "", link.getAttribute("href"));
      });
    });
  }

  /* ---------- Hero entrance: lines rise out of a mask ---------- */
  function heroIntro() {
    var title = document.querySelector(".hero__title");

    // autoSplit + onSplit: if fonts land after the 1.5s boot timeout,
    // SplitText re-splits on the final metrics and rebuilds the tween
    // (returning the animation hands its cleanup to SplitText).
    gsap.set(title, { visibility: "visible" });
    SplitText.create(title, {
      type: "lines",
      mask: "lines",
      linesClass: "hero-line",
      autoSplit: true,
      onSplit: function (self) {
        return gsap.from(self.lines, {
          yPercent: 115,
          duration: 1.15,
          stagger: 0.09,
          ease: "power4.out",
        });
      },
    });

    gsap.fromTo(
      [".hero__sub", ".hero__actions"],
      { autoAlpha: 0, y: 26 },
      { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.12, ease: "power4.out", delay: 0.7 }
    );

    // The from-states above are applied inline at creation, so the
    // class-based hiding is no longer needed (and would otherwise
    // re-hide the hero if a matchMedia revert strips inline styles).
    revealAll();
  }

  /* ---------- Work gallery: pinned horizontal pan (desktop) ---------- */
  function workHorizontal() {
    var track = document.querySelector(".work-track");
    var viewport = document.querySelector(".work__viewport");
    // clientWidth, not innerWidth: classic scrollbars are not pannable space
    var dist = function () {
      return track.scrollWidth - document.documentElement.clientWidth;
    };

    var scrollTween = gsap.to(track, {
      x: function () { return -dist(); },
      ease: "none",
      scrollTrigger: {
        trigger: viewport,
        start: "top top",
        end: function () { return "+=" + dist(); },
        pin: true,
        scrub: 1,
        anticipatePin: 1,
        invalidateOnRefresh: true,
      },
    });

    // Inner image parallax, driven by the horizontal container animation
    gsap.utils.toArray(".work-card__img img").forEach(function (img) {
      gsap.fromTo(
        img,
        { xPercent: -5 },
        {
          xPercent: 5,
          ease: "none",
          scrollTrigger: {
            containerAnimation: scrollTween,
            trigger: img.closest(".work-card"),
            start: "left right",
            end: "right left",
            scrub: true,
          },
        }
      );
    });

    // Progress line communicates position inside the gallery
    gsap.to(".work-progress__bar", {
      scaleX: 1,
      ease: "none",
      scrollTrigger: {
        trigger: viewport,
        start: "top top",
        end: function () { return "+=" + dist(); },
        scrub: true,
      },
    });
  }

  /* ---------- Work gallery: vertical reveals (mobile) ---------- */
  function workVertical() {
    gsap.utils.toArray(".work-card").forEach(function (card) {
      gsap.from(card, {
        autoAlpha: 0,
        y: 48,
        duration: 0.9,
        ease: "power3.out",
        scrollTrigger: { trigger: card, start: "top 85%", once: true },
      });
    });
  }

  /* ---------- Manifesto: words fill with the scroll ---------- */
  function manifestoScrub() {
    var split = SplitText.create(".manifesto__text", { type: "words" });
    gsap.fromTo(
      split.words,
      { opacity: 0.14 },
      {
        opacity: 1,
        ease: "none",
        stagger: 0.06,
        scrollTrigger: {
          trigger: ".manifesto",
          start: "top 75%",
          end: "center 42%",
          scrub: true,
        },
      }
    );
  }

  /* ---------- About: image settles, copy rises ---------- */
  function aboutReveal() {
    gsap.from(".about__media img", {
      autoAlpha: 0,
      scale: 1.12,
      duration: 1.2,
      ease: "power3.out",
      scrollTrigger: { trigger: ".about__media", start: "top 80%", once: true },
    });

    gsap.from(".about__body > *", {
      autoAlpha: 0,
      y: 32,
      duration: 0.9,
      stagger: 0.1,
      ease: "power3.out",
      scrollTrigger: { trigger: ".about__body", start: "top 80%", once: true },
    });

    gsap.from(".caps__item", {
      autoAlpha: 0,
      y: 40,
      duration: 0.9,
      stagger: 0.12,
      ease: "power3.out",
      scrollTrigger: { trigger: ".caps", start: "top 82%", once: true },
    });
  }

  /* ---------- Footer: closing statement ---------- */
  function footerReveal() {
    gsap.from([".footer__title", ".footer__email"], {
      autoAlpha: 0,
      y: 56,
      duration: 1,
      stagger: 0.12,
      ease: "power3.out",
      scrollTrigger: { trigger: ".footer", start: "top 75%", once: true },
    });
  }

  /* ---------- More work grid: IntersectionObserver scroll-in ----------
     IntersectionObserver (not ScrollTrigger) because it reliably fires
     for elements already intersecting at observe time: reload-at-section,
     deep links, and instant scroll jumps all reveal correctly, with no
     dependency on scroll-event timing. Returns a cleanup that disconnects
     the observer when the matchMedia context reverts. */
  function moreReveal() {
    gsap.from(".more__head", {
      autoAlpha: 0,
      y: 28,
      duration: 0.8,
      ease: "power3.out",
      scrollTrigger: { trigger: ".more__head", start: "top 85%", once: true },
    });

    var tiles = gsap.utils.toArray(".tile");
    gsap.set(tiles, { autoAlpha: 0, y: 40 });

    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var i = tiles.indexOf(entry.target);
          gsap.to(entry.target, {
            autoAlpha: 1,
            y: 0,
            duration: 0.7,
            ease: "power3.out",
            delay: (i % 3) * 0.07, // light row-wise stagger
            overwrite: true,
          });
          io.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px" }
    );
    tiles.forEach(function (t) { io.observe(t); });

    return function () { io.disconnect(); };
  }

  /* ---------- Video lightbox (Vimeo) ---------- */
  function lightbox() {
    var box = document.getElementById("lightbox");
    var stage = document.getElementById("lightbox-player");
    var closeBtn = box.querySelector(".lightbox__close");
    var lastFocus = null;
    var open = false;

    function show(id) {
      var iframe = document.createElement("iframe");
      // app_id + referrerpolicy match Vimeo's official oEmbed embed;
      // without them the player rejects the cross-origin embed (401).
      iframe.src =
        "https://player.vimeo.com/video/" + id +
        "?app_id=122963&autoplay=1&title=0&byline=0&portrait=0&dnt=1";
      iframe.allow = "autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media";
      iframe.referrerPolicy = "strict-origin-when-cross-origin";
      iframe.setAttribute("allowfullscreen", "");
      iframe.setAttribute("title", "Video player");
      stage.appendChild(iframe);

      lastFocus = document.activeElement;
      box.hidden = false;
      document.body.classList.add("lightbox-open");
      // Force reflow (not rAF) so the fade-in transition runs from the
      // hidden state without depending on the frame loop being awake.
      void box.offsetWidth;
      box.classList.add("is-open");
      open = true;
      closeBtn.focus();
    }

    function hide() {
      if (!open) return;
      open = false;
      box.classList.remove("is-open");
      document.body.classList.remove("lightbox-open");

      var done = function () {
        box.hidden = true;
        stage.replaceChildren(); // remove iframe -> stops playback
        box.removeEventListener("transitionend", done);
      };
      // transitionend may not fire under reduced motion; guard with timeout
      box.addEventListener("transitionend", done);
      setTimeout(done, 400);

      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    // Open from any element carrying a data-vimeo id
    document.querySelectorAll("[data-vimeo]").forEach(function (el) {
      el.addEventListener("click", function (e) {
        e.preventDefault();
        show(el.getAttribute("data-vimeo"));
      });
    });

    closeBtn.addEventListener("click", hide);
    box.addEventListener("click", function (e) {
      if (e.target === box) hide(); // click on backdrop only
    });
    document.addEventListener("keydown", function (e) {
      if (!open) return;
      if (e.key === "Escape") hide();
      // simple focus trap: keep focus on the close button
      if (e.key === "Tab") {
        e.preventDefault();
        closeBtn.focus();
      }
    });
  }

  /* ---------- Magnetic pull + press feedback (fine pointers) ---------- */
  function magnetic() {
    var disposers = [];

    document.querySelectorAll("[data-magnetic]").forEach(function (el) {
      var xTo = gsap.quickTo(el, "x", { duration: 0.45, ease: "power3.out" });
      var yTo = gsap.quickTo(el, "y", { duration: 0.45, ease: "power3.out" });
      var sTo = gsap.quickTo(el, "scale", { duration: 0.25, ease: "power2.out" });

      function onMove(e) {
        var r = el.getBoundingClientRect();
        xTo((e.clientX - (r.left + r.width / 2)) * 0.25);
        yTo((e.clientY - (r.top + r.height / 2)) * 0.25);
      }
      function onLeave() { xTo(0); yTo(0); sTo(1); }
      function onDown() { sTo(0.96); }
      function onUp() { sTo(1); }

      el.addEventListener("pointermove", onMove);
      el.addEventListener("pointerleave", onLeave);
      el.addEventListener("pointerdown", onDown);
      el.addEventListener("pointerup", onUp);
      disposers.push(function () {
        el.removeEventListener("pointermove", onMove);
        el.removeEventListener("pointerleave", onLeave);
        el.removeEventListener("pointerdown", onDown);
        el.removeEventListener("pointerup", onUp);
        gsap.set(el, { x: 0, y: 0, scale: 1 });
      });
    });

    return function () { disposers.forEach(function (fn) { fn(); }); };
  }
})();
