<script lang="ts">
  import { onMount } from "svelte";
  import Navigation from "../components/Navigation.svelte";
  import {
    createColumnHelper,
    createSvelteTable,
    FlexRender,
    getCoreRowModel,
    getSortedRowModel,
    renderComponent,
    renderSnippet,
    type Row,
    type SortingFn,
  } from "../lib/table";
  import { Link } from "svelte-routing";
  import { getIdToken } from "../auth";
  import {
    Button,
    ButtonGroup,
    CloseButton,
    Datepicker,
    Dropdown,
    DropdownItem,
    Input,
    P,
  } from "flowbite-svelte";
  import { ChevronDownOutline, SearchOutline } from "flowbite-svelte-icons";
  import { initFlowbite } from "flowbite";
  import { extract_timestamp_millis } from "../util/time_util";
  import { haversineDistanceMeters } from "../util/geo";
  import { DATA_OWNER_CODES, DEFAULT_DATA_OWNER_CODE } from "../constants.js";
  import {
    CircleLayer,
    LineLayer,
    MapLibre,
    GeoJSON,
    RasterTileSource,
    RasterLayer,
  } from "svelte-maplibre";
  import MeasuresControl from "maplibre-gl-measures";
  import type { Feature, FeatureCollection, Point } from "geojson";
  import type { RequestStatusUpdate } from "../components/RequestStatusUpdate";

  onMount(async () => {
    initFlowbite();
  });
  type RawDataRecord = {
    time: string;
    location_timestamp: string;
    dataowner_code: string;
    vehicle_number: number;
    type_of_msg: string;
    status: string;
    combined_request_status: RequestStatusUpdate;
    longitude: number;
    latitude: number;
    latency: number;
    bearing: number;
    speed: number;
    odometer: number;
    accuracy: number;
    hdop: number;
    number_of_received_satellites: number;
    door_opening_status: number;
    stop_button_status: null;
    driving_direction: number;
    road_regulator: number;
    intersection: number;
    lane_connection: number;
    eta_stopline: string;
    transit_status_at_stopline: boolean;
    transit_schedule: number;
    pbc_rejection: string;
    intersection_name: string;
    request_id: number;
    sequence_number: number;
  };

  type CompareRow = {
    time: string;
    raw: RawDataRecord | null;
    plus: RawDataRecord | null;
    distance: number | null;
  };

  const FEED_POSITION = "position";
  const FEED_POSITION_PLUS = "position-plus";
  const COMPARE_RAW_COLOR = "#dc2626";
  const COMPARE_PLUS_COLOR = "#2563eb";

  const colHelp = createColumnHelper<RawDataRecord>();

  const columnDefs = [
    colHelp.accessor("time", {
      header: () => renderSnippet(defaultHeaderTitle, "msg_timestamp"),
      cell: (cell) =>
        renderSnippet(defaultCell, extract_timestamp_millis(cell.getValue())),
    }),
    colHelp.accessor("location_timestamp", {
      header: () => renderSnippet(defaultHeaderTitle, "location timestamp"),
      cell: (cell) =>
        renderSnippet(defaultCell, extract_timestamp_millis(cell.getValue())),
    }),
    colHelp.accessor("latency", {
      header: () => renderSnippet(defaultHeaderTitle, "latency [ms]"),
      cell: (cell) => renderSnippet(defaultCell, cell.getValue()),
    }),
    colHelp.accessor("combined_request_status", {
      header: () => renderSnippet(defaultHeaderTitle, "status"),
      cell: (cell) => renderSnippet(requestStatusCell, cell.getValue()),
    }),
    colHelp.accessor("intersection_name", {
      header: () => renderSnippet(defaultHeaderTitle, "Kruising"),
      cell: (cell) => renderSnippet(defaultCell, cell.getValue()),
    }),
    colHelp.accessor("lane_connection", {
      header: () => renderSnippet(defaultHeaderTitle, "lane_connection"),
      cell: (cell) => renderSnippet(defaultCell, cell.getValue()),
    }),
    colHelp.accessor("request_id", {
      header: () => renderSnippet(defaultHeaderTitle, "request_id"),
      cell: (cell) => renderSnippet(defaultCell, cell.getValue()),
    }),
    colHelp.accessor("sequence_number", {
      header: () => renderSnippet(defaultHeaderTitle, "sequence_number"),
      cell: (cell) => renderSnippet(defaultCell, cell.getValue()),
    }),
    colHelp.accessor("transit_status_at_stopline", {
      header: () => renderSnippet(defaultHeaderTitle, "at_stopline"),
      cell: (cell) => renderSnippet(defaultCell, cell.getValue()),
    }),
    colHelp.accessor("transit_schedule", {
      header: () => renderSnippet(defaultHeaderTitle, "transit_schedule"),
      cell: (cell) => renderSnippet(defaultCell, cell.getValue()),
    }),
    colHelp.accessor("eta_stopline", {
      header: () => renderSnippet(defaultHeaderTitle, "ETA stopline"),
      cell: (cell) =>
        renderSnippet(defaultCell, extract_timestamp_millis(cell.getValue())),
    }),
    colHelp.accessor("bearing", {
      header: () => renderSnippet(defaultHeaderTitle, "Richting [deg]"),
      cell: (cell) => renderSnippet(defaultCell, cell.getValue()),
    }),
    colHelp.accessor("speed", {
      header: () => renderSnippet(defaultHeaderTitle, "Snelheid [m/s]"),
      cell: (cell) => renderSnippet(defaultCell, cell.getValue()),
    }),
    colHelp.accessor("number_of_received_satellites", {
      header: () => renderSnippet(defaultHeaderTitle, "Aantal satellieten"),
      cell: (cell) => renderSnippet(defaultCell, cell.getValue()),
    }),
    colHelp.accessor("driving_direction", {
      header: () => renderSnippet(defaultHeaderTitle, "Actieve cabine"),
      cell: (cell) => renderSnippet(defaultCell, cell.getValue()),
    }),
    colHelp.accessor("odometer", {
      header: () => renderSnippet(defaultHeaderTitle, "Odometer [m]"),
      cell: (cell) => renderSnippet(defaultCell, cell.getValue()),
    }),
  ];

  type BoundingBox = [[number, number], [number, number]];

  function calculateBoundingBox(records: RawDataRecord[]): BoundingBox | null {
    if (records.length === 0) {
      return null; // Return null if there are no records
    }

    const initialBBox = {
      minLongitude: records[0].longitude,
      minLatitude: records[0].latitude,
      maxLongitude: records[0].longitude,
      maxLatitude: records[0].latitude,
    };

    // Calculate the raw bounding box
    const bbox = records.reduce((bbox, record) => {
      // ignore 0.0,0.0 coordinates
      if (record.latitude < 0.1) {
        return {
          minLongitude: bbox.minLongitude,
          minLatitude: bbox.minLatitude,
          maxLongitude: bbox.maxLongitude,
          maxLatitude: bbox.maxLatitude,
        };
      }

      return {
        minLongitude: Math.min(bbox.minLongitude, record.longitude),
        minLatitude: Math.min(bbox.minLatitude, record.latitude),
        maxLongitude: Math.max(bbox.maxLongitude, record.longitude),
        maxLatitude: Math.max(bbox.maxLatitude, record.latitude),
      };
    }, initialBBox);

    // Calculate width and height of the bbox
    const bboxWidth = bbox.maxLongitude - bbox.minLongitude;
    const bboxHeight = bbox.maxLatitude - bbox.minLatitude;

    // Set padding as a percentage of width and height (e.g., 10%)
    const paddingFactor = 0.3;
    const longitudePadding = bboxWidth * paddingFactor;
    const latitudePadding = bboxHeight * paddingFactor;

    // Add padding to the bbox
    const paddedBBox = {
      minLongitude: bbox.minLongitude - longitudePadding,
      minLatitude: bbox.minLatitude - latitudePadding,
      maxLongitude: bbox.maxLongitude + longitudePadding,
      maxLatitude: bbox.maxLatitude + latitudePadding,
    };

    // Convert to desired format
    return [
      [paddedBBox.minLongitude, paddedBBox.maxLatitude],
      [paddedBBox.maxLongitude, paddedBBox.minLatitude],
    ];
  }

  let rows: RawDataRecord[] = $state([]);
  // Create the table.
  let table = createSvelteTable({
    get data() {
      return rows;
    },
    columns: columnDefs,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  let locationHistoryGeoJSON: FeatureCollection = $state({
    type: "FeatureCollection",
    features: [],
  });

  let feed = $state(FEED_POSITION_PLUS);
  let compareMode = $state(false);
  let compareRows: CompareRow[] = $state([]);
  let compareUnmatched = $state({ raw: 0, plus: 0 });
  let compareTracksGeoJSON: FeatureCollection = $state({
    type: "FeatureCollection",
    features: [],
  });

  let map: maplibregl.Map = $state(null);
  let bbox: BoundingBox = $state(null);
  let activeRow: number = $state(-1);

  function getFeedbackColor(msg: RawDataRecord) {
    if (msg.type_of_msg == "srm") {
      return srm_to_color(msg.status);
    }
    if (msg.pbc_rejection != "NO_ERROR") {
      return "#dc2626";
    }
    if (msg.type_of_msg == "ssm") {
      return ssm_to_color(msg.status);
    }
    return "#000000";
  }

  function ssm_to_color(prioritization_response_status) {
    if (prioritization_response_status == "GRANTED") {
      return "#16a34a";
    }
    if (prioritization_response_status == "REQUESTED") {
      return "#bbf7d0";
    }
    if (prioritization_response_status == "REJECTED") {
      return "#b91c1c";
    }
    return "#dbeafe";
  }

  function srm_to_color(request_type) {
    if (request_type == "priorityRequestNew") {
      return "#4ade80";
    }
    if (request_type == "priorityRequestUpdate") {
      return "#eab308";
    }
    return "#ef4444";
  }

  async function fetchRawData(
    dataownerCode,
    vehicleNumber,
    startTime,
    endTime,
    feed,
  ) {
    let token = await getIdToken();
    let response = await fetch(
      `https://dashboard-api.openprio.nl/raw_data?data_owner_code=${dataownerCode}&vehicle_number=${vehicleNumber}&start_time=${startTime}&end_time=${endTime}&feed=${feed}`,
      {
        headers: {
          Authorization: "Bearer " + token,
        },
      },
    );

    if (!response.ok) {
      throw new Error("Network response was not ok");
    }
    return await response.json();
  }

  function applyResult(result) {
    rows = result.map((row: RawDataRecord) => {
      row.combined_request_status = {
        type_of_msg: row.type_of_msg,
        status: row.status,
        door_status: row.door_opening_status,
      };
      return row;
    });
    let features = result.map((rawDataRecord: RawDataRecord) => {
      let historyPoint: Feature<Point> = {
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [rawDataRecord.longitude, rawDataRecord.latitude],
        },
        properties: {
          type_of_message: rawDataRecord.type_of_msg,
          "border-color": "#000000",
          color: getFeedbackColor(rawDataRecord),
          tlc_id: 1,
          is_active: false,
        },
      };
      return historyPoint;
    });

    locationHistoryGeoJSON = {
      type: "FeatureCollection",
      features: features,
    };
    let bounds = calculateBoundingBox(rows);

    map.fitBounds(bounds);
    bbox = bounds;
  }

  async function loadData(dataownerCode, vehicleNumber, startTime, endTime, feed) {
    try {
      const result = await fetchRawData(
        dataownerCode,
        vehicleNumber,
        startTime,
        endTime,
        feed,
      );
      applyResult(result);
    } catch (error) {
      console.error("Failed to fetch data:", error);
    }
  }

  function positionRows(records: RawDataRecord[]) {
    return records.filter((record) => record.type_of_msg == null);
  }

  function hasValidCoordinates(record: RawDataRecord) {
    // ignore 0.0,0.0 coordinates (messages without GPS)
    return record.latitude >= 0.1;
  }

  /**
   * Pairs position rows (type_of_msg == null) of both feeds by exact `time`
   * timestamp. Duplicate timestamps are paired in order of appearance;
   * rows without a counterpart in the other feed are kept as unmatched.
   */
  function buildComparison(
    rawRecords: RawDataRecord[],
    plusRecords: RawDataRecord[],
  ) {
    const rawByTime = new Map<string, RawDataRecord[]>();
    const plusByTime = new Map<string, RawDataRecord[]>();
    for (const record of positionRows(rawRecords)) {
      const list = rawByTime.get(record.time) ?? [];
      list.push(record);
      rawByTime.set(record.time, list);
    }
    for (const record of positionRows(plusRecords)) {
      const list = plusByTime.get(record.time) ?? [];
      list.push(record);
      plusByTime.set(record.time, list);
    }

    const times = [...new Set([...rawByTime.keys(), ...plusByTime.keys()])].sort();
    const comparison: CompareRow[] = [];
    let unmatchedRaw = 0;
    let unmatchedPlus = 0;
    for (const time of times) {
      const rawList = rawByTime.get(time) ?? [];
      const plusList = plusByTime.get(time) ?? [];
      const paired = Math.min(rawList.length, plusList.length);
      for (let index = 0; index < paired; index++) {
        const raw = rawList[index];
        const plus = plusList[index];
        comparison.push({
          time,
          raw,
          plus,
          distance:
            hasValidCoordinates(raw) && hasValidCoordinates(plus)
              ? haversineDistanceMeters(
                  raw.latitude,
                  raw.longitude,
                  plus.latitude,
                  plus.longitude,
                )
              : null,
        });
      }
      for (let index = paired; index < rawList.length; index++) {
        comparison.push({ time, raw: rawList[index], plus: null, distance: null });
        unmatchedRaw++;
      }
      for (let index = paired; index < plusList.length; index++) {
        comparison.push({ time, raw: null, plus: plusList[index], distance: null });
        unmatchedPlus++;
      }
    }
    return { comparison, unmatchedRaw, unmatchedPlus };
  }

  function trackFeature(records: RawDataRecord[], color: string) {
    const coordinates = positionRows(records)
      .filter(hasValidCoordinates)
      .sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
      .map((record) => [record.longitude, record.latitude]);
    if (coordinates.length < 2) {
      return null;
    }
    return {
      type: "Feature",
      geometry: { type: "LineString", coordinates },
      properties: { color },
    };
  }

  async function loadCompareData(
    dataownerCode,
    vehicleNumber,
    startTime,
    endTime,
    feed,
  ) {
    try {
      const [rawResult, plusResult] = await Promise.all([
        fetchRawData(
          dataownerCode,
          vehicleNumber,
          startTime,
          endTime,
          FEED_POSITION,
        ),
        fetchRawData(
          dataownerCode,
          vehicleNumber,
          startTime,
          endTime,
          FEED_POSITION_PLUS,
        ),
      ]);
      applyResult(feed === FEED_POSITION ? rawResult : plusResult);
      const { comparison, unmatchedRaw, unmatchedPlus } = buildComparison(
        rawResult,
        plusResult,
      );
      compareRows = comparison;
      compareUnmatched = { raw: unmatchedRaw, plus: unmatchedPlus };
      const features = [];
      const rawTrack = trackFeature(rawResult, COMPARE_RAW_COLOR);
      if (rawTrack != null) {
        features.push(rawTrack);
      }
      const plusTrack = trackFeature(plusResult, COMPARE_PLUS_COLOR);
      if (plusTrack != null) {
        features.push(plusTrack);
      }
      compareTracksGeoJSON = {
        type: "FeatureCollection",
        features: features,
      };
    } catch (error) {
      console.error("Failed to fetch data:", error);
    }
  }

  let selectedDate = $state(new Date());
  let dataownerCode = $state(DEFAULT_DATA_OWNER_CODE);

  let vehicleNumber = $state("");

  let showMap = $state(true);
  let selectedTime = $state(
    new Date().toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }),
  );

  let highlightTimestamp = $state(null);

  function loadQueryParams() {
    const urlParams = new URLSearchParams(window.location.search);
    const hasVehicleNumber = urlParams.has("vehicle_number");
    const hasDataownerCode = urlParams.has("dataowner_code");
    const hasTimestamp = urlParams.has("timestamp");

    if (hasTimestamp) {
      highlightTimestamp = parseInt(urlParams.get("timestamp"));
      let newTime = new Date(highlightTimestamp);
      selectedDate = newTime;
      selectedTime = newTime.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      });
    }

    if (hasVehicleNumber) {
      vehicleNumber = urlParams.get("vehicle_number");
    }

    if (hasDataownerCode) {
      dataownerCode = urlParams.get("dataowner_code");
    }
  }

  loadQueryParams();
  // window.addEventListener("popstate", () => {
  //   loadQueryParams();
  // });

  function updateQueryParams(dataOwnerCode, vehicleNumber, timestamp: Date) {
    const currentUrl = new URL(window.location.href);
    const updatedUrl = new URL(currentUrl);

    // Update the query parameters
    updatedUrl.searchParams.set("dataowner_code", dataOwnerCode);
    updatedUrl.searchParams.set("vehicle_number", vehicleNumber);
    updatedUrl.searchParams.set("timestamp", timestamp.valueOf().toString());

    // temporary disable
    if (currentUrl.href !== updatedUrl.href) {
      history.replaceState(null, "", updatedUrl);
    }
  }

  function setDataOwner(newDataownerCode) {
    dataownerCode = newDataownerCode;
    console.log(dataownerCode);
  }

  function setActiveRow(index) {
    activeRow = index;
    let features = locationHistoryGeoJSON.features.map(
      (feature, featureIndex) => {
        if (featureIndex == index) {
          feature.properties["is_active"] = true;
        } else {
          feature.properties["is_active"] = false;
        }
        return feature;
      },
    );
    locationHistoryGeoJSON = {
      type: "FeatureCollection",
      features: features,
    };
  }

  $effect(() => {
    if (dataownerCode == "" || vehicleNumber == "") {
      return;
    }

    const currentFeed = feed;
    const comparing = compareMode;

    let splittedTime = selectedTime.split(":");
    let hours = parseInt(splittedTime[0]);
    let minutes = parseInt(splittedTime[1]);
    let seconds = parseInt(splittedTime[2]);
    let combinedDate = new Date(
      selectedDate.getFullYear(),
      selectedDate.getMonth(),
      selectedDate.getDate(),
      hours,
      minutes,
      seconds,
    );

    let startDate = new Date(combinedDate.getTime() - 60 * 1000).toISOString();
    let endDate = new Date(combinedDate.getTime() + 60 * 1000).toISOString();

    if (comparing) {
      loadCompareData(
        dataownerCode,
        vehicleNumber,
        startDate,
        endDate,
        currentFeed,
      );
    } else {
      compareRows = [];
      compareUnmatched = { raw: 0, plus: 0 };
      compareTracksGeoJSON = {
        type: "FeatureCollection",
        features: [],
      };
      loadData(dataownerCode, vehicleNumber, startDate, endDate, currentFeed);
    }
    updateQueryParams(dataownerCode, vehicleNumber, combinedDate);
  });

  $effect(() => {
    const currentMap = map;
    if (!currentMap) {
      return;
    }

    const measuresControl = new MeasuresControl({
      lang: {
        lengthMeasurementButtonTitle: "Afstand meten",
        areaMeasurementButtonTitle: "Oppervlakte meten",
        clearMeasurementsButtonTitle: "Metingen wissen",
      },
      units: "metric",
      unitsGroupingSeparator: " ",
      showOnlyTotalLineLength: true,
      style: {
        text: {
          font: "Noto Sans Bold",
          haloWidth: 3,
          radialOffset: 1.5,
        },
      },
    });
    currentMap.addControl(measuresControl, "top-left");
    currentMap
      .getContainer()
      .querySelector('.maplibregl-measures button[title="Oppervlakte meten"]')
      ?.remove();

    const syncLabelVisibility = () => {
      if (!currentMap.getLayer("layer-draw-labels")) {
        return;
      }
      const isDrawing = Array.from(currentMap.getContainer().classList).some(
        (name) => name.startsWith("mode-draw_"),
      );
      const target = isDrawing ? "none" : "visible";
      const current =
        currentMap.getLayoutProperty("layer-draw-labels", "visibility") ??
        "visible";
      if (current !== target) {
        currentMap.setLayoutProperty("layer-draw-labels", "visibility", target);
      }
    };
    currentMap.on("mousemove", syncLabelVisibility);
    currentMap.on("mouseup", syncLabelVisibility);
    currentMap.on("draw.render", syncLabelVisibility);
    currentMap.on("draw.create", syncLabelVisibility);
    currentMap.on("draw.delete", syncLabelVisibility);

    const moveToEnd = () => {
      const container = currentMap
        .getContainer()
        .querySelector(".maplibregl-ctrl-top-left");
      const controlElement = container?.querySelector(".maplibregl-measures");
      if (container && controlElement) {
        container.appendChild(controlElement);
      }
    };
    let moveTimer = -1;
    const scheduleMove = () => {
      moveTimer = window.setTimeout(moveToEnd, 0);
    };
    if (currentMap.loaded()) {
      scheduleMove();
    } else {
      currentMap.on("load", scheduleMove);
    }

    return () => {
      clearTimeout(moveTimer);
      currentMap.off("load", scheduleMove);
      currentMap.off("mousemove", syncLabelVisibility);
      currentMap.off("mouseup", syncLabelVisibility);
      currentMap.off("draw.render", syncLabelVisibility);
      currentMap.off("draw.create", syncLabelVisibility);
      currentMap.off("draw.delete", syncLabelVisibility);
      if (currentMap.hasControl(measuresControl)) {
        currentMap.removeControl(measuresControl);
      }
    };
  });
