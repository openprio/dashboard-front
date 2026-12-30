<script lang="ts">
  import { onMount } from "svelte";
  import { Link } from "svelte-routing";
  import Navigation from "../components/Navigation.svelte";
  import BoxplotCompare from "../components/BoxplotCompare.svelte";
  import { getIntersectionPassageBoxplots } from "../api";
  import {
    addDays,
    COMPARISON_PRESETS,
    comparePeriod,
    daysInPeriod,
    exceedsMaxPeriodDays,
    formatPeriodRange,
    getPresetComparison,
    MAX_PERIOD_DAYS,
    PERIOD_COLORS,
    validPeriod,
  } from "../util/boxplot";

  let { road_regulator_id, intersection_id } = $props();

  const COMPARE_MODES = [
    { id: "previous", label: "Vorige periode (even lang)" },
    { id: "week", label: "Zelfde periode een week eerder" },
    { id: "month", label: "Zelfde periode een maand eerder" },
    { id: "year", label: "Zelfde periode een jaar eerder" },
    { id: "custom", label: "Zelf periode B kiezen" },
  ];

  let preset = $state("this_month");
  let compareMode = $state("previous");
  // Custom inputs use an inclusive end date ("t/m"); the API takes an
  // exclusive end date, so conversion happens in the comparison below.
  let inputA = $state({ start: "", end: "" });
  let inputB = $state({ start: "", end: "" });
  let line = $state("");
  let direction = $state("");
  let response = $state<any>(null);
  let loading = $state(false);
  let error = $state("");

  const demoMode =
    import.meta.env.DEV &&
    new URLSearchParams(window.location.search).has("demo");

  function todayString() {
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }

  function toApiPeriod(input: { start: string; end: string }) {
    return {
      start_date: input.start,
      end_date: input.end ? addDays(input.end, 1) : "",
    };
  }

  let comparison = $derived.by(() => {
    if (preset !== "custom") {
      return getPresetComparison(preset, new Date());
    }
    const a = toApiPeriod(inputA);
    if (compareMode === "custom") {
      return { a, b: toApiPeriod(inputB) };
    }
    if (!validPeriod(a)) {
      return { a, b: { start_date: "", end_date: "" } };
    }
    const offsets: Record<string, any> = {
      previous: null,
      week: { weeks: 1 },
      month: { months: 1 },
      year: { years: 1 },
    };
    return { a, b: comparePeriod(a, offsets[compareMode]) };
  });

  let periodTooLong = $derived(
    exceedsMaxPeriodDays(comparison.a) || exceedsMaxPeriodDays(comparison.b),
  );

  async function loadDemo() {
    const module = await import("./boxplotDemo");
    response = module.demoResponse;
  }

  async function loadData() {
    error = "";
    const { a, b } = comparison;
    if (!validPeriod(a) || !validPeriod(b)) {
      error = "Kies een geldige start- en einddatum voor beide perioden.";
      response = null;
      return;
    }
    if (exceedsMaxPeriodDays(a) || exceedsMaxPeriodDays(b)) {
      error = `Een periode mag maximaal ${MAX_PERIOD_DAYS} dagen zijn. Verkort periode A of B.`;
      response = null;
      return;
    }
    if (demoMode) {
      await loadDemo();
      return;
    }

    loading = true;
    try {
      response = await getIntersectionPassageBoxplots({
        road_regulator: road_regulator_id,
        intersection: intersection_id,
        start_date: a.start_date,
        end_date: a.end_date,
        compare_start_date: b.start_date,
        compare_end_date: b.end_date,
        line_public_code: line.trim(),
        direction,
      });
    } catch (cause) {
      error =
        cause instanceof Error
          ? cause.message
          : "Ophalen van de gegevens is mislukt.";
      response = null;
    } finally {
      loading = false;
    }
  }

  function choosePreset(id: string) {
    preset = id;
    loadData();
  }

  function chooseCustom() {
    const { a, b } = comparison;
    if (validPeriod(a)) {
      inputA = { start: a.start_date, end: addDays(a.end_date, -1) };
    }
    if (validPeriod(b)) {
      inputB = { start: b.start_date, end: addDays(b.end_date, -1) };
    }
    compareMode = "custom";
    preset = "custom";
  }

  function handleCompareModeChange() {
    if (compareMode !== "custom") return;
    const a = toApiPeriod(inputA);
    if (!validPeriod(a)) return;
    const b = comparePeriod(a);
    inputB = { start: b.start_date, end: addDays(b.end_date, -1) };
  }

  function fillA(days: number | null) {
    const today = todayString();
    if (days) {
      inputA = { start: addDays(today, -(days - 1)), end: today };
    } else {
      inputA = { start: `${today.slice(0, 8)}01`, end: today };
    }
  }

  function number(value, digits = 1) {
    return value == null ? "—" : Number(value).toFixed(digits);
  }

  function integer(value) {
    return value == null ? "—" : Number(value).toLocaleString("nl-NL");
  }

  onMount(() => {
    if (demoMode) {
      loadDemo();
    } else {
      loadData();
    }
  });
