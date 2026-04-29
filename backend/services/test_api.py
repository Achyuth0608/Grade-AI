import google.generativeai as genai
import os
from dotenv import load_dotenv

load_dotenv()
genai.configure(api_key=os.getenv('GEMINI_API_KEY'))

test_models = [
    "gemini-1.5-flash",
    "gemini-1.5-flash-8b",
    "gemini-pro",
    "gemini-1.5-pro",
    "gemini-1.0-pro"
]

results = []

print("Running Gemini API Diagnostics...")
for model_name in test_models:
    try:
        model = genai.GenerativeModel(model_name)
        response = model.generate_content("Say 'OK'")
        print(f"Model {model_name}: SUCCESS")
        results.append((model_name, "SUCCESS", None))
    except Exception as e:
        error_msg = str(e)
        status = "UNKNOWN"
        if "404" in error_msg:
            status = "404 NOT FOUND"
        elif "429" in error_msg:
            status = "429 QUOTA EXCEEDED"
        print(f"Model {model_name}: {status}")
        results.append((model_name, status, error_msg))

print("\nSummary:")
for m, s, i in results:
    print(f"- {m}: {s}")
