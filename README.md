# PDF Intelligence — Grounded RAG Agent

A full-stack Retrieval-Augmented Generation (RAG) application that indexes uploaded PDF documents, stores their page-level vector embeddings and metadata in SQLite, and answers questions strictly from retrieved excerpts with verified clickable page citations.

## Architecture

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4 (light/dark themes), `react-markdown` + `remark-gfm`.
- **Backend**: Express (`server.ts`) running on port 3000.
  - **PDF Extraction**: `pdfjs-dist` per-page extraction with encrypted, corrupted, empty, and non-PDF detection.
  - **Chunking**: ~800-token chunks with 150-token overlap preserving document name and exact page numbers.
  - **Deduplication**: SHA-256 hashing prevents reprocessing unchanged PDFs.
  - **Vector Store & Metadata**: Persistent SQLite (`node:sqlite`) at `storage/pdf_intelligence.db` with cascading vector deletion when a document is removed.
  - **Embeddings**: Server-side `gemini-embedding-2` via `@google/genai`.
  - **LLM Grounding**: Server-side `gemini-helium` Interactions API with strict system instructions and untrusted `<document_context>` fencing.

## Security

- `GEMINI_API_KEY` is read strictly on the backend via `process.env.GEMINI_API_KEY` and is never exposed to the browser, API responses, HTML, or UI.
- All SQLite queries are parameterized.
- Uploaded files are validated by extension, size (25 MB max), and `%PDF-` header magic bytes, and stored under confined UUID paths.
- PDF text is treated strictly as untrusted reference data to resist prompt injection.

## API Endpoints

- `GET /api/health` — Service status and index counts
- `POST /api/documents/upload` — Upload one or more PDF files (`multipart/form-data`, field `files`)
- `GET /api/documents` — List uploaded documents and processing status
- `GET /api/documents/:documentId/status` — Poll processing stage for a document
- `GET /api/documents/:documentId/file` — Stream an uploaded PDF inline
- `DELETE /api/documents/:documentId` — Delete a PDF, its metadata, and all stored vector chunks
- `POST /api/chat` — Run semantic retrieval (top-5 + threshold) and generate a grounded answer
- `GET /api/chat/history` — Fetch persisted conversation history
- `DELETE /api/chat/history` — Clear conversation history

## Environment Setup

Copy `.env.example` to `.env` (or configure `GEMINI_API_KEY` in Settings > Secrets):

```
GEMINI_API_KEY="MY_GEMINI_API_KEY"
APP_URL="MY_APP_URL"
```

## Scripts

- `npm run dev` — Start Express + Vite dev server on port 3000
- `npm run build` — Build production frontend bundle
- `npm start` — Run server in production (`node server.ts`)
- `npx --yes tsx --test server/lib/rag.test.ts` — Run unit tests for chunking, vector math, validation, and citation extraction

## Example Test Questions

1. *Explicit fact*: "What is the exact value or definition of [term from your PDF]?"
2. *Missing information*: "What is the current weather in Tokyo?" (Expected: `"I couldn't find this information in the uploaded PDF documents."`)
3. *Multi-page synthesis*: "Compare the requirements listed on the early pages with the conclusions later in the document."
4. *Multi-document check*: Upload two PDFs and ask where their recommendations agree or conflict.
