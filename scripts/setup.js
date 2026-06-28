const fs = require("fs");
const path = require("path");
const https = require("https");

const binDir = path.join(__dirname, "..", "bin");
const downloadsDir = path.join(__dirname, "..", "downloads");
const ytDlpPath = path.join(binDir, "yt-dlp.exe");

fs.mkdirSync(binDir, { recursive: true });
fs.mkdirSync(downloadsDir, { recursive: true });

const YT_DLP_URL =
  "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe";

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const request = (currentUrl) => {
      https
        .get(currentUrl, { headers: { "User-Agent": "descargador-youtube" } }, (res) => {
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            request(res.headers.location);
            return;
          }

          if (res.statusCode !== 200) {
            reject(new Error(`HTTP ${res.statusCode} al descargar yt-dlp`));
            return;
          }

          const file = fs.createWriteStream(dest);
          res.pipe(file);
          file.on("finish", () => file.close(() => resolve()));
          file.on("error", reject);
        })
        .on("error", reject);
    };

    request(url);
  });
}

async function setup() {
  if (fs.existsSync(ytDlpPath)) {
    console.log("yt-dlp ya está instalado.");
    return;
  }

  console.log("Descargando yt-dlp...");
  try {
    await downloadFile(YT_DLP_URL, ytDlpPath);
    console.log("yt-dlp listo.");
  } catch (err) {
    console.error("No se pudo descargar yt-dlp:", err.message);
    console.error("Ejecuta npm install de nuevo o descarga yt-dlp manualmente en bin/yt-dlp.exe");
    process.exitCode = 1;
  }
}

setup();
