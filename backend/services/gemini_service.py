import os
import io
import json
import re
import google.generativeai as genai
from google.cloud import vision
from typing import List, Dict, Any
from dotenv import load_dotenv
from pypdf import PdfReader

load_dotenv()

genai.configure(api_key=os.getenv('GEMINI_API_KEY'))

def parse_json(text: str):
    text = text.strip()
    text = re.sub(r'^```json\s*', '', text)
    text = re.sub(r'^```\s*', '', text)
    text = re.sub(r'\s*```$', '', text)
    return json.loads(text)

class GeminiService:
    def __init__(self, model_name="models/gemini-flash-latest"):
        self.model = genai.GenerativeModel(model_name)
        self.embedding_model = "models/gemini-embedding-001"

    def get_embedding(self, text: str) -> List[float]:
        result = genai.embed_content(
            model=self.embedding_model,
            content=text,
            task_type="retrieval_document",
            output_dimensionality=768,
        )
        return result['embedding']

    def generate_evaluation(self, student_answer: str, reference_context: List[str], max_marks: float) -> Dict[Any, Any]:
        context_str = "\n".join(reference_context)
        prompt = f"""
        You are a professional exam evaluator. Compare the student's answer with the reference context provided.
        Assign marks fairly (up to {max_marks}) and give constructive feedback.

        REFERENCE CONTEXT:
        {context_str}

        STUDENT ANSWER:
        {student_answer}

        Return a single JSON object with this exact structure:
        {{
            "marks_awarded": float,
            "feedback": "string",
            "reasoning": "string"
        }}
        """
        response = self.model.generate_content(prompt, generation_config={"response_mime_type": "application/json"})
        try:
            return parse_json(response.text)
        except Exception:
            return {"marks_awarded": 0, "feedback": "Could not parse evaluation.", "reasoning": response.text}

    def extract_text_multimodal(self, file_content: bytes, mime_type: str) -> str:
        client = vision.ImageAnnotatorClient()

        if mime_type.startswith('image'):
            image = vision.Image(content=file_content)
            response = client.document_text_detection(image=image)
            return response.full_text_annotation.text or ''

        reader = PdfReader(io.BytesIO(file_content))
        num_pages = max(len(reader.pages), 1)

        all_text = []
        for start in range(0, num_pages, 5):
            pages = list(range(start + 1, min(start + 5, num_pages) + 1))
            batch_response = client.batch_annotate_files(
                requests=[
                    vision.AnnotateFileRequest(
                        input_config=vision.InputConfig(
                            content=file_content,
                            mime_type='application/pdf',
                        ),
                        features=[vision.Feature(type_=vision.Feature.Type.DOCUMENT_TEXT_DETECTION)],
                        pages=pages,
                    )
                ]
            )
            for file_resp in batch_response.responses:
                for page_resp in file_resp.responses:
                    text = page_resp.full_text_annotation.text
                    if text:
                        all_text.append(text)

        return '\n'.join(all_text)

    def parse_answer_key(self, content: str) -> List[Dict[str, Any]]:
        prompt = f"""
        Extract the questions and their corresponding reference answers from the following teacher's answer key.
        Return a JSON array of objects, each containing 'question_text' and 'answer_text'.

        ANSWER KEY:
        {content}
        """
        response = self.model.generate_content(prompt, generation_config={"response_mime_type": "application/json"})
        try:
            return parse_json(response.text)
        except Exception:
            return []
