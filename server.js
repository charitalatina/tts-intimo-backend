
import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { v4 as uuidv4 } from "uuid";
import OpenAI from "openai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OUTPUT_DIR = path.join(__dirname, "outputs");
if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR);

const HISTORY_FILE = path.join(__dirname, "history.json");

const TAG_STYLES = {
  sexy: { base: "voz muy cálida y cercana", details: "volumen bajo, ritmo lento, vocales suaves" },
  susurro: { base: "susurro real", details: "consonantes difusas, cercanía extrema" },
  gemido: { base: "expresividad contenida", details: "vocales prolongadas muy suaves" },
  dominante_suave: { base: "control tranquilo", details: "voz baja, segura y calmada" }
};

const EMOTIONAL_PRESETS = {
  confesion: {
    tempo: "muy lento",
    proximity: "al oído",
    breath: "suave y frecuente",
    pauses: "largas",
    intention: "confianza absoluta"
  },
  cuidado: {
    tempo: "lento",
    proximity: "muy cercana",
    breath: "calma y estable",
    pauses: "naturales",
    intention: "protección y ternura"
  },
  tentacion_suave: {
    tempo: "lento",
    proximity: "íntima",
    breath: "ligeramente audible",
    pauses: "medias",
    intention: "sensualidad elegante"
  },
  nocturno: {
    tempo: "extremadamente lento",
    proximity: "extrema",
    breath: "muy suave ASMR",
    pauses: "muy largas",
    intention: "calma nocturna"
  }
};

function buildEmotionalPrompt(tags, intensity) {
  return tags.map(tag => {
    const s = TAG_STYLES[tag];
    if (!s) return "";
    return `• ${s.base}. ${s.details}`;
  }).join("\n");
}

function applyIntimateFlow(text, intensity, preset) {
  let t = text.replace(/,/g, ", (.)").replace(/\./g, "… (…)");
  if (intensity >= 0.7) t = `[respira] ${t}`;
  if (intensity >= 0.9 || preset === "nocturno") t = `[respira] ${t} [respira]`;
  return t;
}

function loadHistory() {
  if (!fs.existsSync(HISTORY_FILE)) return [];
  return JSON.parse(fs.readFileSync(HISTORY_FILE));
}

function saveHistory(entry) {
  const h = loadHistory();
  h.unshift(entry);
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(h.slice(0, 10), null, 2));
}

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

app.post("/tts", async (req, res) => {
  try {
    const { text, voice="alloy", tags=[], intensity=0.7, preset="confesion" } = req.body;
    const p = EMOTIONAL_PRESETS[preset];
    const emotional = buildEmotionalPrompt(tags, intensity);
    const processedText = applyIntimateFlow(text, intensity, preset);

    const prompt = `
Sos una actriz de voz profesional.
Estás hablando a una sola persona, muy cerca.

Preset: ${preset}
Intención: ${p.intention}
Ritmo: ${p.tempo}
Cercanía: ${p.proximity}
Respiración: ${p.breath}
Pausas: ${p.pauses}

${emotional}

Texto:
${processedText}
`;

    const file = `${uuidv4()}.mp3`;
    const filePath = path.join(OUTPUT_DIR, file);

    const response = await openai.audio.speech.create({
      model: "gpt-4o-mini-tts",
      voice,
      input: prompt,
      format: "mp3"
    });

    fs.writeFileSync(filePath, Buffer.from(await response.arrayBuffer()));

    const url = `http://localhost:3001/audio/${file}`;
    saveHistory({ id: file, text, voice, tags, intensity, preset, url, date: new Date() });

    res.json({ url });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "TTS error" });
  }
});

app.use("/audio", express.static(OUTPUT_DIR));
app.get("/history", (req, res) => res.json(loadHistory()));

app.listen(3001, () => console.log("TTS íntimo activo en 3001"));
