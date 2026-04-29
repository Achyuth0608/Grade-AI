import os
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import text
from pgvector.sqlalchemy import Vector
from dotenv import load_dotenv

load_dotenv()

db = SQLAlchemy()

def init_db(app):
    app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv('NEON_DATABASE_URL')
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
    app.config['SQLALCHEMY_ENGINE_OPTIONS'] = {
        'pool_pre_ping': True,       # Test connection before using it (handles dropped SSL)
        'pool_recycle': 300,         # Recycle connections every 5 min (Neon sleeps after ~5 min idle)
        'pool_size': 5,
        'max_overflow': 2,
        'connect_args': {'connect_timeout': 10},
    }
    db.init_app(app)
    
    with app.app_context():
        # Import models here to ensure they are registered
        from backend.models import models
        
        # Robustly enable pgvector extension at the engine level
        try:
            with db.engine.begin() as conn:
                conn.execute(text('CREATE EXTENSION IF NOT EXISTS vector'))
            print("pgvector extension enabled successfully.")
        except Exception as e:
            print(f"Note: Error creating vector extension (may already exist or insufficient permissions): {e}")

        # Create all tables (new tables only; existing tables are not modified)
        db.create_all()

        # Auto-migrate: add subject_id to answer_keys if it doesn't exist yet
        try:
            with db.engine.begin() as conn:
                conn.execute(text("""
                    ALTER TABLE answer_keys
                    ADD COLUMN IF NOT EXISTS subject_id VARCHAR(36) REFERENCES subjects(id)
                """))
            print("Migration check: subject_id column ensured on answer_keys.")
        except Exception as e:
            print(f"Migration note (subject_id): {e}")

        try:
            with db.engine.begin() as conn:
                conn.execute(text("""
                    ALTER TABLE teacher_profiles
                    ADD COLUMN IF NOT EXISTS photo_path VARCHAR(255)
                """))
        except Exception as e:
            print(f"Migration note (photo_path): {e}")

        db.session.commit()
