import google.generativeai as genai
import os
from dotenv import load_dotenv

load_dotenv()
genai.configure(api_key=os.getenv('GEMINI_API_KEY'))

# These are the models we SAW in the previous successful list
test_candidates = [
    "models/gemini-flash-latest",
    "models/gemini-flash-lite-latest",
    "models/gemini-2.0-flash",
    "models/gemini-2.5-flash",
    "models/gemini-3.1-flash-lite-preview",
    "models/gemini-3.1-flash-image-preview",
    "models/gemini-pro-latest"
]

results = []

print("Searching for a working model (Fixed Diagnostics)...")
for model_name in test_candidates:
    print(f"Testing {model_name}...", end=" ", flush=True)
    try:
        model = genai.GenerativeModel(model_name)
        response = model.generate_content("hi", generation_config={"max_output_tokens": 1})
        print("SUCCESS")
        results.append((model_name, "WORKING"))
        # break # Option to stop at first working one
    except Exception as e:
        err = str(e)
        if "429" in err:
            print("429 (QUOTA)")
            results.append((model_name, "429"))
        elif "404" in err:
            print("404 (NOT FOUND)")
            results.append((model_name, "404"))
        else:
            print(f"FAILED ({err[:30]}...)")
            results.append((model_name, "FAILED"))

print("\n--- Final Working Model Candidates ---")
working = [m for m, s in results if s == "WORKING"]
if working:
    for w in working:
        print(f"- {w}")
else:
    print("NO MODELS FOUND WITH ACTIVE QUOTA.")
