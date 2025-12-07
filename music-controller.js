/*
 * music-controller.js
 * Simple WebAudio-based music controller and UI toggle helper.
 * Usage:
 * import MusicController from './music-controller.js';
 * const mc = new MusicController({ buttonSelector: '#musicButton' });
 * mc.init();
 * // Or pass an existing AudioContext: new MusicController({ audioCtx: myCtx });
 *
 * The class provides: .play(), .stop(), .toggle(), and .attachButton(element)
 */

export default class MusicController {
    constructor(opts = {}) {
        this.opts = opts || {};
        this.audioCtx = opts.audioCtx || null;
        this.musicOn = false;
        this.musicNodes = null;
        this.intervals = { chord: null, melody: null, beat: null };
        this.button = null;
        if (typeof opts.buttonSelector === 'string') {
            this.button = document.querySelector(opts.buttonSelector);
        } else if (opts.button instanceof HTMLElement) {
            this.button = opts.button;
        }
        this.masterGain = null;
        this.musicBuffer = null; // AudioBuffer if user provided mp3
        this.bufferSource = null;
        this.playGain = null;
        this.bufferLoopTimer = null;
        this.currentPlaybackRate = 1.0;
        this.loopFadeTime = opts.loopFadeTime || 1.2; // seconds to fade before loop reset
        this.pitchIncrement = opts.pitchIncrement || 1.03; // playbackRate multiplier per loop
        this.maxPlaybackRate = opts.maxPlaybackRate || 1.08;
    }

    init() {
        if (!this.audioCtx) {
            try {
                this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            } catch (e) {
                this.audioCtx = null;
            }
        }
        if (this.button) this.attachButton(this.button);
        // Ensure AudioContext is resumed on first user gesture (pointerdown/click)
        // This helps satisfy browser autoplay policies and makes music start reliably.
        const resumeOnGesture = async () => {
            if (!this.audioCtx) this.init();
            if (this.audioCtx && this.audioCtx.state === 'suspended') {
                try { await this.audioCtx.resume(); console.info('MusicController: AudioContext resumed on gesture'); } catch(e) { console.warn('MusicController: resume failed', e); }
            }
            // Try to auto-play if music is toggled on
            if (this.musicOn) { try { this.play(); } catch(e) {} }
            document.removeEventListener('pointerdown', resumeOnGesture);
            document.removeEventListener('click', resumeOnGesture);
        };
        document.addEventListener('pointerdown', resumeOnGesture);
        document.addEventListener('click', resumeOnGesture);
        // Attempt to auto-load a default music file if available (DramaticMusic.mp3)
        // Option can override via opts.file
        const fileToLoad = this.opts.file || 'DramaticMusic.mp3';
        fetch(fileToLoad, { method: 'HEAD' }).then(r => {
            if (r.ok) {
                this.loadAudio(fileToLoad).catch(() => {});
            }
        }).catch(() => {});
    }

    // Load an audio file (mp3) and decode into an AudioBuffer
    async loadAudio(fileUrl) {
        if (!this.audioCtx) this.init();
        if (!this.audioCtx) return null;
        try {
            const resp = await fetch(fileUrl);
            if (!resp.ok) throw new Error('Failed to fetch audio');
            const ab = await resp.arrayBuffer();
            this.musicBuffer = await this.audioCtx.decodeAudioData(ab.slice(0));
            console.info('MusicController: loaded audio buffer for', fileUrl, 'duration', this.musicBuffer.duration);
            // If music is currently playing and we loaded a buffer, switch to buffer loop
            if (this.musicOn) {
                 // softly crossfade into buffer loop
                 try { this.masterGain.gain.cancelScheduledValues(this.audioCtx.currentTime); this.masterGain.gain.setValueAtTime(0.0, this.audioCtx.currentTime); this.masterGain.gain.linearRampToValueAtTime(0.312, this.audioCtx.currentTime + 0.8); } catch(e) {}
                this.startBufferLoop();
            }
            return this.musicBuffer;
        } catch (e) {
            console.warn('Failed to load audio buffer', e);
            this.musicBuffer = null;
            return null;
        }
    }

