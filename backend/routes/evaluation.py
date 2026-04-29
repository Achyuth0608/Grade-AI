import threading
from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity
from backend.services.gemini_service import GeminiService
from backend.services.rag_service import RagService
from backend.models.models import AnswerKey, AnswerKeyEmbedding, StudentPaper, Evaluation, Subject, db
from backend.utils.logger import logger
from fpdf import FPDF
import uuid
import os
import io
import csv
from flask import send_file, Response
from sqlalchemy import func

evaluation_bp = Blueprint('evaluation', __name__)
gemini_service = GeminiService()
rag_service = RagService(gemini_service)

UPLOAD_FOLDER = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), '..', 'uploads')
UPLOAD_FOLDER = os.path.abspath(UPLOAD_FOLDER)
if not os.path.exists(UPLOAD_FOLDER):
    os.makedirs(UPLOAD_FOLDER)
print(f"[UPLOAD] Upload folder: {UPLOAD_FOLDER}", flush=True)

def process_answer_key_bg(app, ak_id, file_content, mime_type):
    """Background task to handle OCR and RAG for Answer Key."""
    import traceback
    print(f"[THREAD] process_answer_key_bg started for {ak_id}", flush=True)
    with app.app_context():
        try:
            print(f"[THREAD] Inside app context for {ak_id}", flush=True)
            logger.step("Processing Answer Key", f"ID: {ak_id}")
            ak = AnswerKey.query.get(ak_id)
            if not ak: 
                logger.error(f"Answer Key {ak_id} not found in database")
                return

            ak.status = 'processing'
            db.session.commit()
            logger.info(f"Status updated to 'processing' for Answer Key {ak_id}")

            # OCR
            logger.info("Extracting text via Gemini Multimodal...")
            try:
                extracted_text = gemini_service.extract_text_multimodal(file_content, mime_type)
                logger.info(f"Text extraction successful. Extracted {len(extracted_text)} characters.")
            except Exception as ocr_error:
                logger.error(f"OCR extraction failed: {ocr_error}")
                logger.info("Setting extracted_text to placeholder and continuing...")
                extracted_text = "[OCR Failed] File uploaded but text could not be extracted. Please try uploading again."
            
            ak.content_text = extracted_text
            db.session.commit()
            logger.info("Content text stored in database")
            
            # RAG
            try:
                logger.info("Storing answer key chunks in RAG...")
                rag_service.store_answer_key_chunks(ak_id, extracted_text)
                logger.info("RAG chunks stored successfully")
            except Exception as rag_error:
                logger.error(f"RAG storage failed: {rag_error}")
                logger.info("Continuing despite RAG failure...")
            
            ak.status = 'completed'
            ak.error_message = None
            db.session.commit()
            logger.success(f"Answer Key {ak_id} processed successfully.")
            
        except Exception as e:
            logger.error(f"Background processing failed for Answer Key {ak_id}: {e}")
            logger.error(f"Traceback: {traceback.format_exc()}")
            ak = AnswerKey.query.get(ak_id)
            if ak:
                ak.status = 'failed'
                ak.error_message = str(e) + "\n" + traceback.format_exc()
                db.session.commit()

def process_student_paper_bg(app, sp_id, file_content, mime_type):
    """Background task to handle OCR for Student Paper."""
    with app.app_context():
        try:
            logger.step("Processing Student Paper", f"ID: {sp_id}")
            sp = StudentPaper.query.get(sp_id)
            if not sp: return

            sp.status = 'processing'
            db.session.commit()

            # OCR
            logger.info("Extracting text via Gemini Multimodal...")
            extracted_text = gemini_service.extract_text_multimodal(file_content, mime_type)
            
            sp.content_text = extracted_text
            sp.status = 'completed'
            db.session.commit()
            logger.success(f"Student Paper {sp_id} text extraction complete.")
            
        except Exception as e:
            logger.error(f"Background processing failed for Student Paper {sp_id}: {e}")
            sp = StudentPaper.query.get(sp_id)
            if sp:
                sp.status = 'failed'
                sp.error_message = str(e)
                db.session.commit()

