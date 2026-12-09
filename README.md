# 🚀 OpsTwin AI 2.0
### Find Bugs. Fix Code. Verify Everything.

**OpsTwin AI 2.0** is an AI-powered autonomous software debugging platform that helps developers detect, understand, fix, and test programming errors using Google's Gemini AI.

Instead of simply showing errors, OpsTwin AI attempts to understand the root cause, generate corrected code, and verify whether the solution actually works.

---

## 💡 Problem Statement

Software developers spend a significant amount of time identifying bugs, understanding error messages, and fixing broken code.

Traditional debugging requires developers to manually investigate errors and test different solutions.

This process can be time-consuming, especially for beginners.

## 💻 Our Solution

OpsTwin AI 2.0 uses Artificial Intelligence to simplify the debugging process.

Users can paste or upload their code, and the AI analyzes it, identifies errors, explains the root cause, and generates corrected code.

Its self-correction system can attempt another fix when the previous solution fails.

---

## ✨ Key Features

- 🔍 **Intelligent Bug Detection:** Automatically identifies programming errors.
- 🤖 **AI Code Fixing:** Generates corrected code using Gemini AI.
- 📖 **Error Explanation:** Explains errors in simple language.
- 🔄 **Self-Correction:** Attempts to fix code again if the previous solution fails.
- 🧪 **Code Testing:** Executes test cases to verify solutions.
- 🛡️ **Security Scanner:** Identifies common security vulnerabilities.
- 📊 **Code Quality Score:** Evaluates code readability, performance, and maintainability.
- 🐙 **GitHub Integration:** Allows developers to analyze repository code.
- 📁 **Project History:** Maintains previous debugging sessions.

---

## ⚙️ How It Works

The platform follows an AI-powered debugging workflow:

1. **Upload Code:** The user uploads or pastes source code.
2. **Analyze:** Gemini AI analyzes the submitted code.
3. **Detect Bugs:** The system identifies errors and their severity.
4. **Understand:** AI explains the root cause of each error.
5. **Generate Fix:** AI generates corrected code.
6. **Execute:** The corrected code is executed in a secure environment.
7. **Verify:** Test cases check whether the solution works.
8. **Self-Correct:** If the solution fails, AI attempts another correction.

---

## 🛠️ Technology Stack

| Technology | Purpose |
|---|---|
| Google Gemini AI | AI-powered code analysis and debugging |
| Google AI Studio | AI development and prototyping |
| Python | Backend development |
| Flask | Backend framework |
| HTML | Application structure |
| CSS | Styling and design |
| JavaScript | Frontend functionality |
| Docker | Secure code execution |
| GitHub API | Repository integration |

---

## 🏗️ System Architecture

```text
       USER
         |
         v
   CODE INPUT / UPLOAD
         |
         v
    OPS TWIN AI SYSTEM
         |
         v
      GEMINI AI
         |
    +----+----+
    |         |
    v         v
 BUG DETECTION  CODE ANALYSIS
    |         |
    +----+----+
         |
         v
    AI CODE FIXING
         |
         v
    CODE EXECUTION
         |
         v
     TESTING
         |
     +---+---+
     |       |
   PASS     FAIL
     |       |
     v       v
 VERIFIED  SELF-CORRECTION
     |       |
     v       +----> GEMINI AI
 FINAL CODE
```

---

## 🚀 Getting Started

### 1. Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

### 2. Navigate to the Project

```bash
cd opstwin-ai
```

### 3. Install Dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure Gemini API

Create a `.env` file in the project directory.

```env
GEMINI_API_KEY=your_gemini_api_key
```

Never upload your API key to GitHub.

### 5. Run the Application

```bash
python app.py
```

Open the application in your browser using the local address displayed by the server.

---

## 🎯 Supported Programming Languages

- Python
- JavaScript
- Java
- C++

Actual execution support depends on the configured execution environment.

---

## 🌍 Real-World Applications

- Helps students understand programming errors.
- Saves developers time during debugging.
- Helps beginners learn
