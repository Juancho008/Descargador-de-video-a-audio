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

const PLATFORMS = ["youtube", "instagram", "facebook"];

fs.mkdirSync(BIN_DIR, { recursive: true });
for (const platform of PLATFORMS) {
  fs.mkdirSync(path.join(DOWNLOADS_DIR, platform), { recursive: true });
}

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

let activeDownload = null;
let lastDownloadError = null;

function ensureYtDlp() {
  if (!fs.existsSync(YT_DLP_PATH)) {
    throw new Error("yt-dlp no está instalado. Ejecuta: npm install");
  }
}

function detectPlatform(url) {
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.replace(/^(www|m|web|mbasic)\./i, "").toLowerCase();

    if (host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com")) {
      return "youtube";
    }

    if (host === "instagram.com" || host.endsWith(".instagram.com")) {
      return "instagram";
    }

    if (host === "fb.watch" || host === "facebook.com" || host.endsWith(".facebook.com")) {
      return "facebook";
    }

    return null;
  } catch {
    return null;
  }
}

function baseYtDlpArgs(platform) {
  const args = [
    "--js-runtimes",
    "node",
    "--ffmpeg-location",
    ffmpegPath,
    "--no-warnings",
  ];

  if (platform === "youtube") {
    args.push("--no-playlist");
  }

  return args;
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

function getMediaInfo(url, platform) {
  return runYtDlp([...baseYtDlpArgs(platform), "--dump-single-json", url]).then(
    (stdout) => {
      const info = JSON.parse(stdout);
      const entryCount = info._type === "playlist" ? info.playlist_count : 1;

      return {
        title: info.title || info.fulltitle || "Contenido",
        duration: info.duration,
        thumbnail: info.thumbnail,
        uploader: info.uploader || info.channel || info.uploader_id,
        entryCount,
      };
    }
  );
}

function getFormatArgs(platform, mode) {
  if (platform === "youtube") {
    if (mode === "audio") {
      return ["-x", "--audio-format", "mp3", "--audio-quality", "0"];
    }
    return [
      "-f",
      "bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best",
      "--merge-output-format",
      "mp4",
    ];
  }

  if (mode === "video") {
    return ["-f", "bestvideo+bestaudio/best[ext=mp4]/best"];
  }

  if (mode === "photo") {
    return [
      "-f",
      "best[ext=jpg]/best[ext=jpeg]/best[ext=webp]/best[ext=png]/best",
    ];
  }

  return ["-f", "best"];
}

function getOutputTemplate(platform) {
  const folder = path.join(DOWNLOADS_DIR, platform);

  if (platform === "youtube") {
    return path.join(folder, "%(title)s.%(ext)s");
  }

  return path.join(folder, "%(uploader|creator)s_%(id)s_%(playlist_index|0)02d.%(ext)s");
}

function resolvePlatform(url, requestedPlatform) {
  const detected = detectPlatform(url);

  if (!detected) {
    throw new Error("Enlace no reconocido. Usa un enlace válido de YouTube, Instagram o Facebook.");
  }

  if (requestedPlatform && requestedPlatform !== detected) {
    throw new Error(
      `Este enlace es de ${detected}. Cambia a la pestaña ${detected.charAt(0).toUpperCase() + detected.slice(1)}.`
    );
  }

  return detected;
}

app.get("/api/info", async (req, res) => {
  try {
    ensureYtDlp();
    const { url, platform: requestedPlatform } = req.query;

    if (!url) {
      return res.status(400).json({ error: "Falta la URL." });
    }

    const platform = resolvePlatform(url, requestedPlatform);
    const info = await getMediaInfo(url, platform);
    res.json(info);
  } catch (err) {
    res.status(500).json({
      error: err.message || "No se pudo obtener información del contenido.",
    });
  }
});

app.post("/api/download", (req, res) => {
  try {
    ensureYtDlp();
    const { url, mode, platform: requestedPlatform } = req.body;

    if (!url) {
      return res.status(400).json({ error: "Pega un enlace válido." });
    }

    const platform = resolvePlatform(url, requestedPlatform);
    const validModes = {
      youtube: ["video", "audio"],
      instagram: ["auto", "video", "photo"],
      facebook: ["auto", "video", "photo"],
    };

    if (!validModes[platform].includes(mode)) {
      return res.status(400).json({ error: "Modo de descarga inválido." });
    }

    if (activeDownload) {
      return res.status(409).json({ error: "Ya hay una descarga en curso." });
    }

    lastDownloadError = null;
    res.json({ ok: true, message: "Descarga iniciada." });

    const args = [
      ...baseYtDlpArgs(platform),
      "--newline",
      "--progress",
      "-o",
      getOutputTemplate(platform),
      "--print",
      "after_move:filepath",
      ...getFormatArgs(platform, mode),
      url,
    ];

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
      lastDownloadError =
        code !== 0 ? (stderr || stdout).trim().split("\n").pop() : null;

      if (code !== 0) {
        console.error("Error en descarga:", stderr || stdout);
      } else {
        const files = stdout.trim().split("\n").filter(Boolean);
        console.log("Descarga completada:", files.join(", "));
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
  console.log("  Descargador de Redes");
  console.log("  --------------------");
  console.log("  YouTube · Instagram · Facebook");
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