@evaluation_bp.route('/files/<path:filename>', methods=['GET'])
def serve_file(filename):
    from flask_jwt_extended import decode_token
    token = request.args.get('token')
    if not token:
        return jsonify({"error": "Unauthorized"}), 401
    try:
        decode_token(token)
    except Exception:
        return jsonify({"error": "Invalid token"}), 401
    file_path = os.path.join(UPLOAD_FOLDER, filename)
    if not os.path.exists(file_path):
        return jsonify({"error": "File not found"}), 404
    return send_file(file_path)


@evaluation_bp.route('/subjects', methods=['GET'])
@jwt_required()
def list_subjects():
    teacher_id = get_jwt_identity()
    subjects = Subject.query.filter_by(teacher_id=teacher_id).order_by(Subject.name).all()
    return jsonify([{"id": s.id, "name": s.name} for s in subjects]), 200


@evaluation_bp.route('/subjects', methods=['POST'])
@jwt_required()
def create_subject():
    teacher_id = get_jwt_identity()
    name = (request.json or {}).get('name', '').strip()
    if not name:
        return jsonify({"error": "Subject name required"}), 400
    subject = Subject(teacher_id=teacher_id, name=name)
    db.session.add(subject)
    db.session.commit()
    return jsonify({"id": subject.id, "name": subject.name}), 201


@evaluation_bp.route('/subjects/<subject_id>', methods=['DELETE'])
@jwt_required()
def delete_subject(subject_id):
    teacher_id = get_jwt_identity()
    subject = Subject.query.filter_by(id=subject_id, teacher_id=teacher_id).first()
    if not subject:
        return jsonify({"error": "Not found"}), 404
    db.session.delete(subject)
    db.session.commit()
    return jsonify({"message": "Deleted"}), 200


@evaluation_bp.route('/answer-keys/<ak_id>', methods=['DELETE'])
@jwt_required()
def delete_answer_key(ak_id):
    teacher_id = get_jwt_identity()
    ak = AnswerKey.query.filter_by(id=ak_id, teacher_id=teacher_id).first()
    if not ak:
        return jsonify({"error": "Not found"}), 404
    AnswerKeyEmbedding.query.filter_by(answer_key_id=ak_id).delete()
    Evaluation.query.filter_by(answer_key_id=ak_id).delete()
    if ak.file_path and os.path.exists(ak.file_path):
        os.remove(ak.file_path)
    db.session.delete(ak)
    db.session.commit()
    return jsonify({"message": "Deleted"}), 200


@evaluation_bp.route('/answer-keys', methods=['GET'])
@jwt_required()
def list_answer_keys():
    teacher_id = get_jwt_identity()
    keys = AnswerKey.query.filter_by(teacher_id=teacher_id).order_by(AnswerKey.created_at.desc()).all()
    result = []
    for ak in keys:
        subject = Subject.query.get(ak.subject_id) if ak.subject_id else None
        result.append({
            "id": ak.id,
            "title": ak.title,
            "status": ak.status,
            "subject_id": ak.subject_id,
            "subject_name": subject.name if subject else None,
            "created_at": ak.created_at.isoformat(),
            "file_name": os.path.basename(ak.file_path) if ak.file_path else None
        })
    return jsonify(result), 200


@evaluation_bp.route('/upload/answer-key', methods=['POST'])
@jwt_required()
def upload_answer_key():
    teacher_id = get_jwt_identity()
    file = request.files.get('file')
    title = request.form.get('title')

    if not file or not title:
        return jsonify({"error": "File and title required"}), 400

    subject_id = request.form.get('subject_id') or None

    # Read file content immediately while request is alive
    file_content = file.read()
    mime_type = file.mimetype

    # Save file to disk
    ext = os.path.splitext(file.filename)[1] if file.filename else '.bin'
    file_filename = f"{uuid.uuid4()}{ext}"
    file_path = os.path.join(UPLOAD_FOLDER, file_filename)
    with open(file_path, 'wb') as f:
        f.write(file_content)

    # Store Initial Record
    new_ak = AnswerKey(
        teacher_id=teacher_id,
        title=title,
        subject_id=subject_id,
        file_path=file_path,
        status='pending'
    )
    db.session.add(new_ak)
    db.session.commit()
    
    # Launch background thread
    # Use _get_current_object() to pass the actual Flask app to the thread
    app_instance = current_app._get_current_object()
    thread = threading.Thread(
        target=process_answer_key_bg,
        args=(app_instance, new_ak.id, file_content, mime_type),
        daemon=True
    )
    thread.start()
    print(f"[MAIN] Thread started for Answer Key {new_ak.id}, alive={thread.is_alive()}", flush=True)
    logger.info(f"Background thread started for Answer Key {new_ak.id}")
    
    return jsonify({
        "id": new_ak.id, 
        "message": "Upload successful. Processing Answer Key in background...",
        "status": "pending"
    }), 201

