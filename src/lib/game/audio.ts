export class AudioController {
    private ctx: AudioContext | null = null;
    private muted: boolean = false;
    private masterGain: GainNode | null = null;

    constructor() {
        if (typeof window !== 'undefined') {
            this.muted = localStorage.getItem('masterland_muted') === 'true';
        }
    }

    private getContext(): AudioContext {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
            this.masterGain = this.ctx.createGain();
            this.masterGain.connect(this.ctx.destination);
            // Set initial volume based on mute state
            this.masterGain.gain.value = this.muted ? 0 : 0.3;
        }
        return this.ctx;
    }

    // Try to unlock audio context on user interaction
    resume() {
        const ctx = this.getContext();
        if (ctx.state === 'suspended') {
            ctx.resume().catch(console.error);
        }
    }

    toggleMute(): boolean {
        this.muted = !this.muted;
        localStorage.setItem('masterland_muted', this.muted.toString());

        if (this.masterGain) {
            this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.3, this.getContext().currentTime);
        }
        return this.muted;
    }

    isMuted() { return this.muted; }

    // --- Sound Effects ---

    playClick() {
        if (this.muted) return;
        this.resume();
        const ctx = this.getContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.connect(gain);
        gain.connect(this.masterGain!);

        osc.type = 'sine';
        osc.frequency.setValueAtTime(800, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(400, ctx.currentTime + 0.1);

        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);

        osc.start();
        osc.stop(ctx.currentTime + 0.1);
    }

    playDraw() {
        if (this.muted) return;
        this.resume();
        const ctx = this.getContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.connect(gain);
        gain.connect(this.masterGain!);

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(300, ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(600, ctx.currentTime + 0.15);

        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.15);

        osc.start();
        osc.stop(ctx.currentTime + 0.15);
    }

    playPlayCard() {
        if (this.muted) return;
        this.resume();
        const ctx = this.getContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.connect(gain);
        gain.connect(this.masterGain!);

        osc.type = 'sine';
        osc.frequency.setValueAtTime(200, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(50, ctx.currentTime + 0.3);

        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);

        osc.start();
        osc.stop(ctx.currentTime + 0.3);
    }

    playAction() {
        if (this.muted) return;
        this.resume();
        const ctx = this.getContext();
        // Create a buffer for noise or use oscillator
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(this.masterGain!);

        osc.type = 'square';
        osc.frequency.setValueAtTime(400, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 0.1);

        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);

        osc.start();
        osc.stop(ctx.currentTime + 0.1);
    }

    playError() {
        if (this.muted) return;
        this.resume();
        const ctx = this.getContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.connect(gain);
        gain.connect(this.masterGain!);

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(100, ctx.currentTime + 0.2);

        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.2);

        osc.start();
        osc.stop(ctx.currentTime + 0.2);
    }

    playStart() {
        if (this.muted) return;
        this.resume();
        const ctx = this.getContext();
        const now = ctx.currentTime;

        // Fanfare: G4, C5, E5, G5 (longer)
        [392.00, 523.25, 659.25, 783.99].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(this.masterGain!);

            osc.type = 'sawtooth';
            osc.frequency.value = freq;

            const start = now + (i * 0.15);
            const duration = i === 3 ? 1.0 : 0.3;

            gain.gain.setValueAtTime(0, start);
            gain.gain.linearRampToValueAtTime(0.2, start + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.01, start + duration);

            osc.start(start);
            osc.stop(start + duration);
        });
    }

    playCombat() {
        if (this.muted) return;
        this.resume();
        const ctx = this.getContext();
        const now = ctx.currentTime;

        // Low Thud/Drum
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(this.masterGain!);

        osc.type = 'square';
        osc.frequency.setValueAtTime(100, now);
        osc.frequency.exponentialRampToValueAtTime(40, now + 0.2);

        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);

        osc.start(now);
        osc.stop(now + 0.2);

        // Metallic clash (noise) - simulated with high freq erratic osc
        const metal = ctx.createOscillator();
        const metalGain = ctx.createGain();
        metal.connect(metalGain);
        metalGain.connect(this.masterGain!);

        metal.type = 'sawtooth';
        metal.frequency.setValueAtTime(2000, now);
        metal.frequency.linearRampToValueAtTime(1000, now + 0.1);

        metalGain.gain.setValueAtTime(0.1, now);
        metalGain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);

        metal.start(now);
        metal.stop(now + 0.1);
    }

    playVictory() {
        if (this.muted) return;
        this.resume();
        const ctx = this.getContext();
        const now = ctx.currentTime;

        // Major Arpeggio: C4, E4, G4, C5
        [261.63, 329.63, 392.00, 523.25].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(this.masterGain!);

            osc.type = 'triangle';
            osc.frequency.value = freq;

            const start = now + (i * 0.1);
            gain.gain.setValueAtTime(0, start);
            gain.gain.linearRampToValueAtTime(0.2, start + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.01, start + 0.8);

            osc.start(start);
            osc.stop(start + 0.8);
        });
    }
}

export const audioManager = new AudioController();
