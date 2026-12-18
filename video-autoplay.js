/*
 * Keeps muted, looping autoplay videos playing on mobile.
 *
 * The autoplay/muted/playsinline attributes are enough most of the time, but
 * mobile browsers still stop them in a few cases:
 *   - iOS Low Power Mode and Android Data Saver block autoplay entirely,
 *     leaving only the poster. Any tap on the page counts as a user gesture,
 *     so we retry then.
 *   - Coming back with the Back button/swipe (page restored from cache), or
 *     switching back to the tab, can leave videos frozen.
 *   - Some browsers give up on an off-screen autoplay video and never start
 *     it once it scrolls into view.
 */
(function () {
    'use strict';

    function getVideos() {
        return Array.prototype.slice.call(document.querySelectorAll('video[autoplay]'));
    }

    function prepare(video) {
        // Set the properties too, not just the attributes: iOS checks these.
        video.muted = true;
        video.defaultMuted = true;
        video.playsInline = true;
        video.setAttribute('playsinline', '');
        video.setAttribute('webkit-playsinline', '');
    }

    var blocked = false;

    function tryPlay(video) {
        if (!video.paused || video.dataset.userPaused === 'true') return;
        var attempt = video.play();
        if (attempt && typeof attempt.catch === 'function') {
            attempt.catch(function () {
                // Autoplay refused (Low Power Mode, Data Saver): wait for a tap.
                blocked = true;
            });
        }
    }

    function isOnScreen(video) {
        var r = video.getBoundingClientRect();
        return r.bottom > 0 && r.top < (window.innerHeight || document.documentElement.clientHeight);
    }

    function playVisible() {
        getVideos().forEach(function (video) {
            if (isOnScreen(video)) tryPlay(video);
        });
    }

    function init() {
        var videos = getVideos();
        if (!videos.length) return;

        videos.forEach(function (video) {
            prepare(video);
            // Respect a deliberate pause on videos that show controls.
            if (video.controls) {
                video.addEventListener('pause', function () {
                    if (document.visibilityState === 'visible' && isOnScreen(video)) {
                        video.dataset.userPaused = 'true';
                    }
                });
                video.addEventListener('play', function () {
                    delete video.dataset.userPaused;
                });
            }
        });

        if ('IntersectionObserver' in window) {
            var observer = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (entry.isIntersecting) {
                        tryPlay(entry.target);
                    } else if (!entry.target.controls) {
                        entry.target.pause(); // saves battery while scrolled away
                    }
                });
            }, { threshold: 0.1 });
            videos.forEach(function (video) { observer.observe(video); });
        }

        playVisible();

        // First tap anywhere unlocks playback when autoplay was refused.
        function onGesture() {
            if (!blocked) return;
            blocked = false;
            playVisible();
        }
        ['touchend', 'pointerup', 'click', 'keydown'].forEach(function (type) {
            document.addEventListener(type, onGesture, { capture: true, passive: true });
        });
    }

    // Back/forward cache restores and returning to the tab.
    window.addEventListener('pageshow', function () { playVisible(); });
    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') playVisible();
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
