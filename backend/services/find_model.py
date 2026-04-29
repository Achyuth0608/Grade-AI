import google.generativeai as genai
import os
from dotenv import load_dotenv

load_dotenv()
genai.configure(api_key=os.getenv('GEMINI_API_KEY'))

print("Searching for a working model...")
working_model = None

try:
    models = list(genai.list_models())
    for m in models:
        # Skip embedding models for this test
        if 'generateContent' not in m.supported_methods:
            continue
            
        print(f"Testing {m.name}...", end=" ", flush=True)
        try:
            model = genai.GenerativeModel(m.name)
            # Use a very small prompt
            response = model.generate_content("hi", generation_config={"max_output_tokens": 1})
            print("OK")
            working_model = m.name
            break # Stop at the first working one
        except Exception as e:
            err = str(e)
            if "429" in err:
                print("429 (QUOTA)")
            elif "404" in err:
                print("404 (NOT FOUND)")
            else:
                print(f"ERROR: {err[:50]}...")
except Exception as e:
    print(f"FAILED TO LIST MODELS: {e}")

if working_model:
    print(f"\nFOUND WORKING MODEL: {working_model}")
else:
    print("\nNO WORKING TEXT GENERATION MODELS FOUND.")