@evaluation_bp.route('/answer-keys/<ak_id>/status', methods=['GET'])
@jwt_required()
def get_answer_key_status(ak_id):
    teacher_id = get_jwt_identity()
    ak = AnswerKey.query.filter_by(id=ak_id, teacher_id=teacher_id).first()
    if not ak:
        return jsonify({"error": "Not found"}), 404
    return jsonify({
        "id": ak.id, 
        "status": ak.status, 
        "error_message": ak.error_message,
        "title": ak.title
    }), 200


@evaluation_bp.route('/answer-keys/<ak_id>/complete', methods=['POST'])
@jwt_required()
def complete_answer_key(ak_id):
    """Manually mark answer key as completed (for testing/fixing)."""
    teacher_id = get_jwt_identity()
    ak = AnswerKey.query.filter_by(id=ak_id, teacher_id=teacher_id).first()
    if not ak:
        return jsonify({"error": "Not found"}), 404
    
    ak.status = 'completed'
    ak.error_message = None
    db.session.commit()
    return jsonify({
        "id": ak.id,
        "status": ak.status,
        "message": "Answer Key marked as completed"
    }), 200


@evaluation_bp.route('/student-papers/<sp_id>/status', methods=['GET'])
@jwt_required()
def get_student_paper_status(sp_id):
    teacher_id = get_jwt_identity()
    sp = StudentPaper.query.filter_by(id=sp_id, teacher_id=teacher_id).first()
    if not sp:
        return jsonify({"error": "Not found"}), 404
    return jsonify({"id": sp.id, "status": sp.status, "error_message": sp.error_message}), 200


@evaluation_bp.route('/upload/student-paper', methods=['POST'])
@jwt_required()
def upload_student_paper():
    teacher_id = get_jwt_identity()
    file = request.files.get('file')
    student_name = request.form.get('student_name')
    
    if not file or not student_name:
        return jsonify({"error": "File and student name required"}), 400
    
    file_content = file.read()
    mime_type = file.mimetype

    # Save file to disk
    ext = os.path.splitext(file.filename)[1] if file.filename else '.bin'
    file_filename = f"{uuid.uuid4()}{ext}"
    file_path = os.path.join(UPLOAD_FOLDER, file_filename)
    with open(file_path, 'wb') as f:
        f.write(file_content)

    # Store Initial Record
    new_sp = StudentPaper(
        teacher_id=teacher_id,
        student_name=student_name,
        file_path=file_path,
        status='pending'
    )
    db.session.add(new_sp)
    db.session.commit()
    
    # Launch background thread
    app_instance = current_app._get_current_object()
    thread = threading.Thread(
        target=process_student_paper_bg, 
        args=(app_instance, new_sp.id, file_content, mime_type),
        daemon=True
    )
    thread.start()
    
    return jsonify({
        "id": new_sp.id, 
        "message": "Upload successful. Extracting text in background...",
        "status": "pending"
    }), 201

