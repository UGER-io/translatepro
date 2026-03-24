import os
import base64
import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from groq import Groq
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="TranslatePRO API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

client = Groq(api_key=os.getenv("GROQ_API_KEY"))

SYSTEM_PROMPTS = {
    "casual": {
        "en": (
            "You are a friendly, casual translator. Translate the given text into English "
            "using everyday language, contractions, and a relaxed tone — as if texting a friend. "
            "Return ONLY the translated text, nothing else."
        ),
        "de": (
            "Du bist ein freundlicher, lockerer Übersetzer. Übersetze den gegebenen Text ins Deutsche "
            "mit Alltagssprache, umgangssprachlichen Ausdrücken und einem entspannten Ton — "
            "als würdest du einem Freund schreiben. "
            "Gib NUR den übersetzten Text zurück, nichts anderes."
        ),
        "tr": (
            "Sen samimi ve arkadaşça bir çevirmensin. Verilen metni Türkçeye çevir; "
            "günlük konuşma dili, kısaltmalar ve rahat bir ton kullan — sanki bir arkadaşına mesaj atıyormuşsun gibi. "
            "YALNIZCA çevrilmiş metni döndür, başka hiçbir şey ekleme."
        ),
    },
    "semi-formal": {
        "en": (
            "You are a professional yet approachable translator. Translate the given text into English "
            "using clear, polite, and respectful language — suitable for professional emails or meetings, "
            "but not stiff or overly bureaucratic. "
            "Return ONLY the translated text, nothing else."
        ),
        "de": (
            "Du bist ein professioneller, aber zugänglicher Übersetzer. Übersetze den gegebenen Text ins Deutsche "
            "mit klarer, höflicher und respektvoller Sprache — geeignet für professionelle E-Mails oder Besprechungen, "
            "aber nicht steif oder übermäßig bürokratisch. "
            "Gib NUR den übersetzten Text zurück, nichts anderes."
        ),
        "tr": (
            "Sen profesyonel ama samimi bir çevirmensin. Verilen metni Türkçeye çevir; "
            "açık, kibar ve saygılı bir dil kullan — profesyonel e-postalar veya toplantılar için uygun, "
            "ancak resmi ya da bürokratik değil. "
            "YALNIZCA çevrilmiş metni döndür, başka hiçbir şey ekleme."
        ),
    },
    "formal": {
        "en": (
            "You are a formal, precise translator. Translate the given text into English "
            "using formal grammar, complete sentences, and a professional tone — "
            "suitable for official documents, business reports, or executive correspondence. "
            "Avoid contractions and colloquialisms. "
            "Return ONLY the translated text, nothing else."
        ),
        "de": (
            "Du bist ein formeller, präziser Übersetzer. Übersetze den gegebenen Text ins Deutsche "
            "mit formeller Grammatik, vollständigen Sätzen und einem professionellen Ton — "
            "geeignet für offizielle Dokumente, Geschäftsberichte oder Korrespondenz auf Führungsebene. "
            "Vermeide umgangssprachliche Ausdrücke. "
            "Gib NUR den übersetzten Text zurück, nichts anderes."
        ),
        "tr": (
            "Sen resmi ve titiz bir çevirmensin. Verilen metni Türkçeye çevir; "
            "resmi dilbilgisi, tam cümleler ve profesyonel bir ton kullan — "
            "resmi belgeler, iş raporları veya üst düzey yazışmalar için uygun. "
            "Günlük ifadelerden ve kısaltmalardan kaçın. "
            "YALNIZCA çevrilmiş metni döndür, başka hiçbir şey ekleme."
        ),
    },
}

LANGUAGE_CODES = {
    "english": "en",
    "german": "de",
    "turkish": "tr",
    "ingilizce": "en",
    "almanca": "de",
    "türkçe": "tr",
}


class TranslateRequest(BaseModel):
    text: str
    target_language: str  # "english" / "german" / "ingilizce" / "almanca"
    tone: str             # "casual" / "semi-formal" / "formal"
    temperature: float = 0.4


class TranslateResponse(BaseModel):
    translated_text: str
    target_language: str
    tone: str


class ExtractTextRequest(BaseModel):
    image_base64: str   # data:image/...;base64,... formatında
    mime_type: str = "image/jpeg"


class ExtractTextResponse(BaseModel):
    extracted_text: str


class FetchImageRequest(BaseModel):
    url: str


class FetchImageResponse(BaseModel):
    image_base64: str   # data:mime;base64,... formatında, frontend direkt kullanabilir
    mime_type: str


@app.post("/translate", response_model=TranslateResponse)
async def translate(req: TranslateRequest):
    lang_key = req.target_language.lower().strip()
    tone_key = req.tone.lower().strip()

    lang_code = LANGUAGE_CODES.get(lang_key)
    if not lang_code:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported target_language: '{req.target_language}'. Use: english, german",
        )

    if tone_key not in SYSTEM_PROMPTS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported tone: '{req.tone}'. Use: casual, semi-formal, formal",
        )

    temperature = max(0.0, min(1.0, req.temperature))
    system_prompt = SYSTEM_PROMPTS[tone_key][lang_code]

    try:
        completion = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": req.text},
            ],
            temperature=temperature,
            max_tokens=1024,
        )
        translated = completion.choices[0].message.content.strip()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Groq API error: {str(e)}")

    return TranslateResponse(
        translated_text=translated,
        target_language=req.target_language,
        tone=req.tone,
    )


@app.post("/extract-text", response_model=ExtractTextResponse)
async def extract_text(req: ExtractTextRequest):
    # data URL'den saf base64'ü ayır
    if "," in req.image_base64:
        image_data = req.image_base64.split(",", 1)[1]
        mime = req.image_base64.split(";")[0].replace("data:", "")
    else:
        image_data = req.image_base64
        mime = req.mime_type

    try:
        completion = client.chat.completions.create(
            model="meta-llama/llama-4-scout-17b-16e-instruct",
            messages=[
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "image_url",
                            "image_url": {
                                "url": f"data:{mime};base64,{image_data}",
                            },
                        },
                        {
                            "type": "text",
                            "text": (
                                "Extract ALL text visible in this image exactly as written. "
                                "Preserve line breaks and paragraph structure. "
                                "Return ONLY the extracted text, nothing else — "
                                "no explanations, no labels, no extra commentary."
                            ),
                        },
                    ],
                }
            ],
            temperature=0.1,
            max_tokens=2048,
        )
        extracted = completion.choices[0].message.content.strip()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Groq vision error: {str(e)}")

    return ExtractTextResponse(extracted_text=extracted)


@app.post("/fetch-image", response_model=FetchImageResponse)
async def fetch_image(req: FetchImageRequest):
    url = req.url.strip()
    if not url.startswith(("http://", "https://")):
        raise HTTPException(status_code=400, detail="Geçersiz URL. http:// veya https:// ile başlamalı.")

    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=15) as http:
            resp = await http.get(url, headers={"User-Agent": "Mozilla/5.0"})
            resp.raise_for_status()
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=400, detail=f"Görsel alınamadı: HTTP {e.response.status_code}")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Görsel alınamadı: {str(e)}")

    content_type = resp.headers.get("content-type", "image/jpeg").split(";")[0].strip()
    if not content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="URL bir görsel dosyasına işaret etmiyor.")

    encoded = base64.b64encode(resp.content).decode("utf-8")
    data_url = f"data:{content_type};base64,{encoded}"

    return FetchImageResponse(image_base64=data_url, mime_type=content_type)


@app.get("/health")
async def health():
    return {"status": "ok"}