    attachButton(button) {
        this.button = button;
        // apply initial visual state
        this.button.classList.toggle('on', this.musicOn);
        // Support click and pointer/touch events for better compatibility
        const handler = async (e) => {
            const nowMs = Date.now();
            if (this._lastToggleTime && nowMs - this._lastToggleTime < 250) return; // debounce quick duplicate events
            this._lastToggleTime = nowMs;
            // Ensure AudioContext resume on gesture
            if (this.audioCtx && this.audioCtx.state === 'suspended') {
                try { await this.audioCtx.resume(); } catch(e) { console.warn('MusicController: resume during toggle failed', e); }
            }
            const p = this.toggle();
            if (p && typeof p.then === 'function') {
                p.then(() => {
                    try { this.button.classList.toggle('on', this.musicOn); } catch(e) {}
                });
            } else {
                try { this.button.classList.toggle('on', this.musicOn); } catch(e) {}
            }
        };
        this.button.addEventListener('click', handler);
        // pointerdown for mobile and stylus
        this.button.addEventListener('pointerdown', handler);
        // touchstart as a fallback for some older browsers
        this.button.addEventListener('touchstart', handler);
    }

    async toggle() {
        if (this.musicOn) {
            this.stop();
            return Promise.resolve();
        } else {
            return this.play();
        }
    }

    async play() {
        if (!this.audioCtx) this.init();
        if (!this.audioCtx) return;
        if (this.musicOn) return;
        this.musicOn = true;
        if (this.button) try { this.button.classList.toggle('on', true); } catch(e) {}
        const ctx = this.audioCtx;
        if (ctx.state === 'suspended') {
            try { await ctx.resume(); console.info('MusicController.play: AudioContext resumed'); } catch(e) { console.warn('MusicController.play: resume error', e); }
        }

        // master gain and pad filter for a dramatic cinematic sound
        this.masterGain = ctx.createGain(); this.masterGain.gain.setValueAtTime(0.0, ctx.currentTime); this.masterGain.connect(ctx.destination);
        // fade-in to avoid clicks
        // Increase master gain by 30% per user request (0.24 * 1.3 = 0.312)
        this.masterGain.gain.linearRampToValueAtTime(0.312, ctx.currentTime + 0.6);

        // gentle pad + classical melody in lower octave (pleasant looping progression)
        const padFilter = ctx.createBiquadFilter(); padFilter.type = 'lowpass'; padFilter.frequency.value = 1200; padFilter.Q.value = 0.9; padFilter.connect(this.masterGain);
        const pad = ctx.createOscillator(); pad.type = 'sine'; pad.frequency.value = 65.406; const padGain = ctx.createGain(); padGain.gain.value = 0.02; pad.connect(padGain); padGain.connect(padFilter);
        const padHigh = ctx.createOscillator(); padHigh.type = 'sine'; padHigh.frequency.value = 130.812; const padHighGain = ctx.createGain(); padHighGain.gain.value = 0.01; padHigh.connect(padHighGain); padHighGain.connect(padFilter);

        // bassline simple low sine with warm lowpass
        const bassFilter = ctx.createBiquadFilter(); bassFilter.type = 'lowpass'; bassFilter.frequency.value = 450; bassFilter.Q.value = 0.7; bassFilter.connect(this.masterGain);
        const bass = ctx.createOscillator(); bass.type = 'sine'; bass.frequency.value = 65.406; const bassGain = ctx.createGain(); bassGain.gain.value = 0.1; bass.connect(bassGain); bassGain.connect(bassFilter);

        // gentle arpeggio/voice for a pleasing repeating melody (low octave)
        const arpGainMaster = ctx.createGain(); arpGainMaster.gain.value = 0.12; arpGainMaster.connect(this.masterGain);

        // nodes starter
        pad.start(); padHigh.start(); bass.start();

        // Save nodes to musicNodes so stop() can disconnect
        this.musicNodes = { pad, padHigh, padGain, padHighGain, padFilter, bass, bassGain, bassFilter, arpGainMaster };

        // Chord progression in low octave (C major-ish): C2 (65.406), G2 (98), A2 (110), F2 (87.307)
        const chordRoots = [65.406, 98.0, 110.0, 87.307];
        let chordIdx = 0;
        const chordStep = () => {
            const root = chordRoots[chordIdx % chordRoots.length];
            const t = ctx.currentTime;
            // pad 1 is root, padHigh is the octave or fifth to add drama
            pad.frequency.setTargetAtTime(root * 1.0, t, 0.2);
            padHigh.frequency.setTargetAtTime(root * 2.0, t, 0.2);
            // bass: root oscillates to deeper octave
            bass.frequency.setTargetAtTime(root * 0.5, t, 0.08);
            chordIdx++;
        };
        chordStep(); this.intervals.chord = setInterval(chordStep, 4000);

        // arpeggio: use gentle notes derived from the chord triads (low octave arpeggio) in a repeating loop
        const arpSteps = 8; // steps per chord
        const arpSemitoneOffsets = [0, 4, 7]; // simple major triad outline
        // create helper to play a classical style note (ADSR-ish envelope)
        const playNote = (freq, duration = 0.6, when = 0, gain = 0.12) => {
            const now = ctx.currentTime + when;
            const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(freq, now);
            const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, now);
            o.connect(g); g.connect(arpGainMaster);
            // ADSR: quick attack, gentle decay
            g.gain.linearRampToValueAtTime(gain, now + 0.01);
            g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
            o.start(now);
            setTimeout(() => { try { o.stop(); o.disconnect(); g.disconnect(); } catch(e){} }, (when + duration + 0.1) * 1000);
        };
        // Store ARP/Melody closures on this so we can clear/restart them safely when switching to buffer
        this._playArp = () => {
            if (this.bufferSource) return; // if buffer based playing, skip oscillator arp
            const chordRoot = chordRoots[chordIdx % chordRoots.length];
            const stepIndex = (Math.floor(Date.now() / 300) % arpSteps) % arpSteps;
            const noteIndex = stepIndex % arpSemitoneOffsets.length;
            const semis = arpSemitoneOffsets[noteIndex];
            const freq = chordRoot * Math.pow(2, semis / 12);
            playNote(freq, 0.32, 0);
        };

