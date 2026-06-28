const PLATFORMS = {
  youtube: {
    label: "YouTube",
    logo: "▶",
    accent: "#ff3333",
    placeholder: "https://www.youtube.com/watch?v=...",
    subtitle: "Descarga video (MP4) o solo audio (MP3) de YouTube",
    modes: [
      { value: "video", icon: "🎬", label: "Video (MP4)", desc: "Mejor calidad disponible" },
      { value: "audio", icon: "🎵", label: "Solo audio (MP3)", desc: "Extrae el audio del video" },
    ],
    isValid(url) {
      try {
        const parsed = new URL(url.trim());
        const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
        if (host === "youtu.be") return parsed.pathname.length > 1;
        if (host === "youtube.com" || host.endsWith(".youtube.com")) {
          if (parsed.searchParams.has("v")) return true;
          return /^\/(watch|shorts|embed|live|v)\//i.test(parsed.pathname);
        }
        return false;
      } catch {
        return false;
      }
    },
  },
  instagram: {
    label: "Instagram",
    logo: "📸",
    accent: "#e1306c",
    placeholder: "https://www.instagram.com/reel/... o /p/...",
    subtitle: "Descarga reels, videos, fotos y carruseles de Instagram",
    modes: [
      { value: "auto", icon: "✨", label: "Automático", desc: "Detecta video o foto" },
      { value: "video", icon: "🎬", label: "Solo video", desc: "Reels y clips en MP4" },
      { value: "photo", icon: "🖼️", label: "Solo foto", desc: "Imágenes en JPG/WEBP" },
    ],
    isValid(url) {
      try {
        const parsed = new URL(url.trim());
        const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
        if (host !== "instagram.com" && !host.endsWith(".instagram.com")) return false;
        return /^\/(p|reel|reels|tv|stories)\//i.test(parsed.pathname);
      } catch {
        return false;
      }
    },
  },
  facebook: {
    label: "Facebook",
    logo: "📘",
    accent: "#1877f2",
    placeholder: "https://www.facebook.com/.../videos/... o fb.watch/...",
    subtitle: "Descarga videos y fotos públicas de Facebook",
    modes: [
      { value: "auto", icon: "✨", label: "Automático", desc: "Detecta video o foto" },
      { value: "video", icon: "🎬", label: "Solo video", desc: "Videos en MP4" },
      { value: "photo", icon: "🖼️", label: "Solo foto", desc: "Imágenes en JPG/WEBP" },
    ],
    isValid(url) {
      try {
        const parsed = new URL(url.trim());
        const host = parsed.hostname.replace(/^(www|m|web|mbasic)\./i, "").toLowerCase();
        if (host === "fb.watch") return parsed.pathname.length > 1;
        if (host !== "facebook.com" && !host.endsWith(".facebook.com")) return false;
        return (
          /\/(videos|watch|reel|photo|photos|share)\//i.test(parsed.pathname) ||
          parsed.searchParams.has("v") ||
          parsed.searchParams.has("fbid")
        );
      } catch {
        return false;
      }
    },
  },
};

const urlInput = document.getElementById("urlInput");
const pasteBtn = document.getElementById("pasteBtn");
const downloadBtn = document.getElementById("downloadBtn");
const videoPreview = document.getElementById("videoPreview");
const thumbnail = document.getElementById("thumbnail");
const videoTitle = document.getElementById("videoTitle");
const videoMeta = document.getElementById("videoMeta");
const progressArea = document.getElementById("progressArea");
const progressFill = document.getElementById("progressFill");
const progressText = document.getElementById("progressText");
const message = document.getElementById("message");
const modeSelector = document.getElementById("modeSelector");
const platformTabs = document.getElementById("platformTabs");
const logo = document.getElementById("logo");
const subtitle = document.getElementById("subtitle");

let currentPlatform = "youtube";
let debounceTimer = null;
let currentUrl = "";
let isLoadingInfo = false;

function formatDuration(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function showMessage(text, type) {
  message.textContent = text;
  message.className = `message ${type}`;
  message.classList.remove("hidden");
}

function hideMessage() {
  message.classList.add("hidden");
}

function renderModes() {
  const config = PLATFORMS[currentPlatform];
  modeSelector.innerHTML = config.modes
    .map(
      (mode, index) => `
        <label class="mode-option">
          <input type="radio" name="mode" value="${mode.value}" ${index === 0 ? "checked" : ""}>
          <span class="mode-card">
            <span class="mode-icon">${mode.icon}</span>
            <span class="mode-label">${mode.label}</span>
            <span class="mode-desc">${mode.desc}</span>
          </span>
        </label>
      `
    )
    .join("");

  modeSelector.style.gridTemplateColumns =
    config.modes.length === 2 ? "1fr 1fr" : "repeat(3, 1fr)";
}

function applyPlatformTheme() {
  const config = PLATFORMS[currentPlatform];
  document.documentElement.style.setProperty("--accent", config.accent);
  document.documentElement.style.setProperty(
    "--accent-hover",
    config.accent + "cc"
  );
  logo.textContent = config.logo;
  subtitle.textContent = config.subtitle;
  urlInput.placeholder = config.placeholder;
}

function resetForm() {
  urlInput.value = "";
  currentUrl = "";
  isLoadingInfo = false;
  videoPreview.classList.add("hidden");
  progressArea.classList.add("hidden");
  downloadBtn.disabled = true;
  downloadBtn.textContent = "Descargar";
  hideMessage();
}

function switchPlatform(platform) {
  currentPlatform = platform;
  platformTabs.querySelectorAll(".tab").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.platform === platform);
  });
  applyPlatformTheme();
  renderModes();
  resetForm();
}