</script>

{#snippet defaultHeaderTitle(content: any)}
  <th class="border-b border-neutral-200 py-2 pr-8 text-left font-medium"
    >{content}</th
  >
{/snippet}

{#snippet defaultCell(content: any)}
  <td class="pr-8 text-sm">{content}</td>
{/snippet}

{#snippet requestStatusCell(content: RequestStatusUpdate)}
  <td class="py-2 pr-8 text-sm">
    <div class="flex flex-row items-center">
      {#if content.door_status == 1}
        <div class="m-1 h-6 rounded bg-red-500 pe-1 text-sm"></div>
      {:else if content.door_status == 2}
        <div class="m-1 h-6 rounded bg-green-500 pe-1 text-sm"></div>
      {:else if content.door_status == 3}
        <div class="m-1 h-6 rounded bg-yellow-500 pe-1 text-sm"></div>
      {/if}
      {#if content != null}
        {#if content.type_of_msg == "srm"}
          <div class="flex flex-row">
            <div
              class="rounded-l border-b border-l border-t border-gray-500 bg-white p-0.5 text-sm"
            >
              SRM
            </div>
            {#if content.status == "priorityRequestNew"}
              <div class="rounded-r bg-green-400 p-0.5 text-sm">NEW</div>
            {:else if content.status == "priorityRequestUpdate"}
              <div class="rounded-r bg-yellow-500 p-0.5 text-sm">UPDATE</div>
            {:else}
              <div class="rounded-r bg-red-500 p-0.5 text-sm">CANCEL</div>
            {/if}
          </div>
        {:else if content.type_of_msg == "ssm"}
          <div class="flex flex-row">
            <div
              class="rounded-l border-b border-l border-t border-gray-500 bg-white p-0.5 text-sm"
            >
              SSM
            </div>
            {#if content.status == "GRANTED"}
              <div class="rounded-r bg-green-600 p-1 text-sm">
                {content.status}
              </div>
            {:else if content.status == "REQUESTED"}
              <div class="rounded-r bg-green-200 p-1 text-sm">
                {content.status}
              </div>
            {:else if content.status == "REJECTED"}
              <div class="rounded-r bg-red-700 p-1 text-sm">
                {content.status}
              </div>
            {:else if content.status == "PROCESSING"}
              <div class="rounded-r bg-blue-100 p-1 text-sm">
                {content.status}
              </div>
            {:else}
              <div class="rounded-r bg-gray-100 p-1 text-sm">
                {content.status}?
              </div>
            {/if}
          </div>
        {/if}
      {/if}
    </div>
  </td>
{/snippet}

<div class="flex h-screen flex-col">
  <header class="pb-8">
    <Navigation></Navigation>
  </header>
  <main class="flex-1 overflow-y-auto pt-5">
    <div class="m-4 flex flex-row space-x-4">
      <ButtonGroup class="w-fit">
        <Button
          color="none"
          class="flex-shrink-0 border border-gray-300 bg-gray-100 text-gray-900 hover:bg-gray-200 focus:ring-gray-300 dark:border-gray-700 dark:bg-gray-600 dark:text-white dark:hover:bg-gray-700 dark:focus:ring-gray-800"
        >
          {dataownerCode}<ChevronDownOutline class="h-6 w-6" />
        </Button>
        <Dropdown>
          {#each DATA_OWNER_CODES as code}
            <DropdownItem onclick={() => setDataOwner(code)}>{code}</DropdownItem>
          {/each}
        </Dropdown>
        <Input placeholder="Grootwagennummer" bind:value={vehicleNumber} />
      </ButtonGroup>

      <ButtonGroup class="w-fit">
        <Button
          color="none"
          class="flex-shrink-0 border border-gray-300 bg-gray-100 text-gray-900 hover:bg-gray-200 focus:ring-gray-300 dark:border-gray-700 dark:bg-gray-600 dark:text-white dark:hover:bg-gray-700 dark:focus:ring-gray-800"
        >
          {feed === FEED_POSITION ? "Position" : "Position-plus"}<ChevronDownOutline
            class="h-6 w-6"
          />
        </Button>
        <Dropdown>
          <DropdownItem onclick={() => (feed = FEED_POSITION)}
            >Position</DropdownItem
          >
          <DropdownItem onclick={() => (feed = FEED_POSITION_PLUS)}
            >Position-plus</DropdownItem
          >
        </Dropdown>
      </ButtonGroup>

      <Button
        color={compareMode ? "blue" : "light"}
        onclick={() => (compareMode = !compareMode)}
      >
        {compareMode ? "Stop vergelijken" : "Compare feeds"}
      </Button>

      <div class="w-80">
        <Datepicker placeholder="Selecteer datum" bind:value={selectedDate} />
      </div>

      <form class="">
        <div class="flex">
          <button
            id="dropdown-duration-button"
            data-dropdown-toggle="dropdown-time-before"
            class="z-10 inline-flex flex-shrink-0 items-center rounded-s-lg border border-s-0 border-gray-300 bg-gray-100 px-4 py-2.5 text-center text-sm font-medium text-gray-900 hover:bg-gray-200 focus:outline-none focus:ring-4 focus:ring-gray-100 dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:hover:bg-gray-600 dark:focus:ring-gray-700"
            type="button"
            disabled
          >
            -1 min
            <!-- <svg
              class="ms-2.5 h-2.5 w-2.5"
              aria-hidden="true"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 10 6"
              ><path
                stroke="currentColor"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="m1 1 4 4 4-4"
              /></svg
            > -->
          </button>
          <div
            id="dropdown-time-before"
            class="z-10 hidden w-36 divide-y divide-gray-100 rounded-lg bg-white shadow dark:bg-gray-700"
          >
            <ul
              class="py-2 text-sm text-gray-700 dark:text-gray-200"
              aria-labelledby="dropdown-duration-button"
            >
              <li>
                <button
                  type="button"
                  class="inline-flex w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-600 dark:hover:text-white"
                  role="menuitem"
                >
                  -30s
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-600 dark:hover:text-white"
                  role="menuitem"
                >
                  -1 min
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-600 dark:hover:text-white"
                  role="menuitem"
                >
                  -2 min
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-600 dark:hover:text-white"
                  role="menuitem"
                >
                  -5 min
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-600 dark:hover:text-white"
                  role="menuitem"
                >
                  -30 min
                </button>
              </li>
            </ul>
          </div>
          <input
            type="time"
            id="time"
            step="2"
            class="block w-full flex-1 rounded-none border border-gray-300 bg-gray-50 p-2.5 text-sm leading-none text-gray-900 focus:border-blue-500 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:placeholder-gray-400 dark:focus:border-blue-500 dark:focus:ring-blue-500"
            bind:value={selectedTime}
            required
          />
          <button
            id="dropdown-duration-button"
            data-dropdown-toggle="dropdown-time-after"
            class="z-10 inline-flex flex-shrink-0 items-center rounded-e-lg border border-s-0 border-gray-300 bg-gray-100 px-4 py-2.5 text-center text-sm font-medium text-gray-900 hover:bg-gray-200 focus:outline-none focus:ring-4 focus:ring-gray-100 dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:hover:bg-gray-600 dark:focus:ring-gray-700"
            type="button"
            disabled
          >
            +1 min
            <!-- <svg
              class="ms-2.5 h-2.5 w-2.5"
              aria-hidden="true"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 10 6"
              ><path
                stroke="currentColor"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="m1 1 4 4 4-4"
              /></svg 
            >-->
          </button>
          <div
            id="dropdown-time-after"
            class="z-10 hidden w-36 divide-y divide-gray-100 rounded-lg bg-white shadow dark:bg-gray-700"
          >
            <ul
              class="py-2 text-sm text-gray-700 dark:text-gray-200"
              aria-labelledby="dropdown-duration-button"
            >
              <li>
                <button
                  type="button"
                  class="inline-flex w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-600 dark:hover:text-white"
                  role="menuitem"
                >
                  +30s
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-600 dark:hover:text-white"
                  role="menuitem"
                >
                  +1 min
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-600 dark:hover:text-white"
                  role="menuitem"
                >
                  +2 min
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-600 dark:hover:text-white"
                  role="menuitem"
                >
                  +5 min
                </button>
              </li>
              <li>
                <button
                  type="button"
                  class="inline-flex w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-600 dark:hover:text-white"
                  role="menuitem"
                >
                  +30 min
                </button>
              </li>
            </ul>
          </div>
        </div>
      </form>

      {#if !showMap}
        <button
          type="button"
          class="me-2 inline-flex items-center space-x-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-center text-sm font-medium text-gray-900 hover:bg-gray-100 focus:outline-none focus:ring-4 focus:ring-gray-100 dark:border-gray-700 dark:bg-gray-800 dark:text-white dark:hover:bg-gray-700 dark:focus:ring-gray-600"
          onclick={() => {
            showMap = true;
            console.log(bbox);

            if (bbox != null) {
              setTimeout(function () {
                map.fitBounds(bbox);
              }, 200);
            }
          }}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 32 32"
            width="20"
            height="20"
            class="me-2"
          >
            <defs>
              <style>
                .cls-1 {
                  fill: #231f20;
                }
              </style>
            </defs>
            <g id="maps">
              <path
                class="cls-1"
                d="m29 6.94-8.52-2.83h-.06A1 1 0 0 0 20 4a.89.89 0 0 0-.43.11h-.08l-2.85 1.08a5 5 0 0 0-1-1.59 5 5 0 0 0-7.9.77 4.87 4.87 0 0 0-.47 1L3.94 4.26A1.47 1.47 0 0 0 2 5.66V7a1 1 0 0 0 2 0v-.61l3 1a5 5 0 0 0 .51 1.87l3.57 7.19a1 1 0 0 0 1.8 0l3.57-7.19A5.06 5.06 0 0 0 17 7.41a1.47 1.47 0 0 0 0-.21l2-.76v18.87l-6 2.25V20a1 1 0 0 0-2 0v7.61l-7-2.33V11a1 1 0 0 0-2 0v14.66a1.48 1.48 0 0 0 1 1.4l8.51 2.83h.07A.92.92 0 0 0 12 30a1 1 0 0 0 .44-.11h.07L20 27.06l2.66.89a1 1 0 0 0 .64-1.9l-2.3-.77V6.39l7 2.33v18.89l-.68-.23a1 1 0 0 0-.64 1.9l1.38.46a1.48 1.48 0 0 0 .46.08 1.53 1.53 0 0 0 .87-.28 1.5 1.5 0 0 0 .61-1.2v-20a1.48 1.48 0 0 0-1-1.4zM14.68 8.37 12 13.75 9.32 8.37a3 3 0 0 1 .14-2.95A3 3 0 0 1 14.19 5a3.07 3.07 0 0 1 .8 2.3 3.18 3.18 0 0 1-.31 1.07z"
              />
              <path class="cls-1" d="M12 6a1 1 0 1 0 1 1 1 1 0 0 0-1-1z" />
            </g>
          </svg>
          Toon kaart
        </button>
      {/if}
    </div>

    <div class="static w-full">
      <table class="m-4 table-auto">
        <thead class="thead-light">
          <tr class="sticky top-0 z-10 bg-gray-100">
            {#each table.getHeaderGroups() as headerGroup}
              {#each headerGroup.headers as header}
                <FlexRender
                  content={header.column.columnDef.header}
                  context={header.getContext()}
                />
              {/each}
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each table.getRowModel().rows as row}
            {#if activeRow == row.index}
              <tr
                onclick={() => {
                  setActiveRow(row.index);
                }}
                class="bg-yellow-300"
              >
                {#each row.getVisibleCells() as cell}
                  <FlexRender
                    content={cell.column.columnDef.cell}
                    context={cell.getContext()}
                  />
                {/each}
              </tr>
            {:else}
              <tr
                onclick={() => {
                  setActiveRow(row.index);
                }}
              >
                {#each row.getVisibleCells() as cell}
                  <FlexRender
                    content={cell.column.columnDef.cell}
                    context={cell.getContext()}
                  />
                {/each}
              </tr>
            {/if}
          {/each}
        </tbody>
      </table>
      {#if compareMode}
        <div class="m-4">
          <h2 class="text-lg font-bold">Feed-vergelijking</h2>
          <p class="pb-2 text-sm text-gray-600">
            Positierijen (type_of_msg null) gepaard op exacte timestamp:
            {compareRows.filter((row) => row.raw != null && row.plus != null)
              .length} paren, {compareUnmatched.raw} alleen in Position,
            {compareUnmatched.plus} alleen in Position-plus.
          </p>
          <table class="table-auto">
            <thead class="thead-light">
              <tr class="sticky top-0 z-10 bg-gray-100 text-left">
                <th class="border-b border-neutral-200 py-2 pr-8 font-medium"
                  >time</th
                >
                <th class="border-b border-neutral-200 py-2 pr-8 font-medium"
                  >raw lat</th
                >
                <th class="border-b border-neutral-200 py-2 pr-8 font-medium"
                  >raw lon</th
                >
                <th class="border-b border-neutral-200 py-2 pr-8 font-medium"
                  >plus lat</th
                >
                <th class="border-b border-neutral-200 py-2 pr-8 font-medium"
                  >plus lon</th
                >
                <th class="border-b border-neutral-200 py-2 pr-8 font-medium"
                  >afstand [m]</th
                >
              </tr>
            </thead>
            <tbody>
              {#each compareRows as row}
                <tr
                  class={row.raw == null || row.plus == null
                    ? "bg-gray-100 text-gray-500"
                    : ""}
                >
                  <td class="pr-8 text-sm"
                    >{extract_timestamp_millis(row.time)}</td
                  >
                  <td class="pr-8 text-sm"
                    >{row.raw != null
                      ? row.raw.latitude.toFixed(6)
                      : "—"}</td
                  >
                  <td class="pr-8 text-sm"
                    >{row.raw != null
                      ? row.raw.longitude.toFixed(6)
                      : "—"}</td
                  >
                  <td class="pr-8 text-sm"
                    >{row.plus != null
                      ? row.plus.latitude.toFixed(6)
                      : "—"}</td
                  >
                  <td class="pr-8 text-sm"
                    >{row.plus != null
                      ? row.plus.longitude.toFixed(6)
                      : "—"}</td
                  >
                  <td class="pr-8 text-sm"
                    >{row.distance != null
                      ? row.distance.toFixed(1)
                      : "n/a"}</td
                  >
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
      {#if showMap}
        <div class="fixed bottom-0 end-0 z-40 me-2 h-[50vh] w-1/2">
          <CloseButton
            class="absolute end-0 z-50 m-4 bg-gray-50"
            on:click={() => (showMap = false)}
          />
          {#if compareMode}
            <div
              class="absolute bottom-2 start-2 z-50 rounded bg-white/85 p-2 text-xs shadow"
            >
              <div class="flex items-center gap-2">
                <span
                  class="inline-block h-1 w-6 rounded"
                  style={`background-color: ${COMPARE_RAW_COLOR}`}
                ></span>
                <span>Position (raw)</span>
              </div>
              <div class="flex items-center gap-2">
                <span
                  class="inline-block h-1 w-6 rounded"
                  style={`background-color: ${COMPARE_PLUS_COLOR}`}
                ></span>
                <span>Position-plus</span>
              </div>
            </div>
          {/if}
          <MapLibre
            bind:map
            center={[4.3489627, 52.0248904]}
            zoom={10}
            class="mt-6 h-[50vh] w-full md:mt-0"
            standardControls
            style={"https://api.maptiler.com/maps/52e8038c-e9df-4d0e-a6cc-1269d04c9c19/style.json?key=wMttElGnvszMrzou5eQJ"}
          >
            <RasterTileSource
              tiles={[
                "https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.png",
              ]}
              tileSize={256}
            >
              <RasterLayer minzoom={14} />
            </RasterTileSource>

            <GeoJSON id="positions" data={locationHistoryGeoJSON}>
              <CircleLayer
                id="cluster_circles"
                applyToClusters={false}
                paint={{
                  // Use step expressions (https://maplibre.org/maplibre-gl-js-docs/style-spec/#expressions-step)
                  // with three steps to implement three types of circles:
                  //   * Blue, 20px circles when point count is less than 100
                  //   * Yellow, 30px circles when point count is between 100 and 750
                  //   * Pink, 40px circles when point count is greater than or equal to 750
                  "circle-color": ["get", "color"],
                  "circle-stroke-color": [
                    "case",
                    ["==", ["get", "is_active"], true],
                    "#FACA15",
                    ["get", "border-color"],
                  ],

                  "circle-stroke-width": [
                    "case",
                    ["==", ["get", "is_active"], true],
                    4,
                    ["has", "type_of_message"],
                    1,
                    0,
                  ],
                  "circle-radius": [
                    "case",
                    ["==", ["get", "is_active"], true],
                    10,
                    ["==", ["get", "type_of_message"], "ssm"],
                    8,
                    ["==", ["get", "type_of_message"], "srm"],
                    4,
                    2,
                  ],
                }}
              />
            </GeoJSON>

            {#if compareMode}
              <GeoJSON id="compare-tracks" data={compareTracksGeoJSON}>
                <LineLayer
                  layout={{ "line-cap": "round", "line-join": "round" }}
                  paint={{
                    "line-color": ["get", "color"],
                    "line-width": 3,
                    "line-opacity": 0.8,
                  }}
                />
              </GeoJSON>
            {/if}
          </MapLibre>
        </div>
      {/if}
    </div>
  </main>
</div>
