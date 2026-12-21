# SheetCraft

A drawing board that looks like a blueprint. You can draw, measure, add animations and ask an AI on your own PC to draw for you. Then you export a picture or a GIF.

![Project Demo](./public/preview.gif)

Everything runs on your PC. No account and no internet needed (the fonts need internet the first time).

## What you can do

- **Draw:** boxes, circles, triangles, lines, arrows, text, equations, tables and free drawing with a pencil. Paste or drag in pictures.
- **Measure:** the measure tool shows the real length in pixels, cm, mm or inches while you drag. It snaps to other things.
- **Make it look like a blueprint:** 18 board colors, 6 board styles, rulers around the canvas, and a title box with the project name, date and your name.
- **Several canvases:** a project can have more than one canvas, next to each other.
- **Groups and snapping:** group things with a right click. Things snap to the center of the canvas, of a quarter of it, or of the box they are inside.
- **Animate:** 6 effects (typewriter, draw outline, fade, slide, pulse, blink), a frame by frame editor for drawings, and a camera that glides and zooms in a GIF.
- **Export:** PNG, JPG or GIF. The export window shows a preview first (GIFs loop), and you choose the quality, the canvas and if the rulers are in the picture.
- **AI chat:** ask for a drawing, a note, an equation, or tidy the board. 19 common drawings (house, bicycle, dog, rocket, earth...) come instantly from a built-in library.
- **Voice and pictures:** hold the mic and talk, or attach a picture and ask the AI to draw it.
- **13 fonts**, including Architects Daughter, Patrick Hand and Special Elite.

## What you need

- [Node.js](https://nodejs.org) 20 or newer
- [Ollama](https://ollama.com), only if you want the AI chat

## Run it

```bash
git clone https://github.com/YOUR_USERNAME/SheetCraft.git
cd SheetCraft
npm install
npm run dev
```

Open http://localhost:3000.

If something is missing after `npm install`, run this and try again:

```bash
npm i react-konva konva katex html-to-image lucide-react idb-keyval zod react-colorful gifenc
npx shadcn@latest add button dropdown-menu input label popover select separator slider switch textarea tooltip
```

## The AI (optional)

Start Ollama, then download two models. One is for text, and one can also look at pictures:

```bash
ollama pull qwen3:8b
ollama pull qwen3-vl:8b-instruct
```

These two fit on a graphics card with 8 GB of memory. For a weaker PC use `qwen3:4b` and `qwen3-vl:4b`. Then open **AI chat** (top right) and pick the models there.

Check that Ollama really uses your graphics card with `ollama ps`. It should say GPU.

### Voice (optional)

The browser speech does not work in every browser (for example Brave). For voice that works everywhere, run a Whisper server on your PC and choose **Local Whisper** in the chat. This one works with Docker:

```bash
docker run --publish 8000:8000 --volume hf-hub-cache:/home/ubuntu/.cache/huggingface/hub --env WHISPER__MODEL=Systran/faster-whisper-small --detach ghcr.io/speaches-ai/speaches:latest-cpu
```

### Settings

You only need these if your setup is different. Put them in a `.env.local` file:

| Name | Default |
| --- | --- |
| `OLLAMA_HOST` | `http://127.0.0.1:11434` |
| `WHISPER_URL` | `http://127.0.0.1:8000/v1/audio/transcriptions` |
| `WHISPER_MODEL` | `Systran/faster-whisper-small` |

## Saving

- Your work is saved in the browser while you draw.
- **Save project** (Ctrl+S) writes it into the `projects` folder next to the app. You can pick another folder in the **Open project** window. The window shows every project with a small picture, the title and the date.
- Add `/projects` to your `.gitignore` so your own projects do not end up on GitHub.

## Keys and mouse

| Do this | To get this |
| --- | --- |
| Hold the mouse wheel button and drag | move around |
| Ctrl + scroll | zoom |
| Space + drag | move around |
| Double-click text | edit it |
| Right-click | group, ungroup, copy, layers, lock, animate |
| Alt + click | pick one piece inside a group |
| Shift + click | add to the selection |
| Shift while drawing a line or measure | keep it straight |
| Alt while measuring | no snapping |
| Ctrl + Z / Ctrl + Shift + Z | undo / redo |
| Ctrl + D | copy |
| Ctrl + G / Ctrl + Shift + G | group / ungroup |
| Ctrl + S | save |
| Arrow keys | nudge (Shift = 1 pixel) |
| Hold M | talk to the AI |
| Esc | back to Select |

## How it is built

```
SheetCraft/
├── app/
│   ├── page.tsx            # puts everything together
│   └── api/
│       ├── ollama/         # talks to the AI on your PC
│       ├── projects/       # saves and opens project files
│       └── transcribe/     # voice to text (Whisper)
├── components/
│   ├── BlueprintCanvas.tsx # the board
│   ├── ExportModal.tsx     # export window with preview
│   ├── ChatDrawer.tsx      # the AI chat
│   └── ...                 # menus, panels and windows
├── lib/
│   ├── actions.ts          # turns AI answers into drawings
│   ├── templates.ts        # the 19 instant drawings
│   ├── animation.ts        # effects, frame by frame, camera
│   ├── ollama.ts           # asks the AI
│   └── ...
└── types/
```

Made with Next.js, TypeScript, Konva (the board), Tailwind and shadcn/ui (the panels), KaTeX (equations) and gifenc (GIFs).

## Good to know

- The AI draws on a small 100 by 100 grid and the app scales it. Small models still make mistakes, so every answer is checked before it is drawn. If one part is wrong, only that part is skipped.
- The fonts are loaded from Google the first time, so you need internet once.
- Drawing new pieces on an animation frame, and asking the AI to draw inside one frame, are not done yet.