from typing import List
from langchain_text_splitters import RecursiveCharacterTextSplitter
from backend.models.models import AnswerKeyEmbedding, db
from backend.services.gemini_service import GeminiService
from backend.utils.logger import logger
import numpy as np


class RagService:
    def __init__(self, gemini_service: GeminiService):
        self.gemini_service = gemini_service
        self.text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=1000,
            chunk_overlap=200,
            length_function=len,
        )

    def chunk_text(self, text: str) -> List[str]:
        """LangChain-based recursive chunking."""
        return self.text_splitter.split_text(text)

    def store_answer_key_chunks(self, answer_key_id: str, text_content: str):
        """Chunks, embeds, and stores answer key content with progress logging."""
        logger.info(f"Chunking text for AnswerKey {answer_key_id}...")
        chunks = self.chunk_text(text_content)
        logger.info(f"Generated {len(chunks)} chunks. Starting embedding generation...")

        failed_count = 0
        with logger.progress() as progress:
            task = progress.add_task("[cyan]Embedding chunks...", total=len(chunks))
            for i, chunk in enumerate(chunks):
                try:
                    embedding = self.gemini_service.get_embedding(chunk)
                    new_embedding = AnswerKeyEmbedding(
                        answer_key_id=answer_key_id,
                        chunk_text=chunk,
                        embedding=np.array(embedding, dtype=np.float32),
                    )
                    db.session.add(new_embedding)
                    progress.update(task, advance=1, description=f"[cyan]Embedding chunk {i+1}/{len(chunks)}")
                except Exception as e:
                    failed_count += 1
                    logger.error(f"Failed to embed chunk {i+1}: {e}")
                    progress.update(task, advance=1)

        if failed_count > 0:
            db.session.rollback()
            raise RuntimeError(f"Embedding failed for {failed_count}/{len(chunks)} chunks. No embeddings stored.")

        db.session.commit()
        logger.success(f"Successfully stored {len(chunks)} embeddings for AnswerKey {answer_key_id}.")

    def get_relevant_chunks(self, query_text: str, answer_key_id: str, top_k: int = 3) -> List[str]:
        """Performs vector similarity search using pgvector cosine distance."""
        query_embedding = np.array(
            self.gemini_service.get_embedding(query_text), dtype=np.float32
        )

        results = (
            db.session.query(AnswerKeyEmbedding.chunk_text)
            .filter(AnswerKeyEmbedding.answer_key_id == answer_key_id)
            .order_by(AnswerKeyEmbedding.embedding.cosine_distance(query_embedding))
            .limit(top_k)
            .all()
        )

        return [r[0] for r in results]
