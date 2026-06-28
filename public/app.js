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

function isYouTubeUrl(url) {
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();

    if (host === "youtu.be") {
      return parsed.pathname.length > 1;
    }

    if (host === "youtube.com" || host.endsWith(".youtube.com")) {
      if (parsed.searchParams.has("v")) return true;
      return /^\/(watch|shorts|embed|live|v)\//i.test(parsed.pathname);
    }

    return false;
  } catch {
    return false;
  }
}

async function fetchVideoInfo(url) {
  const res = await fetch(`/api/info?url=${encodeURIComponent(url)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

async function onUrlChange() {
  const url = urlInput.value.trim();
  hideMessage();

  if (!url || !isYouTubeUrl(url)) {
    videoPreview.classList.add("hidden");
    downloadBtn.disabled = true;
    currentUrl = "";
    isLoadingInfo = false;
    return;
  }

  downloadBtn.disabled = false;
  downloadBtn.textContent = isLoadingInfo && url === currentUrl
    ? "Cargando..."
    : "Descargar";

  if (url === currentUrl && !isLoadingInfo) return;

  currentUrl = url;
  isLoadingInfo = true;
  downloadBtn.textContent = "Cargando...";

  try {
    const info = await fetchVideoInfo(url);

    thumbnail.src = info.thumbnail;
    videoTitle.textContent = info.title;
    videoMeta.textContent = `${info.uploader || "YouTube"} · ${formatDuration(info.duration || 0)}`;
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
    showMessage("No se pudo pegar desde el portapapeles. Pega con Ctrl+V en el campo.", "error");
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
      showMessage("Archivo guardado en la carpeta downloads.", "success");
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
      body: JSON.stringify({ url, mode }),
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