@evaluation_bp.route('/evaluate', methods=['POST'])
@jwt_required()
def evaluate():
    import json, re

    teacher_id = get_jwt_identity()
    data = request.json
    student_paper_id = data.get('student_paper_id')
    answer_key_id = data.get('answer_key_id')
    max_marks = float(data.get('max_marks', 100))

    student_paper = StudentPaper.query.filter_by(id=student_paper_id, teacher_id=teacher_id).first()
    if not student_paper:
        return jsonify({"error": "Student paper not found"}), 404

    if not student_paper.content_text or not student_paper.content_text.strip():
        return jsonify({"error": "Student paper text not extracted yet. Please wait for processing to complete."}), 400

    # Step 1 — parse student paper into Q&A pairs
    prompt = f"""
    The following is a student's answer sheet. Identify each question and the student's answer.
    STUDENT PAPER TEXT:
    {student_paper.content_text}

    Return a JSON array of objects with keys "question_text" and "student_answer".
    """
    response = gemini_service.model.generate_content(prompt, generation_config={"response_mime_type": "application/json"})
    raw = response.text.strip()
    raw = re.sub(r'^```json\s*', '', raw)
    raw = re.sub(r'^```\s*', '', raw)
    raw = re.sub(r'\s*```$', '', raw)
    try:
        questions_list = json.loads(raw)
    except Exception:
        questions_list = []

    if not questions_list:
        return jsonify({"error": "Could not parse questions from student paper."}), 400

    results = []
    total_marks = 0.0
    marks_per_question = max_marks / len(questions_list)

    for item in questions_list:
        student_ans = item.get('student_answer', '')
        question_text = item.get('question_text', '')

        # Step 2 — retrieve relevant answer key chunks
        relevant_context = rag_service.get_relevant_chunks(student_ans, answer_key_id)

        # Step 3 — evaluate with Gemini
        eval_result = gemini_service.generate_evaluation(student_ans, relevant_context, marks_per_question)

        raw_marks = eval_result.get('marks_awarded', 0)
        try:
            awarded = float(raw_marks)
        except (TypeError, ValueError):
            awarded = 0.0

        # Clamp marks to valid range
        awarded = max(0.0, min(awarded, marks_per_question))

        print(f"[EVAL] Q: {question_text[:40]} | awarded={awarded}/{marks_per_question}", flush=True)

        results.append({
            "question": question_text,
            "student_answer": student_ans,
            "reference_context": relevant_context,
            "marks_awarded": awarded,
            "feedback": eval_result.get('feedback', ''),
            "reasoning": eval_result.get('reasoning', '')
        })
        total_marks += awarded
    
    # Store Evaluation result
    new_eval = Evaluation(
        teacher_id=teacher_id,
        student_paper_id=student_paper_id,
        answer_key_id=answer_key_id,
        total_marks=total_marks,
        max_marks=max_marks,
        results_json=results
    )
    db.session.add(new_eval)
    db.session.commit()
    
    return jsonify({
        "id": new_eval.id,
        "total_marks": total_marks,
        "results": results
    }), 200

@evaluation_bp.route('/history', methods=['GET'])
@jwt_required()
def get_history():
    teacher_id = get_jwt_identity()
    evaluations = Evaluation.query.filter_by(teacher_id=teacher_id).all()
    
    # Simplified list
    history = []
    for ev in evaluations:
        sp = StudentPaper.query.filter_by(id=ev.student_paper_id).first()
        ak = AnswerKey.query.filter_by(id=ev.answer_key_id).first()
        grade_letter, grade_label = get_grade(ev.total_marks, ev.max_marks or 100)
        history.append({
            "id": ev.id,
            "student_name": sp.student_name if sp else 'Unknown',
            "answer_key_title": ak.title if ak else 'Unknown',
            "total_marks": ev.total_marks,
            "max_marks": ev.max_marks,
            "grade": grade_letter,
            "grade_label": grade_label,
            "created_at": ev.created_at.isoformat(),
            "student_file_name": os.path.basename(sp.file_path) if sp and sp.file_path else None
        })
    return jsonify(history), 200

@evaluation_bp.route('/results/<eval_id>', methods=['GET'])
@jwt_required()
def get_result(eval_id):
    teacher_id = get_jwt_identity()
    evaluation = Evaluation.query.filter_by(id=eval_id, teacher_id=teacher_id).first()
    if not evaluation:
        return jsonify({"error": "Evaluation not found"}), 404
        
    sp = StudentPaper.query.filter_by(id=evaluation.student_paper_id).first()
    return jsonify({
        "id": evaluation.id,
        "student_name": sp.student_name if sp else 'Unknown',
        "total_marks": evaluation.total_marks,
        "max_marks": evaluation.max_marks,
        "results": evaluation.results_json,
        "created_at": evaluation.created_at.isoformat()
    }), 200

