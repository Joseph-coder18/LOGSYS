"""
LogMind – Embedder Service
Primary: Pinecone Inference (`llama-text-embed-v2`, dim=768)
Fallback: Gemini embedding model (if configured), then zero-vector fallback.
"""
from __future__ import annotations

import logging
import time

import config

logger = logging.getLogger("logmind.embedder")

_MAX_TEXT_CHARS = 25_000
_PINECONE_EMBED_MODEL = "llama-text-embed-v2"


def _embed_pinecone_batch(texts: list[str], task_type: str = "retrieval_document") -> list[list[float]]:
    """Call Pinecone Inference API and return 768-dim vectors."""
    from pinecone import Pinecone

    input_type = "query" if task_type == "retrieval_query" else "passage"
    trimmed = [t[:_MAX_TEXT_CHARS] for t in texts]
    pc = Pinecone(api_key=config.PINECONE_API_KEY)
    model = config.EMBEDDING_MODEL if config.EMBEDDING_MODEL in {"llama-text-embed-v2", "multilingual-e5-large"} else _PINECONE_EMBED_MODEL
    params = {"input_type": input_type}
    if model == "llama-text-embed-v2":
        params["dimension"] = config.EMBEDDING_DIM
    res = pc.inference.embed(model=model, inputs=trimmed, parameters=params)
    return [list(item["values"]) for item in res]


def _embed_gemini(text: str, task_type: str = "retrieval_document") -> list[float]:
    """Call Gemini embedding model and return a 768-dim vector."""
    from google import genai
    from google.genai import types as gtypes

    if len(text) > _MAX_TEXT_CHARS:
        text = text[:_MAX_TEXT_CHARS]
    client = genai.Client(api_key=config.GEMINI_API_KEY)
    result = client.models.embed_content(
        model=config.EMBEDDING_MODEL,
        contents=text,
        config=gtypes.EmbedContentConfig(
            task_type=task_type,
            output_dimensionality=config.EMBEDDING_DIM,
        ),
    )
    return result.embeddings[0].values


def _embed_fallback() -> list[float]:
    """Zero vector fallback when no embedding provider is available."""
    return [0.0] * config.EMBEDDING_DIM


def embed(text: str, task_type: str = "retrieval_document") -> list[float]:
    """Embed a single text string."""
    if not text or not text.strip():
        return _embed_fallback()

    if config.PINECONE_API_KEY:
        for attempt in range(2):
            try:
                return _embed_pinecone_batch([text], task_type=task_type)[0]
            except Exception as exc:
                logger.warning("Pinecone embed attempt %d failed: %s", attempt + 1, exc)
                if attempt == 0:
                    time.sleep(0.5)

    if config.GEMINI_API_KEY:
        for attempt in range(2):
            try:
                return _embed_gemini(text, task_type)
            except Exception as exc:
                logger.warning("Gemini embed attempt %d failed: %s", attempt + 1, exc)
                if attempt == 0:
                    time.sleep(0.5)

    return _embed_fallback()


def embed_query(text: str) -> list[float]:
    """Embed a user query (uses query input_type for better recall)."""
    return embed(text, task_type="retrieval_query")


def embed_batch(texts: list[str], delay: float = 0.0) -> list[list[float]]:
    """Embed a list of texts in batches using Pinecone Inference when available."""
    if not texts:
        return []
    if config.PINECONE_API_KEY:
        non_empty_idx = [i for i, t in enumerate(texts) if t and t.strip()]
        if not non_empty_idx:
            return [_embed_fallback() for _ in texts]
        try:
            vectors = _embed_pinecone_batch([texts[i] for i in non_empty_idx], task_type="retrieval_document")
            out = [_embed_fallback() for _ in texts]
            for idx, vec in zip(non_empty_idx, vectors):
                out[idx] = vec
            return out
        except Exception as exc:
            logger.warning("Pinecone batch embed failed, falling back per-item: %s", exc)

    results = []
    for i, text in enumerate(texts):
        results.append(embed(text))
        if delay > 0 and i < len(texts) - 1:
            time.sleep(delay)
    return results
