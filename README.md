# Descargador de Redes

Aplicación local para descargar contenido de **YouTube**, **Instagram** y **Facebook** pegando el enlace.

![Captura de la interfaz del Descargador de Redes](assets/screenshot.png)

## Requisitos

- [Node.js](https://nodejs.org/) (v18 o superior)

## Uso rápido

1. Haz doble clic en **`iniciar.bat`**
2. Se abrirá el navegador automáticamente
3. Elige la pestaña: **YouTube**, **Instagram** o **Facebook**
4. Pega el enlace
5. Elige el tipo de descarga y pulsa **Descargar**

Los archivos se guardan en:

- `downloads/youtube`
- `downloads/instagram`
- `downloads/facebook`

## Plataformas soportadas

### YouTube
- Video (MP4) o solo audio (MP3)
- Enlaces: watch, shorts, youtu.be

### Instagram
- Reels, posts, fotos y carruseles
- Modos: automático, solo video o solo foto
- Enlaces: `/p/`, `/reel/`, `/reels/`, `/tv/`

### Facebook
- Videos y fotos públicas
- Modos: automático, solo video o solo foto
- Enlaces: `/videos/`, `fb.watch`, `/photo/`, `/share/`

## Uso manual

```bash
npm install
npm start
```

Luego abre: http://localhost:3847

## Notas

- El contenido debe ser **público** o accesible sin iniciar sesión.
- Los carruseles de Instagram descargan todas las fotos/videos del post.
- Usa el contenido de forma responsable y respeta los derechos de autor.
