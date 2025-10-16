<script lang="ts">
    import { init } from './engine/webgpu';

    let { width, height, stepsPerFrame = 1, scale = 1 } = $props();

    let canvas = $state<HTMLCanvasElement>();
    let engine = $state<Awaited<ReturnType<typeof init>>>();

    $effect(async () => {
        if (canvas) {
            engine = await init(canvas, { width, height });
        }
    });

    // Control visual size via CSS while keeping internal buffer crisp
    $effect(() => {
        if (!canvas) return;
        const cssW = Math.round(width * scale);
        const cssH = Math.round(height * scale);
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;
        canvas.style.setProperty('image-rendering', 'pixelated');
    });

    $effect(() => {
        if (engine) {
            const seed = new Uint8Array(width * height);
            for (let i = 0; i < seed.length; i++) {
                seed[i] = Math.random() < 0.15 ? 1 : 0;
            }
            engine.setSeed(seed);
            engine.render();
        }
    });

    $effect(() => {
        if (!engine) return;
        let raf = 0;
        const frame = () => {
            engine.step(stepsPerFrame);
            engine.render();
            raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);
        return () => cancelAnimationFrame(raf);
    });
</script>

<canvas bind:this={canvas} style="display:block"></canvas>