</script>

<div class="flex min-h-screen flex-col">
  <header class="pb-8">
    <Navigation />
  </header>

  <main class="mx-4 my-4 max-w-[1200px] flex-1">
    <Link to="/intersections" class="text-sm text-blue-600 hover:underline">
      ← Terug naar kruisingen
    </Link>

    <div class="mt-3 flex flex-wrap items-center gap-3">
      <div>
        <h1 class="text-2xl font-semibold">Rijtijden vergelijken</h1>
        <p class="text-sm text-gray-600">
          {response?.intersection_name ??
            `Kruising ${road_regulator_id}/${intersection_id}`}
        </p>
      </div>
      {#if demoMode}
        <span class="rounded bg-yellow-100 px-2 py-1 text-xs text-yellow-800"
          >Demo data</span
        >
      {/if}
    </div>

    <form
      class="mt-5 rounded-lg border border-gray-200 bg-gray-50 p-4"
      onsubmit={(event) => {
        event.preventDefault();
        loadData();
      }}
    >
      <div class="flex flex-wrap gap-2">
        {#each COMPARISON_PRESETS as item}
          <button
            type="button"
            onclick={() => choosePreset(item.id)}
            class="rounded-full border px-3 py-1.5 text-sm {preset === item.id
              ? 'border-red-700 bg-red-700 text-white'
              : 'border-gray-300 bg-white text-gray-700 hover:border-red-400'}"
          >
            {item.label}
          </button>
        {/each}
        <button
          type="button"
          onclick={chooseCustom}
          class="rounded-full border px-3 py-1.5 text-sm {preset === 'custom'
            ? 'border-red-700 bg-red-700 text-white'
            : 'border-gray-300 bg-white text-gray-700 hover:border-red-400'}"
        >
          Aangepast
        </button>
      </div>

      {#if preset === "custom"}
        <div class="mt-4 flex flex-wrap items-end gap-x-6 gap-y-3">
          <div class="text-sm">
            <span class="mb-1 block font-medium">Periode A</span>
            <div class="flex items-center gap-2">
              <input
                type="date"
                bind:value={inputA.start}
                class="rounded border border-gray-300 px-2 py-2"
              />
              <span class="text-gray-600">t/m</span>
              <input
                type="date"
                bind:value={inputA.end}
                max={inputA.start
                  ? addDays(inputA.start, MAX_PERIOD_DAYS - 1)
                  : undefined}
                class="rounded border border-gray-300 px-2 py-2"
              />
            </div>
            <div class="mt-1.5 flex gap-1">
              {#each [[7, "7 dagen"], [30, "30 dagen"], [null, "Deze maand"]] as [days, label]}
                <button
                  type="button"
                  onclick={() => fillA(days)}
                  class="rounded border border-gray-300 bg-white px-2 py-0.5 text-xs text-gray-600 hover:border-red-400"
                  >{label}</button
                >
              {/each}
            </div>
          </div>

          <label class="text-sm">
            <span class="mb-1 block font-medium">Vergelijk met</span>
            <select
              bind:value={compareMode}
              onchange={handleCompareModeChange}
              class="rounded border border-gray-300 bg-white px-3 py-2"
            >
              {#each COMPARE_MODES as mode}
                <option value={mode.id}>{mode.label}</option>
              {/each}
            </select>
          </label>

          {#if compareMode === "custom"}
            <div class="text-sm">
              <span class="mb-1 block font-medium">Periode B</span>
              <div class="flex items-center gap-2">
                <input
                  type="date"
                  bind:value={inputB.start}
                  class="rounded border border-gray-300 px-2 py-2"
                />
                <span class="text-gray-600">t/m</span>
                <input
                  type="date"
                  bind:value={inputB.end}
                  max={inputB.start
                    ? addDays(inputB.start, MAX_PERIOD_DAYS - 1)
                    : undefined}
                  class="rounded border border-gray-300 px-2 py-2"
                />
              </div>
            </div>
          {/if}
        </div>
      {/if}

      <div class="mt-4 flex flex-wrap items-end gap-3">
        <label class="text-sm">
          <span class="mb-1 block font-medium">Lijn (optioneel)</span>
          <input
            bind:value={line}
            placeholder="Bijv. 17"
            class="w-32 rounded border border-gray-300 bg-white px-3 py-2"
          />
        </label>

        <label class="text-sm">
          <span class="mb-1 block font-medium">Richting</span>
          <select
            bind:value={direction}
            class="rounded border border-gray-300 bg-white px-3 py-2"
          >
            <option value="">Alle richtingen</option>
            <option value="inbound">Inbound</option>
            <option value="outbound">Outbound</option>
          </select>
        </label>

        <button
          type="submit"
          disabled={loading || periodTooLong}
          class="rounded bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50"
        >
          {loading ? "Laden…" : "Vergelijk"}
        </button>
      </div>
    </form>

    {#if validPeriod(comparison.a) && validPeriod(comparison.b)}
      <p class="mt-3 text-xs text-gray-600">
        <strong>Periode A:</strong>
        {formatPeriodRange(comparison.a)}
        ({daysInPeriod(comparison.a)} dagen) ·
        <strong>Periode B:</strong>
        {formatPeriodRange(comparison.b)}
        ({daysInPeriod(comparison.b)} dagen)
        {#if preset !== "custom" || compareMode !== "custom"}
          · periode B is automatisch bepaald; de exacte datums zijn leidend
        {/if}
      </p>
    {/if}

    {#if periodTooLong}
      <p class="mt-2 text-sm font-medium text-red-700">
        Een periode mag maximaal {MAX_PERIOD_DAYS} dagen zijn. Verkort periode
        A of B.
      </p>
    {/if}

    {#if error}
      <div
        class="mt-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800"
      >
        {error}
      </div>
    {/if}

    {#if response}
      <section class="mt-6">
        <BoxplotCompare periods={response.periods} />
      </section>

      {#if response.periods.some((period) => period.limit_reached)}
        <div
          class="mt-4 rounded border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800"
        >
          De rijenlimiet is bereikt. Verfijn de periode of filters voor een
          volledig beeld.
        </div>
      {/if}
      {#if response.periods.some((period) => period.coverage < 80)}
        <div
          class="mt-4 rounded border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800"
        >
          Niet alle passages hebben een bruikbare meting. Bekijk de dekking per
          periode voordat je conclusies trekt.
        </div>
      {/if}

      <div class="mt-5 overflow-x-auto">
        <table class="w-full border-collapse text-sm">
          <thead>
            <tr class="border-b border-gray-300 text-left text-gray-600">
              <th class="py-2 pr-4">Periode</th>
              <th class="py-2 pr-4">Datums</th>
              <th class="py-2 pr-4 text-right">n (geplot)</th>
              <th class="py-2 pr-4 text-right">Dekking</th>
              <th class="py-2 pr-4 text-right">Mediaan</th>
              <th class="py-2 pr-4 text-right">IQR</th>
              <th class="py-2 pr-4 text-right">p90</th>
              <th class="py-2 pr-4 text-right">Ongeldig</th>
              <th class="py-2 text-right">Uitbijters</th>
            </tr>
          </thead>
          <tbody>
            {#each response.periods as period}
              <tr class="border-b border-gray-100">
                <td class="py-3 pr-4 font-medium">
                  <span
                    class="mr-2 inline-block h-3 w-3 rounded-sm"
                    style="background:{PERIOD_COLORS[period.id] ?? '#636363'}"
                  ></span>
                  Periode {period.id}
                </td>
                <td class="whitespace-nowrap py-3 pr-4"
                  >{formatPeriodRange(period)}</td
                >
                <td class="py-3 pr-4 text-right"
                  >{integer(period.overall?.n)}</td
                >
                <td class="py-3 pr-4 text-right">
                  {number(period.coverage)}%
                  <span class="text-xs text-gray-500">
                    ({integer(period.measured)}/{integer(period.selected)})
                  </span>
                </td>
                <td class="py-3 pr-4 text-right"
                  >{number(period.overall?.median)} s</td
                >
                <td class="py-3 pr-4 text-right">
                  {number(period.overall?.q1)}–{number(period.overall?.q3)} s
                </td>
                <td class="py-3 pr-4 text-right"
                  >{number(period.overall?.p90)} s</td
                >
                <td class="py-3 pr-4 text-right"
                  >{integer(period.below_min_duration)}</td
                >
                <td class="py-3 text-right"
                  >{integer(period.overall?.outlier_count)}</td
                >
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <div class="mt-3 text-xs text-gray-500">
        <p>
          Filter: waarden onder {number(response.min_duration, 0)} s (inclusief
          0) zijn ongeldig{response.max_duration > 0
            ? `, waarden boven ${number(response.max_duration, 0)} s worden uitgesloten`
            : ""}.
        </p>
        {#each response.periods as period}
          <p class="mt-1">
            <strong>Periode {period.id}:</strong>
            {integer(period.below_min_duration)} ongeldig (&lt; {number(
              response.min_duration,
              0,
            )} s) · {integer(period.over_max)} boven maximum · {integer(
              period.negative_duration,
            )} negatief · {integer(period.missing_duration)} zonder duurmeting
            · deur-open-tijd afgetrokken bij {integer(period.dwell_deducted)}
            passages
          </p>
        {/each}
      </div>

      <p class="mt-2 max-w-4xl text-xs leading-5 text-gray-500">
        Doorlooptijd is de tijd tussen de eerste en laatste OpenPrio-positie
        binnen 150 meter van de kruising, verminderd met de tijd dat de deuren
        open waren (stilstand bij een halte binnen die ring). Het is een
        benadering van de rijtijd door de kruising, geen exacte stoplijntijd of
        vertraging ten opzichte van de dienstregeling. Waarden onder {number(
          response.min_duration,
          0,
        )} s (inclusief 0) en negatieve waarden zijn ongeldig: ze tellen niet
        mee in de boxplot, maar worden wel gerapporteerd zodat opvallende data
        zichtbaar blijft. Ontbrekende posities betekenen niet dat een voertuig
        geen vertraging had. Zonder positietijd bepaalt de eerste
        prioriteitgebeurtenis of het geplande vertrek de periode. Bij dekking
        staat gemeten / geselecteerd; n is het aantal waarden in de boxplot na
        de filters.
      </p>
    {:else if loading}
      <p class="mt-8 text-gray-600">Gegevens laden…</p>
    {/if}
  </main>
</div>
