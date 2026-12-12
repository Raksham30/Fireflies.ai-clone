import os
from pathlib import Path
from dotenv import load_dotenv
from groq import Groq, APIStatusError

load_dotenv(Path(__file__).with_name(".env"), override=True)

api_key = os.getenv("GROQ_API_KEY")
model = os.getenv("GROQ_MODEL")

print("API Key Loaded:", bool(api_key))
print("Model:", model)

try:
    client = Groq(api_key=api_key)

    response = client.chat.completions.create(
        model=model,
        messages=[
            {
                "role": "user",
                "content": "Reply with Hello Raksham!"
            }
        ],
        max_completion_tokens=256
    )

    print("API Working Successfully!")
    print(response.choices[0].message.content)

except APIStatusError as e:
    print("Status Code:", e.status_code)
    print("Error:", str(e.body).replace(api_key, "[REDACTED]"))

except Exception as e:
    print("Error:", type(e).__name__)