async function fetchMediaInfo(url) {
  const res = await fetch(
    `/api/info?url=${encodeURIComponent(url)}&platform=${currentPlatform}`
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

async function onUrlChange() {
  const url = urlInput.value.trim();
  const config = PLATFORMS[currentPlatform];
  hideMessage();

  if (!url || !config.isValid(url)) {
    videoPreview.classList.add("hidden");
    downloadBtn.disabled = true;
    currentUrl = "";
    isLoadingInfo = false;
    return;
  }

  downloadBtn.disabled = false;

  if (url === currentUrl && !isLoadingInfo) return;

  currentUrl = url;
  isLoadingInfo = true;
  downloadBtn.textContent = "Cargando...";

  try {
    const info = await fetchMediaInfo(url);

    if (info.thumbnail) {
      thumbnail.src = info.thumbnail;
      thumbnail.classList.remove("hidden");
    } else {
      thumbnail.classList.add("hidden");
    }

    videoTitle.textContent = info.title || "Contenido encontrado";
    const metaParts = [info.uploader || config.label];
    if (info.duration) metaParts.push(formatDuration(info.duration));
    if (info.entryCount > 1) metaParts.push(`${info.entryCount} archivos`);
    videoMeta.textContent = metaParts.join(" · ");
    videoPreview.classList.remove("hidden");
    hideMessage();
  } catch (err) {
    videoPreview.classList.add("hidden");
    showMessage(
      `Vista previa no disponible: ${err.message}. Puedes intentar descargar igualmente.`,
      "error"
    );
  } finally {
    isLoadingInfo = false;
    downloadBtn.disabled = false;
    downloadBtn.textContent = "Descargar";
  }
}

platformTabs.addEventListener("click", (event) => {
  const tab = event.target.closest(".tab");
  if (!tab || tab.dataset.platform === currentPlatform) return;
  switchPlatform(tab.dataset.platform);
});

urlInput.addEventListener("input", () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(onUrlChange, 600);
});

urlInput.addEventListener("paste", () => {
  setTimeout(onUrlChange, 100);
});

pasteBtn.addEventListener("click", async () => {
  try {
    const text = await navigator.clipboard.readText();
    urlInput.value = text.trim();
    currentUrl = "";
    onUrlChange();
  } catch {
    showMessage(
      "No se pudo pegar desde el portapapeles. Pega con Ctrl+V en el campo.",
      "error"
    );
  }
});

function listenProgress() {
  const source = new EventSource("/api/progress");

  source.onmessage = (event) => {
    const data = JSON.parse(event.data);

    if (data.status === "downloading") {
      progressFill.style.width = `${data.percent}%`;
      const parts = [`${Math.round(data.percent)}%`];
      if (data.speed) parts.push(data.speed);
      if (data.eta) parts.push(`ETA ${data.eta}`);
      progressText.textContent = parts.join(" · ");
    }

    if (data.status === "done" || data.status === "idle") {
      source.close();
      progressFill.style.width = "100%";
      progressText.textContent = "¡Descarga completada!";
      showMessage(
        `Archivo(s) guardado(s) en downloads/${currentPlatform}.`,
        "success"
      );
      downloadBtn.disabled = false;
      downloadBtn.textContent = "Descargar";
    }

    if (data.status === "error") {
      source.close();
      progressArea.classList.add("hidden");
      showMessage(data.error || "Error durante la descarga.", "error");
      downloadBtn.disabled = false;
      downloadBtn.textContent = "Descargar";
    }
  };

  source.onerror = () => {
    source.close();
    downloadBtn.disabled = false;
    downloadBtn.textContent = "Descargar";
  };
}

downloadBtn.addEventListener("click", async () => {
  const url = urlInput.value.trim();
  const mode = document.querySelector('input[name="mode"]:checked').value;

  if (!url) return;

  hideMessage();
  downloadBtn.disabled = true;
  downloadBtn.textContent = "Descargando...";
  progressArea.classList.remove("hidden");
  progressFill.style.width = "0%";
  progressText.textContent = "Iniciando descarga...";

  try {
    const res = await fetch("/api/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, mode, platform: currentPlatform }),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    listenProgress();
  } catch (err) {
    showMessage(err.message, "error");
    downloadBtn.disabled = false;
    downloadBtn.textContent = "Descargar";
    progressArea.classList.add("hidden");
  }
});

applyPlatformTheme();
renderModes();
