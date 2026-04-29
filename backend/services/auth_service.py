from werkzeug.security import generate_password_hash, check_password_hash
from flask_jwt_extended import create_access_token
from backend.models.models import User, db

class AuthService:
    def register(self, username, password):
        if User.query.filter_by(username=username).first():
            return {"error": "User already exists"}, 400
        
        password_hash = generate_password_hash(password)
        new_user = User(username=username, password_hash=password_hash)
        db.session.add(new_user)
        db.session.commit()
        return {"id": new_user.id, "username": username}, 201

    def login(self, username, password):
        user = User.query.filter_by(username=username).first()
        if user and check_password_hash(user.password_hash, password):
            access_token = create_access_token(identity=user.id)
            return {"access_token": access_token, "username": user.username, "id": user.id}, 200
        return {"error": "Invalid credentials"}, 401