        const arpStep = this._playArp;
        arpStep(); this.intervals.melody = setInterval(arpStep, 300);

        // Light melody line: a simple Mozart-like motif (arpeggiated theme) that repeats
        const melodyNotes = [196.00, 220.00, 246.94, 261.63, 293.66]; // some notes for simple motif
        let melodyPos = 0;
        this._melodyLoop = () => {
            const freq = melodyNotes[melodyPos % melodyNotes.length] * 0.5; // transpose down to low octave
            playNote(freq, 0.6, 0);
            melodyPos = (melodyPos + 1) % melodyNotes.length;
        };
        this._melodyLoop(); this.intervals.melody2 = setInterval(this._melodyLoop, 800);

        // no heavy beat or burst — keep it ambient and pleasant

        // If we have an MP3 buffer, prefer it — start the buffer loop with fade in
        if (this.musicBuffer) {
            console.info('MusicController.play: musicBuffer present, starting buffer loop');
            // small crossfade: ramp master gain up gently
            this.masterGain.gain.cancelScheduledValues(ctx.currentTime);
            this.masterGain.gain.setValueAtTime(0.0, ctx.currentTime);
            // Ensure master gain uses 30% louder baseline than before
            this.masterGain.gain.linearRampToValueAtTime(0.312, ctx.currentTime + 0.8);
            this.startBufferLoop();
        } else {
            console.info('MusicController.play: no musicBuffer, starting oscillator/beep fallback');
            // otherwise fade in oscillator-based music to the master gain already configured
            // start beeps if no buffer/MP3 is available
            try { this.startBeepLoop(); } catch(e) {}
        }
        return Promise.resolve();
    }

    startBufferLoop() {
        if (!this.musicBuffer || !this.audioCtx) return;
        // ensure prior loop stopped
        this.stopBufferLoop();
        // mute oscillator intervals to reduce CPU load while buffer plays
        if (this.intervals.melody) { clearInterval(this.intervals.melody); this.intervals.melody = null; }
        if (this.intervals.melody2) { clearInterval(this.intervals.melody2); this.intervals.melody2 = null; }
        const ctx = this.audioCtx;
        const startNewSource = (playbackRate = 1.0) => {
            const src = ctx.createBufferSource();
            src.buffer = this.musicBuffer;
            src.playbackRate.value = playbackRate;
            // gain per-source so we can fade individually
            const g = ctx.createGain(); g.gain.value = 0.0001;
            src.connect(g); g.connect(this.masterGain);
            src.start();
            // if we have oscillator nodes running, mute them to avoid double audio
            if (this.musicNodes) {
                try { this.musicNodes.padGain.gain.linearRampToValueAtTime(0.0, ctx.currentTime + 0.6); } catch(e) {}
                try { this.musicNodes.padHighGain.gain.linearRampToValueAtTime(0.0, ctx.currentTime + 0.6); } catch(e) {}
                try { this.musicNodes.bassGain.gain.linearRampToValueAtTime(0.0, ctx.currentTime + 0.6); } catch(e) {}
            }
            // fade in per-source gain so crossfade is soft on start
            try { g.gain.linearRampToValueAtTime(1.0, ctx.currentTime + 0.7); } catch(e) {}
            // schedule fade near the end
            const fd = this.loopFadeTime;
            const dur = src.buffer.duration / playbackRate;
            const fadeStart = Math.max(0.05, dur - fd - 0.02);
            // set timer to fade out this source
            const t1 = setTimeout(() => {
                try {
                    g.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + fd);
                } catch(e) {}
            }, fadeStart * 1000);
            // on ended, stop and potentially restart with slightly higher pitch
            src.onended = () => {
                try { clearTimeout(t1); } catch(e) {}
                try { g.disconnect(); } catch(e) {}
                // increase pitch slightly for next loop
                this.currentPlaybackRate = Math.min(this.maxPlaybackRate, (this.currentPlaybackRate || 1.0) * this.pitchIncrement);
                // create next source after a tiny delay
                if (this.musicOn) {
                    // small delay to give a little gap (fade-out -> brief silence -> fade-in)
                    this.bufferLoopTimer = setTimeout(() => startNewSource(this.currentPlaybackRate), 120);
                }
            };
            this.bufferSource = src; this.playGain = g;
        };
        // start with base playback rate
        this.currentPlaybackRate = 1.0;
        startNewSource(this.currentPlaybackRate);
    }

    stopBufferLoop() {
        if (this.bufferLoopTimer) { clearTimeout(this.bufferLoopTimer); this.bufferLoopTimer = null; }
        if (this.bufferSource) {
            try { this.bufferSource.onended = null; } catch(e) {}
            try { this.bufferSource.stop(); } catch(e) {}
            try { this.bufferSource.disconnect(); } catch(e) {}
            this.bufferSource = null;
        }
        if (this.playGain) { try { this.playGain.disconnect(); } catch(e) {} this.playGain = null; }
        // restore oscillator-based gains to defaults (if present)
        if (this.musicNodes && this.audioCtx) {
            const ctx = this.audioCtx;
            try { this.musicNodes.padGain.gain.linearRampToValueAtTime(0.02, ctx.currentTime + 0.6); } catch(e) {}
            try { this.musicNodes.padHighGain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + 0.6); } catch(e) {}
            try { this.musicNodes.bassGain.gain.linearRampToValueAtTime(0.1, ctx.currentTime + 0.6); } catch(e) {}
        }
        // reset playbackRate tracking
        this.currentPlaybackRate = 1.0;
        // restore oscillator intervals if music still ON
        try {
            if (this.musicOn) {
                if (!this.intervals.melody && this._playArp) {
                    this._playArp(); this.intervals.melody = setInterval(this._playArp, 300);
                }
                if (!this.intervals.melody2 && this._melodyLoop) {
                    this._melodyLoop(); this.intervals.melody2 = setInterval(this._melodyLoop, 800);
                }
            }
        } catch(e) {}
    }

    startBeepLoop() {
        if (!this.audioCtx) return;
        if (this._beepInterval) return;
        const ctx = this.audioCtx;
        const beepSeq = [880, 660, 880, 990];
        let idx = 0;
        const playBeep = () => {
            if (this.bufferSource) return; // don't play beep if buffer is active
            const o = ctx.createOscillator(); o.type = 'sine';
            const g = ctx.createGain(); g.gain.value = 0.0001;
            o.connect(g); g.connect(this.masterGain);
            const now = ctx.currentTime;
            const freq = beepSeq[idx % beepSeq.length];
            o.frequency.setValueAtTime(freq, now);
            g.gain.linearRampToValueAtTime(0.06, now + 0.01);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
            o.start(now);
            setTimeout(() => { try { o.stop(); o.disconnect(); g.disconnect(); } catch(e) {} }, 220);
            idx++;
        };
        // pause oscillator ARP/melody while beep fallback is active
        if (this.intervals.melody) { clearInterval(this.intervals.melody); this.intervals.melody = null; }
        if (this.intervals.melody2) { clearInterval(this.intervals.melody2); this.intervals.melody2 = null; }
        playBeep();
        this._beepInterval = setInterval(playBeep, 420);
    }

    stopBeepLoop() {
        if (this._beepInterval) { clearInterval(this._beepInterval); this._beepInterval = null; }
        // restore oscillator arp/melody loops if not using buffer
        if (!this.bufferSource && this._playArp && !this.intervals.melody) { this._playArp(); this.intervals.melody = setInterval(this._playArp, 300); }
        if (!this.bufferSource && this._melodyLoop && !this.intervals.melody2) { this._melodyLoop(); this.intervals.melody2 = setInterval(this._melodyLoop, 800); }
    }

    stop() {
        if (!this.musicOn) return;
        this.musicOn = false;
        const ctx = this.audioCtx;
        if (this.button) try { this.button.classList.toggle('on', false); } catch(e) {}
        if (!this.musicNodes) return;
        const { pad, padHigh, padGain, padHighGain, padFilter, bass, bassGain, bassFilter, arpGainMaster } = this.musicNodes;
        if (this.masterGain) {
            try { this.masterGain.gain.cancelScheduledValues(ctx.currentTime); this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, ctx.currentTime); this.masterGain.gain.linearRampToValueAtTime(0.0, ctx.currentTime + 1.0); } catch(e) {}
        }
        // stop any buffer-based music
        try { this.stopBufferLoop(); } catch(e) {}
        // also stop beep loop immediately
        try { this.stopBeepLoop(); } catch(e) {}
        // if buffer loop is running, stop it
        try { this.stopBufferLoop(); } catch(e) {}
        setTimeout(()=>{
            try { if (pad) pad.stop(); } catch(e){}
            try { if (padHigh) padHigh.stop(); } catch(e){}
            try { if (bass) bass.stop(); } catch(e){}
            // no direct melody or kick oscillators to stop here (we use scheduled nodes), only pad and bass
            try { if (pad) pad.disconnect(); } catch(e){}
            try { if (padHigh) padHigh.disconnect(); } catch(e){}
            try { if (bass) bass.disconnect(); } catch(e){}
            try { if (melody) melody.disconnect(); } catch(e){}
            try { if (kick) kick.disconnect(); } catch(e){}
            try { if (padGain) padGain.disconnect(); } catch(e){}
            try { if (padHighGain) padHighGain.disconnect(); } catch(e){}
            try { if (melodyGain) melodyGain.disconnect(); } catch(e){}
            try { if (bassGain) bassGain.disconnect(); } catch(e){}
            try { if (kickGain) kickGain.disconnect(); } catch(e){}
            try { if (padFilter) padFilter.disconnect(); } catch(e){}
            try { if (bassFilter) bassFilter.disconnect(); } catch(e){}
            try { if (beatGain) beatGain.disconnect(); } catch(e){}
            try { if (melodyDelay) melodyDelay.disconnect(); } catch(e){}
            try { if (hatFilter) hatFilter.disconnect(); } catch(e){}
            try { if (this.masterGain) this.masterGain.disconnect(); } catch(e){}
            this.musicNodes = null;
        }, 1100);
        if (this.intervals.chord) { clearInterval(this.intervals.chord); this.intervals.chord = null; }
        if (this.intervals.melody) { clearInterval(this.intervals.melody); this.intervals.melody = null; }
        if (this.intervals.melody2) { clearInterval(this.intervals.melody2); this.intervals.melody2 = null; }
    }
}
