# SpendWise Finance Knowledge Base

This folder contains a curated, beginner-friendly personal finance knowledge base prepared as the foundation for SpendWise's Retrieval-Augmented Generation (RAG) assistant.

## Structure

- `index.json` — Topic manifest with IDs, titles, file paths, and keywords for ingestion pipelines.
- `topics/` — One Markdown file per finance topic, formatted into self-contained sections:
  - **Short Guide** (overview + key principles)
  - **FAQs** (clear `### Q:` questions, direct answers, and concise explanations)

## Design for RAG Chunking

Each Q&A block and guide section is written to be self-contained (clear topic context, plain factual language, ~80–180 words per section) so document splitters can chunk by Markdown heading (`##` / `###`) without losing meaning.

> **Note:** No embeddings, vector tables, or backend pipelines are implemented in this stage.