def get_grade(total_marks, max_marks=100):
    """Return grade letter based on percentage score."""
    pct = (total_marks / max_marks) * 100 if max_marks else 0
    if pct >= 90: return 'S', 'Outstanding'
    if pct >= 80: return 'A', 'Excellent'
    if pct >= 70: return 'B', 'Good'
    if pct >= 60: return 'C', 'Average'
    if pct >= 50: return 'D', 'Below Average'
    if pct >= 40: return 'E', 'Poor'
    return 'F', 'Fail'


@evaluation_bp.route('/results/<eval_id>/download', methods=['GET'])
def download_pdf(eval_id):
    from flask_jwt_extended import decode_token
    token = request.args.get('token')
    if not token:
        return jsonify({"error": "Unauthorized"}), 401
    try:
        decoded = decode_token(token)
        teacher_id = decoded['sub']
    except Exception:
        return jsonify({"error": "Invalid token"}), 401
    eval_record = Evaluation.query.filter_by(id=eval_id, teacher_id=teacher_id).first()
    if not eval_record:
        return jsonify({"error": "Evaluation not found"}), 404

    sp = StudentPaper.query.filter_by(id=eval_record.student_paper_id).first()
    grade_letter, grade_label = get_grade(eval_record.total_marks, eval_record.max_marks or 100)
    pct = (eval_record.total_marks / (eval_record.max_marks or 100)) * 100

    def safe(text):
        return str(text).encode('latin-1', errors='replace').decode('latin-1')

    def mc(pdf, font, style, size, text, line_h=6):
        """Write a multi_cell always starting from left margin."""
        pdf.set_font(font, style, size)
        pdf.set_x(pdf.l_margin)
        pw = pdf.w - pdf.l_margin - pdf.r_margin
        pdf.multi_cell(pw, line_h, txt=safe(text))

    pdf = FPDF()
    pdf.set_margins(15, 15, 15)
    pdf.add_page()
    pw = pdf.w - pdf.l_margin - pdf.r_margin

    # ── Header ──
    pdf.set_font("Arial", 'B', 16)
    pdf.set_x(pdf.l_margin)
    pdf.cell(pw, 10, txt="AI Exam Evaluation Report", ln=True, align='C')
    pdf.ln(6)

    # ── Summary ──
    pdf.set_font("Arial", '', 12)
    pdf.set_x(pdf.l_margin)
    pdf.cell(pw, 7, txt=safe(f"Student: {sp.student_name if sp else 'N/A'}"), ln=True)
    pdf.set_x(pdf.l_margin)
    pdf.cell(pw, 7, txt=safe(f"Score: {eval_record.total_marks} / {eval_record.max_marks}  ({pct:.1f}%)"), ln=True)
    pdf.set_font("Arial", 'B', 12)
    pdf.set_x(pdf.l_margin)
    pdf.cell(pw, 7, txt=safe(f"Grade: {grade_letter}  ({grade_label})"), ln=True)
    pdf.set_font("Arial", '', 12)
    pdf.set_x(pdf.l_margin)
    pdf.cell(pw, 7, txt=safe(f"Date: {eval_record.created_at.strftime('%Y-%m-%d %H:%M')}"), ln=True)
    pdf.ln(8)

    # ── Section title ──
    pdf.set_font("Arial", 'B', 13)
    pdf.set_x(pdf.l_margin)
    pdf.cell(pw, 8, txt="Detailed Feedback", ln=True)
    pdf.ln(3)

    for i, res in enumerate(eval_record.results_json):
        mc(pdf, "Arial", 'B', 11, f"Q{i+1}: {res.get('question', '')}", line_h=7)
        pdf.ln(2)
        mc(pdf, "Arial", 'I', 10, f"Student Answer: {res.get('student_answer', '')}")
        pdf.ln(1)
        mc(pdf, "Arial", '', 10, f"Marks Awarded: {res.get('marks_awarded', 0)}")
        pdf.ln(1)
        mc(pdf, "Arial", '', 10, f"Feedback: {res.get('feedback', '')}")
        pdf.ln(1)
        mc(pdf, "Arial", '', 9,  f"Reasoning: {res.get('reasoning', '')}")
        pdf.ln(3)
        pdf.set_x(pdf.l_margin)
        pdf.line(pdf.l_margin, pdf.get_y(), pdf.w - pdf.r_margin, pdf.get_y())
        pdf.ln(5)

    output = io.BytesIO()
    pdf_content = pdf.output(dest='S')
    if isinstance(pdf_content, str):
        output.write(pdf_content.encode('latin-1'))
    else:
        output.write(pdf_content)
    output.seek(0)
    
    return send_file(
        output,
        mimetype='application/pdf'
    )

