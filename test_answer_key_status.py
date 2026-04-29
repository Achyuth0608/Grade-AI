#!/usr/bin/env python
"""Test script to check answer key status."""

import os
import sys
from dotenv import load_dotenv

# Add parent directory to path
sys.path.insert(0, os.path.dirname(__file__))

load_dotenv()

from backend.db.database import db, init_db
from backend.models.models import AnswerKey, User
from backend.app import create_app

# Create Flask app context
app = create_app()

with app.app_context():
    # Get all answer keys
    answer_keys = AnswerKey.query.all()
    print(f"\n{'='*80}")
    print(f"Total Answer Keys in Database: {len(answer_keys)}")
    print(f"{'='*80}\n")
    
    for ak in answer_keys:
        teacher = User.query.get(ak.teacher_id)
        print(f"ID: {ak.id}")
        print(f"Title: {ak.title}")
        print(f"Subject ID: {ak.subject_id}")
        print(f"Status: {ak.status}")
        print(f"Error Message: {ak.error_message}")
        print(f"Content Length: {len(ak.content_text) if ak.content_text else 0} characters")
        print(f"Teacher: {teacher.username if teacher else 'Unknown'}")
        print(f"Created: {ak.created_at}")
        print("-" * 80)
    
    if not answer_keys:
        print("No answer keys found in database.")
