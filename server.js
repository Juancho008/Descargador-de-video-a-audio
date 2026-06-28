const express = require("express");
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const ffmpegPath = require("ffmpeg-static");

const app = express();
const PORT = 3847;

const BIN_DIR = path.join(__dirname, "bin");
const DOWNLOADS_DIR = path.join(__dirname, "downloads");
const YT_DLP_PATH = path.join(BIN_DIR, "yt-dlp.exe");

fs.mkdirSync(BIN_DIR, { recursive: true });
fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

let activeDownload = null;
let lastDownloadError = null;

function ensureYtDlp() {
  if (!fs.existsSync(YT_DLP_PATH)) {
    throw new Error(
      "yt-dlp no está instalado. Ejecuta: npm install"
    );
  }
}

function baseYtDlpArgs() {
  return [
    "--js-runtimes",
    "node",
    "--ffmpeg-location",
    ffmpegPath,
    "--no-playlist",
    "--no-warnings",
  ];
}

function runYtDlp(args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(YT_DLP_PATH, args, { windowsHide: true });
    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    proc.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code !== 0) {
        const detail = (stderr || stdout).trim().split("\n").pop();
        reject(new Error(detail || "Error al ejecutar yt-dlp."));
        return;
      }
      resolve(stdout);
    });
  });
}

function getVideoInfo(url) {
  return runYtDlp([...baseYtDlpArgs(), "--dump-single-json", url]).then((stdout) => {
    const info = JSON.parse(stdout);
    return {
      title: info.title,
      duration: info.duration,
      thumbnail: info.thumbnail,
      uploader: info.uploader || info.channel,
    };
  });
}

app.get("/api/info", async (req, res) => {
  try {
    ensureYtDlp();
    const url = req.query.url;
    if (!url) {
      return res.status(400).json({ error: "Falta la URL del video." });
    }

    const info = await getVideoInfo(url);
    res.json(info);
  } catch (err) {
    res.status(500).json({
      error: err.message || "No se pudo obtener información del video.",
    });
  }
});

app.post("/api/download", (req, res) => {
  try {
    ensureYtDlp();
    const { url, mode } = req.body;

    if (!url) {
      return res.status(400).json({ error: "Pega un enlace de YouTube." });
    }

    if (!["video", "audio"].includes(mode)) {
      return res.status(400).json({ error: "Modo inválido. Usa video o audio." });
    }

    if (activeDownload) {
      return res.status(409).json({ error: "Ya hay una descarga en curso." });
    }

    lastDownloadError = null;
    res.json({ ok: true, message: "Descarga iniciada." });

    const outputTemplate = path.join(DOWNLOADS_DIR, "%(title)s.%(ext)s");

    const args = [
      ...baseYtDlpArgs(),
      "--newline",
      "--progress",
      "-o",
      outputTemplate,
      "--print",
      "after_move:filepath",
      url,
    ];

    if (mode === "audio") {
      args.push(
        "-x",
        "--audio-format",
        "mp3",
        "--audio-quality",
        "0"
      );
    } else {
      args.push(
        "-f",
        "bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best",
        "--merge-output-format",
        "mp4"
      );
    }

    const proc = spawn(YT_DLP_PATH, args, { windowsHide: true });
    activeDownload = proc;

    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    proc.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    proc.on("close", (code) => {
      activeDownload = null;
      lastDownloadError = code !== 0 ? (stderr || stdout).trim().split("\n").pop() : null;
      if (code !== 0) {
        console.error("Error en descarga:", stderr || stdout);
      } else {
        const filePath = stdout.trim().split("\n").pop();
        console.log("Descarga completada:", filePath);
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/status", (req, res) => {
  res.json({
    downloading: activeDownload !== null,
    downloadsFolder: DOWNLOADS_DIR,
  });
});

app.get("/api/progress", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  if (!activeDownload) {
    res.write(`data: ${JSON.stringify({ status: "idle" })}\n\n`);
    return res.end();
  }

  const onData = (data) => {
    const text = data.toString();
    const percentMatch = text.match(/(\d+(?:\.\d+)?)%/);
    const speedMatch = text.match(/at\s+([\d.]+\w+\/s)/i);
    const etaMatch = text.match(/ETA\s+(\d+:\d+)/i);

    if (percentMatch) {
      res.write(
        `data: ${JSON.stringify({
          status: "downloading",
          percent: parseFloat(percentMatch[1]),
          speed: speedMatch ? speedMatch[1] : null,
          eta: etaMatch ? etaMatch[1] : null,
        })}\n\n`
      );
    }
  };

  activeDownload.stderr.on("data", onData);

  const interval = setInterval(() => {
    if (!activeDownload) {
      if (lastDownloadError) {
        res.write(
          `data: ${JSON.stringify({ status: "error", error: lastDownloadError })}\n\n`
        );
      } else {
        res.write(`data: ${JSON.stringify({ status: "done" })}\n\n`);
      }
      clearInterval(interval);
      res.end();
    }
  }, 500);

  req.on("close", () => {
    clearInterval(interval);
    if (activeDownload) {
      activeDownload.stderr.off("data", onData);
    }
  });
});

app.listen(PORT, () => {
  console.log("");
  console.log("  Descargador de YouTube");
  console.log("  -----------------------");
  console.log(`  Abre en tu navegador: http://localhost:${PORT}`);
  console.log(`  Archivos guardados en: ${DOWNLOADS_DIR}`);
  console.log("");
}).on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.log("");
    console.log("  El descargador ya esta en ejecucion.");
    console.log(`  Abre en tu navegador: http://localhost:${PORT}`);
    console.log("");
    console.log("  Si quieres reiniciarlo, cierra la ventana anterior");
    console.log("  o ejecuta: detener.bat");
    console.log("");
    process.exit(0);
  }

  console.error("Error al iniciar el servidor:", err.message);
  process.exit(1);
});
