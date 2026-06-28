# Descargador de YouTube

Aplicación local para descargar **video (MP4)** o **solo audio (MP3)** de YouTube pegando el enlace.

## Requisitos

- [Node.js](https://nodejs.org/) (v18 o superior)

## Uso rápido

1. Haz doble clic en **`iniciar.bat`**
2. Se abrirá el navegador automáticamente
3. Pega el enlace de YouTube
4. Elige **Video** o **Solo audio**
5. Pulsa **Descargar**

Los archivos se guardan en la carpeta `downloads`.

## Uso manual

```bash
npm install
npm start
```

Luego abre: http://localhost:3847

## Notas

- Solo descarga un video a la vez (no listas de reproducción completas).
- La primera vez instala `yt-dlp` y `ffmpeg` automáticamente.
- Usa el contenido de forma responsable y respeta los derechos de autor.
