const $ = (id) => document.getElementById(id);
let data, place, day = 0, fahrenheit = false, requestId = 0, timer, searchId = 0;

const deg = (c) => Math.round(fahrenheit ? c * 9 / 5 + 32 : c) + "°";

// WMO weather codes -> [label, icon, sky]
function describe(code, isDay = 1) {
  if (code === 0) return ["Clear sky", isDay ? "☀️" : "🌙", "clear"];
  if (code <= 2) return ["Partly cloudy", isDay ? "⛅" : "☁️", "clear"];
  if (code === 3) return ["Overcast", "☁️", "cloud"];
  if (code <= 48) return ["Fog", "🌫️", "cloud"];
  if (code <= 67 || (code >= 80 && code <= 82)) return ["Rain", "🌧️", "rain"];
  if (code <= 86) return ["Snow", "❄️", "snow"];
  return ["Thunderstorm", "⛈️", "storm"];
}

async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(res.status);
  return res.json();
}

async function load(next) {
  const id = ++requestId;
  $("status").textContent = "Loading weather…";
  const params = new URLSearchParams({
    latitude: next.latitude, longitude: next.longitude, timezone: "auto", forecast_days: 8,
    current: "temperature_2m",
    hourly: "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,wind_speed_10m,weather_code,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min"
  });
  try {
    const json = await getJSON("https://api.open-meteo.com/v1/forecast?" + params);
    if (id !== requestId) return;
    data = json; place = next; day = 0; $("scrub").value = 0;
    $("status").textContent = "";
    render();
  } catch {
    if (id === requestId) $("status").textContent = "Couldn't load the weather. Check your internet connection and search again.";
  }
}

// Index of the first hour shown: now for today, midnight for later days
function firstHour() {
  if (day > 0) return day * 24;
  const now = data.current.time.slice(0, 13);
  return Math.max(0, data.hourly.time.findIndex((t) => t.startsWith(now)));
}

const weekday = (date, style = "long") =>
  new Date(date + "T12:00").toLocaleDateString("en", { weekday: style });

function render() {
  if (!data) return;
  const h = data.hourly, start = firstHour(), offset = Number($("scrub").value), i = start + offset;
  const [label, icon, sky] = describe(h.weather_code[i], h.is_day[i]);
  document.body.dataset.sky = !h.is_day[i] && sky === "clear" ? "night" : sky;
  $("place").textContent = [place.name, place.country].filter(Boolean).join(", ");
  const isNow = day === 0 && offset === 0;
  $("when").textContent = isNow ? "Now" : `${weekday(h.time[i].slice(0, 10))}, ${h.time[i].slice(11)}`;
  $("temp").textContent = deg(isNow ? data.current.temperature_2m : h.temperature_2m[i]);
  $("icon").textContent = icon;
  $("summary").textContent = label;

  const wind = h.wind_speed_10m[i];
  const stats = [
    ["Feels like", deg(h.apparent_temperature[i])],
    ["Humidity", h.relative_humidity_2m[i] + "%"],
    ["Wind", fahrenheit ? Math.round(wind * 0.621) + " mph" : Math.round(wind) + " km/h"],
    ["Chance of rain", (h.precipitation_probability[i] ?? 0) + "%"]
  ];
  $("stats").innerHTML = stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  drawChart(h.temperature_2m.slice(start, start + 24), offset);
  $("start").textContent = h.time[start].slice(11);
  $("end").textContent = h.time[start + 23].slice(11);
  drawDays();
}

function drawChart(temps, selected) {
  const min = Math.min(...temps), range = Math.max(...temps) - min || 1;
  const x = (n) => n * 600 / 23;
  const y = (t) => 100 - (t - min) / range * 75;
  const points = temps.map((t, n) => `${x(n)},${y(t)}`).join(" ");
  $("chart").innerHTML = `
    <polyline points="${points}" fill="none" stroke="#fff" stroke-width="3" vector-effect="non-scaling-stroke"/>
    <line x1="${x(selected)}" x2="${x(selected)}" y1="0" y2="120" stroke="#ffd35a" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
}

function drawDays() {
  const d = data.daily;
  // Build the buttons once per render so keyboard focus can be restored
  const focused = document.activeElement?.dataset.day;
  $("days").innerHTML = d.time.slice(0, 7).map((date, n) => `
    <button data-day="${n}" aria-pressed="${n === day}">
      <span>${n === 0 ? "Today" : weekday(date, "short")}</span>
      <span class="big">${describe(d.weather_code[n])[1]}</span>
      <span><b>${deg(d.temperature_2m_max[n])}</b> ${deg(d.temperature_2m_min[n])}</span>
    </button>`).join("");
  if (focused !== undefined) $("days").children[focused].focus();
}

$("scrub").addEventListener("input", render);

$("days").addEventListener("click", (e) => {
  const button = e.target.closest("button");
  if (!button) return;
  day = Number(button.dataset.day);
  $("scrub").value = day === 0 ? 0 : 12;
  render();
});

$("unit").addEventListener("click", () => {
  fahrenheit = !fahrenheit;
  $("unit").textContent = fahrenheit ? "Show °C" : "Show °F";
  render();
});

$("q").addEventListener("input", () => {
  clearTimeout(timer);
  const name = $("q").value.trim(), id = ++searchId;
  $("results").replaceChildren();
  if (name.length < 2) return;
  timer = setTimeout(async () => {
    try {
      const json = await getJSON("https://geocoding-api.open-meteo.com/v1/search?count=5&name=" + encodeURIComponent(name));
      if (id !== searchId) return;
      if (!json.results) { $("status").textContent = "No city found. Try another spelling."; return; }
      $("status").textContent = "";
      $("results").replaceChildren(...json.results.map((city) => {
        const li = document.createElement("li"), button = document.createElement("button");
        button.textContent = [city.name, city.admin1, city.country].filter(Boolean).join(", ");
        button.onclick = () => {
          $("results").replaceChildren();
          $("q").value = "";
          load(city);
        };
        li.append(button);
        return li;
      }));
    } catch {
      if (id === searchId) $("status").textContent = "Search failed. Check your internet connection.";
    }
  }, 300);
});

$("q").addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("results").querySelector("button")?.click();
  if (e.key === "Escape") $("results").replaceChildren();
});

$("locate").addEventListener("click", () => {
  if (!navigator.geolocation) return ($("status").textContent = "Location isn't available. Search for a city instead.");
  $("status").textContent = "Finding your location…";
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => load({ name: "Your location", latitude: coords.latitude, longitude: coords.longitude }),
    () => ($("status").textContent = "Couldn't get your location. Allow access or search for a city.")
  );
});

load({ name: "Lahore", country: "Pakistan", latitude: 31.5497, longitude: 74.3436 });
