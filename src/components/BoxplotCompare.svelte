<script lang="ts">
  import { buildBoxplotLayout } from "../util/boxplot";

  let { periods = [] }: { periods: any[] } = $props();
  let layout = $derived(buildBoxplotLayout(periods));
</script>

<div class="w-full overflow-x-auto">
  <svg
    viewBox="0 0 {layout.width} {layout.height}"
    class="w-full min-w-[900px]"
    role="img"
    aria-label="Boxplots van de doorlooptijd per uur voor periode A en B"
  >
    <rect
      x="0"
      y="0"
      width={layout.width}
      height={layout.height}
      fill="white"
    />

    {#each layout.legends as legend, index}
      <rect
        x={layout.margin.left + index * 150}
        y="12"
        width="12"
        height="12"
        rx="2"
        fill={legend.color}
      />
      <text
        x={layout.margin.left + index * 150 + 19}
        y="22"
        font-size="13"
        fill="#374151">{legend.label}</text
      >
    {/each}

    {#each layout.yTicks as tick}
      <line
        x1={layout.margin.left}
        x2={layout.width - layout.margin.right}
        y1={tick.y}
        y2={tick.y}
        stroke="#e5e7eb"
        stroke-width="1"
      />
      <text
        x={layout.margin.left - 10}
        y={tick.y + 4}
        text-anchor="end"
        font-size="12"
        fill="#6b7280">{tick.label}</text
      >
    {/each}

    <line
      x1={layout.margin.left}
      x2={layout.width - layout.margin.right}
      y1={layout.margin.top + layout.plotHeight}
      y2={layout.margin.top + layout.plotHeight}
      stroke="#9ca3af"
    />
    <line
      x1={layout.margin.left}
      x2={layout.margin.left}
      y1={layout.margin.top}
      y2={layout.margin.top + layout.plotHeight}
      stroke="#9ca3af"
    />

    {#each layout.hours as hour}
      <text
        x={hour.x}
        y={layout.height - 38}
        text-anchor="middle"
        font-size="11"
        fill="#4b5563">{hour.label}</text
      >
    {/each}

    <text
      x={layout.margin.left + layout.plotWidth / 2}
      y={layout.height - 8}
      text-anchor="middle"
      font-size="13"
      fill="#374151">Uur van de dag (Europe/Amsterdam)</text
    >
    <text
      transform="translate(18 {layout.margin.top +
        layout.plotHeight / 2}) rotate(-90)"
      text-anchor="middle"
      font-size="13"
      fill="#374151">Doorlooptijd (seconden)</text
    >

    {#each layout.boxes as box}
      <g>
        <title>{box.title}</title>
        <line
          x1={box.x}
          x2={box.x}
          y1={box.lowerY}
          y2={box.upperY}
          stroke={box.color}
          stroke-width="1.5"
        />
        <line
          x1={box.x - box.capWidth / 2}
          x2={box.x + box.capWidth / 2}
          y1={box.lowerY}
          y2={box.lowerY}
          stroke={box.color}
          stroke-width="1.5"
        />
        <line
          x1={box.x - box.capWidth / 2}
          x2={box.x + box.capWidth / 2}
          y1={box.upperY}
          y2={box.upperY}
          stroke={box.color}
          stroke-width="1.5"
        />
        <rect
          x={box.x - box.width / 2}
          y={box.rectY}
          width={box.width}
          height={box.rectHeight}
          fill={box.color}
          fill-opacity="0.18"
          stroke={box.color}
          stroke-width="1.5"
        />
        <line
          x1={box.x - box.width / 2}
          x2={box.x + box.width / 2}
          y1={box.medianY}
          y2={box.medianY}
          stroke={box.color}
          stroke-width="2.5"
        />
      </g>
    {/each}

    {#if !layout.hasData}
      <text
        x={layout.width / 2}
        y={layout.height / 2}
        text-anchor="middle"
        font-size="16"
        fill="#6b7280">Geen gemeten passages voor deze selectie</text
      >
    {/if}
  </svg>
</div>

<p class="mt-1 max-w-4xl text-xs leading-5 text-gray-500">
  De box toont de middelste 50% van de metingen (q1–q3), de horizontale lijn is
  de mediaan. De verticale lijnen (whiskers) lopen tot 1,5× de IQR. Uitbijters
  zijn niet getekend, maar wel geteld in de tabel. Beweeg over een box voor de
  exacte waarden.
</p>