@evaluation_bp.route('/reports/subject/<subject_id>/analytics', methods=['GET'])
@jwt_required()
def get_subject_analytics(subject_id):
    teacher_id = get_jwt_identity()
    
    # Verify subject belongs to teacher
    subject = Subject.query.filter_by(id=subject_id, teacher_id=teacher_id).first()
    if not subject:
        return jsonify({"error": "Subject not found"}), 404

    # Get answer keys for this subject
    answer_keys = AnswerKey.query.filter_by(subject_id=subject_id, teacher_id=teacher_id).all()
    ak_ids = [ak.id for ak in answer_keys]

    if not ak_ids:
        return jsonify({
            "subject_name": subject.name,
            "total_evaluations": 0,
            "average_score": 0,
            "pass_rate": 0,
            "answer_keys_stats": []
        }), 200

    # Get evaluations for these answer keys
    evaluations = Evaluation.query.filter(Evaluation.answer_key_id.in_(ak_ids)).all()
    
    total_evals = len(evaluations)
    if total_evals == 0:
        return jsonify({
            "subject_name": subject.name,
            "total_evaluations": 0,
            "average_score": 0,
            "pass_rate": 0,
            "answer_keys_stats": []
        }), 200

    # Calculate overall stats
    total_score = sum(ev.total_marks for ev in evaluations)
    max_possible_score = sum((ev.max_marks or 100) for ev in evaluations)
    avg_score = (total_score / max_possible_score * 100) if max_possible_score else 0
    
    passed_evals = sum(1 for ev in evaluations if (ev.total_marks / (ev.max_marks or 100)) >= 0.4)
    pass_rate = (passed_evals / total_evals * 100) if total_evals else 0

    # Stats per answer key
    ak_stats = []
    for ak in answer_keys:
        ak_evals = [ev for ev in evaluations if ev.answer_key_id == ak.id]
        if ak_evals:
            ak_total_score = sum(ev.total_marks for ev in ak_evals)
            ak_max_score = sum((ev.max_marks or 100) for ev in ak_evals)
            ak_avg = (ak_total_score / ak_max_score * 100) if ak_max_score else 0
            
            ak_stats.append({
                "answer_key_id": ak.id,
                "title": ak.title,
                "evaluations_count": len(ak_evals),
                "average_score": ak_avg
            })
        else:
            ak_stats.append({
                "answer_key_id": ak.id,
                "title": ak.title,
                "evaluations_count": 0,
                "average_score": 0
            })

    return jsonify({
        "subject_name": subject.name,
        "total_evaluations": total_evals,
        "average_score": avg_score,
        "pass_rate": pass_rate,
        "answer_keys_stats": ak_stats
    }), 200

@evaluation_bp.route('/reports/answer-key/<ak_id>/export', methods=['GET'])
@jwt_required()
def export_answer_key_csv(ak_id):
    teacher_id = get_jwt_identity()
    
    ak = AnswerKey.query.filter_by(id=ak_id, teacher_id=teacher_id).first()
    if not ak:
        return jsonify({"error": "Answer Key not found"}), 404

    evaluations = Evaluation.query.filter_by(answer_key_id=ak_id).all()
    
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(['Student Name', 'Total Marks', 'Max Marks', 'Percentage', 'Grade'])
    
    for ev in evaluations:
        sp = StudentPaper.query.filter_by(id=ev.student_paper_id).first()
        student_name = sp.student_name if sp else 'Unknown'
        
        pct = (ev.total_marks / (ev.max_marks or 100)) * 100
        grade_letter, _ = get_grade(ev.total_marks, ev.max_marks)
        
        writer.writerow([
            student_name,
            ev.total_marks,
            ev.max_marks or 100,
            f"{pct:.1f}%",
            grade_letter
        ])
    
    output.seek(0)
    return Response(
        output.getvalue(),
        mimetype="text/csv",
        headers={"Content-disposition": f"attachment; filename=results_{ak_id}.csv"}
    )

