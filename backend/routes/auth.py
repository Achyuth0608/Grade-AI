from datetime import datetime
from flask import Blueprint, request, jsonify, send_file
from flask_jwt_extended import jwt_required, get_jwt_identity
from backend.services.auth_service import AuthService
from backend.models.models import User, TeacherProfile, db
import os, uuid

auth_bp = Blueprint('auth', __name__)
auth_service = AuthService()


@auth_bp.route('/register', methods=['POST'])
def register():
    data = request.json
    response, status = auth_service.register(data.get('username'), data.get('password'))
    return jsonify(response), status


@auth_bp.route('/login', methods=['POST'])
def login():
    data = request.json
    response, status = auth_service.login(data.get('username'), data.get('password'))
    return jsonify(response), status


UPLOAD_FOLDER = os.path.abspath(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), '..', 'uploads'))

@auth_bp.route('/profile', methods=['GET'])
@jwt_required()
def get_profile():
    teacher_id = get_jwt_identity()
    user = User.query.get(teacher_id)
    if not user:
        return jsonify({"error": "User not found"}), 404
    profile = TeacherProfile.query.filter_by(teacher_id=teacher_id).first()
    photo_url = f"/auth/profile/photo" if profile and profile.photo_path else None
    return jsonify({
        "username": user.username,
        "display_name": profile.display_name or '' if profile else '',
        "email": profile.email or '' if profile else '',
        "institution": profile.institution or '' if profile else '',
        "member_since": user.created_at.isoformat(),
        "photo_url": photo_url,
    }), 200


@auth_bp.route('/profile/photo', methods=['GET'])
@jwt_required()
def get_profile_photo():
    teacher_id = get_jwt_identity()
    profile = TeacherProfile.query.filter_by(teacher_id=teacher_id).first()
    if not profile or not profile.photo_path or not os.path.exists(profile.photo_path):
        return jsonify({"error": "No photo"}), 404
    return send_file(profile.photo_path)


@auth_bp.route('/profile/photo', methods=['POST'])
@jwt_required()
def upload_profile_photo():
    teacher_id = get_jwt_identity()
    file = request.files.get('photo')
    if not file:
        return jsonify({"error": "No file provided"}), 400
    ext = os.path.splitext(file.filename)[1] if file.filename else '.jpg'
    filename = f"avatar_{uuid.uuid4()}{ext}"
    path = os.path.join(UPLOAD_FOLDER, filename)
    file.save(path)
    profile = TeacherProfile.query.filter_by(teacher_id=teacher_id).first()
    if not profile:
        profile = TeacherProfile(teacher_id=teacher_id)
        db.session.add(profile)
    profile.photo_path = path
    db.session.commit()
    return jsonify({"photo_url": "/auth/profile/photo"}), 200


@auth_bp.route('/profile', methods=['PUT'])
@jwt_required()
def update_profile():
    teacher_id = get_jwt_identity()
    data = request.json or {}
    profile = TeacherProfile.query.filter_by(teacher_id=teacher_id).first()
    if not profile:
        profile = TeacherProfile(teacher_id=teacher_id)
        db.session.add(profile)
    profile.display_name = (data.get('display_name') or '').strip()
    profile.email        = (data.get('email') or '').strip()
    profile.institution  = (data.get('institution') or '').strip()
    profile.updated_at   = datetime.utcnow()
    db.session.commit()
    return jsonify({"message": "Profile updated"}), 200
