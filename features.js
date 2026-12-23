// Extra panels and sky animation. Uses data, place, day, deg, firstHour from script.js
let extra, air, extraPlace;

async function loadExtras() {
  const current = place;
  const base = `latitude=${current.latitude}&longitude=${current.longitude}&timezone=auto`;
  const [weather, quality] = await Promise.allSettled([
    getJSON(`https://api.open-meteo.com/v1/forecast?${base}&forecast_days=8&hourly=wind_direction_10m,wind_gusts_10m,precipitation,uv_index&daily=sunrise,sunset,precipitation_sum`),
    getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?${base}&forecast_days=7&hourly=us_aqi,pm2_5,pm10`)
  ]);
  if (current !== place) return;
  extra = weather.value;
  air = quality.value;
  drawExtras();
}

function aqiLabel(v) {
  if (v <= 50) return "Good";
  if (v <= 100) return "Moderate";
  if (v <= 150) return "Unhealthy for sensitive groups";
  if (v <= 200) return "Unhealthy";
  if (v <= 300) return "Very unhealthy";
  return "Hazardous";
}

// Cards are created once so their transitions can animate between values
$("extras").innerHTML = `
  <div class="card"><h2>Wind</h2><div class="compass">N<div id="needle">↑</div></div><p id="wind"></p></div>
  <div class="card"><h2>Rain, 24 hours</h2><div class="bars" id="bars">${"<i></i>".repeat(24)}</div><p id="rain"></p></div>
  <div class="card"><h2>Air quality (US AQI)</h2><div class="value" id="aqi"></div><div class="meter"><b id="pin"></b></div><p id="pm"></p></div>
  <div class="card"><h2>Sun and UV</h2><div class="value" id="uv"></div><p id="sun"></p></div>`;

function drawExtras() {
  const start = firstHour(), offset = Number($("scrub").value), i = start + offset;
  const time = data.hourly.time[i];

  if (extra) {
    const h = extra.hourly, speed = fahrenheit ? 0.621 : 1, unit = fahrenheit ? " mph" : " km/h";
    // API gives the direction wind comes from; the arrow shows where it blows to
    $("needle").style.transform = `rotate(${h.wind_direction_10m[i] + 180}deg)`;
    $("wind").textContent = `${Math.round(data.hourly.wind_speed_10m[i] * speed)}${unit}, gusts ${Math.round(h.wind_gusts_10m[i] * speed)}${unit}`;
    const rain = h.precipitation.slice(start, start + 24), max = Math.max(1, ...rain);
    [...$("bars").children].forEach((bar, n) => {
      bar.style.height = (rain[n] / max) * 100 + "%";
      bar.className = n === offset ? "on" : "";
      bar.title = `${data.hourly.time[start + n].slice(11)}: ${rain[n]} mm`;
    });
    $("rain").textContent = `${rain.reduce((a, b) => a + b, 0).toFixed(1)} mm total, ${h.precipitation[i]} mm this hour`;
    $("uv").textContent = "UV " + Math.round(h.uv_index[i]);
    $("sun").textContent = `Sunrise ${extra.daily.sunrise[day].slice(11)}, sunset ${extra.daily.sunset[day].slice(11)}`;
  } else {
    ["wind", "rain", "sun"].forEach((id) => ($(id).textContent = "Not available right now"));
  }

  const a = air ? air.hourly.time.indexOf(time) : -1;
  const value = a >= 0 ? air.hourly.us_aqi[a] : null;
  $("aqi").textContent = value ?? "--";
  $("pin").style.left = Math.min(100, (value ?? 0) / 3) + "%";
  $("pm").textContent = value == null ? "No air quality data for this time"
    : `${aqiLabel(value)}. PM2.5 ${air.hourly.pm2_5[a]}, PM10 ${air.hourly.pm10[a]} µg/m³`;
}

// script.js rewrites #stats on every render, so follow that
new MutationObserver(() => {
  if (place !== extraPlace) {
    extraPlace = place;
    extra = air = null;
    loadExtras();
  }
  drawExtras();
}).observe($("stats"), { childList: true });

// Sky particles: rain, snow, stars or drifting clouds
const canvas = $("fx"), ctx = canvas.getContext("2d");
const dots = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() }));
function resize() { canvas.width = innerWidth; canvas.height = innerHeight; }
addEventListener("resize", resize);
resize();

function animate(t) {
  const sky = document.body.dataset.sky, w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = ctx.strokeStyle = "#fff";
  dots.forEach((d, n) => {
    ctx.beginPath();
    if (sky === "rain" || sky === "storm") {
      d.y = (d.y + 0.008 + d.s * 0.01) % 1;
      ctx.globalAlpha = 0.35;
      ctx.moveTo(d.x * w, d.y * h);
      ctx.lineTo(d.x * w - 3, d.y * h + 16);
      ctx.stroke();
    } else if (sky === "snow") {
      d.y = (d.y + 0.001 + d.s * 0.002) % 1;
      ctx.globalAlpha = 0.8;
      ctx.arc(d.x * w + Math.sin(t / 900 + n) * 15, d.y * h, 1 + d.s * 3, 0, 7);
      ctx.fill();
    } else if (sky === "night") {
      ctx.globalAlpha = 0.3 + 0.6 * Math.abs(Math.sin(t / 1200 + n));
      ctx.arc(d.x * w, d.y * h, d.s * 1.6, 0, 7);
      ctx.fill();
    } else if (n < 14) {
      d.x = (d.x + 0.0002 + d.s * 0.0003) % 1;
      ctx.globalAlpha = sky === "cloud" ? 0.09 : 0.05;
      ctx.ellipse(d.x * (w + 400) - 200, d.y * h, 80 + d.s * 100, 30 + d.s * 30, 0, 0, 7);
      ctx.fill();
    }
  });
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
